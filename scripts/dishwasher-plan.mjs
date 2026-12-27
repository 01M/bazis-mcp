// Coordinates before the measured reflection. Equipment occupies a clear bay,
// so only its applied front is a new panel. Spanning stock is cut once.
import {checkDishwasher} from './dishwasher.mjs';

const mm=n=>Math.round(n*1000)/1000;

export function dishwasherPlan(s) {
  checkDishwasher(s);
  const {facade:f}=s.dishwasher, y=mm(s.plinth.heightMm+f.bottomGapMm);
  return {panels:[{id:'dishwasher-facade',role:'dishwasher-facade',
    originMm:{x:f.sideGapMm,y,z:mm(-f.gapMm-f.thicknessMm)},
    sizeMm:{x:mm(s.widthMm-2*f.sideGapMm),y:mm(s.heightMm-y-f.topGapMm),z:f.thicknessMm}}]};
}

export function spanDishwashers(row,boxes,anchor) {
  const bases=row.filter(a=>a.layout.blockOriginMm[1]===0)
    .sort((a,b)=>a.layout.blockOriginMm[0]-b.layout.blockOriginMm[0]);
  const used=new Set();
  for (const [i,unit] of bases.entries()) {
    const d=unit.spec.dishwasher;
    if (!d) continue;
    const left=bases[i-1],right=bases[i+1];
    if (!left || !right || [left,right].some(a=>used.has(a) || a.spec.dishwasher ||
      a.spec.applianceStack || a.spec.niche || a.spec.fillers || !a.spec.countertop ||
      a.spec.plinth?.sideMode!=='under-sides')) throw Error('Dishwasher requires two adjacent supporting bases');
    used.add(left);
    used.add(right);
    const owner=right.id===anchor?right:left;
    const ids=[left.id,unit.id,right.id];
    const [x,,z]=unit.layout.blockOriginMm,w=unit.spec.widthMm;
    for (const id of ['countertop','plinth']) {
      const pair=[left,right].map(a=>a.layout.placements.find(p=>p.panelId===id));
      const [a,b]=pair;
      if (a.worldMaxMm[0]!==x || b.worldMinMm[0]!==x+w ||
          [1,2].some(k=>a.worldMinMm[k]!==b.worldMinMm[k] || a.worldMaxMm[k]!==b.worldMaxMm[k]))
        throw Error('Dishwasher gap or shared surface mismatch');
      const min=a.worldMinMm,max=b.worldMaxMm;
      const length=max[0]-min[0], origin=owner.layout.blockOriginMm;
      // A cut on the second support is signed from the actual stock edge.
      const grooves=pair.flatMap(p=>(p.grooves??[]).map(g=>{
        const shift=p.worldMinMm[0]-min[0];
        return shift?{...g,role:'countertop',opId:'right-'+(g.opId??'countertop-'+g.name.slice(7)),
          sign:g.sign+'-X'+mm(g.worldMinMm[0]-min[0])}:g;
      }));
      if (id==='plinth' && d.plinthDropMm) {
        const h=d.plinthDropMm;
        grooves.push({through:true,role:'dishwasher',opId:'dishwasher',sign:['DW',x-min[0],w,h,a.faceSizeMm[2]].join('-'),
          name:'Dishwasher relief',depthMm:a.faceSizeMm[2],widthMm:h,
          worldMinMm:[x,mm(max[1]-h),min[2]],worldMaxMm:[x+w,max[1],max[2]]});
      }
      const panel={...a,worldMaxMm:max,sharedAssemblyIds:ids,
        ownerOriginMm:[min[0]-origin[0],a.ownerOriginMm[1],a.ownerOriginMm[2]],
        faceSizeMm:[length,...a.faceSizeMm.slice(1)],...(grooves.length?{grooves}:{})};
      const box=boxes.find(p=>p.id===left.id+'/'+id);
      box.id=owner.id+'/'+id;
      box.sizeMm={...box.sizeMm,x:length};
      boxes.splice(boxes.findIndex(p=>p!==box && p.id===right.id+'/'+id),1);
      for (const entry of [left,right]) {
        entry.layout.placements=entry.layout.placements.filter(p=>p.panelId!==id);
        entry.panels=entry.panels.filter(p=>p.id!==id);
      }
      owner.layout.placements.push(panel);
      owner.panels.push({id,minMm:min.map((n,k)=>n-origin[k]),maxMm:max.map((n,k)=>n-origin[k])});
      if (id==='plinth' && min[2]!==z+unit.spec.plinth.frontInsetMm)
        throw Error('Dishwasher plinth setback mismatch');
    }
  }
}
