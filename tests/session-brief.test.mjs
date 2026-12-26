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

test('interrupted evidence cannot hide attempted drafts or host revocation',t=>{
 const lab=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'brief-interrupted-')));
 t.after(()=>fs.rmSync(lab,{recursive:true,force:true}));
 const h=path.join(lab,'host-'+'a'.repeat(32)),d=path.join(lab,'measured-'+'b'.repeat(32));
 const put=(dir,name,data)=>fs.writeFileSync(path.join(dir,name),data);
 fs.mkdirSync(h);fs.mkdirSync(d);
 for(const name of ['batch-stopped.json','host-attempted','stop.json'])put(h,name,'1');
 for(const name of ['draft-attempted','host-claimed','host-measured-rejected.json','receipt.json'])put(d,name,'1');
 const verify=(badHost,badDraft,bytes)=>{
   for(const name of ['host.json','host-ready.json','host-stopped.json'])put(h,name,name===badHost?bytes:'{}');
   for(const [name,value] of Object.entries({'manifest.json':{resident:true},'failure.json':{status:'MeasuredDraftFailed'},
     'resident-result.json':{status:'ResidentSessionFailedOrUncertain'},'host-complete.json':{anchorRestored:false}}))
     put(d,name,name===badDraft?bytes:JSON.stringify(value));
   const brief=localSessionBrief(lab),host=brief.hosts[0],draft=brief.measured[0];
   assert.equal(host.batchStopped,true);assert.equal(host.stopRequested,true);assert.equal(host.attempted,true);
   assert.equal(host.stoppedMarker,true);
   assert.equal(draft.attempted,true);assert.equal(draft.claimed,true);
   assert.equal(draft.rejected,true);assert.equal(draft.receiptPresent,true);assert.equal(draft.failurePresent,true);
   assert.equal(!!draft.failure,badDraft!=='failure.json');
   assert.equal(draft.resident,badDraft==='manifest.json'?null:true);
   assert.equal(draft.status,badDraft==='resident-result.json'?null:'ResidentSessionFailedOrUncertain');
   assert.equal(draft.hostAnchorRestored,badDraft==='host-complete.json'?null:false);
   assert.deepEqual(host.unreadable,[badHost]);assert.deepEqual(draft.unreadable,[badDraft]);
   assert.equal(host.liveness,'unknown');assert.equal(draft.liveness,'unknown');
   assert.doesNotMatch(JSON.stringify(brief),/PRIVATE|brief-interrupted/);
 };
 verify('host.json','resident-result.json','PRIVATE_INPUT');
 verify('host-stopped.json','manifest.json','{');
 verify('host-ready.json','host-complete.json','null');
 // Otherwise valid JSON with an invalid UTF-8 byte in a key.
 verify('host-ready.json','failure.json',Buffer.from([123,34,255,34,58,49,125]));
 property('brief-interrupted-record',18,({pick})=>verify(
   pick(['host.json','host-stopped.json','host-ready.json']),
   pick(['manifest.json','host-complete.json','resident-result.json','failure.json']),
   pick(['','[','PRIVATE_INPUT','null','false','[]','"PRIVATE_INPUT"'])));
});

test('measured failure reports only known diagnostics and never implies host recovery',t=>{
 const lab=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'brief-failure-')));
 t.after(()=>fs.rmSync(lab,{recursive:true,force:true}));
 const d=path.join(lab,'measured-'+'c'.repeat(32));
 fs.mkdirSync(d);
 fs.writeFileSync(path.join(d,'manifest.json'),'{}');
 const verify=(stage,recovery,publication,expected)=>{
   const bytes=JSON.stringify({status:'MeasuredDraftFailed',stage,recovery:{status:recovery,message:'PRIVATE'},
     publication,message:'PRIVATE',snapshotMismatch:{before:'PRIVATE'}});
   const filename=path.join(d,'failure.json');
   fs.writeFileSync(filename,bytes);
   const draft=localSessionBrief(lab).measured[0];
   assert.equal(draft.failurePresent,true);
   assert.deepEqual(draft.failure,expected);
   assert.equal(draft.hostAnchorRestored,null);assert.equal(draft.status,null);
   assert.doesNotMatch(JSON.stringify(draft),/PRIVATE/);
   assert.equal(fs.readFileSync(filename,'utf8'),bytes);
 };
 verify('construct-assemblies','reopened-anchor-verified','not-published',
   {stage:'construct-assemblies',recovery:'reopened-anchor-verified',publication:'not-published'});
 verify('PRIVATE','PRIVATE','unverified-output-retained: PRIVATE',
   {stage:null,recovery:null,publication:'unverified-output-retained'});
 property('brief-failure-privacy',16,({pick})=>{
   const stage=pick(['numbering-check','commit','reload-candidate','reload-published',null]),
     recovery=pick(['not-verified','not-attempted','reopened-anchor-verified',null]),
     publication=pick(['not-published','unverified-output-removed',null]);
   verify(stage??'PRIVATE',recovery??'PRIVATE',publication??'PRIVATE',{stage,recovery,publication});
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
