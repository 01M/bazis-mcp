// Deliberate diagnostic policy: structural rear overlay MDF16, not the
// existing nominal 6 mm back. Reorient only the accepted rigid dowel.
import {boreFitsPanel,verifyJointBores} from './reference-joints.mjs';
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
const v3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const add=(a,b)=>a.map((n,i)=>n+b[i]),mul=(a,n)=>a.map(x=>x*n);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const rearPolicy='calibrated-rear-overlay16-v1';
export const rearPanelId='rear-overlay16';
export function verifyCombinedBlindBores(panels,existing,added){
 const checkPanel=p=>p&&typeof p.id==='string'&&v3(p.bounds?.min)&&v3(p.bounds?.max)&&p.bounds.max.every((x,i)=>x>p.bounds.min[i]);
 check(Array.isArray(panels)&&panels.every(checkPanel)&&new Set(panels.map(p=>p.id)).size===panels.length,'Invalid combined panel inventory.');
 const byId=new Map(panels.map(p=>[p.id,p])),volumes=[];
 const overlap=(a,b)=>a.min.every((x,i)=>Math.min(a.max[i],b.max[i])-Math.max(x,b.min[i])>0.001);
 for(const [i,p] of panels.entries())check(!panels.slice(0,i).some(q=>overlap(p.bounds,q.bounds)),'Overlapping combined panel geometry.');
 for(const h of [...existing,...added]){
  const p=byId.get(h.panelId);check(p&&boreFitsPanel(h,p),'Blind bore outside its target body: '+h.panelId);
  const tip=add(h.position,mul(h.direction,h.depthMm)),r=h.diameterMm/2,
   a={id:h.panelId,min:h.position.map((x,i)=>Math.min(x,tip[i])-(near(h.direction[i],0)?r:0)),
    max:h.position.map((x,i)=>Math.max(x,tip[i])+(near(h.direction[i],0)?r:0))};
  check(!panels.some(q=>q.id!==a.id&&overlap(a,q.bounds))&&!volumes.some(q=>q.id===a.id&&overlap(a,q)),
   'Combined machining volume conflict: '+h.panelId);
  volumes.push(a);
 }
 return true;
}
export function compileRearSection(plan,inspection,source){
 check([4,5].includes(plan?.schemaVersion)&&plan.calibrationId===source?.file?.sha256&&
  inspection?.attachmentVerified===true&&inspection.fixtureFree===true&&inspection.positionsVerified===true&&
  inspection.calibrationId===plan.calibrationId&&inspection.panelEvidence?.length===plan.panels&&
  inspection.bores?.length===plan.calculatedHoles&&Array.isArray(source.selected)&&source.selected.length===2,
  'Rear extension requires verified joined section and exact accepted dowel source.');
 const {widthMm:W,heightMm:H,depthMm:D,panelThicknessMm:t}=plan.spec;
 check([W,H,D].every(n=>Number.isSafeInteger(n)&&n>0)&&t===16,'Unsupported rear geometry.');
 const panels=inspection.panelEvidence.map(p=>({id:p.panelId,bounds:{min:p.boundsMin,max:p.boundsMax},material:p.material,thickness:p.thickness}));
 const rear={id:rearPanelId,bounds:{min:[0,0,D],max:[W,H,D+16]},material:'МДФ тестовый 16 мм\rLAB-MDF16',thickness:16};
 check(!panels.some(p=>p.id===rear.id),'Rear panel already exists.');
 const supports=panels.filter(p=>near(p.bounds.max[2],D));
 check(supports.length===(plan.carcassPanels??plan.panels)&&supports.every(p=>p.material===rear.material&&p.thickness===16),
  'Rear support stock or full carcass contact inventory differs.');
 const representation={kind:'native-drilling-only',holeDefinitionCount:2,
  mesh:{method:'native-triangle-vertices-v1',triangles:0,surfaces:0,rawBounds:null,
   sha256:'4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945'}};
 const donors=source.selected.map((c,i)=>{
  const f=c.fitting,id='joint-1-'+(i+1);
  check(c.source?.fittingId===id&&c.source.componentId===source.file.sha256&&f?.name==='Шкант 8х30'&&f.datumMode===3&&
   equivalent(f.size,[32,8,8])&&equivalent(f.holeDefinitions,[
    {position:[16.5,0,0],direction:[1,0,0],diameterMm:8,depthMm:22,drillMode:2},
    {position:[16.5,0,0],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2}]),'Unexpected accepted rear dowel source.');
  return {id,fitting:f,representation};
 });
 const recipes=[],N=[0,0,-1];
 for(const p of supports){
  const {min,max}=p.bounds,thin=[0,1].filter(i=>near(max[i]-min[i],16));
  check(thin.length===1&&max[2]-min[2]>=22,'Rear contact is not a full MDF16 edge.');
  const t=thin[0],along=1-t,S=along===0?[1,0,0]:[0,1,0],T=cross(S,N);
  for(const [i,site] of [72,296].entries()){
   const q=min.slice();q[t]=(min[t]+max[t])/2+0.25*T[t];q[along]+=site;q[2]=D;
   const o=add(q,mul(N,-16.5)),id='rear-joint:'+p.id+':'+(i+1);
   const fitting={...donors[i].fitting,pose:[o,add(o,N),add(o,T),add(o,S)],
    bounds:{min:[q[0]-4,q[1]-4,D-22],max:[q[0]+4,q[1]+4,D+10]}};
   const bore=(panelId,direction,depthMm)=>({panelId,fittingId:id,position:q,direction,diameterMm:8,depthMm,drillMode:2});
   recipes.push({fittingId:id,source:{family:'section-dowel-calibration',componentId:source.file.sha256,fittingId:donors[i].id},
    receiverPanelId:rear.id,edgePanelId:p.id,fitting,bores:[bore(rear.id,[0,0,1],10),bore(p.id,N,22)],nativeMountVerified:false,engineeringApproved:false});
  }
 }
 const bores=recipes.flatMap(r=>r.bores);
 verifyCombinedBlindBores([...panels,rear],inspection.bores,bores);
 return {schemaVersion:1,policy:rearPolicy,calibrationId:source.file.sha256,panel:rear,contacts:supports.map(p=>p.id),
  donors,recipes,bores,nativeMountVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
}
export function verifyRearDrilling(recipe,actual){verifyJointBores(actual,recipe.bores);return true;}
