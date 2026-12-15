// Engineering inspection packet derived from verified native readback.
// It is NOT the native BAZIS XML/LDW, cutting list, BOM or CNC output.
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
const v2=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
export function compileSectionProductionPacket(source,projection,readback){
 check(source&&/^[a-f0-9]{64}$/.test(source.modelSha256??'')&&/^[a-f0-9]{64}$/.test(source.readbackSha256??'')&&
  /^[a-f0-9]{40}$/.test(source.revision??'')&&[4,5].includes(source.planVersion)&&
  projection?.fixtureFree===true&&projection.productionDocumentsVerified===false&&projection.manufacturingBlankSizesVerified===false&&
  projection.engineeringApproved===false&&readback?.attachmentVerified===true&&readback.positionsVerified===true&&readback.fixtureFree===true&&
  Array.isArray(projection.panels)&&projection.panels.length===readback.panels&&
  Array.isArray(projection.joineryHoles)&&Array.isArray(projection.runnerHoles)&&
  projection.joineryHoles.length+projection.runnerHoles.length===readback.calculatedHoles&&
  Array.isArray(readback.panelEvidence)&&readback.panelEvidence.length===readback.panels,'Missing verified production source.');
 const holes=[...projection.joineryHoles,...projection.runnerHoles],ids=new Set(),materials=new Map(),parts=[];
 for(const p of projection.panels){
  const found=readback.panelEvidence.filter(r=>r.panelId===p.id),a=found[0];
  check(found.length===1&&!ids.has(p.id)&&equivalent(a.size,p.size)&&a.material===p.material&&a.thickness===p.thickness&&
   a.articlePosition===p.articlePosition&&a.designation===p.designation&&typeof p.articlePosition==='string'&&p.articlePosition.trim()&&
   Number.isInteger(a.textureOrientation)&&Number.isInteger(a.frontFace)&&Array.isArray(a.segments)&&a.segments.length===4,
   'Part geometry/identity differs from native readback.');
  ids.add(p.id);
  const contour=a.segments.map((e,i)=>{
   check(e.index===i&&v2(e.a)&&v2(e.b)&&!equivalent(e.a,e.b),'Invalid local contour edge.');
   return {index:i,startMm:e.a,endMm:e.b};
  });
  const edges=(a.edges??(a.edge?[a.edge]:[])).map(e=>{
   const line=contour[e.elemIndex];
   check(line&&typeof e.material==='string'&&e.material.trim()&&e.thickness===1&&e.width===16&&e.clipPanel===true&&
    e.allowance===0&&e.overhung===0&&e.cutIndex===-1&&typeof e.sign==='string'&&
    near(e.lengthMm,Math.hypot(line.endMm[0]-line.startMm[0],line.endMm[1]-line.startMm[1])),'Invalid native edge placement.');
   return {...e,startMm:line.startMm,endMm:line.endMm};
  });
  check(edges.length===p.bands&&new Set(edges.map(e=>e.elemIndex)).size===edges.length&&p.veneers===0,'Part finish inventory differs.');
  const drilling=holes.filter(h=>h.panelId===p.id);
  check(drilling.every(h=>typeof h.fittingId==='string'&&h.drillMode===2&&h.diameterMm>0&&h.depthMm>0&&
   Array.isArray(h.localEntry)&&h.localEntry.length===3&&h.localEntry.every(Number.isFinite)&&Array.isArray(h.localDirection)&&
   h.localDirection.length===3&&h.localDirection.every(Number.isFinite)),'Invalid projected local drilling.');
  const [name,code,...extra]=p.material.split('\r');
  check(name&&code&&!extra.length,'Missing exact native material name and code.');
  const key=JSON.stringify([name,code,p.thickness]);
  if(!materials.has(key))materials.set(key,{name,code,coreThicknessMm:p.thickness,partIds:[]});
  materials.get(key).partIds.push(p.id);
  parts.push({id:p.id,name:p.name,articlePosition:p.articlePosition,designation:p.designation,quantity:1,material:{name,code,coreThicknessMm:p.thickness},
   finishedSizeMm:p.size,localContour:contour,edges,textureOrientation:a.textureOrientation,frontFace:a.frontFace,
   localDrilling:drilling,blankSizeMm:null,blankSizeVerified:false});
 }
 check(parts.length===readback.panels&&parts.reduce((n,p)=>n+p.localDrilling.length,0)===readback.calculatedHoles,'Unassociated production drilling.');
 return {schemaVersion:1,kind:'section-production-inspection',source,
  totals:{panels:parts.length,holes:readback.calculatedHoles,bands:parts.reduce((n,p)=>n+p.edges.length,0),
   bandLengthMm:parts.reduce((n,p)=>n+p.edges.reduce((a,e)=>a+e.lengthMm,0),0)},
  materials:[...materials.values()],parts,nativeSpecificationCompared:false,nativeDrawingsVerified:false,
  materialDatabaseBindingVerified:false,manufacturingBlankSizesVerified:false,procurementApproved:false,
  cncApproved:false,productionDocumentsApproved:false,engineeringApproved:false};
}
