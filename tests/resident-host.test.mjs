import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import crypto from 'node:crypto';
import {hostScriptVariants} from '../scripts/local-preparation.mjs';
const workerCode=fs.readFileSync(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
const hostCode=fs.readFileSync(new URL('../bridge/resident-host.js',import.meta.url),'utf8');
const p=path.win32,sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(start='anchor',editor=x=>x){
 const lab='C:\\Lab\\BazisMcpLab',dir=p.join(lab,'host-'+'a'.repeat(32)),anchor=p.join(dir,'anchor.b3d'),script=p.join(dir,'host.js');
 const files=new Map(),folders=new Set([lab,dir]),calls=[],bridges=[];
 const put=(f,b)=>files.set(f,Buffer.from(b)),json=(f,v)=>put(f,JSON.stringify(v)),get=f=>JSON.parse(files.get(f).toString());
 const data=Buffer.from('anchor model'),file={bytes:data.length,sha256:sha(data)},revision='a'.repeat(40),fingerprint='b'.repeat(64);
 const trusted='// Проверка\nconst example=1;\n';
 put(anchor,data);put(script,trusted);
 json(p.join(dir,'host.json'),{RunDirectory:dir,ModelPath:anchor,ScriptPath:script,Revision:revision,ScriptSha256:sha(files.get(script)),EditorScriptSha256:hostScriptVariants(trusted),LaunchEmptyAuthorized:start!=='anchor'});
 put(script,editor(trusted));
 const config={directory:dir,anchor,file,revision,fingerprints:{movento:fingerprint,hinged:fingerprint,project:fingerprint},allowEmptyStartup:start!=='anchor'};
 const native=start==='anchor'?{filename:anchor}:{filename:start==='foreign'?'C:\\Customer\\order.b3d':'',model:{Count:start==='nonempty'?1:0}};let tick,continued=0,cancelled=0,links=1,now=Date.now(),afterLoad=()=>{},deferReady=false,aborted=0;
 const fake={existsSync:f=>files.has(f)||folders.has(f),lstatSync:()=>({isSymbolicLink:()=>false}),realpathSync:f=>f,
   statSync:f=>({isFile:()=>files.has(f),size:files.get(f)?.length,nlink:f===p.join(dir,'request.json')?links:1}),
   readFileSync:f=>{if(!files.has(f))throw Error('missing '+f);return files.get(f);},
   writeFileSync(f,b,o){assert.equal(o.flag,'wx');assert.ok(!files.has(f),'overwrite '+f);put(f,b);},
   unlinkSync:f=>{assert.ok(files.delete(f));}};
 const ctx={Date:{now:()=>now},require:n=>n==='fs'?fake:n==='path'?path:n==='crypto'?crypto:null,process:{platform:'win32',env:{LOCALAPPDATA:'C:\\Lab'}},
   apiVersion:{GetRealScriptApiVersion:()=>9},currentFileData:native,console:{error(){}},
   execution:{ContinueExecution(){continued++;},CancelExecution(){cancelled++;}},
   setInterval(f){tick=f;return 1;},clearInterval(){tick=null;},
   productPlanner:{projectBaseIndex:()=>0},
   modelIOOperations:{LoadModelFromFile(f){calls.push(f);native.filename=f;afterLoad();return files.has(f);}},
   runNativeSectionExtension(g,authorized){assert.equal(authorized,true);assert.equal(native.filename,g.base.path);
    put(p.join(g.directory,'candidate.b3d'),'BZ85 private extension');const b=files.get(p.join(g.directory,'candidate.b3d'));
    json(p.join(g.directory,'report.json'),{status:'SectionExtensionCompleted',restored:true,nativeMountVerified:true,published:false,candidateFile:{bytes:b.length,sha256:sha(b)}});},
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
 return {dir,anchor,native,calls,bridges,files,get,put,json,request,finish,extension,acceptExtension,run:()=>tick?.(),links:n=>{links=n;},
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
