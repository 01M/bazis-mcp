// Explicit local source resolution; not a mounting recipe or geometry waiver.
const check=(v,m)=>{if(!v)throw Error(m);};
const finitePositive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(finitePositive);
const near=(a,b)=>Math.abs(a-b)<0.001;
export function bindMoventoSource(request,asset){
 const id=request?.componentId,opening=request?.mountInterface?.clearSizeMm;
 check(request?.family==='movento'&&/^[a-f0-9]{64}$/.test(id??'')&&
  asset?.family==='movento'&&asset.file?.sha256===id,'Exact MOVENTO source required.');
 const plan=asset.sourceEvidence?.plan,inspection=asset.sourceEvidence?.inspection;
 check(inspection?.fixtureFree===true&&inspection.positionsVerified===true&&
  finitePositive(plan?.openingWidthMm)&&vector(plan.runner?.boxSize)&&vector(plan.drawer?.boxSize)&&
  near(plan.runner.boxSize[0],plan.openingWidthMm)&&near(plan.drawer.boxSize[0],plan.openingWidthMm)&&
  opening&&[opening.x,opening.y,opening.z].every(finitePositive),'Incomplete MOVENTO opening/frame evidence.');
 const requiredFrameMm=plan.runner.boxSize.map((n,i)=>Math.max(n,plan.drawer.boxSize[i]));
 const dimensionScreenPassed=near(opening.x,plan.openingWidthMm)&&
  requiredFrameMm[1]<=opening.y+0.001&&requiredFrameMm[2]<=opening.z+0.001;
 return {family:'movento',componentId:id,openingId:request.mountInterface.openingId,
  sourceBindingVerified:true,sourceEvidence:asset.evidence,requiredFrameMm,dimensionScreenPassed,
  mountingInterfaceVerified:false,attachmentVerified:false,motionClearanceVerified:false,nativeBuildReady:false,
  pending:['target support material and thickness','runner/body bore transfer','closed and moving envelopes','native mounting and independent readback']};
}
