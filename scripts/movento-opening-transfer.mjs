// Read-only exact transfer of an accepted native MOVENTO interface into a
// verified shared-carcass opening. No source resizing or new hardware rules.
// Actual native clone/mount, moving clearances and production remain separate.
import {bindMoventoSource} from './furniture-source-binding.mjs';
import {boreFitsPanel} from './reference-joints.mjs';
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
const v3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const xyz=v=>[v?.x,v?.y,v?.z];
const add=(a,b)=>a.map((n,i)=>n+b[i]),sub=(a,b)=>a.map((n,i)=>n-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const box=b=>v3(b?.min)&&v3(b?.max)&&b.min.every((x,i)=>b.max[i]>=x);
const body=b=>box(b)&&b.min.every((x,i)=>b.max[i]>x);
const contained=(a,b)=>a.min.every((x,i)=>x>=b.min[i]-0.001&&a.max[i]<=b.max[i]+0.001);
const overlap=(a,b)=>a.min.every((x,i)=>Math.min(a.max[i],b.max[i])-Math.max(x,b.min[i])>0.001);
const fields=h=>({panelId:h.panelId,...(h.fittingId===undefined?{}:{fittingId:h.fittingId}),position:h.position,
 direction:h.direction,diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
const exactBores=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&
 a.every(h=>b.filter(k=>equivalent(fields(h),fields(k))).length===1)&&
 b.every(h=>a.filter(k=>equivalent(fields(h),fields(k))).length===1);
const boreBox=h=>{
 const tip=h.position.map((x,i)=>x+h.direction[i]*h.depthMm),r=h.diameterMm/2;
 return {min:h.position.map((x,i)=>Math.min(x,tip[i])-(near(h.direction[i],0)?r:0)),
  max:h.position.map((x,i)=>Math.max(x,tip[i])+(near(h.direction[i],0)?r:0))};
};
const cardinal=v=>v3(v)&&v.filter(x=>near(Math.abs(x),1)).length===1&&v.every(x=>near(x,0)||near(Math.abs(x),1));
export function compileMoventoOpeningTransfer(request,asset,target){
 const binding=bindMoventoSource(request,asset);
 check(binding.dimensionScreenPassed,'MOVENTO frame does not fit the exact opening.');
 const p=asset.sourceEvidence.plan,ins=asset.sourceEvidence.inspection,ti=target?.inspection,tp=target?.plan,m=request.mountInterface;
 check([4,5].includes(tp?.schemaVersion)&&tp.spec?.panelThicknessMm===16&&ti?.fixtureFree===true&&
  ti.positionsVerified===true&&ti.attachmentVerified===true&&Array.isArray(ti.panelEvidence)&&ti.panelEvidence.length===tp.panels&&
  Array.isArray(ti.bores)&&ti.bores.length===tp.calculatedHoles&&ti.calibrationId===tp.calibrationId,
  'Target requires verified bare-MDF16 joined section readback.');
 const lo=xyz(m.originMm),size=xyz(m.clearSizeMm),hi=add(lo,size),opening={min:lo,max:hi};
 check(body(opening)&&m.leftPanelId!==m.rightPanelId&&typeof m.openingId==='string','Invalid target opening.');
 check(Array.isArray(p.walls)&&Array.isArray(p.drawer?.panels)&&Array.isArray(ins.panels)&&
  ins.panels.length===p.walls.length+p.drawer.panels.length&&v3(p.runner.position)&&v3(p.drawer.position)&&
  Array.isArray(p.joinery)&&Array.isArray(ins.joinery)&&ins.joinery.length===p.joinery.length&&
  ins.runnerHolesMatched===true&&ins.joineryHolesMatched===true&&
  exactBores(ins.runnerHoles,p.expectedRunnerHoles)&&exactBores(ins.joineryHoles,p.expectedJoineryHoles),
  'MOVENTO source plan and observed drilling differ.');
 const sourcePanels=[...p.walls,...p.drawer.panels].map(r=>{
  const rows=ins.panels.filter(a=>a.id===r.id),a=rows[0];
  check(rows.length===1&&typeof r.id==='string'&&body(r.expectedBounds)&&equivalent(a.bounds,r.expectedBounds)&&
   equivalent(a.size,r.expectedSize)&&a.material===r.material&&near(a.thickness,r.thickness)&&
   Array.isArray(r.plastics)&&a.veneers===r.plastics.length&&equivalent(a.axes?.[2],r.localZ)&&cardinal(r.localZ),
   'MOVENTO panel evidence differs: '+r.id);
  return {...a,bounds:r.expectedBounds};
 });
 check(new Set(sourcePanels.map(p=>p.id)).size===sourcePanels.length,'Ambiguous MOVENTO panel identity.');
 check(p.expectedRunnerHoles.every(h=>{
   const body=sourcePanels.find(p=>p.id===h.panelId);return body&&boreFitsPanel(h,body);
  })&&p.expectedJoineryHoles.every(h=>sourcePanels.some(p=>p.id===h.panelId)&&p.joinery.some(f=>f.id===h.fittingId)),
  'Unassociated or unsupported source drilling.');
 const targets=ti.panelEvidence.map(p=>{
  const bounds={min:p.boundsMin,max:p.boundsMax};
  check(typeof p.panelId==='string'&&body(bounds)&&typeof p.material==='string'&&p.thickness===16,
   'Invalid target panel evidence.');
  return {id:p.panelId,bounds,material:p.material,thickness:p.thickness,veneers:0};
 });
 check(new Set(targets.map(p=>p.id)).size===targets.length,'Ambiguous target panels.');
 check(ti.bores.every(h=>{const b=targets.find(p=>p.id===h.panelId);return b&&boreFitsPanel(h,b);}),
  'Invalid existing target drilling.');
 const srcWalls=sourcePanels.filter(a=>p.walls.some(r=>r.id===a.id)),sourceX=p.runner.position[0],sourceRight=sourceX+p.openingWidthMm;
 const sourceSupports=[srcWalls.filter(a=>near(Math.abs(a.axes[2][0]),1)&&near(a.bounds.max[0],sourceX)),
  srcWalls.filter(a=>near(Math.abs(a.axes[2][0]),1)&&near(a.bounds.min[0],sourceRight))];
 check(sourceSupports.every(a=>a.length===1),'Missing or ambiguous source side mounting faces.');
 const targetSupports=[targets.find(p=>p.id===m.leftPanelId),targets.find(p=>p.id===m.rightPanelId)];
 check(targetSupports[0]&&targetSupports[1]&&near(targetSupports[0].bounds.max[0],lo[0])&&near(targetSupports[1].bounds.min[0],hi[0])&&
  targetSupports.every(p=>[1,2].every(i=>p.bounds.min[i]<=lo[i]+0.001&&p.bounds.max[i]>=hi[i]-0.001)),
  'Target side faces do not bound the requested opening.');
 const supportMap=new Map();
 for(let i=0;i<2;i++){
  const a=sourceSupports[i][0],b=targetSupports[i];
  check(a.material===b.material&&near(a.thickness,b.thickness)&&a.veneers===b.veneers&&
   near(a.bounds.max[0]-a.bounds.min[0],b.bounds.max[0]-b.bounds.min[0]),
   'MOVENTO support material/core/physical thickness/veneer mismatch: '+b.id);
  supportMap.set(a.id,b.id);
 }
 // Explicit first transfer hypothesis: align the observed runner root to
 // the lower-front-left opening origin, preserve all other source offsets.
 const translation=sub(lo,p.runner.position),shiftBox=b=>({min:add(b.min,translation),max:add(b.max,translation)});
 const drawerIds=new Map(p.drawer.panels.map(r=>[r.id,'drawer:'+m.openingId+':'+r.id]));
 check(new Set(drawerIds.values()).size===drawerIds.size&&[...drawerIds.values()].every(id=>!targets.some(p=>p.id===id)),'Duplicate transferred drawer ID.');
 const drawerPanels=p.drawer.panels.map(r=>{
  const b=shiftBox(r.expectedBounds);
  check(contained(b,opening)&&!targets.some(p=>overlap(p.bounds,b)),'Drawer part exceeds the closed opening: '+r.id);
  return {sourceId:r.id,id:drawerIds.get(r.id),bounds:b,material:r.material,thickness:r.thickness,
   position:add(r.position,translation),localY:r.localY,localZ:r.localZ};
 });
 const joineryMap=new Map(p.joinery.filter(r=>r.group==='drawer').map(r=>[r.id,'drawer-joint:'+m.openingId+':'+r.id]));
 check(new Set(p.joinery.map(r=>r.id)).size===p.joinery.length,'Ambiguous source fitting ID.');
 const drawerJoinery=p.joinery.filter(r=>r.group==='drawer').map(r=>{
  const found=ins.joinery.filter(a=>a.id===r.id),a=found[0],pose=[r.position,add(r.position,cross(r.localY,r.localZ)),
    add(r.position,r.localY),add(r.position,r.localZ)];
  check(found.length===1&&a.name===r.name&&equivalent(a.size,r.size)&&equivalent(a.bounds,r.expectedBounds)&&
   equivalent(a.pose,pose)&&equivalent(a.holes,r.holeDefinitions),'MOVENTO drawer fitting differs: '+r.id);
  return {sourceId:r.id,id:joineryMap.get(r.id),name:r.name,pose:pose.map(v=>add(v,translation)),bounds:shiftBox(r.expectedBounds),
   holeDefinitions:r.holeDefinitions,size:r.size};
 });
 const mapBody=id=>supportMap.get(id)??drawerIds.get(id);
 const bores=[];
 for(const h of p.expectedRunnerHoles){
  const id=mapBody(h.panelId);check(id,'Runner drills an unsupported source body: '+h.panelId);
  bores.push({...fields(h),panelId:id,fittingId:'runner:'+m.openingId,position:add(h.position,translation)});
 }
 for(const h of p.expectedJoineryHoles){
  const id=joineryMap.get(h.fittingId),isDrawer=drawerIds.has(h.panelId);
  check(Boolean(id)===isDrawer,'Source drawer joinery crosses carcass boundary.');
  if(isDrawer)bores.push({...fields(h),panelId:drawerIds.get(h.panelId),fittingId:id,position:add(h.position,translation)});
 }
 check(p.expectedRunnerHoles.length>0&&drawerJoinery.every(r=>bores.some(h=>h.fittingId===r.id)),'Missing transferred drilling.');
 const panels=[...targets,...drawerPanels],prior=ti.bores.slice();
 for(const h of bores){
  const b=panels.find(p=>p.id===h.panelId);
  check(b&&boreFitsPanel(h,b),'Transferred blind bore does not fit target body: '+h.panelId);
  const a=boreBox(h);
  // Only fully contained rectangular blind holes; no new allowed collisions.
  check(!panels.some(p=>p.id!==h.panelId&&overlap(a,p.bounds))&&
   !prior.some(k=>k.panelId===h.panelId&&overlap(a,boreBox(k))),'Transferred bore conflicts with existing or adjacent machining: '+h.panelId);
  prior.push(h);
 }
 check(Array.isArray(ins.runnerGeometry)&&ins.runnerGeometry.length>0&&ins.runnerGeometry.length<=1000&&
  ins.runnerGeometry.every(r=>typeof r.name==='string'&&typeof r.kind==='string'&&box(r.bounds)&&
   Array.isArray(r.pose)&&r.pose.length===4&&r.pose.every(v3)),'Missing native runner geometry.');
 return {schemaVersion:1,policy:'exact-movento-opening-translation-v1',sourceComponentId:asset.file.sha256,openingId:m.openingId,
  translationMm:translation,supportMap:Object.fromEntries(supportMap),drawerPosition:add(p.drawer.position,translation),
  runnerPosition:lo,drawerPanels,drawerJoinery,runnerGeometry:ins.runnerGeometry.map(r=>({...r,pose:r.pose.map(v=>add(v,translation)),bounds:shiftBox(r.bounds)})),
  bores,sourceBindingVerified:true,closedDrawerPanelEnvelopeVerified:true,combinedBoreEnvelopeVerified:true,
  nativeMountVerified:false,hardwareCollisionVerified:false,motionClearanceVerified:false,nativeBuildAuthorized:false,engineeringApproved:false};
}
