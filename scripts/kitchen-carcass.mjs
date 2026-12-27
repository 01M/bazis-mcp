// Admission is independent of the TypeScript planner and runs in the native bundle.
import {rotateVector} from './measured-corner.mjs';
import {prepareMesh} from './mesh-collisions.mjs';
import {movingEnvelope} from './opening-kinematics.mjs';

export function roofDropMm({top,panelThicknessMm}) {
  if (!top) return panelThicknessMm;
  return top.rear.orientation==='horizontal'
    ? Math.max(top.front.thicknessMm,top.rear.thicknessMm) : top.front.thicknessMm;
}

function kitchenCheck(ok,reason) {
  if (!ok) throw Error('Kitchen carcass: '+reason);
}

// Receives the unturned cabinet in its actual front orientation. All placements
// below use finished planes. A support is fixed and never loses a removable gap.
export function verifyKitchenCarcass(asm,frontPlusZ) {
  const s=asm.spec??{}, {top,applianceStack:stack,plinth,widthMm:W,heightMm:H,depthMm:D,panelThicknessMm:t}=s;
  const rails=asm.panels.filter(p=>!p.drawerId && ['rail-front','rail-rear','rail-upright'].includes(p.panelId));
  const fixed=asm.panels.filter(p=>/^(?:appliance-support|stack-back)-\d+$/.test(p.panelId));
  kitchenCheck(rails.length===(top?2:0) && (!fixed.length || stack),'unexpected rail or fixed support inventory');
  if (top===undefined && stack===undefined) return;
  kitchenCheck(Boolean(top)!==Boolean(stack) && top!==null && stack!==null,'invalid construction');
  const dim=n=>Number.isSafeInteger(n) && n>=1 && n<=3000;
  const gauge=n=>dim(n) && n<=100;
  const positive=n=>Number.isFinite(n) && n>0 && n<=3000 && Math.round(n*1000)/1000===n;
  const equal=(a,b)=>Array.isArray(a) && a.length===3 && b.every((n,i)=>Number.isFinite(a[i]) && Math.abs(a[i]-n)<1e-6);
  const bottom=plinth?.heightMm??0, width=W-2*t;
  kitchenCheck([W,H,D].every(dim) && gauge(t) && width>0 && H>bottom+t+roofDropMm(s),'invalid carcass dimensions');
  function panel(id,x,y,z,w,h,d,normal) {
    const p=asm.panels.find(v=>v.panelId===id);
    const lo=[x,y,frontPlusZ?D-z-d:z].map((n,i)=>n+asm.blockOriginMm[i]);
    const hi=[w,h,d].map((n,i)=>lo[i]+n);
    const side=normal[0]===-1;
    kitchenCheck(p && equal(p.worldMinMm,lo) && equal(p.worldMaxMm,hi) && equal(p.localZ,normal) &&
      equal(p.localX,side?[0,0,1]:[1,0,0]) && equal(p.localY,normal[1]?[0,0,-1]:[0,1,0]) &&
      !p.curve && !p.mitreCuts?.length,'incorrect position or shape of '+id);
    return p;
  }
  const start=plinth?.sideMode==='under-sides'?bottom:0;
  panel('side-left',0,start,0,t,H-start,D,[-1,0,0]);
  panel('side-right',W-t,start,0,t,H-start,D,[-1,0,0]);
  const depth=D-(stack?.shaftDepthMm??0);
  const flat=[0,1,0], vertical=[0,0,1];
  panel('bottom',t,bottom,0,width,t,depth,flat);
  if (top) {
    const {front:f,rear:r}=top, upright=r.orientation==='vertical', z=f.insetMm??0;
    const at=D-(upright?r.thicknessMm:r.depthMm);
    const captured=['inset','grooved'].includes(s.back?.mode);
    const stop=s.back?.mode==='inset'?D-s.back.thicknessMm:s.back?.mode==='grooved'
      ?D-s.back.rearOffsetMm-(s.back.grooveWidthMm??s.back.thicknessMm):D;
    kitchenCheck(top.mode==='rails' && !stack && !asm.panels.some(p=>p.panelId==='top') &&
      dim(f.depthMm) && Number.isSafeInteger(z) && z>=0 && gauge(f.thicknessMm) && gauge(r.thicknessMm) &&
      z+f.depthMm<at && (upright?dim(r.heightMm) && H-r.heightMm>=bottom+t : r.orientation==='horizontal' && dim(r.depthMm)) &&
      (!captured || (!upright && r.thicknessMm===t && roofDropMm(s)===t && at<stop)) &&
      (!s.sections || upright || f.thicknessMm===r.thicknessMm),'invalid rail configuration or opening');
    const front=panel('rail-front',t,H-f.thicknessMm,z,width,f.thicknessMm,f.depthMm,flat);
    const rear=upright?panel('rail-upright',t,H-r.heightMm,at,width,r.heightMm,r.thicknessMm,vertical)
      :panel('rail-rear',t,H-r.thicknessMm,at,width,r.thicknessMm,r.depthMm,flat);
    const banded=asm.panels.find(p=>p.panelId==='bottom').bands.length;
    kitchenCheck(front.bands.length===banded && rear.bands.length===banded &&
      (!banded || front.bands[0].edge==='front' && rear.bands[0]?.edge===(upright?'bottom':'front')),
      'rail exposed edge mismatch');
    const grooved=s.back?.mode==='grooved';
    const structural=p=>(p.grooves??[]).filter(g=>g.role!=='led' && g.role!=='cable-entry');
    kitchenCheck(!structural(front).length && structural(rear).length===Number(grooved),'unexpected rail machining');
    if (grooved) {
      const [g]=structural(rear), back=s.back;
      const edge=Math.max(0,...rear.bands.map(b=>b.thicknessMm));
      const a=frontPlusZ?back.rearOffsetMm:stop;
      const b=a+(back.grooveWidthMm??back.thicknessMm);
      const pos=(y,z)=>[t,y,z].map((v,i)=>v+asm.blockOriginMm[i]);
      const last=pos(H-t+back.grooveDepthMm,b);
      last[0]+=width;
      kitchenCheck(stop-at-edge>=4-1e-6 && !g.through && !g.highFace && g.axis===0 && !g.stopped &&
        g.startMm===0 && g.endMm===width && Math.abs(g.centerMm-(rear.worldMaxMm[2]-asm.blockOriginMm[2]-(a+b)/2))<0.00051 &&
        equal(g.worldMinMm,pos(H-t,a)) && equal(g.worldMaxMm,last),'rear rail groove datum or front lip');
    }
    return;
  }
  const st=s.shelfThicknessMm??t, bt=stack.openBackThicknessMm;
  kitchenCheck(!s.back && !s.drawers && !s.doors && !s.sections && !s.gola &&
    plinth && dim(stack.shaftDepthMm) && depth>0 && gauge(st) && Array.isArray(stack.bays) &&
    stack.bays.length===s.shelfCount+1 && stack.bays.length<=33 && stack.bays.some(b=>b.kind!=='open') &&
    (bt===undefined || gauge(bt) && stack.bays.some(b=>b.kind==='open')),'invalid appliance stack or support count');
  const inlet=stack.inletHeightMm, area=stack.minVentAreaMm2;
  kitchenCheck(positive(inlet) && inlet<bottom && Number.isFinite(area) && area>0 &&
    width*Math.round(inlet*1000)/1000>=area && width*stack.shaftDepthMm>=area &&
    plinth.frontInsetMm+(plinth.thicknessMm??t)<=depth,'blocked inlet or exhaust');
  panel('top',t,H-t,0,width,t,depth,flat);
  const ct=s.countertop;
  kitchenCheck(ct?stack.outletDepthMm===stack.shaftDepthMm && !(ct.rearMm??0) && !ct.cutouts?.length
    :stack.outletDepthMm===undefined,'worktop outlet mismatch');
  const expected=[];
  let ceiling=(H-t)*1000;
  // Reconstruct from above to catch a misplaced support even when the total closes.
  for (let i=stack.bays.length-1;i>=0;i--) {
    const bay=stack.bays[i], open=bay.kind==='open';
    kitchenCheck(['open','oven','microwave','fridge'].includes(bay.kind) && positive(bay.heightMm) &&
      positive(bay.depthMm) && bay.widthMm===width && bay.depthMm<=depth-(open?bt??0:0),'appliance opening size');
    ceiling-=Math.round(bay.heightMm*1000);
    if (open && bt) {
      const id='stack-back-'+(i+1);
      expected.push(panel(id,t,ceiling/1000,depth-bt,width,bay.heightMm,bt,vertical));
    }
    if (i) {
      ceiling-=st*1000;
      expected.push(panel('appliance-support-'+i,t,ceiling/1000,0,width,st,depth,flat));
    }
  }
  kitchenCheck(ceiling===(bottom+t)*1000 && expected.length===fixed.length &&
    expected.every(p=>!p.grooves?.length && !p.appliedSideGapMm),'appliance height chain or support inventory');
}

// A straight +Z layout reflects survey depth for motion. Corner obstacles
// already use the installed frame of both wings.
function kitchenObstacles(recipe) {
  return ((recipe.liftMotion??recipe.kitchenMotion)?.obstacles??[]).map(o=>{
    const {minMm:lo,maxMm:hi}=movingEnvelope(o,o.frontFacing);
    if (!recipe.corner && recipe.frontFacing==='+Z') {
      const D=recipe.projectBoundsMm.depth;
      [lo[2],hi[2]]=[D-hi[2],D-lo[2]];
    }
    return {id:o.id,min:lo,max:hi};
  });
}

// The shaft feeds the bottom of the discharge cavity. Only the other five
// faces can discharge. Sweep clipped rectangles so overlapping covers on a
// face are deducted once. Intrusions into the cavity are rejected separately.
function freeOutletArea({min,max},ceiling,blockers) {
  let area=0;
  for (const [axis,side] of [[0,0],[0,1],[1,1],[2,0],[2,1]]) {
    if (axis===1 && ceiling===max[1]) continue;
    const u=(axis+1)%3, v=(axis+2)%3;
    const covers=[];
    for (const {min:lo,max:hi} of blockers) {
      if (Math.abs(side?lo[axis]-max[axis]:hi[axis]-min[axis])>1e-7) continue;
      const x=Math.max(min[u],lo[u]), X=Math.min(max[u],hi[u]);
      const y=Math.max(min[v],lo[v]), Y=Math.min(max[v],hi[v]);
      if (x<X && y<Y) covers.push({x,X,y,Y});
    }
    const edges=[min[u],max[u],...covers.flatMap(r=>[r.x,r.X])].sort((a,b)=>a-b);
    covers.sort((a,b)=>a.y-b.y);
    for (let i=1;i<edges.length;i++) {
      const left=edges[i-1], right=edges[i];
      let cursor=min[v], free=0;
      for (const {x,X,y,Y} of covers) if (x<=left && X>=right) {
        free+=Math.max(0,y-cursor);
        cursor=Math.max(cursor,Y);
      }
      area+=(right-left)*(free+max[v]-cursor);
    }
  }
  return Math.round(area*1e6)/1e6;
}

// Transform the required free spaces into world boxes exactly once. The same
// boxes serve as fixed obstacles for opening motion and as forbidden volumes
// for foreign panels, mount datums, bore envelopes and recovered metal meshes.
export function kitchenKeepouts(recipe) {
  const boxes=[];
  let blockers;
  for (const asm of recipe.assemblies) {
    const s=asm.spec;
    if (!s?.applianceStack && !s?.top) continue;
    const {widthMm:W,heightMm:H,depthMm:D,panelThicknessMm:t,applianceStack:stack}=s;
    const point=(x,y,z)=>rotateVector([x,y,recipe.frontFacing==='+Z'?D-z:z],asm.quarterTurn)
      .map((v,i)=>Math.round((v+asm.blockOriginMm[i])*1000)/1000);
    function reserve(id,x0,y0,z0,x1,y1,z1) {
      const a=point(x0,y0,z0), b=point(x1,y1,z1);
      const box={owner:asm.id,id:asm.id+'/'+id,min:a.map((v,i)=>Math.min(v,b[i])),max:a.map((v,i)=>Math.max(v,b[i]))};
      boxes.push(box);
      return box;
    }
    if (stack) {
      const h=s.plinth.heightMm, depth=D-stack.shaftDepthMm;
      reserve('air-inlet',t,h-stack.inletHeightMm,0,W-t,h,depth);
      reserve('air-shaft',t,0,depth,W-t,H+(s.countertop?.thicknessMm??0),D);
      let y=(h+t)*1000;
      for (const [i,bay] of stack.bays.entries()) {
        const next=y+Math.round(bay.heightMm*1000);
        if (bay.kind!=='open') reserve(bay.kind+'-'+(i+1),t,y/1000,0,W-t,next/1000,bay.depthMm);
        y=next+(s.shelfThicknessMm??t)*1000;
      }
      // Leave a full-width discharge above the shaft. Round outward to the
      // next micron so rounding cannot reduce the required free section.
      const exit=H+(s.countertop?.thicknessMm??0);
      const rise=Math.ceil(stack.minVentAreaMm2*1000/(W-2*t))/1000;
      const outlet=reserve('air-outlet',t,exit,depth,W-t,exit+rise,D);
      const ceiling=(recipe.liftMotion??recipe.kitchenMotion)?.ceilingYMm;
      kitchenCheck(ceiling===undefined || ceiling>=outlet.max[1],'ceiling blocks shaft outlet');
      blockers??=recipe.assemblies.flatMap(a=>a.panels.map(p=>({min:p.worldMinMm,max:p.worldMaxMm})))
        .concat(kitchenObstacles(recipe));
      outlet.outletAreaMm2=freeOutletArea(outlet,ceiling,blockers);
      kitchenCheck(outlet.outletAreaMm2>=stack.minVentAreaMm2,'insufficient free discharge at '+outlet.id);
    }
    if (s.top) for (const hole of s.countertop?.cutouts??[]) {
      const x=hole.xMm-(s.countertop.leftMm??0), z=hole.frontMm-(s.countertop.frontMm??0);
      reserve('opening-'+hole.id,x,H-roofDropMm(s)-(hole.clearanceBelowMm??0),z,x+hole.widthMm,H,z+hole.depthMm);
    }
  }
  return boxes;
}

export function verifyKitchenClearances(recipe,actual) {
  const boxes=kitchenKeepouts(recipe);
  if (!boxes.length) return;
  verifyKitchenHardware(recipe,boxes,actual);
  if (actual!==undefined) return;
  const panels=recipe.assemblies.flatMap(a=>a.panels);
  for (const {id,min,max} of boxes) {
    for (const p of panels) {
      const intrusion=min.every((a,i)=>p.worldMaxMm[i]>a+1e-7 && p.worldMinMm[i]<max[i]-1e-7);
      kitchenCheck(!intrusion,'panel '+p.identity+' obstructs '+id);
    }
  }
}

export function verifyKitchenHardware(recipe,boxes,actual,diagnosedRoom) {
  if (!boxes.length) return;
  if (actual!==undefined) {
    for (const mesh of actual) {
      if (!mesh.vertices.length) continue; // Drilling-only stock remains physically unverified.
      const hits=prepareMesh(mesh.vertices);
      for (const box of boxes) kitchenCheck(!hits({...box,toleranceMm:mesh.float32Source===true?1e-4:0}).length,
        'fitting mesh obstructs '+box.id+' '+mesh.id);
    }
    return;
  }
  for (const o of kitchenObstacles(recipe)) {
    const {min:lo,max:hi}=o;
    // Bind contacts and diagnostic room conflicts to surveyed world bounds,
    // including the +Z reflection. Never whitelist an obstacle by name.
    const zone=diagnosedRoom?.zones.find(z=>o.id==='zone/'+z.id &&
      z.minMm.every((v,k)=>Math.abs(v-lo[k])<1e-7 && Math.abs(z.maxMm[k]-hi[k])<1e-7));
    for (const {id,min,max,socketId} of boxes) kitchenCheck(
      min.some((v,k)=>hi[k]<=v+1e-7 || lo[k]>=max[k]-1e-7) ||
      (zone?.kind==='socket' && zone.id===socketId) ||
      (zone && diagnosedRoom.ok===false && diagnosedRoom.issues.some(i=>
        i.code==='ROOM_ZONE' && i.id===id && i.zoneId===zone.id)),'obstacle '+o.id+' obstructs '+id);
  }
  const turns=new Map(recipe.assemblies.flatMap(a=>a.panels.map(p=>[p.identity,a.quarterTurn])));
  for (const f of recipe.fittings??[]) {
    const limits=(label,lo,hi)=>{
      for (const {id,min,max} of boxes) kitchenCheck(!min.every((a,i)=>hi[i]>a+1e-7 && lo[i]<max[i]-1e-7),
        label+' obstructs '+id+' '+f.id);
    };
    limits('mount',f.position,f.position);
    if (f.kind==='runner') {
      const [w,h,d]=f.boxSize;
      const extent=rotateVector([w,h,recipe.frontFacing==='+Z'?-d:d],turns.get(f.panelIds[0]));
      limits('runner box',extent.map((v,k)=>f.position[k]+Math.min(0,v)),
        extent.map((v,k)=>f.position[k]+Math.max(0,v)));
    }
    for (const b of f.bores) {
      const lo=b.at.map((v,i)=>v+(b.axis[i]?Math.min(0,b.t*b.axis[i]):-b.d/2));
      const hi=b.at.map((v,i)=>v+(b.axis[i]?Math.max(0,b.t*b.axis[i]):b.d/2));
      limits('drilling',lo,hi);
    }
  }
}
