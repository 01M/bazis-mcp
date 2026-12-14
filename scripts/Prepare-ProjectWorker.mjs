// Register immutable accepted components and authorize two independent-section layouts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {equivalent} from './reference-plan.mjs';
import {prepareWorkerBundle} from './product-worker-bundle.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function canonical(f){
  check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical path.');
  for(let p=f;;p=path.dirname(p)){
    check(!fs.lstatSync(p).isSymbolicLink(),'Link in path.');if(path.dirname(p)===p)break;
  }
  check(same(fs.realpathSync(f),f),'Noncanonical path.');
}
function read(f,limit){canonical(f);const st=fs.statSync(f);check(st.isFile()&&st.size>0&&st.size<=limit,'Wrong input file.');
  const data=fs.readFileSync(f);check(data.length===st.size,'Input changed.');return data;}


const [a,s,hingedDir='',moventoDir='']=process.argv.slice(2);
check(process.platform==='win32'&&a==='--authorize'&&s==='--authorize-save','Explicit local project and save authorization required.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
const hash=data=>({bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')});
function registered(family,d){
  canonical(d);check(same(path.dirname(d),lab)&&new RegExp('^'+family+'-[a-f0-9]{32}$','i').test(path.basename(d)),'Wrong component directory.');
  const build=json(path.join(d,'build-result.json')),reopen=json(path.join(d,'reopen-result.json')),plan=json(path.join(d,'plan.json'));
  check(build.status==='saved-draft'&&reopen.status==='reopened-draft'&&reopen.method==='native-reload'&&
    equivalent(build.file,reopen.file)&&equivalent(build.inspection,reopen.inspection)&&
    reopen.inspection.fixtureFree===true&&reopen.inspection.positionsVerified===true,'Component lacks numbered native reload evidence.');
  check(family==='hinged'?['native-elastic-hinged','native-elastic-hinged-seed-depth','native-elastic-hinged-seed-width-depth'].includes(build.buildMethod):
    build.buildMethod==='native-elastic-template','Unsupported component build method.');
  const filename=path.join(d,'export','result.b3d'),file=hash(read(filename,64*1024*1024));
  check(equivalent(file,build.file),'Component file changed.');
  const panels=family==='hinged'?plan.summary.panels:plan.walls.length+plan.drawer.panels.length;
  const calculatedHoles=family==='hinged'?plan.summary.calculatedHoles:plan.expectedJoineryHoles.length+plan.expectedRunnerHoles.length;
  check(Number.isInteger(panels)&&panels>0&&Number.isInteger(calculatedHoles)&&calculatedHoles>0,'Missing component inventory.');
  return {family,path:filename,file,panels,calculatedHoles,roots:family==='hinged'?1:3};
}
function select(family,explicit){
  if(explicit)return registered(family,path.resolve(explicit));
  const candidates=fs.readdirSync(lab,{withFileTypes:true}).filter(e=>e.isDirectory()&&new RegExp('^'+family+'-[a-f0-9]{32}$','i').test(e.name))
    .map(e=>path.join(lab,e.name)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
  for(const d of candidates){try{return registered(family,d);}catch{/* Only complete verified runs qualify. */}}
  throw Error('No accepted numbered '+family+' component. Supply its existing run directory.');
}
const sources=[select('hinged',hingedDir),select('movento',moventoDir)];
const components=sources.map(s=>({id:s.family,family:s.family,componentId:s.file.sha256}));
const projectPlans=[20,40].map(gapMm=>({schemaVersion:1,projectId:'layout-'+crypto.randomUUID().replaceAll('-',''),gapMm,components,
  panels:sources.reduce((n,s)=>n+s.panels,0),calculatedHoles:sources.reduce((n,s)=>n+s.calculatedHoles,0),interSectionJoinery:false,
  engineeringApproved:false,manufacturingBlankSizesVerified:false}));
const dir=path.join(lab,'movento-worker-'+crypto.randomUUID().replaceAll('-',''));fs.mkdirSync(dir);canonical(dir);
const initialModel=path.join(dir,'model.b3d'),script=path.join(dir,'worker.js');
const first=read(sources[1].path,64*1024*1024);check(equivalent(hash(first),sources[1].file),'MOVENTO base component changed during preparation.');
fs.writeFileSync(initialModel,first,{flag:'wx'});fs.mkdirSync(path.join(dir,'jobs'));
fs.writeFileSync(path.join(dir,'components.json'),JSON.stringify({schemaVersion:1,components:sources},null,2),{flag:'wx'});
fs.writeFileSync(path.join(dir,'projects.json'),JSON.stringify(projectPlans,null,2),{flag:'wx'});
const grant={mode:'project',directory:dir,initialModel,sources,projectPlans,maxJobs:2,expiresAt:Date.now()+3600000};
const readSource=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const bundled=prepareWorkerBundle({runtime:readSource('../bridge/build-reference-movento.js'),
  compositionRuntime:readSource('../bridge/project-composition.js'),planner:readSource('./reference-plan.mjs'),
  worker:readSource('../bridge/product-worker.js'),bridge:readSource('../bridge/bazis-bridge.js'),grant});
fs.writeFileSync(script,bundled.script,{flag:'wx'});
const session={...bundled.session,Mode:'project',BaseFamily:'movento',RunDirectory:dir,ModelPath:initialModel,ScriptPath:script,ProjectIds:projectPlans.map(p=>p.projectId),
  ExpectedPanels:projectPlans[0].panels,ExpectedCalculatedHoles:projectPlans[0].calculatedHoles,ExpiresInMinutes:60,MaxJobs:2};
fs.writeFileSync(path.join(dir,'session.json'),JSON.stringify(session,null,2),{flag:'wx'});
console.log(JSON.stringify(session));
