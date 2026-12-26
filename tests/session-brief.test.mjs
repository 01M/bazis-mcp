import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {localSessionBrief,summarizeProbeReport} from '../scripts/SessionBrief.mjs';
import {property} from '../fixtures/property.mjs';

test('session brief exposes revocation and measured evidence without inferring completion',t=>{
 const lab=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'brief-measured-')));
 t.after(()=>fs.rmSync(lab,{recursive:true,force:true}));
 const h=path.join(lab,'host-'+'a'.repeat(32)),d=path.join(lab,'measured-'+'b'.repeat(32));
 for(const dir of [h,d])fs.mkdirSync(dir);
 fs.writeFileSync(path.join(h,'host.json'),'{}');
 fs.writeFileSync(path.join(h,'batch-stopped.json'),'{}');
 fs.writeFileSync(path.join(d,'manifest.json'),'{"resident":true,"revision":"abc"}');
 fs.writeFileSync(path.join(d,'receipt.json'),'not parsed by the summary');
 fs.writeFileSync(path.join(d,'host-measured-rejected.json'),'{}');
 const before=localSessionBrief(lab);
 assert.equal(before.hosts[0].batchStopped,true);
 assert.equal(before.measured[0].receiptPresent,true);
 assert.equal(before.measured[0].hostAnchorRestored,null);
 assert.equal(before.measured[0].rejected,true);
 const keys={claimed:'host-claimed',hostFailure:'host-failure.json',attempted:'draft-attempted',rejected:'host-measured-rejected.json'};
 property('brief-independent-markers',16,r=>{
   const state={};
   for(const [key,file] of Object.entries(keys)){
     state[key]=r.pick([true,false]);
     if(state[key])fs.writeFileSync(path.join(d,file),'1');
     else fs.rmSync(path.join(d,file),{force:true});
   }
   const b=localSessionBrief(lab).measured[0];
   for(const [k,v] of Object.entries(state))assert.equal(b[k],v);
   assert.equal(b.status,null);assert.equal(b.liveness,'unknown');
 });
});

test('resume report distinguishes pending, completed and failed evidence without writes or liveness claims',()=>{
 const lab=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'bazis-brief-')));
 try{
   const make=(prefix,letter,manifest,data)=>{const d=path.join(lab,prefix+letter.repeat(32));fs.mkdirSync(d);fs.writeFileSync(path.join(d,manifest),JSON.stringify(data));return d;};
   const host=make('host-','a','host.json',{Revision:'abc'});
   fs.writeFileSync(path.join(host,'host-ready.json'),'{}');
   fs.writeFileSync(path.join(host,'host-stopped.json'),'{"message":"fault"}');
   const pending=make('mesh-probe-','b','probe.json',{Mode:'full',Revision:'def'});
   const completed=make('mesh-probe-','c','probe.json',{});
   fs.writeFileSync(path.join(completed,'attempted'),'1');
   fs.writeFileSync(path.join(completed,'report.json'),JSON.stringify({status:'ProbeCompleted',restored:true,results:[{mode:'root-baseline',status:'geometry-differs',placed:[null,{field:'row.mesh.triangles',row:'2/1/1',expected:44,actual:24}]}]}));
   const worker=make('movento-worker-','d','session.json',{Revision:'abc'});
   fs.mkdirSync(path.join(worker,'jobs'));
   fs.writeFileSync(path.join(worker,'resident-result.json'),'{"status":"ResidentSessionFailedOrUncertain","stage":"acceptance"}');
   const extension=make('extension-probe-','e','probe.json',{Revision:'abc',Rear:true,Drawer:false,PlannedPanels:9,PlannedHoles:80});
   fs.writeFileSync(path.join(extension,'attempted'),'1');fs.writeFileSync(path.join(extension,'report.json'),JSON.stringify({status:'SectionExtensionCompleted',restored:true,panels:9,calculatedHoles:80}));
   const snapshot=()=>fs.readdirSync(lab,{recursive:true}).sort();
   const before=snapshot(),r=localSessionBrief(lab);
   assert.deepEqual(snapshot(),before);
   assert.equal(r.hosts[0].liveness,'unknown');assert.equal(r.hosts[0].stoppedMarker,true);
   assert.equal(r.workers[0].status,'ResidentSessionFailedOrUncertain');
   assert.equal(r.extensions[0].nativeStatus,'SectionExtensionCompleted');assert.equal(r.extensions[0].receiptStatus,null);
   assert.equal(r.extensions[0].published,false);assert.equal(r.extensions[0].liveness,'unknown');assert.equal(r.extensions[0].calculatedHoles,80);
   assert.equal(r.probes.find(p=>p.id===path.basename(pending)).reportPresent,false);
   const p=r.probes.find(p=>p.id===path.basename(completed));
   assert.equal(p.revision,null);assert.equal(p.report.restored,true);assert.equal(p.report.results[0].placed[1].actual,24);
   assert.equal(localSessionBrief(path.join(lab,'missing')).labPresent,false);
 }finally{fs.rmSync(lab,{recursive:true,force:true});}
});
test('shaft summary preserves actual precision and boolean outcomes, not rounded display',()=>{
 const r=summarizeProbeReport({status:'ProbeCompleted',restored:true,results:[{requested:0.00903754619260629,beforeImport:{mesh:{triangles:76}},afterImport:{mesh:{triangles:44}},exactOriginalMesh:true,restoreExactOriginalMesh:false}]});
 assert.equal(r.results[0].requested,0.00903754619260629);assert.equal(r.results[0].exactImport,true);assert.equal(r.results[0].exactRestore,false);
});
