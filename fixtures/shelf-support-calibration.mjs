import {makeAssemblyTransfer} from './measured-transfer.mjs';
import {exactSnapshotFromRecipe} from './measured-snapshot.mjs';
import {compileMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {rotateAssembly,rotateVector,rotateFitting} from '../scripts/measured-corner.mjs';
import {verifyFittingEvidence} from '../scripts/measured-fittings.mjs';

// Separate synthetic turned parts and a rectangular underside flange.
// Do not reproduce a catalog mesh or infer drilling from the mesh.
export function solid(rims) {
  const faces=[],n=rims[0].length;
  for (const [j,a] of rims.entries()) {
    const b=rims[j+1];
    if (b) for (let i=0;i<n;i++) {
      const next=(i+1)%n;
      faces.push(a[i],a[next],b[i],b[i],a[next],b[next]);
    }
    if (!j || !b) for (let i=1;i<n-1;i++)
      faces.push(a[0],a[i+(j?0:1)],a[i+(j?1:0)]);
  }
  return faces;
}

export function supportSample(gap=1,wall=16,frontFacing='+Z',turn=0,dowels=[]) {
  const id='a/b',width=632,height=820,depth=360;
  const hardwareBindings=['FLIPPER','D5-collar'].map((article,i)=>({
    id:'mount'+i,article,catalogId:'kit'+i,sha256:(i?'e':'d').repeat(64),panelId:id+'/shelf-'+(i+1),
    ...(i?{}:{diagnosticStud:'2574 50',reserveLevels:[-32,32]})
  }));
  const shelfDetails=[gap,1.25].map((sideGapMm,i)=>({identity:hardwareBindings[i].panelId,sideGapMm,
    source:'project',totalDeductionMm:2*sideGapMm,edgesMm:i?{left:.8,right:.8,front:.8,rear:.8}:
      {left:.4,right:.4,front:2,rear:.4}}));
  const transfer=[makeAssemblyTransfer({id,widthMm:width,depthMm:depth,panelThicknessMm:wall,
    clearHeights:[215,240,height-4*wall-455]})];
  const {recipe:r}=compileMeasuredDraftRecipe({source:'synthetic',width,height,depth,hardwareBindings,
    orderScope:'calibration',fittings:dowels,shelfDetails,transfer},{frontFacing});
  const snapshot=exactSnapshotFromRecipe(r);
  snapshot.rootCount+=8+dowels.length;
  snapshot.calculatedHoles=12+2*dowels.length;
  snapshot.bores=[];
  snapshot.fittings=r.fittings.map(f=>{
    if (f.kind==='dowel') {
      snapshot.bores.push(...f.bores.map(b=>({...b,fittingId:f.id})));
      return {id:f.id,name:'dowel',frame:'none',datumMode:f.datumMode,vertices:[],definitions:f.bores};
    }
    const smooth=f.diagnosticStud!==undefined,s=f.id.includes('left')?1:-1;
    const x=s>0?wall:width-wall,y=215+wall+(smooth?0:240+wall);
    const z=f.id.includes('front')===(frontFacing==='+Z')?depth-37:37;
    const point=(dx,dy,dz)=>rotateVector([x+s*dx,y+dy,z+s*dz],turn);
    const pose=(x,y)=>[point(x,y,0),point(x+1,y,0),point(x,y-1,0),point(x,y,-1)];
    const shaft=smooth?7:-2.5;
    const rings=smooth?[[0,4.5],[1,4.5],[1,2.9],[11,2.9]]:
      [[-8,2.5],[0,2.5],[0,3.5],[1,3.5],[1,2.5],[9,2.5]];
    const pin=solid(rings.map(([dx,r])=>Array.from({length:8},(_,i)=>
      point(dx,shaft+r*Math.cos(i*Math.PI/4),r*Math.sin(i*Math.PI/4)))));
    const side={at:point(0,shaft,0),axis:rotateVector([-s,0,0],turn),d:5,t:smooth?13:9,drillMode:smooth?0:2};
    snapshot.bores.push({...side,panelId:f.panelIds[0],fittingId:f.id,drillMode:2});
    const item={id:f.id,frame:'global',datumMode:'faceFace',float32Source:true,pose:pose(0,0)};
    if (!smooth) return {...item,name:'Полкодержатель D5 никель\r16',resolvedDatumMode:'faceFace',vertices:pin,definitions:[side],
      rawDefinitions:[{...side,at:[0,2.5,0],axis:[-1,0,0]}]};
    const pocket={at:point(6.5,0,0),axis:[0,1,0],d:15,t:12,drillMode:2};
    snapshot.bores.push({...pocket,panelId:f.panelIds[1],fittingId:f.id});
    const plate=solid([0,15].map(a=>[point(a,0,-9),point(a,0,9),point(a,-1.2,9),point(a,-1.2,-9)]));
    const mount={parentIndex:0,kind:'fastener',carrier:true,boreCount:1};
    return {...item,assembly:'composite',carrierCount:2,vertices:[...plate,...pin],definitions:[pocket,side],
      rawDefinitions:[{...pocket,at:[6.5,0,0],axis:[0,-1,0]},{...side,at:[0,0,0],axis:[0,0,-1]}],
      members:[{kind:'assembly',parentIndex:null,carrier:false,boreCount:0,name:'kit',firstTriangle:0,triangleCount:0},
        {...mount,name:'2574 20',firstTriangle:0,triangleCount:plate.length/3,pose:pose(0,0)},
        {...mount,name:'2574 50',firstTriangle:plate.length/3,triangleCount:pin.length/3,
          pose:[side.at,point(0,7,1),point(0,6,0),point(1,7,0)]}]};
  });
  snapshot.bores=structuredClone(snapshot.bores);
  if (turn) {
    r.assemblies=r.assemblies.map(a=>rotateAssembly(a,turn));
    r.fittings=r.fittings.map(f=>rotateFitting(f,turn));
  }
  const inspect=()=>verifyFittingEvidence(r.fittings,r.assemblies,snapshot.fittings,snapshot.bores);
  const read=()=>verifyMeasuredDraftReadback(r,{...snapshot,placement:inspect()});
  return {r,snapshot,inspect,read};
}
