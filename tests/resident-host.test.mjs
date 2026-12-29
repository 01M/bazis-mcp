import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import crypto from 'node:crypto';
import {hostScriptVariants} from '../scripts/local-preparation.mjs';
import {PINNED_SYNTHETIC_FIXTURE} from '../scripts/measured-draft-plan.mjs';
const workerCode=fs.readFileSync(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
const hostCode=fs.readFileSync(new URL('../bridge/resident-host.js',import.meta.url),'utf8');
const p=path.win32,sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(start='anchor',editor=x=>x,options={}){
 const lab='C:\\Lab\\BazisMcpLab',dir=p.join(lab,'host-'+'a'.repeat(32)),anchor=p.join(dir,'anchor.b3d'),script=p.join(dir,'host.js');
 const files=new Map(),folders=new Set([lab,dir]),calls=[],bridges=[];
 const put=(f,b)=>files.set(f,Buffer.from(b)),json=(f,v)=>put(f,JSON.stringify(v)),get=f=>JSON.parse(files.get(f).toString());
 const {empty=false,count=0}=options;
 const data=Buffer.from(options.data??(empty?'BZ85 empty anchor':'anchor model')),file={bytes:data.length,sha256:sha(data)},revision='a'.repeat(40),fingerprint='b'.repeat(64);
 const trusted='// Проверка\nconst example=1;\n';
 put(anchor,data);put(script,trusted);
 json(p.join(dir,'host.json'),{RunDirectory:dir,ModelPath:anchor,ScriptPath:script,Revision:revision,ScriptSha256:sha(files.get(script)),EditorScriptSha256:hostScriptVariants(trusted),LaunchEmptyAuthorized:start!=='anchor',
   AnchorFile:file,...(empty?{AnchorMode:'empty-seed'}:{}),...options.manifest});
 put(script,editor(trusted));
 const config={directory:dir,anchor,file,revision,fingerprints:{movento:fingerprint,hinged:fingerprint,project:fingerprint,measured:fingerprint},allowEmptyStartup:start!=='anchor',
   ...(empty?{anchorMode:'empty-seed'}:{})};
 const planFile=p.join(dir,'measured-plan.js');
 if(empty){
   const plan=Buffer.from('(() => ({PINNED_SYNTHETIC_FIXTURE:'+JSON.stringify(PINNED_SYNTHETIC_FIXTURE)+'}))');
   config.plan={bytes:plan.length,sha256:sha(plan)};
   put(planFile,plan);
 }
 const native=start==='anchor'?{filename:anchor,model:{Count:count}}:{filename:start==='foreign'?'C:\\Customer\\order.b3d':'',model:{Count:start==='nonempty'?1:0}};let tick,continued=0,cancelled=0,links=1,now=Date.now(),afterLoad=()=>{},deferReady=false,aborted=0,measuredReceiptPatch={};
 const fake={existsSync:f=>files.has(f)||folders.has(f),lstatSync:()=>({isSymbolicLink:()=>false}),realpathSync:f=>f,
   statSync:f=>({isFile:()=>files.has(f),size:files.get(f)?.length,nlink:f===p.join(dir,'request.json')?links:1}),
   readFileSync:f=>{
     if(!files.has(f))throw Error('missing '+f);
     if(f===p.join(dir,'request.json')&&options.swapAtRequest)options.swapAtRequest(files,planFile);
     return files.get(f);
   },
   writeFileSync(f,b,o){assert.equal(o.flag,'wx');assert.ok(!files.has(f),'overwrite '+f);put(f,b);},
   unlinkSync:f=>{assert.ok(files.delete(f));}};
 fake.realpathSync.native=f=>f;
 const ctx={Date:{now:()=>now},require:n=>({fs:fake,path,crypto,vm})[n],process:{platform:'win32',env:{LOCALAPPDATA:'C:\\Lab'}},
   apiVersion:{GetRealScriptApiVersion:()=>9},currentFileData:native,console:{error(){}},
   execution:{ContinueExecution(){continued++;},CancelExecution(){cancelled++;}},
   setInterval(f){tick=f;return 1;},clearInterval(){tick=null;},
   productPlanner:{projectBaseIndex:()=>0},measuredDraftPlan:{PINNED_SYNTHETIC_FIXTURE},
   withMeasuredPlan(plan){assert.deepEqual(plan.PINNED_SYNTHETIC_FIXTURE,PINNED_SYNTHETIC_FIXTURE);return ctx.runMeasuredDraftBuild;},
   modelIOOperations:{LoadModelFromFile(f){calls.push(f);native.filename=f;native.model={Count:f===anchor?count:0};afterLoad();return files.has(f);}},
   runNativeSectionExtension(g,authorized){assert.equal(authorized,true);assert.equal(native.filename,g.base.path);
    put(p.join(g.directory,'candidate.b3d'),'BZ85 private extension');const b=files.get(p.join(g.directory,'candidate.b3d'));
    json(p.join(g.directory,'report.json'),{status:'SectionExtensionCompleted',restored:true,nativeMountVerified:true,published:false,candidateFile:{bytes:b.length,sha256:sha(b)}});},
   runMeasuredDraftBuild(g,authorized){assert.equal(authorized,true);
    assert.equal(native.filename,g.startModelPath);
    put(p.join(g.runDirectory,'draft-attempted'),'1');
    const out=Buffer.from('BZ85 measured draft '+g.recipe.projectId);
    put(p.join(g.runDirectory,'candidate.b3d'),out);
    folders.add(p.dirname(g.outputPath));
    put(g.outputPath,out);
    native.model={Count:options.draftCount??0};
    json(p.join(g.runDirectory,'receipt.json'),{schemaVersion:1,status:'MeasuredDraftReopened',projectId:g.recipe.projectId,
      outputPath:g.outputPath,file:{bytes:out.length,sha256:sha(out)},anchorRestored:true,
      ...(empty?{emptySeed:g.emptySeed,revision:g.revision,grantSha256:sha(JSON.stringify(g))}:{}),
      engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false,
      ...measuredReceiptPatch});},
   startBazisBridge(options){bridges.push(options);options.onAbortReady(()=>{aborted++;});if(!deferReady)options.onReady();}};
 vm.runInNewContext(workerCode+'\n'+hostCode,ctx);ctx.startResidentHost(config);
 function request(letter,patch={}){
   const id='movento-worker-'+letter.repeat(32),wd=p.join(lab,id),model=p.join(wd,'model.b3d'),ws=p.join(wd,'worker.js');
   folders.add(wd);put(model,data);put(ws,'do not execute me');
   const grant={directory:wd,initialModel:model,file,maxJobs:2,expiresAt:Date.now()+60000,
     provenance:{revision,implementationSha256:fingerprint},...patch};
   json(p.join(wd,'grant.json'),grant);
   json(p.join(wd,'session.json'),{Revision:revision,ImplementationSha256:fingerprint,GrantSha256:sha(files.get(p.join(wd,'grant.json'))),
     RunDirectory:wd,ModelPath:model,ScriptPath:ws,ScriptSha256:sha(files.get(ws))});
   json(p.join(dir,'request.json'),{workerId:id,hostScriptSha256:sha(files.get(script)),startBefore:now+30000});
   return {id,wd,model};
 }
 function acknowledge(r,patch={}){const req=get(p.join(dir,'request.json'));json(p.join(r.wd,'host-controller-ready.json'),{workerId:r.id,revision,startBefore:req.startBefore,acceptedAt:now,...patch});}
 function finish(r,receipt=true){
   acknowledge(r);
   const jobs=['a','b'].map(jobId=>({jobId,sha256:jobId.repeat(64)}));
   if(receipt)json(p.join(r.wd,'host-acceptance.json'),{workerId:r.id,revision,jobs});
   bridges.at(-1).onClosed({reuseDocument(){assert.equal(native.filename,r.model);},
     dispatch(m,a){return m==='productWorker'?{remainingJobs:0}:{...jobs.find(j=>j.jobId===a.jobId),state:'verified',fixtureFree:true,positionsVerified:true};}});
 }
 function extension(letter){
   const id='extension-probe-'+letter.repeat(32),wd=p.join(lab,id),base=p.join(wd,'base.b3d'),dowel=p.join(wd,'dowel.b3d');
   folders.add(wd);put(base,'BZ85 private base');put(dowel,'BZ85 dowel');
   const pin=f=>({path:f,file:{bytes:files.get(f).length,sha256:sha(files.get(f))}}),expiresAt=Date.now()+60000;
   json(p.join(wd,'extension-grant.json'),{directory:wd,base:pin(base),dowel:pin(dowel),expiresAt});
   const grantSha256=sha(files.get(p.join(wd,'extension-grant.json')));
   json(p.join(wd,'probe.json'),{Mode:'private-shared-carcass-extension',Revision:revision,GrantSha256:grantSha256,RunDirectory:wd,ModelPath:base,ReportPath:p.join(wd,'report.json'),ExpiresAt:expiresAt,Rear:true,Drawer:false});
   json(p.join(dir,'request.json'),{extensionId:id,hostScriptSha256:sha(files.get(script)),grantSha256,startBefore:now+30000});
   return {id,wd,base};
 }
 function acceptExtension(r,patch={}){
   const n=get(p.join(r.wd,'host-native-complete.json'));
   json(p.join(r.wd,'host-extension-acceptance.json'),{extensionId:r.id,revision,grantSha256:n.grantSha256,reportSha256:n.reportSha256,
    candidateSha256:n.candidateFile.sha256,privateEvidenceVerified:true,published:false,...patch});
 }
 function measured(letter,patch={}){
   const id='measured-'+letter.repeat(32),wd=p.join(lab,id),startModelPath=p.join(wd,'Start-MeasuredDraft.b3d'),
     outputPath=p.join(wd,'export',id+'.b3d'),fixtureData=patch.data??(empty?data:Buffer.from('BZ85 synthetic fixture'));
   folders.add(wd);put(startModelPath,fixtureData);
   const fixturePin={bytes:fixtureData.length,sha256:sha(fixtureData)},expiresAt=patch.expiresAt??(now+60000);
   const pin=empty?{emptySeed:fixturePin,revision}:{fixture:fixturePin};
   const grant={schemaVersion:1,mode:'measured-carcass-draft',resident:true,runDirectory:wd,startModelPath,outputPath,...pin,
     expiresAt,recipe:{projectId:id},...(patch.grant??{})};
   json(p.join(wd,'measured-grant.json'),grant);
   const grantSha256=sha(files.get(p.join(wd,'measured-grant.json')));
   json(p.join(wd,'manifest.json'),{schemaVersion:1,resident:true,revision,projectId:id,runDirectory:wd,startModelPath,
     outputPath,...pin,implementationSha256:fingerprint,grantSha256,expiresAt,
     engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false,
     ...(patch.manifest??{})});
   json(p.join(dir,'request.json'),{measuredId:id,hostScriptSha256:sha(files.get(script)),grantSha256:patch.requestGrantSha256??grantSha256,startBefore:now+30000});
   return {id,wd,startModelPath,outputPath};
 }
 function acceptMeasured(r,patch={}){
   const n=get(p.join(r.wd,'host-native-complete.json'));
   json(p.join(r.wd,'host-measured-acceptance.json'),{measuredId:r.id,revision,grantSha256:n.grantSha256,receiptSha256:n.receiptSha256,
     candidateSha256:n.candidateFile.sha256,outputSha256:n.outputFile.sha256,independentReadbackVerified:true,
     engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false,...patch});
 }
 return {dir,anchor,native,calls,bridges,files,get,put,json,request,finish,extension,acceptExtension,measured,acceptMeasured,
   patchMeasuredReceipt:o=>{measuredReceiptPatch=o;},run:()=>tick?.(),links:n=>{links=n;},
   advance:ms=>{now+=ms;},afterLoad:f=>{afterLoad=f;},acknowledge,deferReady:()=>{deferReady=true;},aborted:()=>aborted,facts:()=>({continued,cancelled})};
}
test('resident host consumes two distinct local sessions, automatically restores the anchor and never executes worker files',()=>{
 const f=fixture();assert.deepEqual(f.facts(),{continued:1,cancelled:0});
 for(const letter of ['c','d']){
   const r=f.request(letter);
   f.links(2);f.run();assert.equal(f.native.filename,f.anchor);
   f.links(1);f.run();assert.equal(f.native.filename,r.model);
   assert.equal(f.get(p.join(r.wd,'host-started.json')).workerId,r.id);
   f.run();assert.equal(f.bridges.length,letter==='c'?1:2);
   f.finish(r);
   assert.equal(f.native.filename,f.anchor);
   assert.equal(f.get(p.join(r.wd,'host-complete.json')).anchorRestored,true);
   assert.equal(f.files.has(p.join(f.dir,'request.json')),false);
 }
 assert.equal(f.calls.length,4);assert.deepEqual(f.facts(),{continued:1,cancelled:0});
 f.json(p.join(f.dir,'stop.json'),{});f.run();assert.equal(f.facts().cancelled,1);
});
test('resident host rejects wrong revision, changed data, consumed grant or changed native context before load',()=>{
 for(const fault of ['revision','grant','script','model','consumed','context']){
   const f=fixture(),r=f.request('c',fault==='revision'?{provenance:{revision:'c'.repeat(40),implementationSha256:'b'.repeat(64)}}:{});
   if(fault==='grant')f.put(p.join(r.wd,'grant.json'),'{}');
   if(fault==='script')f.put(p.join(r.wd,'worker.js'),'changed');
   if(fault==='model')f.put(r.model,'changed');
   if(fault==='consumed')f.put(p.join(r.wd,'worker-attempted'),'1');
   if(fault==='context')f.native.filename='other';
   f.run();assert.equal(f.calls.length,0,fault);assert.equal(f.bridges.length,0,fault);
   assert.equal(f.facts().cancelled,1,fault);assert.equal(f.get(p.join(f.dir,'host-stopped.json')).retryAllowed,false);
 }
});
test('resident host refuses automatic reuse when independent acceptance is missing or native outcome is uncertain',()=>{
 for(const fault of ['receipt','native']){
   const f=fixture(),r=f.request('c');f.run();
   if(fault==='receipt')f.finish(r,false);
   else f.bridges[0].onClosed({reuseDocument(){throw Error('uncertain');}});
   assert.equal(f.native.filename,r.model);
   assert.equal(f.files.has(p.join(r.wd,'host-complete.json')),false);
   assert.equal(f.files.has(p.join(f.dir,'request.json')),true);
   assert.equal(f.facts().cancelled,1);
 }
});

test('native auto-start may load the exact private anchor from an empty new document only',()=>{
 const f=fixture('empty');
 assert.equal(f.native.filename,f.anchor);assert.deepEqual(f.calls,[f.anchor]);
 assert.throws(()=>fixture('foreign'),/empty unsaved/);
 assert.throws(()=>fixture('nonempty'),/empty unsaved/);
});

const emptyHost=(options={},start='anchor')=>fixture(start,undefined,{empty:true,...options});
test('empty host rechecks plan bytes at dispatch before claiming a job and after restoring the anchor',()=>{
 const change=(files,key)=>{
   const data=files.get(key);
   const changed=Buffer.from(data.toString().replace('() =>','()=> '));
   assert.equal(data.length,changed.length);assert.notDeepEqual(data,changed);
   files.set(key,changed);
 };
 const denied=emptyHost({swapAtRequest:change}),job=denied.measured('b');denied.run();
 assert.deepEqual(denied.calls,[]);
 assert.equal(denied.files.has(p.join(job.wd,'host-claimed')),false);
 assert.match(denied.get(p.join(denied.dir,'host-stopped.json')).message,/hash mismatch/);
 const late=emptyHost(),m=late.measured('b');late.run();late.acceptMeasured(m);
 change(late.files,p.join(late.dir,'measured-plan.js'));late.run();
 assert.equal(late.files.has(p.join(m.wd,'host-complete.json')),false);
 assert.match(late.get(p.join(late.dir,'host-stopped.json')).message,/hash mismatch/);
});
test('property: any altered byte in the host plan stops dispatch before native work',()=>{
 property('empty-host-plan-byte',24,r=>{
   const f=emptyHost({swapAtRequest(files,key){
     const data=files.get(key);
     data[r.int(0,data.length-1)]^=r.int(1,255);
   }});
   const m=f.measured('a');f.run();
   assert.equal(f.files.has(p.join(m.wd,'host-claimed')),false);
   assert.deepEqual(f.calls,[]);
   assert.match(f.get(p.join(f.dir,'host-stopped.json')).message,/hash mismatch/);
 });
});
test('one measured order restores its empty anchor and stops cleanly only without a pending request',()=>{
 for(const pending of [false,true]){
   const f=emptyHost(),m=f.measured('b');
   f.run();f.acceptMeasured(m);f.run();
   assert.equal(f.get(p.join(m.wd,'host-complete.json')).anchorRestored,true);
   assert.deepEqual(f.calls,[m.startModelPath,f.anchor]);
   assert.equal(f.native.filename,f.anchor);assert.equal(f.native.model.Count,0);
   const request=p.join(f.dir,'request.json');
   assert.equal(f.files.has(request),false);
   if(pending)f.json(request,{});
   f.json(p.join(f.dir,'stop.json'),{});f.run();
   const stopped=f.get(p.join(f.dir,'host-stopped.json'));
   if(pending)assert.equal(stopped.retryAllowed,false);
   else assert.deepEqual(stopped,{status:'stopped'});
   assert.equal(f.facts().cancelled,1);
 }
});
test('empty host requires a pinned empty document at startup and before dispatch',()=>{
 for(const start of ['anchor','empty']){
   for(const count of [1,2,-1,'0',null,NaN])assert.throws(()=>emptyHost({count},start),/empty native/);
   const f=emptyHost({},start);
   assert.equal(f.get(p.join(f.dir,'host-ready.json')).sourceVerificationRequired,true);
   assert.equal(f.get(p.join(f.dir,'host-ready.json')).anchorMode,'empty-seed');
   assert.deepEqual(f.calls,start==='empty'?[f.anchor]:[]);
   f.native.model={Count:1};
   const job=f.measured('b');f.run();
   assert.equal(f.files.has(p.join(job.wd,'host-claimed')),false);
   assert.equal(f.facts().cancelled,1);
 }
 for(const data of ['junk anchor',Buffer.from([0xc2,0x5a,0x38,0x35,0])])
   assert.throws(()=>emptyHost({data}),/empty anchor format/);
 for(const manifest of [{AnchorFile:{}},{AnchorMode:undefined},{AnchorMode:'other'}])
   assert.throws(()=>emptyHost({manifest}),/anchor pin or mode/);
});

test('empty host refuses foreign seeds and legacy routes before loading',()=>{
 const wrong={bytes:12,sha256:'a'.repeat(64)};
 for(const patch of [
   {data:Buffer.from('BZ85 other anchor')},{grant:{fixture:wrong}},{manifest:{fixture:wrong}},
   {grant:{revision:'d'.repeat(40)}},{manifest:{emptySeed:wrong}},{grant:{emptySeed:wrong}},
   {grant:{emptySeed:undefined,fixture:wrong},manifest:{emptySeed:undefined,fixture:wrong}}
 ]){
   const f=emptyHost(),m=f.measured('b',patch);f.run();
   assert.equal(f.files.has(p.join(m.wd,'host-claimed')),false);
   assert.equal(f.facts().cancelled,1);assert.deepEqual(f.calls,[]);
 }
 for(const route of ['request','extension']){
   const f=emptyHost(),m=f[route]('d');f.run();
   assert.equal(f.files.has(p.join(m.wd,'host-claimed')),false);
   assert.equal(f.facts().cancelled,1);assert.deepEqual(f.calls,[]);
 }
 const f=fixture();
 f.measured('d',{grant:{emptySeed:wrong}});f.run();
 assert.equal(f.facts().cancelled,1);assert.deepEqual(f.calls,[]);
});

test('empty host proves the seed before native work and after anchor restoration',()=>{
 for(const fault of ['host-bytes','seed-count','seed-bytes','returned-count','receipt','anchor-count','anchor-bytes','late-count','late-bytes']){
   const f=emptyHost({draftCount:fault==='returned-count'?1:0}),m=f.measured('b');
   const tamper=file=>f.put(file,'BZ85 empty anch0r');
   if(fault==='receipt')f.patchMeasuredReceipt({emptySeed:undefined});
   if(fault==='host-bytes')tamper(f.anchor);
   f.afterLoad(()=>{
     const current=f.native.filename;
     const model=current===f.anchor?'anchor':'seed';
     if(fault===model+'-count')f.native.model={Count:1};
     if(fault===model+'-bytes')tamper(current);
   });
   f.run();
   if(fault.startsWith('late-')){
     f.acceptMeasured(m);
     if(fault==='late-count')f.native.model={Count:1};
     else tamper(f.anchor);
     f.run();
   }else assert.equal(f.files.has(p.join(m.wd,'host-native-complete.json')),false,fault);
   if(fault.startsWith('seed-')||fault==='host-bytes')
     assert.equal(f.files.has(p.join(m.wd,'draft-attempted')),false,fault);
   assert.equal(f.files.has(p.join(m.wd,'host-complete.json')),false,fault);
   assert.ok(f.files.has(p.join(f.dir,'request.json')),fault);
   assert.equal(f.get(p.join(f.dir,'host-stopped.json')).retryAllowed,false,fault);
   const calls=f.calls.length;f.run();assert.equal(f.calls.length,calls,fault);
 }
});

test('property: empty host accepts a single exact seed throughout a measured batch or quarantines it',()=>{
 property('resident-empty-batch',32,r=>{
   const data=Buffer.from('BZ85 '+r.int(0,999999)),f=emptyHost({data});
   const letters=r.shuffle([...('abcde012345')]).slice(0,r.int(5,8)),stop=r.int(0,letters.length);
   for(const [i,letter] of letters.entries()){
     const m=f.measured(letter);
     if(i===stop){
       const when=r.pick([f.anchor,m.startModelPath]);
       f.afterLoad(()=>{if(f.native.filename===when)f.native.model={Count:r.int(1,50)};});
       f.run();
       assert.equal(f.facts().cancelled,1);
       assert.equal(f.files.has(p.join(m.wd,'host-native-complete.json')),false);
       break;
     }
     f.run();f.acceptMeasured(m);f.run();
     assert.equal(f.get(p.join(m.wd,'host-complete.json')).anchorRestored,true);
     assert.equal(f.native.filename,f.anchor);assert.equal(f.native.model.Count,0);
     assert.deepEqual(f.files.get(f.anchor),data);assert.deepEqual(f.files.get(m.startModelPath),data);
     assert.equal(f.files.has(p.join(f.dir,'request.json')),false);
   }
 });
});

test('reformatted host waits on the private anchor and rejects requests without matching verified source digest',()=>{
 const f=fixture('anchor',s=>s.replace('=1',' = 1'));
 assert.equal(f.calls.length,0);
 const ready=f.get(p.join(f.dir,'host-ready.json'));
 assert.equal(ready.sourceVerificationRequired,true);
 const r=f.request('c');
 f.json(p.join(f.dir,'request.json'),{workerId:r.id});
 f.run();assert.equal(f.calls.length,0);assert.equal(f.facts().cancelled,1);
});
test('a change to the editor file after source verification prevents native work',()=>{
 const f=fixture('anchor'),r=f.request('c');
 f.put(p.join(f.dir,'host.js'),'changed after ready');
 f.run();assert.equal(f.calls.length,0);assert.equal(f.facts().cancelled,1);
 assert.equal(f.files.has(p.join(r.wd,'host-claimed')),false);
});
test('formatted source cannot auto-load an anchor before verification',()=>{
 assert.throws(()=>fixture('empty',s=>s.replace('=1',' = 1')),/empty unsaved/);
});

test('property: resident sessions restore the anchor exactly once or stop at the first uncertain receipt',()=>{
  property('resident-sequence',48,r=>{
    const f=fixture(),letters=r.shuffle('cdef0123456789'.split('')).slice(0,r.int(1,6)),
      stop=r.int(0,letters.length);
    let completed=0;
    for(const [i,letter] of letters.entries()){
      const request=f.request(letter);
      f.links(2);
      for(let j=0,n=r.int(1,4);j<n;j++){f.run();assert.equal(f.native.filename,f.anchor);}
      f.links(1);f.run();assert.equal(f.native.filename,request.model);
      assert.equal(f.bridges.length,i+1);
      const accepted=i!==stop;
      f.finish(request,accepted);
      if(!accepted){
        assert.equal(f.native.filename,request.model);
        assert.equal(f.files.has(p.join(request.wd,'host-complete.json')),false);
        assert.equal(f.files.has(p.join(f.dir,'request.json')),true);
        assert.equal(f.facts().cancelled,1);
        const loads=f.calls.length;f.run();assert.equal(f.calls.length,loads);
        break;
      }
      completed++;
      assert.equal(f.native.filename,f.anchor);
      assert.equal(f.get(p.join(request.wd,'host-complete.json')).anchorRestored,true);
      assert.equal(f.files.has(p.join(f.dir,'request.json')),false);
    }
    assert.equal(completed,stop);
    assert.equal(f.calls.length,2*completed+(stop<letters.length?1:0));
  });
});

test('resident extension requires independent receipt before reusing restored anchor and never starts a second bridge',()=>{
 const f=fixture(),e=f.extension('c');f.run();
 assert.deepEqual(f.calls,[e.base,f.anchor]);assert.equal(f.bridges.length,0);
 assert.equal(f.native.filename,f.anchor);assert.ok(f.files.has(p.join(f.dir,'request.json')));
 f.run();assert.equal(f.files.has(p.join(e.wd,'host-complete.json')),false);
 f.acceptExtension(e);f.run();assert.equal(f.files.has(p.join(f.dir,'request.json')),false);
 assert.equal(f.get(p.join(e.wd,'host-complete.json')).anchorRestored,true);
 const next=f.request('d');f.run();f.finish(next);assert.equal(f.native.filename,f.anchor);
});
test('resident extension fails closed on changed grant, candidate, report or independent approval',()=>{
 for(const fault of ['grant','candidate','report','receipt','rejected']){
  const f=fixture(),e=f.extension('c');
  if(fault==='grant')f.put(p.join(e.wd,'extension-grant.json'),'{}');
  f.run();
  if(fault!=='grant'){
   f.acceptExtension(e,fault==='receipt'?{privateEvidenceVerified:false}:{});
   if(fault==='candidate')f.put(p.join(e.wd,'candidate.b3d'),'changed');
   if(fault==='report')f.put(p.join(e.wd,'report.json'),'changed');
   if(fault==='rejected')f.json(p.join(e.wd,'host-extension-rejected.json'),{retryAllowed:false});
   f.run();
  }else assert.equal(f.calls.length,0);
  assert.equal(f.facts().cancelled,1,fault);assert.equal(f.files.has(p.join(e.wd,'host-complete.json')),false,fault);
  assert.ok(f.files.has(p.join(f.dir,'request.json')),fault);
 }
});

test('resident admission deadline and cancellation fence prevent delayed worker and extension dispatch',()=>{
 for(const route of ['request','extension'])for(const fault of ['expired','cancelled','revoked','after-load']){
  const f=fixture(),r=f[route]('c');
  if(fault==='expired')f.advance(30000);
  if(fault==='cancelled')f.put(p.join(r.wd,'host-claimed'),'cancelled');
  if(fault==='revoked')f.json(p.join(f.dir,'batch-stopped.json'),{retryAllowed:false});
  if(fault==='after-load')f.afterLoad(()=>f.advance(30000));
  f.run();
  assert.equal(f.calls.length,fault==='after-load'?1:0,fault);
  assert.equal(f.bridges.length,0,fault);
  assert.equal(f.files.has(p.join(r.wd,'candidate.b3d')),false,fault);
  assert.equal(f.files.has(p.join(r.wd,'host-started.json')),false,fault);
  assert.equal(f.facts().cancelled,1,fault);
  assert.ok(f.files.has(p.join(f.dir,'request.json')),fault);
 }
});
test('property: resident request expires even with a still valid grant and staged link',()=>{
 property('resident-start-deadline',48,r=>{
  const f=fixture(),route=r.pick(['request','extension']),e=f[route]('c');
  f.links(2);f.run();f.advance(r.int(30000,45000));f.links(1);f.run();
  assert.equal(f.calls.length,0);assert.equal(f.bridges.length,0);
  assert.equal(f.facts().cancelled,1);
  assert.equal(f.files.has(p.join(e.wd,'candidate.b3d')),false);
 });
});

test('active resident bridge without controller acknowledgement closes on late ready or timeout and never reuses anchor',()=>{
 for(const fault of ['late-ready','unacknowledged','revoked','after-ack']){
  const f=fixture(),r=f.request('c');
  if(fault==='late-ready')f.deferReady();
  f.run();const bridge=f.bridges[0];
  assert.equal(bridge.canDispatch(),false);
  if(fault==='after-ack'){f.acknowledge(r);assert.equal(bridge.canDispatch(),true);f.advance(31000);f.run();assert.equal(f.aborted(),0);}
  if(fault==='revoked'||fault==='after-ack')f.json(p.join(f.dir,'batch-stopped.json'),{retryAllowed:false});
  else f.advance(30000);
  if(fault==='late-ready')bridge.onReady();else f.run();
  assert.equal(f.aborted(),1,fault);assert.equal(f.facts().cancelled,1,fault);
  assert.equal(bridge.canDispatch(),false);
  assert.equal(f.files.has(p.join(r.wd,'host-complete.json')),false);
  assert.equal(f.native.filename,r.model);
  assert.ok(f.files.has(p.join(f.dir,'request.json')));
 }
});

test('host rejects first acknowledgement observed after deadline even with an earlier controller timestamp',()=>{
 for(const route of ['tick','rpc']){
  const f=fixture(),r=f.request('c'),req=f.get(p.join(f.dir,'request.json'));f.run();
  const b=f.bridges[0];assert.equal(b.canDispatch(),false);
  f.advance(30001);f.acknowledge(r,{acceptedAt:req.startBefore-1});
  if(route==='rpc')assert.throws(()=>b.canDispatch(),/acknowledgement arrived after/);
  f.run();assert.equal(f.aborted(),1);assert.equal(f.facts().cancelled,1);
  assert.equal(b.canDispatch(),false);assert.equal(f.files.has(p.join(r.wd,'host-complete.json')),false);
  assert.ok(f.files.has(p.join(f.dir,'request.json')));
 }
 // Once observed on time, the same receipt remains usable after the deadline.
 const f=fixture(),r=f.request('c');f.run();f.advance(29999);f.acknowledge(r);
 assert.equal(f.bridges[0].canDispatch(),true);f.advance(30000);f.run();
 assert.equal(f.aborted(),0);assert.equal(f.bridges[0].canDispatch(),true);
});
test('controller revocation during native anchor restoration prevents completion receipts on both routes',()=>{
 for(const route of ['request','extension']){
  const f=fixture(),r=f[route]('c');
  const revoke=()=>{if(f.native.filename===f.anchor)f.json(p.join(f.dir,'batch-stopped.json'),{retryAllowed:false});};
  if(route==='request'){f.run();f.afterLoad(revoke);f.finish(r);}
  else{f.afterLoad(revoke);f.run();}
  assert.equal(f.native.filename,f.anchor);
  assert.equal(f.facts().cancelled,1,route);assert.ok(f.files.has(p.join(f.dir,'request.json')));
  assert.equal(f.files.has(p.join(r.wd,'host-complete.json')),false,route);
  if(route==='extension')assert.equal(f.files.has(p.join(r.wd,'host-native-complete.json')),false);
 }
});

test('resident measured draft requires independent readback acceptance before reusing restored anchor and mixes cleanly with workers',()=>{
 const f=fixture();
 for(const letter of ['c','d']){
  const m=f.measured(letter);
  f.links(2);f.run();assert.equal(f.native.filename,f.anchor);
  f.links(1);f.run();
  assert.equal(f.bridges.length,0);assert.equal(f.native.filename,f.anchor);
  assert.ok(f.files.has(p.join(f.dir,'request.json')));
  assert.equal(f.get(p.join(m.wd,'host-native-complete.json')).measuredId,m.id);
  f.run();assert.equal(f.files.has(p.join(m.wd,'host-complete.json')),false);
  f.acceptMeasured(m);f.run();
  assert.equal(f.files.has(p.join(f.dir,'request.json')),false);
  assert.equal(f.get(p.join(m.wd,'host-complete.json')).anchorRestored,true);
 }
 const w=f.request('e');f.run();f.finish(w);assert.equal(f.native.filename,f.anchor);
 assert.equal(f.calls.length,6);assert.deepEqual(f.facts(),{continued:1,cancelled:0});
});

test('resident host rejects standalone grants and terminal evidence before opening a measured package',()=>{
 for(const fault of ['standalone','resident-result.json','host-failure.json','host-measured-acceptance.pending','worker-attempted','batch-stopped.json']){
   const f=fixture(),m=f.measured('c',fault==='standalone'?{grant:{resident:undefined}}:{});
   if(fault!=='standalone')f.json(p.join(m.wd,fault),{status:'failed'});
   f.run();
   assert.equal(f.calls.length,0);
   assert.equal(f.facts().cancelled,1);
   assert.equal(f.files.has(p.join(m.wd,'host-claimed')),false);
 }
});

test('resident measured draft fails closed on wrong fingerprint, changed grant, non-false approval, tampered output, missing readback flag or rejection',()=>{
 for(const fault of ['fingerprint','grant','manifest-approval','expired-ttl','receipt-approval','candidate','output','receipt','readback-flag','acceptance-approval','rejected']){
  const f=fixture();
  const patch=fault==='fingerprint'?{manifest:{implementationSha256:'e'.repeat(64)}}
   :fault==='manifest-approval'?{manifest:{engineeringApproved:true}}
   :fault==='expired-ttl'?{expiresAt:Date.now()+3600001}
   :{};
  if(fault==='receipt-approval')f.patchMeasuredReceipt({productionApproved:true});
  const m=f.measured('c',patch);
  if(fault==='grant'){
   const raw=f.files.get(p.join(m.wd,'measured-grant.json')).toString('utf8');
   f.put(p.join(m.wd,'measured-grant.json'),raw+' ');
  }
  f.run();
  if(['fingerprint','grant','manifest-approval','expired-ttl'].includes(fault)){
   assert.equal(f.calls.length,0,fault);
  }else if(fault!=='receipt-approval'){
   f.acceptMeasured(m,fault==='readback-flag'?{independentReadbackVerified:false}
    :fault==='acceptance-approval'?{attachmentVerified:true}:{});
   if(fault==='candidate')f.put(p.join(m.wd,'candidate.b3d'),'BZ85 tampered');
   if(fault==='output')f.put(m.outputPath,'BZ85 tampered');
   if(fault==='receipt')f.put(p.join(m.wd,'receipt.json'),'{}');
   if(fault==='rejected')f.json(p.join(m.wd,'host-measured-rejected.json'),{retryAllowed:false});
   f.run();
  }
  assert.equal(f.facts().cancelled,1,fault);
  assert.equal(f.files.has(p.join(m.wd,'host-complete.json')),false,fault);
  assert.ok(f.files.has(p.join(f.dir,'request.json')),fault);
 }
});

test('resident measured draft respects admission deadline, cancellation fence and post-restore revocation',()=>{
 for(const fault of ['expired','cancelled','revoked','after-load']){
  const f=fixture(),m=f.measured('c');
  if(fault==='expired')f.advance(30000);
  if(fault==='cancelled')f.put(p.join(m.wd,'host-claimed'),'cancelled');
  if(fault==='revoked')f.json(p.join(f.dir,'batch-stopped.json'),{retryAllowed:false});
  if(fault==='after-load')f.afterLoad(()=>f.advance(30000));
  f.run();
  assert.equal(f.calls.length,fault==='after-load'?1:0,fault);
  assert.equal(f.files.has(p.join(m.wd,'candidate.b3d')),false,fault);
  assert.equal(f.facts().cancelled,1,fault);
  assert.ok(f.files.has(p.join(f.dir,'request.json')),fault);
 }
 // Controller revocation during anchor restoration after measured build must block host-native-complete.json
 const f=fixture(),m=f.measured('d');
 f.afterLoad(()=>{if(f.native.filename===f.anchor)f.json(p.join(f.dir,'batch-stopped.json'),{retryAllowed:false});});
 f.run();
 assert.equal(f.native.filename,f.anchor);
 assert.equal(f.facts().cancelled,1);
 assert.equal(f.files.has(p.join(m.wd,'host-native-complete.json')),false);
 assert.equal(f.files.has(p.join(m.wd,'host-complete.json')),false);
 assert.ok(f.files.has(p.join(f.dir,'request.json')));
});

test('property: resident measured drafts and workers restore anchor cleanly or stop at first unverified receipt',()=>{
 property('resident-measured-sequence',48,r=>{
  const f=fixture(),letters=r.shuffle('cdef0123456789'.split('')).slice(0,r.int(1,5)),stop=r.int(0,letters.length);
  let completed=0;
  for(const [i,letter] of letters.entries()){
   const isMeasured=r.pick([true,false]);
   if(isMeasured){
    const m=f.measured(letter);
    f.run();assert.equal(f.native.filename,f.anchor);
    if(i===stop){
     f.acceptMeasured(m,r.pick([{independentReadbackVerified:false},{engineeringApproved:true}]));
     f.run();
     assert.equal(f.facts().cancelled,1);
     assert.equal(f.files.has(p.join(m.wd,'host-complete.json')),false);
     break;
    }
    f.acceptMeasured(m);f.run();
    assert.equal(f.get(p.join(m.wd,'host-complete.json')).anchorRestored,true);
    assert.equal(f.files.has(p.join(f.dir,'request.json')),false);
    completed++;
   }else{
    const req=f.request(letter);
    f.run();
    const ok=i!==stop;
    f.finish(req,ok);
    if(!ok){
     assert.equal(f.facts().cancelled,1);
     assert.equal(f.files.has(p.join(req.wd,'host-complete.json')),false);
     break;
    }
    completed++;
   }
  }
  assert.equal(completed,stop);
 });
});
