// Independent XML row allocation for an already verified local section
// projection. Native export numbering is evidence, not model identity.
import {equivalent} from './reference-plan.mjs';
import {localMachining} from './section-position-groups.mjs';
import {p1FaceProfile} from './p1-face-profile.mjs';
const finite=Number.isFinite,near=(a,b,t=0.101)=>finite(a)&&finite(b)&&Math.abs(a-b)<=t;
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
const nonempty=s=>typeof s==='string'&&s.trim().length>0;
const check=(v,m)=>{if(!v)throw Error(m);};
const pair=(a,b,x,y)=>(near(a,x)&&near(b,y))||(near(a,y)&&near(b,x));
const xmlBore=(a,b)=>a.drillMode===b.drillMode&&near(a.diameterMm,b.diameterMm)&&
 (a.drillMode===1?a.depthMm===null:near(a.depthMm,b.depthMm))&&
 vec(a.localEntry,3)&&vec(b.localEntry,3)&&vec(a.localDirection,3)&&vec(b.localDirection,3)&&
 a.localEntry.every((x,i)=>near(x,b.localEntry[i]))&&a.localDirection.every((x,i)=>near(x,b.localDirection[i],0.001));
// A bipartite bijection, not a greedy match. Within one XML row the slots
// are indistinguishable; caller tests uniqueness of the assigned part SET.
function match(slots,ban=()=>false){
 const owners=new Map();
 function place(i,seen){
  for(const id of slots[i].ids){
   if(ban(slots[i].row,id)||seen.has(id))continue;
   seen.add(id);
   if(!owners.has(id)||place(owners.get(id),seen)){owners.set(id,i);return true;}
  }
  return false;
 }
 for(let i=0;i<slots.length;i++)if(!place(i,new Set()))return null;
 const result=slots.map(()=>null);
 for(const [id,i] of owners)result[i]=id;
 return result;
}
function sameBores(a,b,compare){
 return a.length===b.length&&match(a.map((h,row)=>({row,ids:b.flatMap((k,i)=>compare(h,k)?[i]:[])})))!==null;
}
function profileComplete(p, p1){
 const f=p.manufacturingProfile;
 return f&&vec(f.size,3)&&f.size.every(n=>n>0)&&equivalent(f.size,p.size)&&f.material===p.material&&
 finite(f.thickness)&&equivalent(f.thickness,p.thickness)&&Number.isInteger(f.texture)&&Number.isInteger(f.face)&&
 Array.isArray(f.contour)&&f.contour.length===4&&f.contour.every((e,i)=>e.index===i&&vec(e.a,2)&&vec(e.b,2)&&!equivalent(e.a,e.b))&&
 Array.isArray(f.edges)&&f.edges.length===p.bands&&(p1?
  f.veneers===p.veneers&&f.veneerDetails?.length===p.veneers&&
   equivalent(f.veneerDetails,p1FaceProfile(f.veneerDetails,p.thickness,p.size[2])):
  f.veneers===0&&p.veneers===0)&&
 new Set(f.edges.map(e=>e.elemIndex)).size===f.edges.length&&f.edges.every(e=>nonempty(e.material)&&
  finite(e.thickness)&&e.thickness>0&&finite(e.width)&&e.width>0&&typeof e.clipPanel==='boolean'&&
  finite(e.allowance)&&finite(e.overhung)&&typeof e.sign==='string'&&Number.isInteger(e.elemIndex)&&e.elemIndex>=0&&e.elemIndex<4&&
  e.cutIndex===-1&&finite(e.lengthMm)&&e.lengthMm>0);
}
export function reconcileSectionXmlRows(panels,holes,rows){
 return reconcileRows(panels,holes,rows,false);
}
// P1-only profile mode. Call after the independently authenticated projection.
export function reconcileP1XmlRows(panels,holes,rows){
 return reconcileRows(panels,holes,rows,true);
}
function reconcileRows(panels,holes,rows,p1){
 check(Array.isArray(panels)&&panels.length>0&&panels.length<=100&&Array.isArray(holes)&&Array.isArray(rows)&&rows.length<=100,'Invalid section XML inventory.');
 const by=new Map();
 for(const p of panels){
  check(nonempty(p.id)&&!by.has(p.id)&&nonempty(p.name)&&nonempty(p.articlePosition)&&profileComplete(p,p1),'Missing or duplicate verified model manufacturing profile.');
  const drilling=holes.filter(h=>h.panelId===p.id).map(localMachining);
  check(drilling.every(h=>vec(h.localEntry,3)&&vec(h.localDirection,3)&&finite(h.diameterMm)&&h.diameterMm>0&&
    finite(h.depthMm)&&h.depthMm>0&&h.drillMode===2),'Invalid verified local machining.');
  by.set(p.id,{...p,drilling});
 }
 check(holes.every(h=>by.has(h.panelId)),'Unassociated verified model hole.');
 const reject=message=>({ok:false,issues:[message],rows:[]});
 const compatible=(a,b)=>equivalent(a.manufacturingProfile,b.manufacturingProfile)&&sameBores(a.drilling,b.drilling,equivalent);
 function rowFits(r,p){
  const [name,code,...extra]=p.material.split('\r');
  return !extra.length&&nonempty(code)&&r.Material===name&&r.MaterialCode===code&&near(r.CoreThicknessMm,p.thickness)&&
   pair(r.FinishedLengthMm,r.FinishedWidthMm,p.size[0],p.size[1])&&near(r.TotalThicknessMm,p.size[2])&&
   r.EdgeCountPerPanel===p.bands&&r.VeneerCountPerPanel===p.veneers&&sameBores(r.nativeHoles,p.drilling,xmlBore);
 }
 if(rows.some(r=>!Number.isSafeInteger(r.Quantity)||r.Quantity<1||r.Quantity>100||!nonempty(r.Position)||!nonempty(r.Name)||!Array.isArray(r.nativeHoles))||
   rows.reduce((n,r)=>n+r.Quantity,0)!==panels.length)return reject('XML row identity or total panel quantity differs.');
 // Each row has an explicit, unique named representative. Position is
 // deliberately NOT used to pick a model part. A designation, when it
 // names a stable DRAFT.WALL identity, constrains only that representative.
 const anchors=[],reserved=new Set();
 for(const r of rows){
  const candidates=[...by.values()].filter(p=>p.name===r.Name&&
   (!/^DRAFT[.]WALL[.]/.test(r.Designation??'')||r.Designation==='DRAFT.WALL.'+p.id)&&
   (!p1||!/^P1[.]WALL[.]/.test(r.Designation??'')||r.Designation===p.designation)&&rowFits(r,p));
  if(candidates.length!==1)return reject('Missing or ambiguous XML representative: '+r.Name);
  const a=candidates[0];
  if(reserved.has(a.id))return reject('XML representative reused: '+r.Name);
  reserved.add(a.id);anchors.push(a);
 }
 const slots=[];
 for(const [i,r] of rows.entries()){
  const a=anchors[i],ids=[...by.values()].filter(p=>!reserved.has(p.id)&&compatible(a,p)&&rowFits(r,p)).map(p=>p.id);
  for(let n=1;n<r.Quantity;n++)slots.push({row:i,ids});
 }
 const allocation=match(slots);
 if(!allocation)return reject('Missing or incompatible grouped panel profile / local drilling.');
 // Test all selected row/part edges, excluding all interchangeable slots
 // of that row at once. An alternate perfect allocation is ambiguity.
 for(const [i,id] of allocation.entries())if(match(slots,(row,other)=>row===slots[i].row&&other===id))
  return reject('Ambiguous allocation of equivalent model panels to XML rows.');
 const assigned=anchors.map(a=>[a.id]);
 allocation.forEach((id,i)=>assigned[slots[i].row].push(id));
 const seen=new Set(),positions=new Map();
 for(const [i,ids] of assigned.entries()){
  for(const id of ids){
   if(seen.has(id))return reject('Model part used more than once.');
   seen.add(id);
  }
  for(const a of ids)for(const b of ids)if(!compatible(by.get(a),by.get(b)))
   return reject('Grouped model profiles are not pairwise equivalent.');
  const samePosition=positions.get(rows[i].Position)??[];
  for(const a of ids)for(const b of samePosition)if(!compatible(by.get(a),by.get(b)))
   return reject('One exported position groups incompatible model profiles.');
  positions.set(rows[i].Position,[...samePosition,...ids]);
 }
 if(seen.size!==panels.length)return reject('Unmatched model panel inventory.');
 return {ok:true,issues:[],rows:assigned.map(ids=>({ids,modelArticlePositions:ids.map(id=>by.get(id).articlePosition)}))};
}
