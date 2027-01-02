// Additional read-only diagnostics for measured meshes. Coverage of a
// drawing surface is not evidence of a working clip or a bonded joint.
import {verifyFittingEvidence} from './measured-fittings.mjs';

function requireGeometry(ok) {
  if (!ok) throw Error('Missing or inconsistent catalog geometry');
}

function area(points) {
  // Triangulate from one vertex to avoid cancellation far from the origin.
  const [o]=points;
  let sum=0;
  for (let i=1;i+1<points.length;i++) {
    const a=points[i],b=points[i+1];
    sum+=(a[0]-o[0])*(b[1]-o[1])-(b[0]-o[0])*(a[1]-o[1]);
  }
  return Math.abs(sum)/2;
}

function below(triangle,height) {
  const clipped=[];
  let a=triangle.at(-1);
  for (const b of triangle) {
    if ((a[1]<=height)!==(b[1]<=height))
      clipped.push([a[0]+(b[0]-a[0])*(height-a[1])/(b[1]-a[1]),height]);
    if (b[1]<=height) clipped.push(b);
    a=b;
  }
  return area(clipped);
}

function strikeProjection(id,vertices,door,bore,evidence,radii) {
  const k=bore.axis[0]===0?2:0;
  const rear=(bore.axis[k]<0?door.worldMinMm:door.worldMaxMm)[k];
  const contact=[];
  // Use only the cap at the actual rear face, even when the catalog models
  // the plate inside the leaf. Opposite cap and side walls never count twice.
  for (let i=0;i<vertices.length;i+=3) {
    const tri=vertices.slice(i,i+3);
    if (tri.every(p=>Math.abs(p[k]-rear)<1e-8))
      contact.push(tri.map(p=>[p[2-k],p[1]-door.worldMinMm[1]]));
  }
  const projectedAreaMm2=contact.reduce((sum,tri)=>sum+area(tri),0);
  const marginMm=Math.min(...contact.flat().map(p=>p[1]));
  requireGeometry(projectedAreaMm2>0 && Math.abs(projectedAreaMm2-evidence.contactAreaMm2)<1e-6 &&
    marginMm>=0 && Math.abs(marginMm-evidence.lowerMarginMm)<1e-6);
  return {id,projectedAreaMm2,marginMm,modelSide:evidence.modelSide,radii:radii.map(radiusMm=>{
    const affectedAreaMm2=contact.reduce((sum,tri)=>sum+below(tri,radiusMm),0);
    return {radiusMm,affectedAreaMm2,affectedPercent:100*affectedAreaMm2/projectedAreaMm2};
  })};
}

function housingCoverage(id,vertices,shelf,pin,cup) {
  const k=pin.axis[0]===0?2:0,sign=-pin.axis[k];
  const edge=(sign>0?shelf.worldMinMm:shelf.worldMaxMm)[k];
  const fromCarrierMm=sign*(cup.at[k]-pin.at[k]),fromEdgeMm=sign*(cup.at[k]-edge);
  const sideGapMm=sign*(edge-pin.at[k]);
  const remainingMm=shelf.worldMaxMm[1]-cup.at[1]-cup.t;
  // Exclude the metal stud. Its penetration cannot stand in for the
  // geometry of the plastic housing inside the pocket.
  const reach=vertices.reduce((max,p)=>Math.max(max,p[1]-cup.at[1]),0);
  const coveredDepthMm=reach<1e-7?0:reach;
  requireGeometry([fromCarrierMm,fromEdgeMm,sideGapMm,remainingMm,coveredDepthMm].every(Number.isFinite) &&
    fromEdgeMm>0 && sideGapMm>=0 && remainingMm>=0 && coveredDepthMm<=cup.t);
  return {id,housingTriangles:vertices.length/3,coveredDepthMm,pocketDepthMm:cup.t,
    fromEdgeMm,fromCarrierMm,sideGapMm,remainingMm};
}

// Both the original readback and a rigid replay can supply the world-space
// inventory. Neither path is allowed to infer measured bores from the recipe.
export function reviewCatalogGeometry(recipe,actualFittings,{calculatedBores,rearEdgeRadiusMm=[1,2]}={}) {
  requireGeometry(Array.isArray(rearEdgeRadiusMm) && rearEdgeRadiusMm.length>0 &&
    rearEdgeRadiusMm.every(r=>Number.isFinite(r) && r>=0));
  const actual=new Map((actualFittings??[]).map(f=>[f.id,f]));
  requireGeometry(actual.size===(actualFittings??[]).length);
  const selected=(recipe.fittings??[]).filter(f=>{
    const names=[...(f.requiredMemberPatterns??[]).map(p=>typeof p==='string'?p:p.pattern),
      f.diagnosticStud,...(actual.get(f.id)?.members??[]).map(m=>m.name)];
    return names.some(name=>/\b(?:2574\s+50|955\.1008)\b/.test(name));
  });
  const supports=[],strikes=[];
  if (!selected.length) return {status:'not-applicable',physicalFitVerified:false,supports,strikes};
  const ids=new Set(selected.map(f=>f.id));
  requireGeometry(Array.isArray(calculatedBores) && ids.size===selected.length &&
    selected.every(f=>typeof f.id==='string' && f.id.length && actual.has(f.id)));
  const measured=selected.map(f=>actual.get(f.id));
  const evidence=verifyFittingEvidence(selected,recipe.assemblies,measured,
    calculatedBores.filter(h=>ids.has(h.fittingId)));
  const panels=new Map(recipe.assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
  for (const [i,f] of selected.entries()) {
    const item=measured[i],panel=panels.get(f.panelIds[1]),plate=evidence[i].strikePlate;
    requireGeometry(evidence[i].id===f.id && (plate || evidence[i].shelfPocket));
    const article=plate?/\b955\.1008\b/:
      f.requiredMemberPatterns[0]==='2574 23'?/\b2574\s+23\b/:/\b2574\s+20\b/;
    const members=item.members.filter(m=>article.test(m.name));
    requireGeometry(members.length===1 && members[0].triangleCount>0);
    const {firstTriangle,triangleCount}=members[0];
    const vertices=item.vertices.slice(3*firstTriangle,3*(firstTriangle+triangleCount));
    if (plate) strikes.push(strikeProjection(f.id,vertices,panel,f.bores[0],plate,rearEdgeRadiusMm));
    else supports.push(housingCoverage(f.id,vertices,panel,...f.bores));
  }
  return {status:'partial',physicalFitVerified:false,supports,strikes};
}
