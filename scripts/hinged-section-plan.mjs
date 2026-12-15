import {planFurnitureIntent} from '../dist/furniture-plan.js';
import {compileJoinedSection,verifyJoinedSectionEvidence} from './joined-section-plan.mjs';
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
export const hingePolicy='outer-overlay-71B3550-candidate';
const xyz=v=>[v.x,v.y,v.z];
const keys=(x,n)=>x&&Object.keys(x).sort().join(',')===n;
export function baseJoinedPlan(plan){
 const {frontSides,hingeCatalogId,fronts,hinges,carcassPanels,carcassHoles,...p}=plan;
 return {...p,schemaVersion:4,panels:carcassPanels,calculatedHoles:carcassHoles};
}
export function compileHingedSection(spec,projectId,source,frontSides,catalogFile){
 check(Array.isArray(frontSides)&&frontSides.length>=1&&frontSides.length<=2&&
  frontSides.every(s=>['left','right'].includes(s))&&new Set(frontSides).size===frontSides.length&&
  /^[a-f0-9]{64}$/.test(catalogFile?.sha256??''),'Invalid explicit outer front scope.');
 const base=compileJoinedSection(spec,projectId,source),sections=base.plan.spec.sections;
 const intent=planFurnitureIntent({cabinet:spec,fronts:frontSides.map(side=>({
  sectionId:sections[side==='left'?0:sections.length-1].id,hingeSide:side,policy:hingePolicy})),drawers:[],back:'open'});
 const placements=intent.fronts.map(f=>{
  const min=xyz(f.panel.originMm),size=xyz(f.panel.sizeMm);
  return {panelId:f.panel.id,faceSizeMm:size,ownerOriginMm:min,localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
   vertical:true,worldMinMm:min,worldMaxMm:min.map((n,i)=>n+size[i]),frontPlaneZ:min[2],
   bands:f.bands.map(b=>({...b,clipPanel:true}))};
 });
 const sites=intent.fronts.flatMap(f=>f.hinges.map(h=>({id:h.id,side:f.hingeSide,panelId:f.panel.id,supportPanelId:f.supportPanelId,
  position:xyz(h.siteMm),bores:h.expectedBores.map(b=>({panelId:b.panelId,fittingId:h.id,position:xyz(b.entryMm),
   direction:xyz(b.direction),diameterMm:b.diameterMm,depthMm:b.depthMm,drillMode:2}))})));
 // Conservative combined hole volumes. All coordinates are owner/global,
 // orthogonal and in millimetres. Keep distinct carrier identities.
 const volumes=[];
 for(const h of [...base.recipe.bores,...sites.flatMap(s=>s.bores)]){
  const end=h.position.map((n,i)=>n+h.depthMm*h.direction[i]),r=h.diameterMm/2,
   a={panelId:h.panelId,min:h.position.map((n,i)=>Math.min(n,end[i])-(h.direction[i]===0?r:0)),
    max:h.position.map((n,i)=>Math.max(n,end[i])+(h.direction[i]===0?r:0))};
  check(!volumes.some(b=>a.panelId===b.panelId&&a.min.every((x,i)=>Math.min(a.max[i],b.max[i])-Math.max(x,b.min[i])>0.001)),
   'Combined carcass/front bore envelopes overlap: '+h.panelId);
  volumes.push(a);
 }
 const plan={...base.plan,schemaVersion:5,frontSides:frontSides.slice(),hingeCatalogId:catalogFile.sha256,
  fronts:placements.length,hinges:sites.length,carcassPanels:base.plan.panels,carcassHoles:base.plan.calculatedHoles,
  panels:base.plan.panels+placements.length,calculatedHoles:base.plan.calculatedHoles+sites.length*5};
 return {plan,layout:base.layout,recipe:base.recipe,frontRecipe:{placements,sites}};
}
function verifyFrontPanels(expected,actual){
 check(Array.isArray(actual)&&actual.length===expected.length,'Missing native front panels.');
 const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
 const vec=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>near(x,b[i]));
 for(const p of expected){
  const rows=actual.filter(a=>a.panelId===p.panelId);
  check(rows.length===1,'Ambiguous front identity.');
  const a=rows[0],edges=a.edges;
  check(vec(a.position,p.ownerOriginMm)&&vec(a.size,p.faceSizeMm)&&vec(a.boundsMin,p.worldMinMm)&&vec(a.boundsMax,p.worldMaxMm)&&
   a.material==='МДФ тестовый 16 мм\rLAB-MDF16'&&a.thickness===16&&a.frontElemIndex===null&&
   typeof a.designation==='string'&&typeof a.articlePosition==='string'&&a.articlePosition.trim().length>0&&
   Number.isInteger(a.textureOrientation)&&Number.isInteger(a.frontFace)&&Array.isArray(a.segments)&&a.segments.length===4&&
   Array.isArray(edges)&&edges.length===4,'Front geometry or numbering differs.');
  const [w,h]=p.faceSizeMm,corners=[[0,0],[w,0],[w,h],[0,h]],pairs=new Set(['0:1','1:2','2:3','0:3']);
  for(const [i,s] of a.segments.entries()){
   const x=corners.findIndex(c=>vec(s.a,c)),y=corners.findIndex(c=>vec(s.b,c));
   check(s.index===i&&pairs.delete([x,y].sort((a,b)=>a-b).join(':'))&&
    vec(s.globalA,p.ownerOriginMm.map((n,k)=>n+(s.a[k]??0)))&&vec(s.globalB,p.ownerOriginMm.map((n,k)=>n+(s.b[k]??0))),
    'Front contour differs.');
  }
  for(const b of p.bands){
   const axis=['left','right'].includes(b.edge)?0:1,limit=['left','bottom'].includes(b.edge)?0:p.faceSizeMm[axis];
   const seg=a.segments.filter(s=>near(s.a[axis],limit)&&near(s.b[axis],limit));
   const e=edges.filter(e=>e.side===b.edge);
   check(seg.length===1&&e.length===1&&e[0].elemIndex===seg[0].index&&e[0].material==='LAB PVC 1'&&
    e[0].thickness===1&&e[0].width===16&&e[0].clipPanel===true&&e[0].allowance===0&&e[0].overhung===0&&
    e[0].sign==='E1'&&e[0].cutIndex===-1&&near(e[0].lengthMm,b.lengthMm),'Front band placement differs.');
  }
 }
}
export function verifyHingedSectionEvidence(plan,inspection,source,catalogFile){
 const c=compileHingedSection(plan.spec,plan.projectId,source,plan.frontSides,catalogFile);
 check(equivalent(c.plan,plan)&&inspection?.fixtureFree===true&&inspection.positionsVerified===true&&
  inspection.attachmentVerified===true&&inspection.nativeMountVerified===true&&inspection.physicalMeshVerified===false&&
  inspection.frontAttachmentVerified===true&&inspection.motionClearanceVerified===false&&inspection.hingeCatalogId===plan.hingeCatalogId&&
  inspection.panels===plan.panels&&inspection.calculatedHoles===plan.calculatedHoles&&inspection.hinges===plan.hinges,
  'Hinged section inventory or flags differ.');
 const base=baseJoinedPlan(plan),ids=new Set(c.layout.placements.map(p=>p.panelId));
 const baseInspection={...inspection,panels:base.panels,calculatedHoles:base.calculatedHoles,
  panelEvidence:inspection.panelEvidence.filter(p=>ids.has(p.panelId)),
  bores:inspection.bores.filter(h=>c.recipe.recipes.some(r=>r.fittingId===h.fittingId)),
  numberingTransition:{schemaVersion:1,before:inspection.numberingTransition.before.filter(p=>ids.has(p.panelId)),
   after:inspection.numberingTransition.after.filter(p=>ids.has(p.panelId))}};
 verifyJoinedSectionEvidence(base,baseInspection,source);
 const fronts=inspection.panelEvidence.filter(p=>!ids.has(p.panelId));
 verifyFrontPanels(c.frontRecipe.placements,fronts);
 const tr=inspection.numberingTransition;
 check(keys(tr,'after,before,schemaVersion')&&tr.schemaVersion===1&&equivalent(tr.after,inspection.panelEvidence)&&tr.before.length===tr.after.length,
  'Missing complete front numbering evidence.');
 for(let i=0;i<tr.after.length;i++){
  const {articlePosition:oldPos,designation:oldDesignation,...a}=tr.before[i];
  const {articlePosition:newPos,designation:newDesignation,...b}=tr.after[i];
  check(equivalent(a,b)&&typeof oldDesignation==='string'&&typeof newDesignation==='string'&&
   (oldPos===null||typeof oldPos==='string')&&typeof newPos==='string'&&newPos.trim(),'Numbering changed panel geometry.');
 }
 const ht=inspection.hingeNumberingTransition,strip=rows=>rows.map(h=>({...h,rows:h.rows.map(({articlePosition,designation,...r})=>r)}));
 check(keys(ht,'after,before,schemaVersion')&&ht.schemaVersion===1&&equivalent(ht.after,inspection.hingeEvidence)&&
  Array.isArray(ht.before)&&equivalent(strip(ht.before),strip(ht.after)),'Native hinge numbering changed geometry.');
 const expected=[...c.recipe.bores,...c.frontRecipe.sites.flatMap(s=>s.bores)],actual=inspection.bores;
 check(actual.length===expected.length&&actual.every(h=>expected.filter(b=>equivalent(h,b)).length===1)&&
  expected.every(b=>actual.filter(h=>equivalent(h,b)).length===1),'Combined native drilling differs.');
 check(Array.isArray(inspection.hingeEvidence)&&inspection.hingeEvidence.length===plan.hinges,'Missing native hinge hierarchy.');
 for(const s of c.frontRecipe.sites){
  const found=inspection.hingeEvidence.filter(h=>h.id===s.id);
  check(found.length===1,'Missing hinge site.');
  const rows=found[0].rows;
  check(Array.isArray(rows)&&rows.length===14&&rows[0].parentIndex===null&&equivalent(rows[0].pose[0],s.position)&&
   rows.filter(r=>r.kind==='fastener').length===5&&rows.filter(r=>/\b71B3550\b/.test(r.name)).length===1&&
   rows.filter(r=>/\b173L6100\b/.test(r.name)).length===1&&rows.every((r,i)=>
    typeof r.name==='string'&&r.kind!=='panel'&&(i===0||Number.isInteger(r.parentIndex)&&r.parentIndex>=0&&r.parentIndex<i)&&
    Array.isArray(r.pose)&&r.pose.length===4&&r.pose.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))&&
    Array.isArray(r.boundsMin)&&Array.isArray(r.boundsMax)&&r.boundsMin.length===3&&r.boundsMax.length===3&&
    [...r.boundsMin,...r.boundsMax].every(Number.isFinite)&&
    (r.kind==='assembly'||(r.mesh?.method==='native-triangle-vertices-v1'&&Number.isSafeInteger(r.mesh.triangles)&&r.mesh.triangles>=0&&
     /^[a-f0-9]{64}$/.test(r.mesh.sha256)&&(r.kind==='fastener'||r.mesh.triangles>0)))&&
    (r.kind!=='fastener'||r.holes?.length===1)),'Native hinge hierarchy or pose differs.');
  // Associate each actual local hole definition with the calculated site
  // bore via its own world frame, rather than count five carriers alone.
  const projected=[],near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
  const boxes=inspection.panelEvidence.map(p=>({id:p.panelId,min:p.boundsMin,max:p.boundsMax}));
  for(const row of rows.filter(r=>r.kind==='fastener')){
   const origin=row.pose[0],axes=row.pose.slice(1).map(p=>p.map((x,i)=>x-origin[i])),h=row.holes[0];
   const finite=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
   const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   check(axes.every(a=>near(dot(a,a),1))&&equivalent(cross(axes[0],axes[1]),axes[2])&&
    finite(h.position)&&finite(h.direction)&&h.drillMode===2&&Number.isFinite(h.depthMm)&&h.depthMm>0&&
    Number.isFinite(h.diameterMm)&&h.diameterMm>0,'Invalid hinge local carrier geometry.');
   const rotate=v=>[0,1,2].map(i=>axes.reduce((n,a,j)=>n+a[i]*v[j],0));
   const start=rotate(h.position).map((x,i)=>x+origin[i]),direction=rotate(h.direction),
    n=direction.findIndex(d=>near(Math.abs(d),1));
   check(n>=0&&direction.every((d,i)=>i===n||near(d,0)),'Unsupported angled hinge bore.');
   for(const p of boxes){
    if(start.some((x,i)=>i!==n&&(x<p.min[i]-0.001||x>p.max[i]+0.001)))continue;
    const t=[(p.min[n]-start[n])/direction[n],(p.max[n]-start[n])/direction[n]].sort((a,b)=>a-b),
     a=Math.max(0,t[0]),b=Math.min(h.depthMm,t[1]);
    if(b-a<=0.001)continue;
    projected.push({panelId:p.id,fittingId:s.id,position:start.map((x,i)=>x+a*direction[i]),direction,
     diameterMm:h.diameterMm,depthMm:b-a,drillMode:h.drillMode});
   }
  }
  check(projected.length===s.bores.length&&s.bores.every(b=>projected.filter(h=>equivalent(h,b)).length===1)&&
   projected.every(h=>s.bores.filter(b=>equivalent(h,b)).length===1),'Hinge local carrier-to-bore evidence differs.');
 }
 return true;
}
