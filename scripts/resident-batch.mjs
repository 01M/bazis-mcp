// Explicit sequential reuse of the accepted resident lifecycle.
// All workers are prepared and validated before the first native request.
const check=(v,m)=>{if(!v)throw Error(m);};
export function validateBatchIds(ids){
 check(Array.isArray(ids)&&ids.length>=1&&ids.length<=8&&
  [...ids].every(x=>typeof x==='string'&&/^(?:movento-worker|extension-probe|measured)-[a-f0-9]{32}$/.test(x))&&new Set(ids).size===ids.length,
  'Choose 1–8 distinct explicit prepared workers, private extensions or measured drafts.');
 return ids.slice();
}
export function isVerifiedResidentReceipt(id,receipt){
 const extension=id.startsWith('extension-probe-'),measured=id.startsWith('measured-');
 return (extension?receipt?.status==='ResidentPrivateExtensionVerified'&&receipt.extensionId===id&&receipt.privateEvidenceVerified===true&&receipt.published===false:
   measured?receipt?.status==='ResidentMeasuredDraftVerified'&&receipt.measuredId===id&&receipt.independentReadbackVerified===true&&
    receipt.engineeringApproved===false&&receipt.productionApproved===false&&receipt.manufacturingBlankSizesVerified===false&&receipt.attachmentVerified===false:
   receipt?.status==='ResidentSessionVerified'&&receipt.workerId===id)&&receipt.anchorRestored===true;
}
export async function executeResidentBatch(ids,ops){
 const list=validateBatchIds(ids);
 for(const id of list)await ops.preflight(id);
 const completed=[];
 for(const id of list){
  await ops.preflight(id);
  const receipt=await ops.run(id);
  check(isVerifiedResidentReceipt(id,receipt),
   'Resident outcome uncertain; stop batch, do not resubmit.');
  completed.push(id);
 }
 const workers=completed.filter(id=>id.startsWith('movento-worker-')),
  extensions=completed.filter(id=>id.startsWith('extension-probe-')),
  measuredDrafts=completed.filter(id=>id.startsWith('measured-'));
 return {status:'ResidentBatchVerified',verifiedWorkers:workers.length,verifiedJobs:2*workers.length,anchorRestored:true,workers,
  ...(extensions.length?{verifiedPrivateExtensions:extensions.length,extensions}:{}),
  ...(measuredDrafts.length?{verifiedMeasuredDrafts:measuredDrafts.length,measuredDrafts}:{})};
}
