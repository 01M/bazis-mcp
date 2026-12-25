import test from 'node:test';
import assert from 'node:assert/strict';
import {propertyAsync} from '../fixtures/property.mjs';
import {validateBatchIds,executeResidentBatch} from '../scripts/resident-batch.mjs';
const id=n=>'movento-worker-'+String(n).padStart(32,'0');
const receipt=id=>({status:'ResidentSessionVerified',workerId:id,anchorRestored:true});
test('resident batch preflights every explicit worker before the first request and serially restores anchor',async()=>{
 const ids=[id(1),id(2),id(3)],events=[];
 const r=await executeResidentBatch(ids,{preflight:async i=>{events.push('pre:'+i);},run:async i=>{events.push('run:'+i);return receipt(i);}});
 assert.deepEqual(events,[...ids.map(i=>'pre:'+i),...ids.flatMap(i=>['pre:'+i,'run:'+i])]);
 assert.equal(r.verifiedJobs,6);assert.equal(r.anchorRestored,true);
 assert.deepEqual(r.workers,ids);
});
test('resident batch rejects a stale later grant before any request and never continues after uncertain native completion',async()=>{
 const ids=[id(1),id(2),id(3)],calls=[];
 await assert.rejects(executeResidentBatch(ids,{preflight:i=>{if(i===ids[2])throw Error('expired');},run:i=>{calls.push(i);return receipt(i);}}),/expired/);
 assert.equal(calls.length,0);
 for(const fault of ['anchor','identity','status','exception']){
  calls.length=0;
  await assert.rejects(executeResidentBatch(ids,{preflight:()=>{},run:i=>{
   calls.push(i);if(i===ids[0])return receipt(i);
   if(fault==='exception')throw Error('timeout');
   return {...receipt(i),...(fault==='anchor'?{anchorRestored:false}:fault==='identity'?{workerId:ids[0]}:{status:'uncertain'})};
  }}));
  assert.deepEqual(calls,ids.slice(0,2));
 }
 for(const bad of [[],[ids[0]],[ids[0],ids[0]],[ids[0],'../x'],Array.from({length:9},(_,i)=>id(i))])
  assert.throws(()=>validateBatchIds(bad));
});
test('property: batch stops on the first invalid receipt and never resubmits a worker',async()=>{
 await propertyAsync('resident-batch-prefix',48,async r=>{
  const n=r.int(2,8),ids=Array.from({length:n},(_,i)=>id(i)),at=r.int(0,n-1),called=[];
  await assert.rejects(executeResidentBatch(ids,{preflight:()=>{},run:i=>{
   called.push(i);return {...receipt(i),anchorRestored:i!==ids[at]};
  }}));
  assert.deepEqual(called,ids.slice(0,at+1));assert.equal(new Set(called).size,called.length);
 });
});

test('mixed resident batch counts private extensions separately and rejects claimed publication',async()=>{
 const extension='extension-probe-'+'a'.repeat(32),ids=[id(1),extension,id(2)],calls=[];
 const good={status:'ResidentPrivateExtensionVerified',extensionId:extension,anchorRestored:true,privateEvidenceVerified:true,published:false};
 const result=await executeResidentBatch(ids,{preflight:()=>{},run:i=>i===extension?good:receipt(i)});
 assert.equal(result.verifiedWorkers,2);assert.equal(result.verifiedJobs,4);assert.equal(result.verifiedPrivateExtensions,1);
 assert.deepEqual(result.extensions,[extension]);
 await assert.rejects(executeResidentBatch(ids,{preflight:()=>{},run:i=>{calls.push(i);return i===extension?{...good,published:true}:receipt(i);}}));
 assert.deepEqual(calls,ids.slice(0,2));
});

test('mixed resident batch counts measured drafts separately and rejects unverified readback or non-false approvals',async()=>{
 const m1='measured-'+'b'.repeat(32),m2='measured-'+'c'.repeat(32),ids=[id(1),m1,m2];
 const good=mid=>({status:'ResidentMeasuredDraftVerified',measuredId:mid,anchorRestored:true,independentReadbackVerified:true,
  engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false});
 const result=await executeResidentBatch(ids,{preflight:()=>{},run:i=>i.startsWith('measured-')?good(i):receipt(i)});
 assert.equal(result.verifiedWorkers,1);assert.equal(result.verifiedJobs,2);
 assert.equal(result.verifiedMeasuredDrafts,2);assert.deepEqual(result.measuredDrafts,[m1,m2]);
 for(const badPatch of [
  {independentReadbackVerified:false},
  {engineeringApproved:true},
  {productionApproved:true},
  {manufacturingBlankSizesVerified:true},
  {attachmentVerified:true}
 ]){
  const calls=[];
  await assert.rejects(executeResidentBatch(ids,{preflight:()=>{},run:i=>{
   calls.push(i);
   return i===m1?{...good(m1),...badPatch}:i===m2?good(m2):receipt(i);
  }}));
  assert.deepEqual(calls,[id(1),m1]);
 }
});
