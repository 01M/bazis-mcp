// Read-only engineering evidence compiler for native reference fittings.
// No catalog guessing, generated holes, native writes or manufacturing approval.
import {equivalent,validateHingedDraft} from './reference-plan.mjs';
const eps=0.001,near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<eps;
const check=(v,m)=>{if(!v)throw Error(m);};
const v3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,k)=>a.map(v=>v*k);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const axis=(i,s=1)=>[0,1,2].map(j=>i===j?s:0);
function cardinal(v){
  if(!v3(v))return -1;
  const i=v.findIndex(n=>near(Math.abs(n),1));
  return i>=0&&v.every((n,j)=>i===j||near(n,0))?i:-1;
}
const finiteBox=b=>v3(b?.min)&&v3(b?.max)&&b.max.every((n,i)=>n>=b.min[i]);
const volume=b=>finiteBox(b)&&b.max.every((n,i)=>n-b.min[i]>eps);
function basis(pose){
  check(Array.isArray(pose)&&pose.length===4&&pose.every(v3),'Invalid fitting pose.');
  const b=pose.slice(1).map(p=>sub(p,pose[0]));
  check(b.every(v=>near(dot(v,v),1))&&equivalent(cross(b[0],b[1]),b[2]),'Nonrigid or mirrored fitting basis.');
  return b;
}
const signature=p=>({coreThicknessMm:p.thickness,physicalThicknessMm:p.bounds.max[p.thicknessAxis]-p.bounds.min[p.thicknessAxis],
  veneerCount:p.veneerCount});
function panel(p){
  check(typeof p.id==='string'&&volume(p.bounds)&&cardinal(p.normal)>=0&&Number.isFinite(p.thickness)&&p.thickness>0&&
    Number.isInteger(p.veneerCount)&&p.veneerCount>=0,'Incomplete rectangular panel evidence.');
  const thicknessAxis=cardinal(p.normal);
  check(p.bounds.max[thicknessAxis]-p.bounds.min[thicknessAxis]>=p.thickness-eps,'Inconsistent physical thickness.');
  return {...p,thicknessAxis};
}
// Only a full edge meeting a perpendicular panel face along world Z.
// Directed receiver normal, signed edge-thickness axis and positive seam Z
// form a right-handed local frame. Opposite sides rotate, never mirror.
export function jointContact(a,b){
  a=panel(a);b=panel(b);
  check(a.id!==b.id,'Duplicate contact body.');
  const faces=[0,1,2].filter(i=>near(a.bounds.max[i],b.bounds.min[i])||near(b.bounds.max[i],a.bounds.min[i]));
  check(faces.length===1,'Panels do not share one planar face.');
  const n=faces[0];
  const receiver=a.thicknessAxis===n? a : b.thicknessAxis===n?b:null;
  check(receiver&&a.thicknessAxis!==b.thicknessAxis,'Not an edge-to-face joint.');
  const edge=receiver===a?b:a,t=edge.thicknessAxis;
  check(n!==2&&t!==2,'Only front-to-back seams are supported.');
  const lo=[0,1,2].map(i=>Math.max(a.bounds.min[i],b.bounds.min[i])),hi=[0,1,2].map(i=>Math.min(a.bounds.max[i],b.bounds.max[i]));
  check(near(lo[n],hi[n])&&hi[2]-lo[2]>eps&&near(lo[t],edge.bounds.min[t])&&near(hi[t],edge.bounds.max[t]),
    'Not a full edge contact.');
  const N=axis(n,near(receiver.bounds.max[n],edge.bounds.min[n])?1:-1),S=[0,0,1],T=cross(S,N);
  const origin=lo.slice();origin[n]=(lo[n]+hi[n])/2;origin[t]=(lo[t]+hi[t])/2;
  return {receiver,edge,origin,axes:[N,T,S],seamLengthMm:hi[2]-lo[2]};
}
const local=(f,p)=>f.axes.map(a=>dot(sub(p,f.origin),a));
const vectorLocal=(f,p)=>f.axes.map(a=>dot(p,a));
const world=(f,p)=>f.axes.reduce((a,v,i)=>add(a,scale(v,p[i])),f.origin.slice());
const worldVector=(f,p)=>f.axes.reduce((a,v,i)=>add(a,scale(v,p[i])),[0,0,0]);
const boreRole=(f,h)=>h.panelId===f.receiver.id?'receiver':h.panelId===f.edge.id?'edge':null;
// Blind straight bores only. A complete circular cross-section and the full
// axial interval must fit inside the target box, not merely its centreline.
export function boreFitsPanel(h,p){
  if(!v3(h.position)||!v3(h.direction)||h.drillMode!==2||!Number.isFinite(h.diameterMm)||h.diameterMm<=0||
    !Number.isFinite(h.depthMm)||h.depthMm<=0||!volume(p.bounds))return false;
  const n=cardinal(h.direction);if(n<0)return false;
  const {min,max}=p.bounds,tip=add(h.position,scale(h.direction,h.depthMm)),r=h.diameterMm/2;
  if(!near(h.position[n],h.direction[n]>0?min[n]:max[n]))return false;
  // Blind mode must leave material at the opposite face along the actual
  // drilling axis (including edge bores), beyond numerical tolerance.
  if(!(h.depthMm<max[n]-min[n]-eps&&(h.direction[n]>0?max[n]-tip[n]:tip[n]-min[n])>eps))return false;
  return [0,1,2].every(i=>i===n?tip[i]>=min[i]-eps&&tip[i]<=max[i]+eps:
    Math.min(h.position[i],tip[i])-r>=min[i]-eps&&Math.max(h.position[i],tip[i])+r<=max[i]+eps);
}
function boreBox(h){
  const n=cardinal(h.direction),end=add(h.position,scale(h.direction,h.depthMm)),r=h.diameterMm/2;
  return {min:h.position.map((x,i)=>i===n?Math.min(x,end[i]):Math.min(x,end[i])-r),max:h.position.map((x,i)=>i===n?Math.max(x,end[i]):Math.max(x,end[i])+r)};
}
const overlaps=(a,b)=>[0,1,2].every(i=>Math.min(a.max[i],b.max[i])-Math.max(a.min[i],b.min[i])>eps);
function validateBoreSet(bores,panels){
  check(Array.isArray(bores)&&bores.length>0&&bores.length<=64,'Invalid bore count.');
  for(let i=0;i<bores.length;i++){
    const h=bores[i],p=panels.find(p=>p.id===h.panelId);
    check(p&&boreFitsPanel(h,p),'Unsupported blind bore geometry.');
    // Conservative rejection of overlapping machining volumes; a later
    // calibrated multipart scheme can explicitly model intended intersections.
    check(!bores.slice(0,i).some(b=>b.panelId===h.panelId&&overlaps(boreBox(b),boreBox(h))),
      'Overlapping bore volumes are not supported.');
  }
}
function normalizeSource(asset){
  const p=asset.sourceEvidence?.plan,ins=asset.sourceEvidence?.inspection;
  check(['hinged','movento'].includes(asset.family)&&/^[a-f0-9]{64}$/.test(asset.file?.sha256)&&
    ins?.fixtureFree===true&&ins.positionsVerified===true&&p,'Expected registered native component.');
  if(asset.family==='hinged'){
    validateHingedDraft(p);
    return {panels:p.rows.filter(r=>r.kind==='panel').map(r=>({id:r.id,name:r.name,bounds:r.bounds,normal:r.axes[2],
      thickness:r.thickness,material:r.material,veneerCount:r.plastics.length})),
      fittings:p.rows.filter(r=>r.kind==='fastener'),bores:p.bores};
  }
  check(Array.isArray(p.walls)&&Array.isArray(p.drawer?.panels)&&Array.isArray(p.joinery)&&Array.isArray(p.expectedJoineryHoles)&&
    Array.isArray(ins.joineryHoles)&&Array.isArray(ins.joinery),'Incomplete MOVENTO native joint evidence.');
  const fields=h=>({panelId:h.panelId,fittingId:h.fittingId,position:h.position,direction:h.direction,
    diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
  check(equivalent(ins.joineryHoles.map(fields),p.expectedJoineryHoles.map(fields)),'MOVENTO native bore evidence differs.');
  const native=new Map(ins.joinery.map(r=>[r.id,r]));
  check(native.size===ins.joinery.length&&native.size===p.joinery.length,'MOVENTO fitting inventory differs.');
  const fittings=p.joinery.map(r=>{
    const f=native.get(r.id);
    const pose=[r.position,add(r.position,cross(r.localY,r.localZ)),add(r.position,r.localY),add(r.position,r.localZ)];
    check(f&&f.name===r.name&&equivalent(f.size,r.size)&&equivalent(f.bounds,r.expectedBounds)&&
      equivalent(f.pose,pose)&&equivalent(f.holes,r.holeDefinitions),'MOVENTO native fitting differs.');
    return {id:r.id,name:r.name,size:r.size,bounds:r.expectedBounds,pose,holeDefinitions:r.holeDefinitions};
  });
  return {panels:[...p.walls,...p.drawer.panels].map(r=>({id:r.id,name:r.name,bounds:r.expectedBounds,normal:r.localZ,
    thickness:r.thickness,material:r.material,veneerCount:r.plastics.length})),fittings,bores:p.expectedJoineryHoles};
}
// Full fitting and bore definition remain in private local memory. No
// procurement or rule approval follows from its occurrence in a model.
export function collectReferenceJoints(asset){
  const {panels,fittings,bores}=normalizeSource(asset),byPanel=new Map(panels.map(p=>[p.id,p])),byFitting=new Map(fittings.map(f=>[f.id,f]));
  check(byPanel.size===panels.length&&byFitting.size===fittings.length&&
    bores.every(h=>byPanel.has(h.panelId)&&byFitting.has(h.fittingId)),'Unknown or duplicate reference identities.');
  const groups=new Map();
  for(const h of bores){
    if(!groups.has(h.fittingId))groups.set(h.fittingId,[]);
    groups.get(h.fittingId).push(h);
  }
  const candidates=[],rejected={};
  for(const f of fittings){
    try{
      check(typeof f.name==='string'&&f.name.trim().length>0&&v3(f.size)&&f.size.every(n=>n>0)&&finiteBox(f.bounds)&&
        Array.isArray(f.holeDefinitions)&&f.holeDefinitions.length>0&&f.holeDefinitions.length<=64,
        'Incomplete native fitting.');
      basis(f.pose);
      check(f.holeDefinitions.every(h=>v3(h.position)&&v3(h.direction)&&near(dot(h.direction,h.direction),1)&&
        Number.isFinite(h.diameterMm)&&h.diameterMm>0&&Number.isFinite(h.depthMm)&&h.depthMm>=0&&Number.isInteger(h.drillMode)),
        'Incomplete native hole definitions.');
      const hs=groups.get(f.id)??[],ids=[...new Set(hs.map(h=>h.panelId))];
      check(ids.length===2,'Not a single fitting drilling exactly two panels.');
      const contact=jointContact(...ids.map(id=>byPanel.get(id)));
      validateBoreSet(hs,[contact.receiver,contact.edge]);
      candidates.push({schemaVersion:1,source:{family:asset.family,componentId:asset.file.sha256,fittingId:f.id},
        fitting:{name:f.name,size:f.size,bounds:f.bounds,pose:f.pose,holeDefinitions:f.holeDefinitions,...(f.datumMode!==undefined?{datumMode:f.datumMode}:{})},
        contact,bores:hs,receiver:signature(contact.receiver),edge:signature(contact.edge),engineeringApproved:false});
    }catch(error){const m=String(error.message);rejected[m]=(rejected[m]??0)+1;}
  }
  return {candidates,rejected,examined:fittings.length};
}
// Transfer one observed fitting, including all its native bore evidence,
// preserving the measured distance along the seam. No generated spacing or
// thickness adaptation. Caller must mount the actual pinned native object and
// compare native readback before publishing anything.
function transferWithPolicy(candidate,a,b,fittingId,others,calibration){
  check(candidate?.schemaVersion===1&&candidate.engineeringApproved===false&&typeof fittingId==='string'&&fittingId.length>0,
    'Invalid reference joint candidate.');
  const from=jointContact(candidate.contact.receiver,candidate.contact.edge),to=jointContact(a,b);
  check(equivalent(signature(from.receiver),candidate.receiver)&&equivalent(signature(from.edge),candidate.edge)&&
    (calibration?bareDowelCalibrationAllowed(candidate,from,to):
      equivalent(candidate.receiver,signature(to.receiver))&&equivalent(candidate.edge,signature(to.edge))),
    'Core/physical thickness or veneer count differs.');
  validateBoreSet(candidate.bores,[from.receiver,from.edge]);
  check(new Set(candidate.bores.map(h=>h.panelId)).size===2&&candidate.bores.every(h=>h.fittingId===candidate.source.fittingId),
    'Reference fitting association differs.');
  basis(candidate.fitting.pose);
  const map=p=>world(to,local(from,p)),normal=p=>worldVector(to,vectorLocal(from,p));
  const pose=candidate.fitting.pose.map(map);basis(pose);
  const bores=candidate.bores.map(h=>{
    const role=boreRole(from,h);check(role,'Unknown source bore body.');
    return {...h,panelId:to[role].id,fittingId,position:map(h.position),direction:normal(h.direction)};
  });
  validateBoreSet(bores,[to.receiver,to.edge]);
  // Reject machining which would intersect other cabinet panels (including an
  // opposite side of a shared partition). No clipping or shortening allowed.
  for(const h of bores)for(const p of others){
    if(p.id===to.receiver.id||p.id===to.edge.id)continue;
    check(volume(p.bounds)&&!overlaps(boreBox(h),p.bounds),'Unexpected neighbouring panel intersects bore.');
  }
  const fittingBounds=candidate.fitting.bounds,points=[fittingBounds.min[0],fittingBounds.max[0]].flatMap(x=>
    [fittingBounds.min[1],fittingBounds.max[1]].flatMap(y=>[fittingBounds.min[2],fittingBounds.max[2]].map(z=>map([x,y,z]))));
  const bounds={min:[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))};
  return {schemaVersion:1,source:candidate.source,fittingId,receiverPanelId:to.receiver.id,edgePanelId:to.edge.id,
    fitting:{...candidate.fitting,pose,bounds},bores,nativeMountVerified:false,engineeringApproved:false};
}
export function transferReferenceJoint(candidate,a,b,fittingId,others=[]){
  return transferWithPolicy(candidate,a,b,fittingId,others,false);
}
// This is an experimental thickness transition ONLY for the observed native
// dowel. Keep the donor's measured offset, seam distance and bore dimensions;
// the native drill must independently establish whether they survive.
function bareDowelCalibrationAllowed(c,from,to){
  if(c.fitting.name!=='Шкант 8х30'||c.bores.length!==2||
    ![c.receiver,c.edge].every(s=>near(s.coreThicknessMm,16)&&
      ((s.veneerCount===1&&near(s.physicalThicknessMm,16.5))||
       (s.veneerCount===2&&near(s.physicalThicknessMm,17))))||
    ![to.receiver,to.edge].map(signature).every(s=>near(s.coreThicknessMm,16)&&near(s.physicalThicknessMm,16)&&s.veneerCount===0))
    return false;
  const r=c.bores.find(h=>h.panelId===from.receiver.id),e=c.bores.find(h=>h.panelId===from.edge.id);
  if(!r||!e)return false;
  const p=local(from,r.position),q=local(from,e.position);
  return [r,e].every(h=>near(h.diameterMm,8)&&h.drillMode===2)&&
    near(r.depthMm,10)&&near(e.depthMm,22)&&equivalent(p,q)&&
    near(p[0],0)&&Math.abs(p[1])<=0.251&&
    equivalent(vectorLocal(from,r.direction),[-1,0,0])&&equivalent(vectorLocal(from,e.direction),[1,0,0]);
}
export function transferBareDowelCalibration(c,a,b,id,others=[]){
  return {...transferWithPolicy(c,a,b,id,others,true),calibration:'bare-mdf16-dowel8x30-v1'};
}
// Compile an explicitly selected set, with no automatic choice of hardware
// count or spacing. Check the combined bore inventory on common partitions.
function compileJointSet(panels,sites,transfer){
  check(Array.isArray(panels)&&Array.isArray(sites)&&sites.length>0&&sites.length<=128,'Invalid joint set.');
  const byId=new Map(panels.map(p=>[p.id,p]));
  check(byId.size===panels.length&&panels.every(p=>volume(p.bounds)),'Invalid joint panel inventory.');
  const used=new Set(),recipes=[],bores=[];
  for(const s of sites){
    check(typeof s.fittingId==='string'&&!used.has(s.fittingId)&&byId.has(s.a)&&byId.has(s.b),'Duplicate fitting or missing contact body.');
    used.add(s.fittingId);
    const r=transfer(s.candidate,byId.get(s.a),byId.get(s.b),s.fittingId,panels);
    for(const h of r.bores)
      check(!bores.some(b=>b.panelId===h.panelId&&overlaps(boreBox(b),boreBox(h))),
        'Combined joints collide inside a shared panel.');
    bores.push(...r.bores);recipes.push(r);
  }
  return {recipes,bores,nativeMountVerified:false,engineeringApproved:false};
}
export function compileReferenceJointSet(panels,sites){
  return compileJointSet(panels,sites,transferReferenceJoint);
}
export function compileBareDowelCalibrationSet(panels,sites){
  return {...compileJointSet(panels,sites,transferBareDowelCalibration),calibration:'bare-mdf16-dowel8x30-v1'};
}
export function verifyJointBores(actual,expected){
  check(Array.isArray(actual)&&Array.isArray(expected)&&actual.length===expected.length,'Native joint bore count differs.');
  const left=expected.slice();
  for(const h of actual){
    const matches=left.map((b,i)=>equivalent(h,b)?i:-1).filter(i=>i>=0);
    check(matches.length===1,'Native joint bore identity, placement or machining differs.');
    left.splice(matches[0],1);
  }
  check(left.length===0,'Missing native joint bores.');return true;
}
// Compact local evidence. No customer names, panel coordinates, source paths,
// raw B3D data or full plans in the operator transcript.
export function summarizeReferenceJoints(asset,requiredThickness=16){
  const {candidates,rejected,examined}=collectReferenceJoints(asset);
  const grouped=new Map();
  for(const c of candidates){
    const f=c.contact;
    const pattern=c.bores.map(h=>({body:boreRole(f,h),position:local(f,h.position).map(n=>Math.round(n*1000)/1000),
      direction:vectorLocal(f,h.direction),diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode}))
      .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
    // No article/name assumption. These are native names, not an orderable BOM.
    const value={nativeFittingName:c.fitting.name,receiver:c.receiver,edge:c.edge,
      compatibleWithUnveneeredThickness: [c.receiver,c.edge].every(s=>near(s.coreThicknessMm,requiredThickness)&&near(s.physicalThicknessMm,requiredThickness)&&s.veneerCount===0),
      borePattern:pattern};
    const key=JSON.stringify(value);
    if(!grouped.has(key))grouped.set(key,{...value,occurrences:0});
    grouped.get(key).occurrences++;
  }
  const patterns=[...grouped.values()].sort((a,b)=>Number(b.compatibleWithUnveneeredThickness)-Number(a.compatibleWithUnveneeredThickness)||b.occurrences-a.occurrences);
  return {family:asset.family,examined,eligible:candidates.length,rejected,distinctPatterns:patterns.length,
    compatibleOccurrences:patterns.filter(p=>p.compatibleWithUnveneeredThickness).reduce((n,p)=>n+p.occurrences,0),
    patterns:patterns.slice(0,12),truncated:patterns.length>12,nativeMountVerified:false,engineeringApproved:false};
}
