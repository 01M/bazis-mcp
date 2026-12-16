// Independent operator-side extension admission. No native writes, no retry,
// no production approval. Shared snapshot comparator is supplemental to an
// independent semantic body/carrier and drilling projection from the plan.
import fs from 'node:fs';
import vm from 'node:vm';
import {equivalent,verifyCompositionSource} from './reference-plan.mjs';
import {compilePrivateExtensionProductionPacket} from './section-extension-production.mjs';
import {verifySectionPositionGroups,localMachining} from './section-position-groups.mjs';
import {boreFitsPanel} from './reference-joints.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const src=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const sandbox={};
vm.runInNewContext(src('../bridge/project-composition.js')+'\n'+src('../bridge/section-extension.js'),sandbox);
const tools=sandbox.extensionSnapshotTools(equivalent);
const compare=(a,b)=>{const d=sandbox.compareCompositionComponent(a,b,equivalent);check(!d,'Extension snapshot differs: '+JSON.stringify(d));};
const fields=h=>({position:h.position,direction:h.direction,diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
const select=(rows,p,message)=>{const found=rows.filter(p);check(found.length===1,message);return found[0];};
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function basis(row){
 check(Array.isArray(row.pose)&&row.pose.length===4&&row.pose.every(vector),'Missing native panel basis.');
 const a=row.pose.slice(1).map(p=>sub(p,row.pose[0]));
 check(a.every(v=>equivalent(dot(v,v),1))&&equivalent(dot(a[0],a[1]),0)&&equivalent(dot(a[0],a[2]),0)&&equivalent(dot(a[1],a[2]),0)&&equivalent(cross(a[0],a[1]),a[2]),'Invalid native panel basis.');
 return a;
}
function sameSet(a,b,label,match=equivalent){
 check(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length,'Extension semantic inventory differs: '+label);
 const left=b.slice();
 for(const h of a){
  const i=left.findIndex(k=>match(h,k));
  check(i>=0,'Extension semantic bore/finish differs: '+label+' actual='+JSON.stringify(h).slice(0,300));
  left.splice(i,1);
 }
}
// Only the new, unbanded rectangular rear is independent of line orientation.
// Every distinct edge must still match exactly once. Native indexing, direction
// and order are retained in the snapshots and compared through save/reopen.
export function verifyRearRectangle(contour,w,h){
 check(Number.isFinite(w)&&w>0&&Number.isFinite(h)&&h>0,'Invalid rear rectangle dimensions.');
 const expected=[[[0,0],[w,0]],[[w,0],[w,h]],[[w,h],[0,h]],[[0,h],[0,0]]].map(([start,end])=>({type:'line',start,end}));
 sameSet(contour,expected,'rear contour',(a,b)=>equivalent(a,b)||equivalent(a,{...b,start:b.end,end:b.start}));
}
function checkBase(base,recipe){
 const {plan,inspection}=recipe,rows=base.rows;
 const root=select(rows,r=>r.parent===null,'Wrong accepted base root inventory.');
 check(root.kind==='block'&&root.sectionId==='carcass'&&root.name==='Shared carcass draft'&&
  base.panels===plan.panels&&rows.length===1+plan.panels+plan.fittings+14*(plan.hinges??0)&&base.bores.length===plan.calculatedHoles,'Wrong accepted base inventory.');
 for(const p of inspection.panelEvidence){
  const r=select(rows,r=>r.kind==='panel'&&r.sectionId===p.panelId,'Missing accepted base panel.');
  check(r.parent===root.id&&equivalent(r.bounds,{min:p.boundsMin,max:p.boundsMax})&&equivalent(r.size,p.size)&&equivalent(r.pose[0],p.position)&&
   r.panel.material===p.material&&r.panel.thickness===p.thickness&&r.panel.texture===p.textureOrientation&&r.panel.face===p.frontFace&&
   r.panel.bent===false&&r.panel.plastics.length===0&&r.panel.cuts.length===0&&
   r.numbering?.ArtPos===p.articlePosition&&r.numbering?.Designation===p.designation,'Accepted base panel differs.');
  check(equivalent(r.panel.contour,p.segments.map(s=>({type:'line',start:s.a,end:s.b}))),'Accepted base contour indexing differs.');
  const axes=basis(r);
  for(const s of p.segments)for(const [local,world] of [[s.a,s.globalA],[s.b,s.globalB]]){
   const mapped=r.pose[0].map((n,i)=>n+local[0]*axes[0][i]+local[1]*axes[1][i]);
   check(equivalent(mapped,world),'Accepted base contour frame differs.');
  }
  sameSet(r.panel.bands,(p.edges??[p.edge]).map(e=>({Material:e.material,Thickness:e.thickness,Width:e.width,ElemIndex:e.elemIndex,
   CutIndex:e.cutIndex,ClipPanel:e.clipPanel,Allowance:e.allowance,Overhung:e.overhung,Sign:e.sign})),'base bands: '+p.panelId);
 }
 for(const f of inspection.fittingEvidence){
  const r=select(rows,r=>r.kind==='fastener'&&r.sectionId===f.id,'Missing accepted base dowel.');
  check(r.parent===root.id&&r.name===f.name&&equivalent(r.bounds,f.bounds)&&equivalent(r.pose,f.pose)&&equivalent(r.size,f.size)&&
   equivalent(r.holes,f.holeDefinitions)&&r.datumMode===f.datumMode&&equivalent(r.mesh,f.representation.mesh)&&
   r.numbering?.ArtPos===f.articlePosition,'Accepted base fitting differs.');
 }
 // Compare the actual native hinge subtree to the historical accepted
 // hierarchy, not just its aggregate hinge ID or drilling count.
 const hinges=inspection.hingeEvidence??[];
 check(hinges.length===(plan.hinges??0),'Missing accepted hinge evidence.');
 for(const h of hinges){
  const node=select(rows,r=>r.parent===root.id&&r.sectionId===h.id,'Missing accepted hinge root.');
  const ids=new Set([node.id]),subtree=[];
  for(const r of rows)if(ids.has(r.id)||ids.has(r.parent)){ids.add(r.id);subtree.push(r);}
  check(subtree.length===h.rows.length&&subtree.length===14,'Accepted hinge inventory differs.');
  for(const [i,a] of h.rows.entries()){
   const r=subtree[i],parentIndex=r===node?null:subtree.findIndex(p=>p.id===r.parent);
   const kind=r.kind==='fastener'?'fastener':r.list?'assembly':'other';
   check(parentIndex===a.parentIndex&&r.name===a.name&&kind===a.kind&&equivalent(r.pose,a.pose)&&
    equivalent(r.bounds,{min:a.boundsMin,max:a.boundsMax})&&equivalent(r.mesh,a.mesh)&&equivalent(r.holes,a.holes)&&
    (!r.numbering||(r.numbering.ArtPos===a.articlePosition&&r.numbering.Designation===a.designation)),
    'Accepted base hinge hierarchy/mesh differs.');
  }
 }
 sameSet(tools.groupedSectionBores(base),inspection.bores,'base bores');
}
function checkRear(snapshot,rear){
 const rows=snapshot.rows,p=rear.panel;
 check(snapshot.panels===1&&rows.length===2+rear.recipes.length&&rows.filter(r=>r.parent===null).length===1,'Wrong rear inventory.');
 const r=select(rows,r=>r.kind==='panel'&&r.sectionId===p.id,'Missing rear body.');
 const [w,h,t]=sub(p.bounds.max,p.bounds.min);
 check(equivalent(r.bounds,p.bounds)&&equivalent(r.size,[w,h,t])&&equivalent(r.pose,[p.bounds.min,add(p.bounds.min,[1,0,0]),add(p.bounds.min,[0,1,0]),add(p.bounds.min,[0,0,1])])&&
  r.panel.material===p.material&&r.panel.thickness===t&&r.panel.bent===false&&!r.panel.bands.length&&!r.panel.plastics.length&&!r.panel.cuts.length,'Rear geometry/finish differs.');
 verifyRearRectangle(r.panel.contour,w,h);
 for(const j of rear.recipes){
  const f=j.fitting,r=select(rows,r=>r.kind==='fastener'&&r.sectionId===j.fittingId,'Missing rear dowel.');
  const donor=select(rear.donors,d=>d.id===j.source.fittingId,'Missing rear donor.');
  check(r.name===f.name&&equivalent(r.pose,f.pose)&&equivalent(r.bounds,f.bounds)&&equivalent(r.size,f.size)&&
   equivalent(r.holes,f.holeDefinitions)&&r.datumMode===f.datumMode&&equivalent(r.mesh,donor.representation.mesh),'Rear dowel differs.');
 }
}
function semanticFinal(s,recipe){
 const rows=s.rows,by=new Map(rows.map(r=>[r.id,r]));
 const {inspection,transfer,rear,plan}=recipe;
 const expectedPanels=[...inspection.panelEvidence.map(p=>({id:p.panelId,bounds:{min:p.boundsMin,max:p.boundsMax},material:p.material,thickness:p.thickness})),
  ...(rear?[rear.panel]:[]),...(transfer?.drawerPanels??[])];
 const panelIds=new Map();
 for(const p of expectedPanels){
  const r=select(rows,r=>r.kind==='panel'&&(p.sourceId?r.identity?.[0]==='DRAFT.WALL.'+p.sourceId:r.sectionId===p.id),'Missing or ambiguous final body.');
  check(!panelIds.has(r.id)&&equivalent(r.bounds,p.bounds)&&r.panel.material===p.material&&equivalent(r.panel.thickness,p.thickness),'Final body geometry/material differs.');
  check(typeof r.numbering?.ArtPos==='string'&&r.numbering.ArtPos.trim(),'Unnumbered final body.');
  basis(r);panelIds.set(r.id,p.id);
 }
 check(panelIds.size===s.panels&&s.panels===rows.filter(r=>r.kind==='panel').length&&
  rows.filter(r=>r.parent===null).length===1+(rear?1:0)+(transfer?2:0),'Unexpected final body or root inventory.');
 function fittingId(r){
  const seen=new Set();
  for(;r;r=by.get(r.parent)){
   check(!seen.has(r.id),'Cyclic final fitting hierarchy.');seen.add(r.id);
   if(r.sectionId)return r.sectionId;
   if(transfer&&r.identity?.[0]==='DRAFT.MOVENTO.RUNNER')return 'runner:'+transfer.openingId;
   const joint=transfer?.drawerJoinery.find(j=>r.identity?.[0]==='DRAFT.FITTING.'+j.sourceId);
   if(joint)return joint.id;
  }
 }
 const drilling=[];
 const bores=s.bores.map(h=>{
  const p=by.get(h.panel),f=by.get(h.fitting),panelId=panelIds.get(h.panel),id=fittingId(f);
  check(panelId&&id&&f?.kind==='fastener'&&vector(h.position)&&vector(h.direction)&&p.pose.length===4&&p.pose.every(vector),'Missing actual final carrier or body.');
  const axes=basis(p);
  check(boreFitsPanel(h,{bounds:p.bounds}),'Final blind bore does not retain material.');
  check(equivalent(h.localEntry,axes.map(a=>dot(sub(h.position,p.pose[0]),a)))&&
   equivalent(h.localDirection,axes.map(a=>dot(h.direction,a))),'Final local bore projection differs.');
  drilling.push({panelId,fittingId:id,carrierRowId:f.id,localEntry:h.localEntry,localDirection:h.localDirection,...fields(h)});
  return {panelId,fittingId:id,...fields(h)};
 });
 sameSet(bores,[...inspection.bores,...(rear?.bores??[]),...(transfer?.bores??[])],'final bores');
 check(s.panels===plan.panels+(rear?1:0)+(transfer?.drawerPanels.length??0),'Wrong extension panel total.');
 const parts=[...panelIds].map(([rowId,id])=>({id,row:by.get(rowId)}));
 verifySectionPositionGroups(parts.map(({id,row:r})=>({articlePosition:r.numbering.ArtPos,profile:{size:r.size,panel:r.panel,
  designation:r.numbering.Designation,flags:r.flags},drilling:drilling.filter(h=>h.panelId===id).map(localMachining)})));
 return {parts,drilling};
}
export function verifySectionExtensionReport(recipe,report,{packetSource=null}={}){
 check(report?.status==='SectionExtensionCompleted'&&report.restored===true&&report.nativeMountVerified===true&&
  report.drawerNativeMountVerified===Boolean(recipe.transfer)&&report.rearNativeMountVerified===Boolean(recipe.rear)&&
  ['published','physicalMeshVerified','hardwareCollisionVerified','motionClearanceVerified','engineeringApproved','manufacturingBlankSizesVerified','productionDocumentsVerified'].every(k=>report[k]===false),
  'Missing successful private extension or unsupported approval.');
 const {base,movento,rear}=report.sourceEvidence??{};
 check(base&&Boolean(movento)===Boolean(recipe.transfer)&&Boolean(rear)===Boolean(recipe.rear),'Missing source snapshots.');
 checkBase(base,recipe);
 if(movento)verifyCompositionSource(movento,recipe.asset);
 if(rear)checkRear(rear,recipe.rear);
 const expected=tools.extend(tools.withoutNumbering(base),movento,recipe.asset,recipe.transfer,rear,recipe.rear);
 const {before,after}=report.numberingTransition??{};
 compare(expected,tools.withoutNumbering(before));
 compare(expected,tools.withoutNumbering(after));
 compare(tools.numberingGeometry(before),tools.numberingGeometry(after));
 compare(after,report.inspection);compare(base,report.restoredInspection);
 const projection=semanticFinal(report.inspection,recipe);
 check(report.panels===report.inspection.panels&&report.calculatedHoles===report.inspection.bores.length,'Reported extension totals differ.');
 return {panels:report.panels,calculatedHoles:report.calculatedHoles,privateEvidenceVerified:true,published:false,engineeringApproved:false,
  manufacturingBlankSizesVerified:false,productionDocumentsVerified:false,
  ...(packetSource?{packet:compilePrivateExtensionProductionPacket(packetSource,projection,recipe,report)}:{})};
}
