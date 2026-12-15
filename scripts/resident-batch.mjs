// Explicit sequential reuse of the accepted resident lifecycle.
// All workers are prepared and validated before the first native request.
const check=(v,m)=>{if(!v)throw Error(m);};
export function validateBatchIds(ids){
 check(Array.isArray(ids)&&ids.length>=2&&ids.length<=8&&
  ids.every(x=>typeof x==='string'&&/^(?:movento-worker|extension-probe)-[a-f0-9]{32}$/.test(x))&&new Set(ids).size===ids.length,
  'Choose 2–8 distinct explicit prepared workers or private extensions.');
 return ids.slice();
}
export async function executeResidentBatch(ids,ops){
 const list=validateBatchIds(ids);
 for(const id of list)await ops.preflight(id);
 const completed=[];
 for(const id of list){
  await ops.preflight(id);
  const receipt=await ops.run(id);
  const extension=id.startsWith('extension-probe-');
  check((extension?receipt?.status==='ResidentPrivateExtensionVerified'&&receipt.extensionId===id&&receipt.privateEvidenceVerified===true&&receipt.published===false:
   receipt?.status==='ResidentSessionVerified'&&receipt.workerId===id)&&receipt.anchorRestored===true,
   'Resident outcome uncertain; stop batch, do not resubmit.');
  completed.push(id);
 }
 const workers=completed.filter(id=>id.startsWith('movento-worker-')),extensions=completed.filter(id=>id.startsWith('extension-probe-'));
 return {status:'ResidentBatchVerified',verifiedWorkers:workers.length,verifiedJobs:2*workers.length,anchorRestored:true,workers,...(extensions.length?{verifiedPrivateExtensions:extensions.length,extensions}:{})};
}
