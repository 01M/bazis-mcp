// Compare the measured preview with nominal probe placements, never native evidence.
import {roofDropMm} from './kitchen-carcass.mjs';
const axes=['x','y','z'];
function um(n){
  const u=Math.round(n*1000);
  if(!Number.isFinite(n)||Math.abs(n)>1000000||Math.abs(n*1000-u)>1e-6)
    throw Error('Expected finite micrometre coordinates');
  return u;
}
function vector(a){
  if(!Array.isArray(a)||a.length!==3)throw Error('Missing coordinate triple');
  return axes.map((_,i)=>um(a[i]));
}
const xyz=p=>axes.map(k=>um(p[k]));

function doorFrontUm(doors) {
  if (!doors) return null;
  if (doors === 'overlay-double16') return { thickness: 16000, gap: 2000 };
  if (typeof doors === 'object') return { thickness: um(doors.thicknessMm), gap: um(doors.workingGapMm ?? doors.gapMm ?? 2) };
  throw Error('Invalid doors specification');
}

function drawerOverlayFrontUm(body) {
  const drawers = [...(body.drawers ?? []), ...(body.sections ?? []).flatMap(s => s?.drawers ?? [])];
  if (!drawers.length) return null;
  let found = null;
  for (const dr of drawers) {
    if (dr?.front?.mode !== 'overlay') continue;
    const cur = { thickness: um(dr.front.thicknessMm), gap: um(dr.front.gapMm ?? 2) };
    if (found && (found.thickness !== cur.thickness || found.gap !== cur.gap))
      throw Error('Conflicting overlay drawer front envelopes');
    found = cur;
  }
  return found;
}

// Front dimensions and total depth have already been converted to integer micrometres.
export function measuredFrontOffsetUm(body, depth, front, key, allowSetback=false) {
  const rear = body.back === 'overlay6' ? 6 : body.back?.mode === 'overlay' ? body.back.thicknessMm : 0;
  const offset = depth - um(body.depthMm) - Math.max(um(rear),um(body.countertop?.rearMm??0)) - um(body.niche?.rearGapMm??0);
  if (offset < 0) throw Error(key+' exceeds available depth');
  const doorsFront = doorFrontUm(body.dishwasher?.facade ?? body.doors);
  const drawerFront = drawerOverlayFrontUm(body);
  if (doorsFront && drawerFront) throw Error(key+' cannot combine doors and overlay drawer fronts');
  let panelFront = doorsFront ?? drawerFront;
  for (const sec of body.sections ?? []) {
    if (!sec.doors) continue;
    if (doorsFront || drawerOverlayFrontUm(sec)) throw Error(key+' overlapping section fronts');
    const next = doorFrontUm(sec.doors);
    if (panelFront && (panelFront.thickness !== next.thickness || panelFront.gap !== next.gap))
      throw Error(key+' conflicting section front envelopes');
    panelFront = next;
  }
  if (front && panelFront && (front.thickness !== panelFront.thickness || front.gap !== panelFront.gap))
    throw Error(key+' front and doors depth mismatch');
  const requiredFront = panelFront ?? front;
  const projection=Math.max(requiredFront ? requiredFront.thickness + requiredFront.gap : 0,
    um(body.countertop?.frontMm??0))+um(body.niche?.frontGapMm??0);
  if ((requiredFront || rear || body.countertop || body.fillers || body.niche) &&
      !(allowSetback && !body.niche && offset>projection) && offset !== projection)
    throw Error(key+' front depth mismatch');
  return offset;
}

// Keep the lab probe's integer allocator intact. Resolve measured shelves from
// the top face, independently of the bottom-up elevation calculation.
export function placeMeasuredCarcass(nominal,originMm,openingsUm){
  const {heightMm,panelThicknessMm,shelfCount,plinth,sections}=nominal.spec;
  const plinthUm=um(plinth?.heightMm??0);
  const shelfTUm=um(nominal.spec.shelfThicknessMm??panelThicknessMm);
  const blockOriginMm=vector(originMm).map(n=>n/1000);
  const shift=vector(originMm).map((n,i)=>n-um(nominal.blockOriginMm[i]));
  const shelfY=new Map();
  if(openingsUm){
    if(openingsUm.length!==shelfCount+1||!openingsUm.every(n=>Number.isSafeInteger(n)&&n>0))
      throw Error('Invalid clear opening sequence');
    let cursor=um(heightMm)-um(roofDropMm(nominal.spec));
    for(let i=shelfCount;i>0;i--){
      cursor-=openingsUm[i]+shelfTUm;
      shelfY.set('shelf-'+i,cursor);
    }
    if(cursor!==openingsUm[0]+plinthUm+um(panelThicknessMm))throw Error('Shelf chain does not close');
  }
  if(Array.isArray(sections)){
    for(const s of sections){
      if(!Array.isArray(s.clearHeights))continue;
      if(s.clearHeights.length!==s.shelfCount+1)throw Error('Invalid section clear opening sequence');
      let cursor=um(heightMm)-um(roofDropMm(nominal.spec));
      for(let i=s.shelfCount;i>0;i--){
        cursor-=um(s.clearHeights[i])+shelfTUm;
        const shelf=nominal.placements.find(p=>p.panelId==='section-'+s.id+'-shelf-'+i);
        if(!shelf||um(shelf.ownerOriginMm[1])!==cursor)throw Error('Section shelf chain does not close');
      }
      if(cursor!==um(s.clearHeights[0])+plinthUm+um(panelThicknessMm))throw Error('Section shelf chain does not close');
    }
  }
  const placements=nominal.placements.map(p=>{
    const owner=vector(p.ownerOriginMm),delta=shift.slice();
    if(shelfY.has(p.panelId)){
      const y=shelfY.get(p.panelId);
      delta[1]+=y-owner[1];
      owner[1]=y;
      shelfY.delete(p.panelId);
    }
    const translate=a=>vector(a).map((n,i)=>(n+delta[i])/1000);
    return {...p,ownerOriginMm:owner.map(n=>n/1000),worldMinMm:translate(p.worldMinMm),
      worldMaxMm:translate(p.worldMaxMm),frontPlaneZ:(um(p.frontPlaneZ)+shift[2])/1000,
      ...(Array.isArray(p.grooves)?{grooves:p.grooves.map(g=>({
        ...g,worldMinMm:translate(g.worldMinMm),worldMaxMm:translate(g.worldMaxMm)
      }))}:{})};
  });
  if(shelfY.size)throw Error('Missing shelf identity');
  return {blockOriginMm,placements};
}
export function comparePanelLayout(key,boxes,front,nominal){
  const [x,y,z]=xyz(front),origin=vector(nominal.blockOriginMm);
  const pending=new Map(),deltas=[],panels=[];
  if(!boxes.length)throw Error('Empty panel set');
  for(const p of nominal.placements){
    if(typeof p.panelId!=='string'||!p.panelId||pending.has(p.panelId))throw Error('Invalid nominal ID');
    pending.set(p.panelId,p);
  }
  for(const b of boxes){
    const id=b.id.slice(key.length+1),p=pending.get(id);
    if(!b.id.startsWith(key+'/')||b.role!=='panel'||!p)throw Error('Unexpected measured panel');
    pending.delete(id);
    const [a,c,d]=xyz(b.originMm),size=xyz(b.sizeMm);
    if(size.some(n=>n<=0))throw Error('Invalid panel extent');
    const min=[a-x,c-y,z-d-size[2]],max=min.map((n,i)=>n+size[i]);
    panels.push({id,minMm:min.map(n=>n/1000),maxMm:max.map(n=>n/1000)});
    const lo=vector(p.worldMinMm),hi=vector(p.worldMaxMm);
    axes.forEach((axis,i)=>{
      if(hi[i]<=lo[i])throw Error('Invalid nominal extent');
      const lower=min[i]-(lo[i]-origin[i]),upper=max[i]-(hi[i]-origin[i]);
      if(lower!==0||upper!==0)deltas.push({id,axis,minDeltaMm:lower/1000,maxDeltaMm:upper/1000});
    });
  }
  if(pending.size)throw Error('Missing measured panel');
  return {frame:'local mm, front origin, +Z into body',panels,deltas,
    nominalBoundsMatch:deltas.length===0,nativeBuildReady:false};
}
