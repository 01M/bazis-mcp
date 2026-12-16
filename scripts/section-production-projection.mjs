// Readback-to-production coordinate projection. No native export is fabricated.
// The caller must independently verify the complete accepted worker artifact.
import {isDeepStrictEqual as exact} from 'node:util';
import {verifySectionPositionGroups,localMachining} from './section-position-groups.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
const v3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const global=(a,axes,p)=>a.map((x,i)=>x+axes.reduce((s,n,j)=>s+n[i]*p[j],0));
const unit=v=>v3(v)&&near(dot(v,v),1)&&v.every(x=>near(x,0)||near(Math.abs(x),1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function projectSectionProduction(plan,layout,inspection){
 check([4,5].includes(plan?.schemaVersion)&&inspection?.attachmentVerified===true&&inspection.fixtureFree===true&&inspection.positionsVerified===true&&
  inspection.physicalMeshVerified===false&&inspection.calibrationId===plan.calibrationId&&
  inspection.panels===plan.panels&&inspection.calculatedHoles===plan.calculatedHoles&&
  Array.isArray(layout?.placements)&&layout.placements.length===plan.panels&&
  Array.isArray(inspection.panelEvidence)&&inspection.panelEvidence.length===plan.panels&&
  Array.isArray(inspection.bores)&&inspection.bores.length===plan.calculatedHoles,
  'Missing accepted joined section production evidence.');
 const ids=new Set(),panels=[],bores=[];
 for(const p of layout.placements){
  const found=inspection.panelEvidence.filter(q=>q.panelId===p.panelId);
  check(found.length===1&&!ids.has(p.panelId),'Ambiguous panel projection.');
  ids.add(p.panelId);
  const a=found[0],axes=[p.localX,p.localY,p.localZ],origin=a.position,size=a.size;
  check(v3(origin)&&v3(size)&&size.every(x=>x>0)&&axes.every(unit)&&
   near(dot(axes[0],axes[1]),0)&&near(dot(axes[0],axes[2]),0)&&near(dot(axes[1],axes[2]),0)&&
   cross(axes[0],axes[1]).every((x,i)=>near(x,axes[2][i]))&&
   v3(p.ownerOriginMm)&&origin.every((x,i)=>near(x,p.ownerOriginMm[i]))&&
   v3(p.faceSizeMm)&&size.every((x,i)=>near(x,p.faceSizeMm[i]))&&
   typeof a.material==='string'&&a.material.length>0&&near(a.thickness,size[2])&&
   typeof a.articlePosition==='string'&&a.articlePosition.trim().length>0&&typeof a.designation==='string'&&
   (p.vertical?Array.isArray(a.edges)&&a.edges.length===4:a.edge),
   'Invalid panel basis or production metadata.');
  // Verify the actual contour endpoints against the proposed local frame
  // before using it. A swapped or reversed axis must not silently pass.
  check(Array.isArray(a.segments)&&a.segments.length===4,'Missing panel contour evidence.');
  for(const s of a.segments)for(const [local,world] of [[s.a,s.globalA],[s.b,s.globalB]]){
   check(Array.isArray(local)&&local.length===2&&local.every(Number.isFinite)&&v3(world)&&
    global(origin,axes,[...local,0]).every((x,i)=>near(x,world[i])),'Contour frame differs from verified readback.');
  }
  panels.push({id:p.panelId,name:p.panelId,material:a.material,thickness:a.thickness,size,bands:p.vertical?4:1,veneers:0,
   designation:a.designation,articlePosition:a.articlePosition,
   manufacturingProfile:{size,material:a.material,thickness:a.thickness,texture:a.textureOrientation,face:a.frontFace,
    contour:a.segments.map((s,i)=>({index:i,a:s.a,b:s.b})),edges:a.edges??[a.edge],veneers:0}});
  for(const h of inspection.bores.filter(h=>h.panelId===p.panelId)){
   check(v3(h.position)&&unit(h.direction)&&typeof h.fittingId==='string'&&
    h.drillMode===2&&Number.isFinite(h.diameterMm)&&h.diameterMm>0&&Number.isFinite(h.depthMm)&&h.depthMm>0,
    'Invalid native joined bore.');
   const localEntry=axes.map(ax=>dot(sub(h.position,origin),ax)),localDirection=axes.map(ax=>dot(h.direction,ax));
   const along=localDirection.findIndex(d=>Math.abs(d)>0.999);
   check(along>=0&&near(localEntry[along],localDirection[along]>0?0:size[along]),'Bore entry does not meet its local panel face.');
   const radius=h.diameterMm/2,tip=localEntry.map((x,i)=>x+localDirection[i]*h.depthMm);
   check(localEntry.every((x,i)=>x>=(i===along?0:radius)-0.001&&x<=size[i]-(i===along?0:radius)+0.001)&&
    tip.every((x,i)=>x>=-0.001&&x<=size[i]+0.001)&&h.depthMm<size[along]-0.001&&
    (localDirection[along]>0?size[along]-tip[along]:tip[along])>0.001,'Local blind bore exceeds panel or reaches opposite face.');
   check(global(origin,axes,localEntry).every((x,i)=>near(x,h.position[i]))&&
    global([0,0,0],axes,localDirection).every((x,i)=>near(x,h.direction[i])),'Bore round trip differs.');
   const projected={panelId:p.panelId,fittingId:h.fittingId,localEntry,localDirection,
    diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode};
   check(!bores.some(b=>exact(b,projected)),'Duplicate projected bore.');
   bores.push(projected);
  }
 }
 check(bores.length===plan.calculatedHoles,'Unassociated bore in production projection.');
 verifySectionPositionGroups(inspection.panelEvidence.map(a=>({articlePosition:a.articlePosition,profile:{size:a.size,material:a.material,thickness:a.thickness,
  designation:a.designation,texture:a.textureOrientation,face:a.frontFace,contour:a.segments.map(s=>({index:s.index,a:s.a,b:s.b})),edges:a.edges??[a.edge]},
  drilling:bores.filter(h=>h.panelId===a.panelId).map(localMachining)})));
 return {fixtureFree:true,panels,joineryHoles:bores,runnerHoles:[],expectedFittings:plan.fittings,...(plan.schemaVersion===5?{expectedHinges:plan.hinges}:{}),
  productionDocumentsVerified:false,manufacturingBlankSizesVerified:false,engineeringApproved:false};
}
