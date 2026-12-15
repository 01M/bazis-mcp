// Private engineering inspection only, never native XML, CNC or a BOM.
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const near=(a,b)=>finite(a)&&Math.abs(a-b)<0.001;
export function compilePrivateExtensionProductionPacket(source,projection,recipe,report){
 check(source&&/^[a-f0-9]{40}$/.test(source.revision??'')&&source.planVersion===recipe.plan.schemaVersion&&
  ['baseModelSha256','candidateModelSha256','readbackSha256','grantSha256'].every(k=>digest(source[k]))&&
  source.candidateModelSha256===report.candidateFile?.sha256&&
  source.moventoComponentId===(recipe.transfer?.sourceComponentId??null)&&source.rearCalibrationId===(recipe.rear?.calibrationId??null),
  'Missing private production provenance.');
 check(projection.parts.length===report.panels&&projection.drilling.length===report.calculatedHoles,'Private production inventory differs.');
 const materials=new Map(),parts=[],used=new Set();
 for(const {id,row:r} of projection.parts){
  const p=r.panel,numbering=r.numbering;
  check(!used.has(id)&&typeof p.material==='string'&&p.material.trim()&&vector(r.size,3)&&r.size.every(n=>n>0)&&finite(p.thickness)&&p.thickness>0&&
   typeof numbering?.ArtPos==='string'&&numbering.ArtPos.trim()&&typeof numbering.Designation==='string'&&
   Number.isInteger(p.texture)&&Number.isInteger(p.face)&&p.bent===false&&Array.isArray(p.cuts)&&p.cuts.length===0&&
   Array.isArray(p.contour)&&p.contour.length===4,'Incomplete private native part.');
  used.add(id);
  const contour=p.contour.map((edge,index)=>{
   check(edge.type==='line'&&vector(edge.start,2)&&vector(edge.end,2)&&!equivalent(edge.start,edge.end),'Unsupported private contour.');
   return {index,startMm:edge.start,endMm:edge.end};
  });
  const edges=p.bands.map(b=>{
   const line=contour[b.ElemIndex];
   check(line&&typeof b.Material==='string'&&b.Material.trim()&&finite(b.Thickness)&&b.Thickness>0&&finite(b.Width)&&b.Width>0&&
    b.CutIndex===-1&&typeof b.ClipPanel==='boolean'&&finite(b.Allowance)&&finite(b.Overhung)&&typeof b.Sign==='string','Invalid private edge placement.');
   return {...b,startMm:line.startMm,endMm:line.endMm,lengthMm:Math.hypot(line.endMm[0]-line.startMm[0],line.endMm[1]-line.startMm[1])};
  });
  check(new Set(edges.map(b=>b.ElemIndex)).size===edges.length,'Duplicate private edge placement.');
  const veneers=p.plastics.map(v=>{
   check(typeof v.Material==='string'&&v.Material.trim()&&finite(v.Thickness)&&v.Thickness>0&&finite(v.MaterialWidth)&&
    Number.isInteger(v.Side)&&Number.isInteger(v.TextureOrientation),'Invalid native veneer metadata.');
   return {...v};
  });
  const drilling=projection.drilling.filter(h=>h.panelId===id);
  check(drilling.every(h=>typeof h.fittingId==='string'&&typeof h.carrierRowId==='string'&&h.drillMode===2&&finite(h.diameterMm)&&h.diameterMm>0&&
   finite(h.depthMm)&&h.depthMm>0&&vector(h.localEntry,3)&&vector(h.localDirection,3)&&near(h.localDirection.reduce((n,x)=>n+x*x,0),1)),'Invalid native private drilling.');
  const fields=p.material.split('\r'),material={nativeMaterial:p.material,coreThicknessMm:p.thickness,
   name:fields.length===2&&fields.every(Boolean)?fields[0]:null,code:fields.length===2&&fields.every(Boolean)?fields[1]:null};
  const key=JSON.stringify([p.material,p.thickness]);
  if(!materials.has(key))materials.set(key,{...material,partIds:[]});
  materials.get(key).partIds.push(id);
  parts.push({id,nativeRowId:r.id,name:r.name,articlePosition:numbering.ArtPos,designation:numbering.Designation,quantity:1,material,
   nativeSizeMm:r.size,localContour:contour,edges,veneers,textureOrientation:p.texture,frontFace:p.face,worldPose:r.pose,worldBounds:r.bounds,
   nativeProductionFlags:r.flags,localDrilling:drilling,blankSizeMm:null,blankSizeVerified:false});
 }
 check(parts.length===report.panels&&parts.reduce((n,p)=>n+p.localDrilling.length,0)===report.calculatedHoles,'Unassociated private production drilling.');
 return {schemaVersion:1,kind:'private-section-extension-production-inspection',source,
  totals:{panels:parts.length,holes:report.calculatedHoles,bands:parts.reduce((n,p)=>n+p.edges.length,0),veneers:parts.reduce((n,p)=>n+p.veneers.length,0),
   bandLengthMm:parts.reduce((n,p)=>n+p.edges.reduce((a,b)=>a+b.lengthMm,0),0)},materials:[...materials.values()],parts,
  published:false,nativeSpecificationCompared:false,nativeDrawingsVerified:false,materialDatabaseBindingVerified:false,
  manufacturingBlankSizesVerified:false,procurementApproved:false,cncApproved:false,productionDocumentsApproved:false,engineeringApproved:false};
}
