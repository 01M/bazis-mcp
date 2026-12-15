// Explicit sequential reuse of the accepted resident lifecycle.
// All workers are prepared and validated before the first native request.
const check=(v,m)=>{if(!v)throw Error(m);};
export function validateBatchIds(ids){
 check(Array.isArray(ids)&&ids.length>=2&&ids.length<=8&&
  ids.every(x=>typeof x==='string'&&/^movento-worker-[a-f0-9]{32}$/.test(x))&&new Set(ids).size===ids.length,
  'Choose 2–8 distinct explicit prepared workers.');
 return ids.slice();
}
export async function executeResidentBatch(ids,ops){
 const list=validateBatchIds(ids);
 for(const id of list)await ops.preflight(id);
 const completed=[];
 for(const id of list){
  await ops.preflight(id);
  const receipt=await ops.run(id);
  check(receipt?.status==='ResidentSessionVerified'&&receipt.workerId===id&&receipt.anchorRestored===true,
   'Resident outcome uncertain; stop batch, do not resubmit.');
  completed.push(id);
 }
 return {status:'ResidentBatchVerified',verifiedWorkers:completed.length,verifiedJobs:2*completed.length,anchorRestored:true,workers:completed};
}
