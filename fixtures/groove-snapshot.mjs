import {exactSnapshotFromRecipe,stockFaces} from './measured-snapshot.mjs';
import {makeAssemblyTransfer} from './measured-transfer.mjs';
import {lighting} from './wardrobe.mjs';

export function lightingSurvey() {
  const entry=makeAssemblyTransfer({id:'r/a',widthMm:800,heightMm:2350,depthMm:650,panelThicknessMm:18});
  Object.assign(entry.spec,lighting());
  return {source:'Synthetic channel dimensions',width:800,height:2450,depth:650,transfer:[entry]};
}

// Independent synthetic tessellation. Cutters are flat-ended prisms in the
// actual panel frame. An optional second diagonal avoids locking tests to
// one triangulation or vertex order.
export function grooveMesh([w,h,t],grooves,flip=false) {
  const cuts=[], vs=[];
  function rectangle(a,b,c,d) {
    if (flip) vs.push(a,b,d,b,c,d);
    else vs.push(a,b,c,a,c,d);
  }
  for (const g of grooves) {
    const {startMm:s,endMm:e,centerMm:y,widthMm:v}=g;
    const point=(l,q,z)=>g.axis===0?[l,q,z]:[q,l,z];
    const corners=[[s,y-v/2],[s,y+v/2],[e,y+v/2],[e,y-v/2]];
    const z=g.highFace?t:0, floor=z+(g.highFace?-1:1)*g.depthMm;
    const pt=(i,level)=>point(...corners[i%4],level);
    cuts.push([...pt(0,z).slice(0,2),...pt(2,z).slice(0,2),g.through?undefined:z]);
    if (!g.through) rectangle(pt(0,floor),pt(1,floor),pt(2,floor),pt(3,floor));
    for (let i=0;i<4;i++) {
      const a=pt(i,z),b=pt(i+1,z);
      if ([w,h].some((n,k)=>a[k]===b[k] && (a[k]===0 || a[k]===n))) continue;
      rectangle(a,b,pt(i+1,floor),pt(i,floor));
    }
  }
  return vs.concat(stockFaces(w,h,0,t,cuts));
}

export function grooveReceipt(recipe) {
  const inspection=exactSnapshotFromRecipe(recipe);
  for (const [i,a] of recipe.assemblies.entries()) {
    const asm=inspection.assemblies[i];
    if (a.animatedBlocks) asm.animatedBlocks=a.animatedBlocks.map(b=>({...b,hasAnimation:true,
      animation:{axisStartMm:[0,0,0],axisEndMm:[0,100,0],...b.animation}}));
    for (const [j,p] of a.panels.entries()) if (p.grooves?.length) {
      Object.assign(asm.panels[j],{
        cuts:p.grooves.length,
        cutDetails:p.grooves.map(({name,sign})=>({
          cutType:2,freeForm:true,name,sign,trajectorySegments:1,contourSegments:4
        })).reverse(),
        bevelVertices:grooveMesh(p.faceSizeMm,p.grooves)
      });
    }
  }
  return {projectId:recipe.projectId,inspection};
}
