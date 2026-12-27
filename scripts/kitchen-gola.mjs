import {kitchenKeepouts,roofDropMm,verifyKitchenHardware} from './kitchen-carcass.mjs';
import {grooveRole,operationSign,usesOperationSigns} from './panel-finish-geometry.mjs';

// Cabinet Y is measured from the floor of this module, Z inward from its
// leading edge. minWebMm is a design constraint, not a load rating.
const mm=n=>Math.round(n*1000)/1000;
const eq=(x,y)=>Number.isFinite(x) && Number.isFinite(y) && Math.abs(x-y)<1e-7;
const same=(a,b)=>a?.length===3 && b.every((x,i)=>eq(x,a[i]));
const host=p=>p.role==='side'||p.role==='partition';
function check(ok,why) {
  if (!ok) throw Error('Gola: '+why);
}
function profiles(gola) {
  return [...(gola.top?[gola.top]:[]),...(gola.middle??[])];
}
function checkDimensions(g) {
  const size=n=>Number.isFinite(n) && n>0 && n<=3000 && n===mm(n);
  const strict=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).every(k=>keys.includes(k));
  check(strict(g,['top','middle','minWebMm']) && size(g.minWebMm) &&
    (g.top!==undefined || g.middle!==undefined) && g.top!==null &&
    (g.middle===undefined || (Array.isArray(g.middle) && g.middle.length>=1 && g.middle.length<=11)),
    'invalid channel specification');
  for (const p of profiles(g)) {
    const top=p===g.top;
    const keys=['heightMm','depthMm','wallMm','notchDepthMm','notchHeightMm',
      ...(top?['frontDropMm']:['centerYmm','frontGapMm'])];
    check(strict(p,keys) && keys.every(k=>size(p[k])) &&
      p.notchDepthMm>=p.depthMm && p.notchHeightMm>=p.heightMm && p.depthMm>p.wallMm &&
      (top ? p.frontDropMm>p.wallMm && p.frontDropMm<p.heightMm :
        mm(p.frontGapMm+2*p.wallMm)<=p.heightMm &&
        [p.frontGapMm,p.notchHeightMm,p.heightMm].every(n=>Math.round(n*1000)%2===0)),
      'invalid profile, notch or grip dimensions');
  }
}

// A continuous channel needs an accessible mouth in each overlay column.
// Existing drawer front heights are finished sizes, never silently trimmed.
function checkGrips(gola,fronts,H) {
  check(fronts.length,'overlay fronts required');
  for (const x of new Set(fronts.map(p=>p.x))) {
    const column=fronts.filter(p=>p.x===x);
    const drop=gola.top?.frontDropMm;
    if (drop!==undefined) check(eq(Math.max(...column.map(p=>p.hi)),H-drop),'upper front drop');
    for (const {centerYmm,frontGapMm} of gola.middle??[]) {
      const lo=centerYmm-frontGapMm/2, hi=centerYmm+frontGapMm/2;
      check(column.some(p=>eq(p.hi,lo)) && column.some(p=>eq(p.lo,hi)) &&
        column.every(p=>p.hi<=lo+1e-7 || p.lo>=hi-1e-7),'middle grip gap');
    }
  }
}

// AddCut profile width is the vertical notch opening. Its trajectory runs
// along panel X, reflecting at compilation when the front points toward +Z.
export function planGola(gola,panels,heightMm,widthMm) {
  checkDimensions(gola);
  checkGrips(gola,panels.filter(p=>p.role==='door' || p.role==='drawer-facade' && p.originMm.z<0)
    .map(({originMm:o,sizeMm:s})=>({x:o.x,lo:o.y,hi:o.y+s.y})),heightMm);
  const cuts=[];
  const back=panels.find(p=>p.role==='back');
  for (const channel of profiles(gola)) {
    const top=channel===gola.top;
    const {notchDepthMm:d,notchHeightMm:h,centerYmm:y}=channel;
    const lo=mm(top?heightMm-h:y-h/2), hi=mm(top?heightMm:y+h/2);
    for (const part of panels) {
      const {originMm:o,sizeMm:s}=part;
      if (!host(part)) {
        const intrusion=o.x<widthMm && o.x+s.x>0 && o.z<d && mm(o.z+s.z)>0 &&
          o.y<hi && mm(o.y+s.y)>lo;
        check(!intrusion,'channel obstructed by '+part.id);
        continue;
      }
      const end=mm(o.y+s.y), cutEnd=top?end:hi;
      const w=mm(cutEnd-lo),t=s.x;
      check(o.z===0 && w>0 && cutEnd<=hi && mm(lo-o.y)>=gola.minWebMm &&
        (top || mm(end-hi)>=gola.minWebMm) &&
        mm(Math.min(s.z,back?.originMm.z??s.z)-d)>=gola.minWebMm,'insufficient web on '+part.id);
      for (const other of cuts) if (other.panelId===part.id) {
        check(mm(Math.max(lo-other.worldMaxMm[1],other.worldMinMm[1]-cutEnd))>=gola.minWebMm,
          'web between notches on '+part.id);
      }
      const kind=top?'L':'C';
      const opId=top?'gola-L':'gola-C'+(gola.middle.indexOf(channel)+1);
      cuts.push({panelId:part.id,role:'gola',opId,through:true,name:'Gola '+kind,
        sign:['GOLA',kind,mm(lo-o.y),w,d,t].join('-'),
        widthMm:w,depthMm:t,rearOffsetMm:mm(s.z-d),stopped:true,
        worldMinMm:[o.x,lo,0],worldMaxMm:[o.x+t,cutEnd,d]});
    }
  }
  return cuts;
}

// Independent admission in the unrotated frame. Bind the full inventory,
// both world limits, local cutter trajectory and the signed XML operation.
export function verifyGola(asm,frontPlusZ) {
  const s=asm.spec, g=s?.gola;
  const carriers=asm.panels.filter(host);
  const drawers=[s,...(s?.sections??[])].flatMap(sec=>sec?.drawers??[]);
  const through=p=>(p.grooves??[]).filter(c=>c.through===true && grooveRole(c)!=='cable-entry');
  if (g===undefined) {
    check(!drawers.some(d=>d.front?.adapter!==undefined),'unexpected drawer adapter');
    check(!carriers.some(p=>through(p).length),'unexpected notch');
    return;
  }
  checkDimensions(g);
  const {panelThicknessMm:t,widthMm:W,heightMm:H,depthMm:D}=s;
  const [bx,by,bz]=asm.blockOriginMm;
  const front=bz+(frontPlusZ?D:0);
  const plinth=s.plinth?.heightMm??0;
  const sideY=by+(s.plinth?.sideMode==='under-sides'?plinth:0);
  const datums=new Map([['side-left',[bx,sideY,by+H]],['side-right',[bx+W-t,sideY,by+H]]]);
  let edge=bx;
  for (const [i,section] of (s.sections??[]).entries()) {
    edge+=t+section.openingWidthMm;
    if (i===s.sections.length-1) check(eq(edge,bx+W-t),'section width chain');
    else datums.set('partition-'+(i+1),[edge,by+plinth+t,by+H-roofDropMm(s)]);
  }
  check(carriers.length===datums.size && [...datums.keys()].every(id=>carriers.some(p=>p.panelId===id)),
    'incomplete carrier inventory');
  const overlays=asm.panels.filter(p=>p.role==='door' || p.role==='drawer-facade' &&
    (frontPlusZ?p.worldMinMm[2]>=front-1e-7:p.worldMaxMm[2]<=front+1e-7));
  checkGrips(g,overlays.map(p=>({x:p.worldMinMm[0],lo:p.worldMinMm[1]-by,hi:p.worldMaxMm[1]-by})),H);
  for (const dr of drawers) {
    if (!dr.front) continue;
    const p=(dr.front.mode==='overlay'?overlays:asm.panels).find(p=>p.panelId===dr.id+'-facade');
    check(p && eq(p.worldMinMm[1],by+dr.front.bottomYmm) &&
      eq(p.worldMaxMm[1],by+dr.front.bottomYmm+dr.front.heightMm),'drawer facade height mismatch');
    const wall=asm.panels.find(p=>p.panelId===dr.id+'-front');
    check(wall && eq(wall.worldMinMm[1],by+dr.boxBottomYmm+dr.bottomRecessMm+dr.bottomThicknessMm) &&
      eq(wall.worldMaxMm[1],by+dr.boxBottomYmm+dr.boxHeightMm),'drawer front wall height mismatch');
    const adapter=dr.front.adapter;
    if (adapter!==undefined) {
      const inside=(panel,y)=>Number.isFinite(y) && y===mm(y) &&
        mm(panel.worldMinMm[1]-by)<y && y<mm(panel.worldMaxMm[1]-by);
      check(dr.front.mode==='overlay' && typeof adapter?.article==='string' &&
        adapter.article.trim().length>0 && adapter.article.length<=64 &&
        inside(p,adapter.facadeYmm) && inside(wall,adapter.wallYmm),'invalid drawer adapter anchors');
    } else check(mm(Math.min(wall.worldMaxMm[1],p.worldMaxMm[1])-Math.max(wall.worldMinMm[1],p.worldMinMm[1]))>0,
      'drawer facade does not overlap front wall');
  }
  const back=s.back;
  const usable=D-(back?.mode==='grooved'?back.rearOffsetMm+(back.grooveWidthMm??back.thicknessMm)
    :back?.mode==='inset'?back.thicknessMm:s.top?.rear?.orientation==='vertical'?s.top.rear.thicknessMm:0);
  const expected=profiles(g).sort((a,b)=>(a.centerYmm??H)-(b.centerYmm??H));
  for (const p of carriers) {
    const [x0,y0,z0]=p.worldMinMm,[x1,y1,z1]=p.worldMaxMm;
    const depth=p.role==='side'?D:usable;
    check(same(p.localX,[0,0,1]) && same(p.localY,[0,1,0]) && same(p.localZ,[-1,0,0]) &&
      eq(frontPlusZ?z1:z0,front) && eq(p.frontPlaneZ,front) && eq(z1-z0,depth) &&
      eq(x1-x0,t) && eq(p.finishedThicknessMm,t) && same([x0,y0,y1],datums.get(p.panelId)),
      'carrier frame '+p.panelId);
    const cuts=through(p).sort((a,b)=>a.worldMinMm[1]-b.worldMinMm[1]);
    check(cuts.length===expected.length,'notch inventory '+p.panelId);
    const rear=(p.grooves??[]).filter(q=>!q.through && q.role!=='led' && q.role!=='cable-entry');
    check(rear.length===Number(p.role==='side' && back?.mode==='grooved'),'unexpected carrier machining');
    if (back?.mode==='grooved' && rear.length) {
      const slot=rear[0], width=back.grooveWidthMm??back.thicknessMm;
      const center=(frontPlusZ?back.rearOffsetMm:usable)+width/2;
      check(slot.axis===1 && eq(slot.centerMm,center) &&
        eq(slot.worldMinMm[2],z0+center-width/2) && eq(slot.worldMaxMm[2],z0+center+width/2),
        'rear groove datum '+p.panelId);
    }
    const rearLimit=Math.min(usable,...rear.map(q=>frontPlusZ?front-q.worldMaxMm[2]:q.worldMinMm[2]-front));
    let last=y0;
    for (const [i,c] of cuts.entries()) {
      const spec=expected[i], top=spec===g.top, kind=top?'L':'C';
      const lo=by+(top?H-spec.notchHeightMm:spec.centerYmm-spec.notchHeightMm/2);
      const hi=top?y1:lo+spec.notchHeightMm;
      const d=spec.notchDepthMm, a=frontPlusZ?depth-d:0, b=frontPlusZ?depth:d;
      const sign=usesOperationSigns(p.grooves) ? operationSign(c) :
        ['GOLA',kind,mm(lo-y0),mm(hi-lo),d,t].join('-')+'-X'+mm(a);
      check(grooveRole(c)==='gola' && (c.opId===undefined ||
        c.opId===(top?'gola-L':'gola-C'+(g.middle.indexOf(spec)+1))),'notch identity '+p.panelId);
      check(mm(lo-last)>=g.minWebMm && mm(rearLimit-d)>=g.minWebMm &&
        (top || mm(y1-hi)>=g.minWebMm) && hi>lo && hi<=by+H+1e-7,'insufficient remaining web '+p.panelId);
      check(c.name==='Gola '+kind && c.sign===sign && c.axis===0 && c.highFace===true && c.stopped===true &&
        eq(c.widthMm,hi-lo) && eq(c.depthMm,t) && eq(c.centerMm,(lo+hi)/2-y0) &&
        eq(c.startMm,a) && eq(c.endMm,b) &&
        same(c.worldMinMm,[x0,lo,z0+a]) && same(c.worldMaxMm,[x1,hi,z0+b]),'notch mismatch '+p.panelId);
      last=hi;
    }
  }
}

// Profiles are purchased linear stock without a claimed catalog attachment.
// Split the metal into disjoint prisms for motion. Closed-state checks also
// reserve the mouth and insertion envelope for machining and finger access.
function channelBoxes(asm,clearance) {
  const g=asm.spec?.gola;
  if (!g) return [];
  const side=asm.panels.find(p=>p.panelId==='side-left');
  const k=asm.quarterTurn?0:2, front=side.frontPlaneZ;
  const dir=eq(front,side.worldMaxMm[k])?-1:1;
  const w=asm.spec.widthMm, axis=2-k, x=asm.blockOriginMm[axis];
  const x1=x+(asm.quarterTurn===1?-w:w);
  const outside=Math.min(0,...asm.panels.filter(p=>p.role==='door' || p.role==='drawer-facade')
    .map(p=>dir*((dir>0?p.worldMinMm:p.worldMaxMm)[k]-front)));
  const bounds=(id,lo,hi,start,end)=>{
    const a=[0,mm(asm.blockOriginMm[1]+lo),0],b=[0,mm(asm.blockOriginMm[1]+hi),0];
    a[axis]=mm(Math.min(x,x1)); b[axis]=mm(Math.max(x,x1));
    a[k]=mm(front+dir*(dir>0?start:end)); b[k]=mm(front+dir*(dir>0?end:start));
    return {id,minMm:a,maxMm:b};
  };
  return profiles(g).flatMap((p,i)=>{
    const top=p===g.top;
    const id=asm.id+'/gola/'+(top?'L':'C'+(g.top?i:i+1));
    const h=clearance?p.notchHeightMm:p.heightMm;
    const hi=top?asm.spec.heightMm:p.centerYmm+h/2, lo=hi-h;
    if (clearance) {
      const boxes=[bounds(id,lo,hi,0,p.notchDepthMm)];
      const mouth=top?hi:p.centerYmm+p.frontGapMm/2;
      if (outside<0) boxes.push(bounds(id+'/grip',mouth-(top?p.frontDropMm:p.frontGapMm),mouth,outside,0));
      return boxes;
    }
    const d=p.depthMm,t=p.wallMm;
    return [bounds(id+'/web',lo,hi,d-t,d),bounds(id+'/top',hi-t,hi,0,d-t),
      ...(top?[]:[bounds(id+'/bottom',lo,lo+t,0,d-t)])];
  });
}

export function golaObstacles(asm,clearance=false) {
  return channelBoxes(asm,clearance);
}

export function verifyGolaClearance(recipe,actualFittings) {
  const zones=recipe.assemblies.flatMap(a=>channelBoxes(a,true).map(b=>({...b,owner:a})));
  if (!zones.length) return;
  verifyKitchenHardware(recipe,zones.map(({id,minMm:min,maxMm:max})=>({id,min,max})),actualFittings,recipe.roomEnvelope);
  if (actualFittings!==undefined) return;
  const openings=kitchenKeepouts(recipe);
  for (const q of zones) {
    const overlaps=(lo,hi)=>lo.every((v,k)=>v<q.maxMm[k]-1e-7 && hi[k]>q.minMm[k]+1e-7);
    for (const asm of recipe.assemblies) for (const p of asm.panels) {
      if (asm===q.owner && host(p)) continue; // verifyGola checks the exact removal
      check(!overlaps(p.worldMinMm,p.worldMaxMm),'obstructed '+q.id+' by '+p.identity);
    }
    for (const other of zones) if (other!==q) check(!overlaps(other.minMm,other.maxMm),'overlapping channels');
    for (const {min,max,id} of openings) check(!overlaps(min,max),'channel obstructs '+id);
  }
}
