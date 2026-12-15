// Independent synthetic witness based on the observed local drilling-only
// form, never a customer B3D or copied private report.
import {createHash} from 'node:crypto';
import {draftFixtureLayout,nativeSectionFixture} from './sectioned-native.mjs';
export const calibrationFile={bytes:Buffer.byteLength('BZ85 synthetic accepted dowel calibration'),
 sha256:createHash('sha256').update('BZ85 synthetic accepted dowel calibration').digest('hex')};
export const representation={kind:'native-drilling-only',holeDefinitionCount:2,
 mesh:{method:'native-triangle-vertices-v1',triangles:0,surfaces:0,rawBounds:null,
 sha256:'4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945'}};
const definitions=[
 {position:[16.5,0,0],direction:[1,0,0],diameterMm:8,depthMm:22,drillMode:2},
 {position:[16.5,0,0],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2}];
function fitting(point,N,T){
 const origin=point.map((x,i)=>x-16.5*N[i]),shift=v=>origin.map((x,i)=>x+v[i]);
 const min=point.map((x,i)=>N[i]?x+Math.min(-10*N[i],22*N[i]):x-4),
  max=point.map((x,i)=>N[i]?x+Math.max(-10*N[i],22*N[i]):x+4);
 return {name:'Шкант 8х30',size:[32,8,8],bounds:{min,max},pose:[origin,shift(N),shift(T),shift([0,0,1])],
  holeDefinitions:definitions,datumMode:3};
}
const donors=[72,296].map((z,i)=>({id:'joint-1-'+(i+1),fitting:fitting([16,8.25,z],[1,0,0],[0,1,0]),representation}));
export function joinedFixtureRecipe(base=draftFixtureLayout()){
 const ps=base.layout.placements.map(p=>({id:p.panelId,axis:p.localZ[0]?0:1,
  min:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],max:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]}));
 const contacts=[],recipes=[];
 for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
  const a=ps[i],b=ps[j];if(a.axis===b.axis)continue;
  const n=[0,1].find(k=>a.max[k]===b.min[k]||b.max[k]===a.min[k]);if(n===undefined)continue;
  const receiver=a.axis===n?a:b,edge=receiver===a?b:a,t=edge.axis;
  if(edge.min[t]<receiver.min[t]||edge.max[t]>receiver.max[t])continue;
  const z=Math.max(a.min[2],b.min[2]);if(Math.min(a.max[2],b.max[2])<=z)continue;
  contacts.push([a.id,b.id]);
  const sign=receiver.max[n]===edge.min[n]?1:-1,N=n===0?[sign,0,0]:[0,sign,0],T=[-N[1],N[0],0];
  for(const [k,site] of [72,296].entries()){
   const point=[0,0,z+site];point[n]=sign===1?receiver.max[n]:receiver.min[n];point[t]=(edge.min[t]+edge.max[t])/2+0.25*T[t];
   const id='joint-'+contacts.length+'-'+(k+1),bores=[{panelId:receiver.id,depthMm:10,direction:N.map(x=>-x)},
    {panelId:edge.id,depthMm:22,direction:N}].map(h=>({...h,position:point,fittingId:id,diameterMm:8,drillMode:2}));
   recipes.push({schemaVersion:1,source:{family:'section-dowel-calibration',componentId:calibrationFile.sha256,fittingId:donors[k].id},
    fittingId:id,receiverPanelId:receiver.id,edgePanelId:edge.id,fitting:fitting(point,N,T),bores,nativeMountVerified:false,engineeringApproved:false});
  }
 }
 const bores=recipes.flatMap(r=>r.bores),plan={...base.plan,schemaVersion:4,jointPolicy:'calibrated-dowel8x30-v1',
  calibrationId:calibrationFile.sha256,contacts:contacts.length,fittings:recipes.length,calculatedHoles:bores.length};
 return JSON.parse(JSON.stringify({plan,layout:base.layout,jointRecipe:{contacts,recipes,bores,donors}}));
}
export function syntheticAcceptedCalibration(){
 const f=nativeSectionFixture(joinedFixtureRecipe()),r=f.run();
 return JSON.parse(JSON.stringify({status:'DowelCalibrationCompleted',policy:'bare-mdf16-dowel8x30-v1',restored:true,
  contacts:12,plannedFittings:24,plannedHoles:48,nativeMountVerified:true,physicalMeshVerified:false,published:false,
  engineeringApproved:false,manufacturingBlankSizesVerified:false,donorRepresentations:[{id:'one',...representation},{id:'two',...representation}],
  candidateFile:calibrationFile,lastDrilling:{expected:48,actual:48,missing:[],extra:[]},inspection:r.inspection}));
}
