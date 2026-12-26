// Explicit operator-authored local layout: immutable accepted assets, not remote
// paths or arbitrary geometry. Native execution is limited to separated sections.
import path from 'node:path';
import fs from 'node:fs';
import {resolveProjectPlan,equivalent} from './reference-plan.mjs';
import {check,same,canonical,read,fileEvidence} from './local-preparation.mjs';
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
export function compileLocalProjectDefinition(def,register,nextId){
  check(keys(def,['schemaVersion','assets','layouts'])&&def.schemaVersion===1&&
    Array.isArray(def.assets)&&def.assets.length>=1&&def.assets.length<=8&&
    Array.isArray(def.layouts)&&def.layouts.length===2,'Invalid local project definition.');
  const byId=new Map(),sources=[];
  for(const a of def.assets){
    check(keys(a,['id','family','runDirectory'])&&typeof a.id==='string'&&/^[a-z][a-z0-9_-]{0,31}$/.test(a.id)&&
      !byId.has(a.id)&&['hinged','movento'].includes(a.family)&&typeof a.runDirectory==='string'&&path.isAbsolute(a.runDirectory),
      'Invalid local project asset.');
    const asset=register(a.family,a.runDirectory);
    check(asset.family===a.family&&!sources.some(s=>s.family===asset.family&&s.file.sha256===asset.file.sha256),'Duplicate or mismatched project asset.');
    byId.set(a.id,asset);sources.push(asset);
  }
  const used=new Set();
  const projectPlans=def.layouts.map(l=>{
    check(keys(l,['sections','gapMm'])&&Array.isArray(l.sections)&&l.sections.length>=2&&l.sections.length<=4&&
      l.sections.every(id=>typeof id==='string'&&byId.has(id))&&Number.isFinite(l.gapMm)&&l.gapMm>=10&&l.gapMm<=100,'Invalid local layout.');
    const selected=l.sections.map(id=>{used.add(id);return byId.get(id);});
    const p={schemaVersion:2,projectId:nextId(),gapMm:l.gapMm,
      components:selected.map((s,i)=>({id:'section-'+(i+1),family:s.family,componentId:s.file.sha256})),
      panels:selected.reduce((n,s)=>n+s.panels,0),calculatedHoles:selected.reduce((n,s)=>n+s.calculatedHoles,0),
      interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
    resolveProjectPlan(p,sources);return p;
  });
  check(used.size===sources.length&&new Set(projectPlans.map(p=>p.projectId)).size===2&&
    (def.layouts[0].gapMm!==def.layouts[1].gapMm||JSON.stringify(def.layouts[0].sections)!==JSON.stringify(def.layouts[1].sections)),
    'Require two distinct layouts and no unused assets.');
  return {sources,projectPlans};
}


// One read-only local registry view is shared by automatic discovery, explicit
// selection and listing. Never register failed or hash-mismatched artifacts.
// A registry entry is historical evidence, not fresh native or factory approval.
export function localProjectLibrary(lab){
  canonical(lab);
  const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
  let locationIndex;
  function jobLocations(){
    if(locationIndex)return locationIndex;
    const locations=new Map();
    for(const entry of fs.readdirSync(lab,{withFileTypes:true})){
      if(!entry.isDirectory()||!/^movento-worker-[a-f0-9]{32}$/i.test(entry.name))continue;
      const dir=path.join(lab,entry.name,'jobs');
      if(!fs.existsSync(dir))continue;
      canonical(dir);
      for(const f of fs.readdirSync(dir,{withFileTypes:true})){
        if(!/^[a-z0-9][a-z0-9_-]{0,47}\.location\.json$/.test(f.name))continue;
        // A malformed location record leaves job ownership unknown. Fail
        // closed instead of silently treating a worker output as historical.
        const loc=json(path.join(dir,f.name));
        check(typeof loc.directory==='string'&&path.isAbsolute(loc.directory)&&same(path.dirname(loc.directory),lab),'Invalid local job location.');
        const key=loc.directory.toLowerCase(),jobId=f.name.slice(0,-'.location.json'.length);
        if(!locations.has(key))locations.set(key,[]);
        locations.get(key).push({dir,jobId});
      }
    }
    locationIndex=locations;return locations;
  }
  // A native reopen can succeed before the worker records a terminal failure.
  // Keep the family-specific seed checks, including older standalone templates.
  function verifySeedEvidence(d,file){
    check(!['composition-failure.json','hinged-failure.json','build-failure.json','reopen-failure.json'].some(n=>fs.existsSync(path.join(d,n))),'Component has failure evidence.');
    const records=jobLocations().get(d.toLowerCase())??[];
    check(records.length<=1,'Ambiguous local job ownership.');
    if(!records.length)return 'historical-native-reload';
    const {dir,jobId}=records[0];
    check(!fs.existsSync(path.join(dir,jobId+'.failed.json')),'Component worker job failed.');
    const j=json(path.join(dir,jobId+'.verified.json'));
    check(j.state==='verified'&&j.jobId===jobId&&j.fixtureFree===true&&j.positionsVerified===true&&
      j.diagnostic===null&&j.outputRelativePath===path.basename(d)+'/export/result.b3d'&&
      j.sha256===file.sha256&&j.bytes===file.bytes,'Component lacks durable verified job evidence.');
    return 'worker-verified-record';
  }
  function registered(family,d){
    canonical(d);check(['hinged','movento'].includes(family)&&same(path.dirname(d),lab)&&new RegExp('^'+family+'-[a-f0-9]{32}$','i').test(path.basename(d)),'Wrong component directory.');
    const build=json(path.join(d,'build-result.json')),reopen=json(path.join(d,'reopen-result.json')),plan=json(path.join(d,'plan.json'));
    check(build.status==='saved-draft'&&reopen.status==='reopened-draft'&&reopen.method==='native-reload'&&
      equivalent(build.file,reopen.file)&&equivalent(build.inspection,reopen.inspection)&&
      reopen.inspection.fixtureFree===true&&reopen.inspection.positionsVerified===true,'Component lacks numbered native reload evidence.');
    check(family==='hinged'?['native-elastic-hinged','native-elastic-hinged-seed-depth','native-elastic-hinged-seed-width-depth'].includes(build.buildMethod):
      build.buildMethod==='native-elastic-template','Unsupported component build method.');
    const filename=path.join(d,'export','result.b3d'),file=fileEvidence(read(filename,64*1024*1024,{singleLink:true}));
    check(file.bytes>4&&equivalent(file,build.file),'Component file changed.');
    const panels=family==='hinged'?plan.summary.panels:plan.walls.length+plan.drawer.panels.length;
    const calculatedHoles=family==='hinged'?plan.summary.calculatedHoles:plan.expectedJoineryHoles.length+plan.expectedRunnerHoles.length;
    check(Number.isInteger(panels)&&panels>0&&Number.isInteger(calculatedHoles)&&calculatedHoles>0,'Missing component inventory.');
    const observedPanels=Array.isArray(reopen.inspection.panels)?reopen.inspection.panels.length:reopen.inspection.panels;
    const observedHoles=family==='hinged'?reopen.inspection.calculatedHoles:reopen.inspection.joineryHoles.length+reopen.inspection.runnerHoles.length;
    check(observedPanels===panels&&observedHoles===calculatedHoles,'Component plan and native evidence inventories differ.');
    const nominalSizeMm=plan.carcassSizeMm;
    check(Array.isArray(nominalSizeMm)&&nominalSizeMm.length===3&&nominalSizeMm.every(x=>Number.isFinite(x)&&x>0),'Invalid nominal component size.');
    if(family==='hinged'){
      check(Array.isArray(plan.rows)&&Array.isArray(plan.bores)&&plan.rows.filter(r=>r.kind==='panel').length===panels&&
        plan.bores.length===calculatedHoles&&equivalent(reopen.inspection.carcassSizeMm,nominalSizeMm),'Hinged independent plan inventory or dimensions differ.');
    }
    return {family,path:filename,file,panels,calculatedHoles,roots:family==='hinged'?1:3,nominalSizeMm,
      evidence:verifySeedEvidence(d,file),sourceEvidence:{plan,inspection:reopen.inspection}};
  }
  function candidates(family){
    return fs.readdirSync(lab,{withFileTypes:true}).filter(e=>e.isDirectory()&&
      new RegExp('^'+family+'-[a-f0-9]{32}$','i').test(e.name))
      .map(e=>path.join(lab,e.name)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs||a.localeCompare(b));
  }
  function* eligible(family){
    for(const d of candidates(family)){
      try{yield registered(family,d);}catch{/* Incomplete or failed runs are not selectable. */}
    }
  }
  return {
    verifySeedEvidence,
    register:registered,
    select(family,explicit){
      if(explicit)return registered(family,path.resolve(explicit));
      const asset=eligible(family).next().value;
      check(asset,'No accepted numbered '+family+' component. Supply its existing run directory.');
      return asset;
    },
    list(){
      const seen=new Set(),assets=[];
      for(const family of ['hinged','movento'])for(const asset of eligible(family)){
        const key=family+':'+asset.file.sha256;
        if(seen.has(key))continue;seen.add(key);
        assets.push({family,componentId:asset.file.sha256,runDirectory:path.dirname(path.dirname(asset.path)),
          nominalSizeMm:asset.nominalSizeMm,panels:asset.panels,calculatedHoles:asset.calculatedHoles,evidence:asset.evidence});
      }
      return assets;
    }
  };
}
