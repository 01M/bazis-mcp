import {property} from '../fixtures/property.mjs';
import {draftFixtureLayout} from '../fixtures/sectioned-native.mjs';
import {joinedFixtureRecipe,calibrationFile} from '../fixtures/joined-native.mjs';
import {hingedSectionFixture,catalog as sampleCatalog} from '../fixtures/hinged-section-native.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import crypto from 'node:crypto';
import {equivalent,resolveProjectPlan,projectBaseIndex} from '../scripts/reference-plan.mjs';
const source=fs.readFileSync(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
const p=path.win32;
const sha=b=>({bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')});
class E extends Error{constructor(status,code,message){super(message);this.status=status;this.code=code;}}
function launch(family,fault='',second=false,custom=false,widths=[850,800]){
  const lab='C:\\Lab\\BazisMcpLab',dir=p.join(lab,'movento-worker-'+'a'.repeat(32)),initialModel=p.join(dir,'model.b3d'),
    files=new Map(),folders=new Set([dir,p.join(dir,'jobs')]),scheduled=[],calls=[],errors=[];
  const fronted=family==='fronted',joined=family==='joined'||fronted,draft=family==='draft'||joined,project=family==='project'||draft;
  const data=draft?Buffer.alloc(31158,42):Buffer.from('synthetic immutable component');
  // The actual fixture is private. Simulate only its digest for the exact
  // synthetic buffer; all other bytes still use real SHA-256.
  const pinned='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
  const mockCrypto=draft?{...crypto,createHash(algorithm){
    const h=crypto.createHash(algorithm);let fixture=false;
    return {update(b){fixture=Buffer.isBuffer(b)&&b.equals(data);h.update(b);return this;},
      digest(format){return fixture&&format==='hex'?pinned:h.digest(format);}};
  }}:crypto;
  const templatePath=p.join(lab,'seed.b3d');files.set(templatePath,data);files.set(initialModel,data);
  const native={filename:initialModel};
  const put=(f,b)=>{assert.ok(!files.has(f),'overwrite');files.set(f,Buffer.from(b));};
  const json=(f,o)=>put(f,JSON.stringify(o));
  const read=(f,enc)=>{assert.ok(files.has(f),'missing '+f);return enc?files.get(f).toString(enc):files.get(f);};
  const ffs={lstatSync:()=>({isSymbolicLink:()=>false}),realpathSync:f=>f,readdirSync:()=>[],
    statSync:f=>({isFile:()=>files.has(f),size:files.get(f)?.length,nlink:1}),readFileSync:read,
    writeFileSync(f,b,opts){assert.equal(opts.flag,'wx');put(f,b);},
    mkdirSync:f=>{assert.ok(!folders.has(f));folders.add(f);}};
  const inspection=(plan,extra={})=>({fixtureFree:true,positionsVerified:true,...extra});
  function writeOutput(output,ins){
    if(fault==='bad-inspection')ins.fixtureFree=false;
    const b=Buffer.from('synthetic native output '+JSON.stringify(ins));const file=sha(b);
    if(fault!=='no-file')put(output,b);
    native.filename=fault==='wrong-context'?initialModel:output;
    if(fault==='source-changed')files.set(draft?initialModel:family==='project'?grant.sources[0].path:templatePath,Buffer.from('modified source'));
    if(joined&&fault==='donor-changed')files.set(grant.calibration.path,Buffer.from('modified calibration'));
    if(fronted&&fault==='catalog-changed')files.set(grant.hingeCatalog.filename,Buffer.from('changed catalog'));
    return {file,inspection:ins};
  }
  const hingedPlan=w=>({carcassSizeMm:[w,600,400],openingWidthMm:w-32,summary:{panels:1,joinery:1,calculatedHoles:1,doors:2,shelves:1,hinges:4}});
  const moventoPlan=w=>({carcassSizeMm:[w,600,400],openingWidthMm:w-32,walls:[{}],drawer:{panels:[{}]},joinery:[{}],expectedJoineryHoles:[{}],expectedRunnerHoles:[{}]});
  const ctx={require:n=>n==='fs'?ffs:n==='path'?path:n==='crypto'?mockCrypto:null,
    process:{platform:'win32',env:{LOCALAPPDATA:'C:\\Lab'}},currentFileData:native,console:{error(...args){errors.push(args.join(' '));}},setTimeout:f=>scheduled.push(f),
    productPlanner:{equivalent,resolveProjectPlan,projectBaseIndex,resizeHingedWidth:(_base,w)=>hingedPlan(w),planTemplateWidth:(_base,_seed,w)=>({plan:moventoPlan(w),transition:{}})},
    modelIOOperations:{LoadModelFromFile(f){calls.push('load');native.filename=f;return files.has(f);}},
    runHingedProduct(g){calls.push({kind:'hinged',plan:g.plan});return writeOutput(g.output,inspection(g.plan,{carcassSizeMm:g.plan.carcassSizeMm,panels:1,calculatedHoles:1}));},
    runNativeComposition(g){calls.push({kind:'project',plan:g.plan,sources:g.sources,baseIndex:g.baseIndex});return writeOutput(g.output,inspection(g.plan,{components:g.sources.length,panels:g.plan.panels,calculatedHoles:g.plan.calculatedHoles}));},
    runMovento(g){calls.push({kind:'movento',plan:g.plan});const d=p.dirname(g.filename),output=p.join(d,'export','result.b3d'),
      evidence=writeOutput(output,inspection(g.plan,{panels:[{},{}],joineryHoles:[{}],runnerHoles:[{}]}));
      json(p.join(d,'build-result.json'),{status:'saved-draft',buildMethod:'native-elastic-template',...evidence});
      json(p.join(d,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',...evidence});return true;}
  };
  let grant={directory:dir,initialModel,templatePath,file:sha(data),seed:{carcassSizeMm:[900,600,400]},base:{family:'hinged',carcassSizeMm:[900,600,400]},
    minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:Date.now()+60000,...(family==='hinged'?{family}:{}),
    catalog:[],production:{},inspection:{}};
  if(family==='project'){
    const sources=['hinged','movento'].map((family,i)=>{
      const filename=p.join(lab,family+'-'+String(i+1).repeat(32),'export','result.b3d');
      files.set(filename,data);return {family,path:filename,file:sha(data),panels:1,calculatedHoles:1,roots:1,sourceEvidence:{plan:{synthetic:true},inspection:{synthetic:true}}};
    });
    const components=sources.map(s=>({id:s.family,family:s.family,componentId:s.file.sha256}));
    grant={mode:'project',directory:dir,initialModel,sources,maxJobs:2,expiresAt:Date.now()+60000,
      projectPlans:[20,40].map((gapMm,i)=>({schemaVersion:1,projectId:'layout-'+String(i+1).repeat(32),gapMm,components,
        panels:2,calculatedHoles:2,interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false}))};
    if(custom){
      grant.projectPlans=grant.projectPlans.map((plan,i)=>{
        const ids=i===0?[0,0,1,0]:[1,0,1];
        return {...plan,schemaVersion:2,components:ids.map((n,j)=>({...components[n],id:'section-'+(j+1)})),panels:ids.length,calculatedHoles:ids.length};
      });
    }
  }
  if(draft){
    const bases=[draftFixtureLayout(400,552,800,400,2,20),draftFixtureLayout(320,432,720,450,0,0)],recipes=fronted?bases.map(b=>hingedSectionFixture(b)):joined?bases.map(joinedFixtureRecipe):bases;
    recipes[1].plan.projectId='layout-'+'b'.repeat(32);
    grant={mode:'project',construction:'shared-carcass-open-sections',directory:dir,initialModel,
      file:{bytes:data.length,sha256:pinned},maxJobs:2,expiresAt:Date.now()+60000,
      projectPlans:recipes.map(r=>r.plan),layouts:recipes.map(r=>r.layout)};
    if(joined){
      grant.calibration={path:p.join(dir,'calibration.b3d'),file:calibrationFile};
      grant.jointRecipes=recipes.map(r=>r.jointRecipe);
      files.set(grant.calibration.path,Buffer.from('BZ85 synthetic accepted dowel calibration'));
    }
    if(fronted){
      const catalogData=Buffer.from('synthetic calibrated catalog'),reportData=Buffer.from('synthetic calibration report');
      grant.hingeCatalog={...sampleCatalog,file:sha(catalogData),reportPath:p.join(dir,'hinge-calibration-report.json'),reportFile:sha(reportData)};
      grant.frontRecipes=recipes.map(r=>r.frontRecipe);
      grant.projectPlans.forEach(p=>p.hingeCatalogId=grant.hingeCatalog.file.sha256);
      files.set(grant.hingeCatalog.filename,catalogData);files.set(grant.hingeCatalog.reportPath,reportData);
    }
    vm.runInNewContext(fs.readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8')+'\n'+
      fs.readFileSync(new URL('../bridge/section-hinges.js',import.meta.url),'utf8'),ctx);
    ctx.runCleanSectionedCabinet=g=>{
      calls.push({kind:fronted?'fronted':joined?'joined':'draft',plan:g.plan,layout:g.layout,...(joined?{calibration:g.calibration,recipe:g.jointRecipe}:{}),...(fronted?{frontRecipe:g.frontRecipe,hingeCatalog:g.hingeCatalog}:{})});
      return writeOutput(g.output,inspection(g.plan,{construction:g.plan.construction,panels:g.plan.panels,
        calculatedHoles:fault==='unexpected-hole'?g.plan.calculatedHoles+1:g.plan.calculatedHoles,attachmentVerified:fault==='attachment-claim'?!joined:joined,
        ...(joined?{nativeMountVerified:true,physicalMeshVerified:fault==='mesh-claim',jointPolicy:g.plan.jointPolicy,calibrationId:g.plan.calibrationId,
         contacts:g.plan.contacts,fittings:g.plan.fittings}:{}) ,...(fronted?{frontAttachmentVerified:fault!=='front-claim',motionClearanceVerified:fault==='motion-claim',hingeCatalogId:g.plan.hingeCatalogId,hinges:g.plan.hinges}:{})}));
    };
  }
  vm.runInNewContext(source,ctx);
  const q=ctx.createProductWorker(grant,E);
  const args=project?{projectId:grant.projectPlans[0].projectId,jobId:'one'}:{widthMm:widths[0],jobId:'one'};
  const method=project?'submitProject':'submitProduct';
  q.dispatch(method,args);
  if(fault==='context-before')native.filename=p.join(dir,'other.b3d');
  scheduled.shift()();
  const job=q.dispatch('productJob',{jobId:'one'});
  let next;
  if(second){
    q.dispatch(method,project?{projectId:grant.projectPlans[1].projectId,jobId:'two'}:{widthMm:widths[1],jobId:'two'});
    scheduled.shift()();next=q.dispatch('productJob',{jobId:'two'});
  }
  return {job,next,calls,errors,files,worker:q.dispatch('productWorker',{}),grant};
}
test('real worker adapters route the exact authorized job to each native runtime and verify output',()=>{
  for(const family of ['hinged','movento','project']){
    const f=launch(family);assert.equal(f.job.state,'verified',family+' '+f.errors.join('; '));
    const call=f.calls.find(x=>x.kind===family);assert.ok(call,family);
    if(family==='project')assert.equal(call.plan.projectId,f.grant.projectPlans[0].projectId);
    else assert.equal(call.plan.carcassSizeMm[0],850);
    assert.equal(f.worker.state,'idle');assert.equal(f.job.fixtureFree,true);assert.equal(f.job.positionsVerified,true);
  }
});
test('real worker adapters reject invalid native evidence, missing files and wrong reopened context',()=>{
  for(const family of ['hinged','movento','project'])for(const fault of ['bad-inspection','no-file','wrong-context','context-before','source-changed']){
    const f=launch(family,fault);assert.equal(f.job.state,'failed',family+' '+fault);
    assert.equal(f.worker.state,'faulted');assert.equal(f.job.outputRelativePath,null);
  }
});

test('all native worker families share a sequential scratch lifecycle without reusing output paths',()=>{
  for(const family of ['hinged','movento','project']){
    const f=launch(family,'',true);
    assert.equal(f.job.state,'verified',family+' '+f.errors.join('; '));
    assert.equal(f.next.state,'verified',family+' '+f.errors.join('; '));
    assert.notEqual(f.job.outputRelativePath,f.next.outputRelativePath);
    assert.equal(f.calls.filter(x=>x.kind===family).length,2);
    assert.equal(f.worker.remainingJobs,0);
    for(const job of [f.job,f.next]){
      const root=p.join('C:\\Lab\\BazisMcpLab',f.worker.workerId,'jobs');
      const location=JSON.parse(f.files.get(p.join(root,job.jobId+'.location.json')).toString());
      assert.equal(p.basename(location.directory),job.outputRelativePath.split('/')[0]);
      assert.equal(JSON.parse(f.files.get(p.join(root,job.jobId+'.verified.json')).toString()).sha256,job.sha256);
    }
  }
});

test('project worker resolves each ordered instance to its registered asset and uses a separate copy',()=>{
 const f=launch('project','',true,true);
 assert.equal(f.job.state,'verified',f.errors.join('; '));assert.equal(f.next.state,'verified',f.errors.join('; '));
 const [a,b]=f.calls.filter(c=>c.kind==='project');
 assert.deepEqual(a.sources.map(s=>s.family),['hinged','hinged','movento','hinged']);
 assert.deepEqual(b.sources.map(s=>s.family),['movento','hinged','movento']);
 assert.equal(a.baseIndex,2);assert.equal(b.baseIndex,0);
 assert.equal(new Set(a.sources.map(s=>s.copy)).size,4);
 assert.equal(a.sources[0].file.sha256,a.sources[1].file.sha256);
});

test('property: independent adapter jobs keep exact widths and distinct scratch outputs, faults never verify',()=>{
  property('adapter-dispatch',48,r=>{
    const family=r.pick(['hinged','movento','project']),widths=r.shuffle([r.int(800,824),r.int(825,850)]),custom=family==='project'&&r.pick([true,false]);
    const f=launch(family,'',true,custom,widths);
    assert.equal(f.job.state,'verified');assert.equal(f.next.state,'verified');
    assert.notEqual(f.job.outputRelativePath,f.next.outputRelativePath);
    const calls=f.calls.filter(c=>c.kind===family);
    assert.equal(calls.length,2);
    if(family!=='project')assert.deepEqual(calls.map(c=>c.plan.carcassSizeMm[0]),widths);
    else assert.deepEqual(calls.map(c=>c.plan.projectId),f.grant.projectPlans.map(p=>p.projectId));
    const bad=launch(family,r.pick(['bad-inspection','no-file','wrong-context','context-before','source-changed']),false,custom,widths);
    assert.equal(bad.job.state,'failed');assert.equal(bad.worker.state,'faulted');assert.equal(bad.job.outputRelativePath,null);
  });
});

test('clean section worker dispatches two distinct prepared drafts and rejects contradictory or incomplete evidence',()=>{
 const f=launch('draft','',true);
 assert.equal(f.job.state,'verified',f.errors.join('; '));assert.equal(f.next.state,'verified',f.errors.join('; '));
 assert.equal(f.job.attachmentVerified,false);assert.equal(f.next.attachmentVerified,false);
 assert.notEqual(f.job.outputRelativePath,f.next.outputRelativePath);
 assert.deepEqual(f.calls.filter(c=>c.kind==='draft').map(c=>c.plan),f.grant.projectPlans);
 assert.equal(f.worker.remainingJobs,0);
 for(const fault of ['attachment-claim','unexpected-hole','bad-inspection','no-file','wrong-context','context-before','source-changed']){
   const bad=launch('draft',fault);assert.equal(bad.job.state,'failed',fault+' '+bad.errors.join('; '));
   assert.equal(bad.worker.state,'faulted');assert.equal(bad.job.outputRelativePath,null);assert.equal(bad.job.attachmentVerified,undefined);
 }
});

test('joined worker dispatches two scoped recipes and rejects changed donor bytes or incomplete native evidence',()=>{
 const f=launch('joined','',true);
 assert.equal(f.job.state,'verified',f.errors.join('; '));assert.equal(f.next.state,'verified',f.errors.join('; '));
 assert.equal(f.job.attachmentVerified,true);assert.equal(f.next.attachmentVerified,true);
 assert.equal(f.job.physicalMeshVerified,false);assert.equal(f.next.physicalMeshVerified,false);
 assert.notEqual(f.job.outputRelativePath,f.next.outputRelativePath);
 assert.deepEqual(f.calls.filter(c=>c.kind==='joined').map(c=>c.recipe),f.grant.jointRecipes);
 assert.equal(f.worker.remainingJobs,0);
 for(const fault of ['donor-changed','mesh-claim','attachment-claim','unexpected-hole','bad-inspection','no-file','wrong-context','context-before','source-changed']){
   const bad=launch('joined',fault);assert.equal(bad.job.state,'failed',fault+' '+bad.errors.join('; '));
   assert.equal(bad.worker.state,'faulted');assert.equal(bad.job.outputRelativePath,null);
   assert.equal(bad.job.attachmentVerified,undefined);assert.equal(bad.job.physicalMeshVerified,undefined);
 }
});

test('hinged section worker passes exact scoped fronts to both jobs and rejects changed catalog or missing front evidence',()=>{
 const f=launch('fronted','',true);
 assert.equal(f.job.state,'verified',f.errors.join('; '));assert.equal(f.next.state,'verified',f.errors.join('; '));
 assert.equal(f.worker.remainingJobs,0);assert.notEqual(f.job.outputRelativePath,f.next.outputRelativePath);
 assert.deepEqual(f.calls.filter(c=>c.kind==='fronted').map(c=>c.frontRecipe),f.grant.frontRecipes);
 for(const j of [f.job,f.next]){assert.equal(j.frontAttachmentVerified,true);assert.equal(j.motionClearanceVerified,false);}
 for(const fault of ['catalog-changed','front-claim','motion-claim','attachment-claim','unexpected-hole','source-changed']){
  const bad=launch('fronted',fault);
  assert.equal(bad.job.state,'failed',fault+' '+bad.errors.join('; '));assert.equal(bad.worker.state,'faulted');
 }
});
