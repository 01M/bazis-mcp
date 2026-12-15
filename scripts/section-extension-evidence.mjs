// Independent operator-side extension admission. No native writes, no retry,
// no production approval. Shared snapshot comparator is supplemental to an
// independent semantic body/carrier and drilling projection from the plan.
import fs from 'node:fs';
import vm from 'node:vm';
import {equivalent,verifyCompositionSource} from './reference-plan.mjs';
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
function sameSet(a,b){
 check(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length,'Extension semantic inventory differs.');
 const left=b.slice();
 for(const h of a){const i=left.findIndex(k=>equivalent(h,k));check(i>=0,'Extension semantic bore/finish differs.');left.splice(i,1);}
}
function checkBase(base,recipe){
 const {plan,inspection}=recipe,rows=base.rows;
 check(base.panels===plan.panels&&rows.filter(r=>r.parent===null).length===1&&base.bores.length===plan.calculatedHoles,'Wrong accepted base inventory.');
 for(const p of inspection.panelEvidence){
  const r=select(rows,r=>r.kind==='panel'&&r.sectionId===p.panelId,'Missing accepted base panel.');
  check(equivalent(r.bounds,{min:p.boundsMin,max:p.boundsMax})&&equivalent(r.size,p.size)&&equivalent(r.pose[0],p.position)&&
   r.panel.material===p.material&&r.panel.thickness===p.thickness&&r.panel.texture===p.textureOrientation&&r.panel.face===p.frontFace&&
   r.panel.bent===false&&r.panel.plastics.length===0&&r.panel.cuts.length===0&&
   r.numbering?.ArtPos===p.articlePosition&&r.numbering?.Designation===p.designation,'Accepted base panel differs.');
  sameSet(r.panel.contour,p.segments.map(s=>({type:'line',start:s.a,end:s.b})));
  sameSet(r.panel.bands,(p.edges??[p.edge]).map(e=>({Material:e.material,Thickness:e.thickness,Width:e.width,ElemIndex:e.elemIndex,
   CutIndex:e.cutIndex,ClipPanel:e.clipPanel,Allowance:e.allowance,Overhung:e.overhung,Sign:e.sign})));
 }
 for(const f of inspection.fittingEvidence){
  const r=select(rows,r=>r.kind==='fastener'&&r.sectionId===f.id,'Missing accepted base dowel.');
  check(r.name===f.name&&equivalent(r.bounds,f.bounds)&&equivalent(r.pose,f.pose)&&equivalent(r.size,f.size)&&
   equivalent(r.holes,f.holeDefinitions)&&r.datumMode===f.datumMode&&equivalent(r.mesh,f.representation.mesh)&&
   r.numbering?.ArtPos===f.articlePosition,'Accepted base fitting differs.');
 }
 sameSet(tools.groupedSectionBores(base),inspection.bores);
}
function checkRear(snapshot,rear){
 const rows=snapshot.rows,p=rear.panel;
 check(snapshot.panels===1&&rows.length===2+rear.recipes.length&&rows.filter(r=>r.parent===null).length===1,'Wrong rear inventory.');
 const r=select(rows,r=>r.kind==='panel'&&r.sectionId===p.id,'Missing rear body.');
 const [w,h,t]=sub(p.bounds.max,p.bounds.min);
 check(equivalent(r.bounds,p.bounds)&&equivalent(r.size,[w,h,t])&&equivalent(r.pose,[p.bounds.min,add(p.bounds.min,[1,0,0]),add(p.bounds.min,[0,1,0]),add(p.bounds.min,[0,0,1])])&&
  r.panel.material===p.material&&r.panel.thickness===t&&r.panel.bent===false&&!r.panel.bands.length&&!r.panel.plastics.length&&!r.panel.cuts.length,'Rear geometry/finish differs.');
 sameSet(r.panel.contour,[[[0,0],[w,0]],[[w,0],[w,h]],[[w,h],[0,h]],[[0,h],[0,0]]].map(([start,end])=>({type:'line',start,end})));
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
  panelIds.set(r.id,p.id);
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
 const bores=s.bores.map(h=>{
  const p=by.get(h.panel),f=by.get(h.fitting),panelId=panelIds.get(h.panel),id=fittingId(f);
  check(panelId&&id&&f?.kind==='fastener'&&vector(h.position)&&vector(h.direction)&&p.pose.length===4&&p.pose.every(vector),'Missing actual final carrier or body.');
  const axes=p.pose.slice(1).map(a=>sub(a,p.pose[0]));
  check(equivalent(h.localEntry,axes.map(a=>dot(sub(h.position,p.pose[0]),a)))&&
   equivalent(h.localDirection,axes.map(a=>dot(h.direction,a))),'Final local bore projection differs.');
  return {panelId,fittingId:id,...fields(h)};
 });
 sameSet(bores,[...inspection.bores,...(rear?.bores??[]),...(transfer?.bores??[])]);
 check(s.panels===plan.panels+(rear?1:0)+(transfer?.drawerPanels.length??0),'Wrong extension panel total.');
}
export function verifySectionExtensionReport(recipe,report){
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
 semanticFinal(report.inspection,recipe);
 check(report.panels===report.inspection.panels&&report.calculatedHoles===report.inspection.bores.length,'Reported extension totals differ.');
 return {panels:report.panels,calculatedHoles:report.calculatedHoles,privateEvidenceVerified:true,published:false,engineeringApproved:false,
  manufacturingBlankSizesVerified:false,productionDocumentsVerified:false};
}
