import {kitchenKeepouts} from './kitchen-carcass.mjs';
import {golaObstacles} from './kitchen-gola.mjs';
import {movingEnvelope} from './opening-kinematics.mjs';
import {socketForLed} from './led-channels.mjs';
import {doorGaps,doorSpecFor,panelSemantics} from './measured-panel-semantics.mjs';

const um=n=>Math.round(n*1000);
const mm=n=>um(n)/1000;
const coordinate=n=>Number.isFinite(n) && Math.abs(n)<=100000 && mm(n)===n;
const distance=n=>coordinate(n) && n>=0;
const angle=n=>coordinate(n) && n>0 && n<180;
const strict=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).every(k=>keys.includes(k));
const list=(rows,min)=>Array.isArray(rows) && rows.length>=min && rows.length<=64;
const triple=v=>Array.isArray(v) && v.length===3 && [0,1,2].every(i=>coordinate(v[i]));
function check(ok,what) {
  if (!ok) throw Error('roomEnvelope: '+what);
}

// Door geometry stays in the native model frame. Installation, the opening
// sweep and transport all use the same signed shift of the finished panel.
export function installedPanelBounds(asm,p,frontFacing) {
  const {worldMinMm:minMm,worldMaxMm:maxMm}=p;
  if (panelSemantics(p).role!=='door') return {minMm,maxMm};
  const {modelGapMm,workingGapMm}=doorGaps(doorSpecFor(asm,p));
  if (workingGapMm===modelGapMm) return {minMm,maxMm};
  const facing=asm.frontFacing??frontFacing;
  check(['+X','-X','+Z','-Z'].includes(facing),'door installation datums');
  const axis=facing[1]==='X'?0:2;
  const shift=(facing[0]==='+'?1:-1)*(um(workingGapMm)-um(modelGapMm));
  const translate=v=>v.map((n,k)=>k===axis?(um(n)+shift)/1000:n);
  return {minMm:translate(minMm),maxMm:translate(maxMm)};
}

// Fillers occupy the opening in addition to the insertion gaps. The measured
// planner subtracts each side's larger projection (strip or countertop) once.
export function workshopFiller(filler) {
  const {widthMm=50,justification,...rest}=filler;
  check(Number.isSafeInteger(widthMm) && widthMm>0 && widthMm<=3000 &&
    (justification===undefined || typeof justification==='string' && justification.trim().length>0 &&
      justification.length<=256),'invalid filler width or justification');
  check(widthMm>=50 && widthMm<=60 || justification!==undefined,
    'FILLER_WIDTH_OUTSIDE_50_60 requires justification');
  return {...rest,widthMm};
}

export function nicheWidthDeductionMm(n) {
  const {leftGapMm:left=0,rightGapMm:right=0,widthDeductionMm:total}=n;
  check([left,right].every(v=>Number.isSafeInteger(v) && v>=0 && v<=3000) &&
    (total===undefined || n.leftGapMm!==undefined && n.rightGapMm!==undefined && total===left+right),
    'niche widthDeductionMm must equal explicit leftGapMm + rightGapMm');
  return left+right;
}

// All samples use one world datum. Width alone cannot identify which wall
// leans. Sections describe both edges at the rear of A, ordered bottom-up.
export function validateRoomEnvelope(room) {
  check(strict(room,['source','commonDatum','toleranceMm','sections','levels','leftAngleDeg','rightAngleDeg',
    'zones','scribeReserveMm','revealDepthMm','measurementStage','floorDatum','floorBuildUpMm','openingPath']) &&
    room.commonDatum===true,'commonDatum must be true');
  const ends=room.revealDepthMm;
  if (ends!==undefined) check(strict(ends,['left','right','top','bottom']) &&
    Object.keys(ends).length && Object.values(ends).every(d=>distance(d) && d>0),'revealDepthMm');
  check(room.source===undefined || typeof room.source==='string' && room.source.trim() && room.source.length<=512,'source');
  const {measurementStage:stage,floorDatum,openingPath:path,floorBuildUpMm:rise}=room;
  if ([stage,floorDatum,path,rise].some(x=>x!==undefined)) {
    check(room.source && ['rough','finished'].includes(stage) &&
      ['rough','finished'].includes(floorDatum),'measurementStage, floorDatum and source are required');
    // A rough survey may already be reduced to the future finished datum.
    // In that case the floor finish cannot be deducted from the height again.
    check(floorDatum==='rough' ? stage==='rough' && distance(rise) : rise===undefined || rise===0,
      'floorBuildUpMm conflicts with stage or finished floor datum');
    if (path!==undefined) check(strict(path,['floorMaxYMm','rugMm','sagMm','source']) &&
      coordinate(path.floorMaxYMm) && distance(path.rugMm) && distance(path.sagMm) &&
      typeof path.source==='string' && path.source.trim() && path.source.length<=512,'openingPath');
  }
  check(distance(room.toleranceMm),'toleranceMm');
  check(distance(room.scribeReserveMm),'scribeReserveMm');
  check(angle(room.leftAngleDeg) && angle(room.rightAngleDeg),'leftAngleDeg and rightAngleDeg');
  check(list(room.sections,3),'sections need bottom, intermediate and top observations');
  let last=-Infinity;
  for (const s of room.sections) {
    check(strict(s,['yMm','leftMm','widthMm','interpolated']) &&
      (s.interpolated===undefined || typeof s.interpolated==='boolean') && coordinate(s.yMm) && s.yMm>last &&
      coordinate(s.leftMm) && distance(s.widthMm) && s.widthMm>2*room.toleranceMm,'sections need ordered yMm, leftMm and widthMm');
    last=s.yMm;
  }
  check(list(room.levels,2),'levels');
  const locations=new Set();
  for (const s of room.levels) {
    check(strict(s,['xMm','zMm','floorYMm','ceilingYMm']) && [s.xMm,s.zMm,s.floorYMm,s.ceilingYMm].every(coordinate) &&
      um(s.ceilingYMm)>Math.max(0,um(s.floorYMm)+um(rise??0)+um(room.toleranceMm))+um(room.toleranceMm),
    'levels need xMm, zMm, floorYMm and ceilingYMm');
    locations.add(s.xMm+','+s.zMm);
  }
  check(locations.size===room.levels.length,'duplicate levels location');
  check(list(room.zones,0),'zones');
  const ids=new Set();
  for (const z of room.zones) {
    const socket=z?.kind==='socket';
    check(strict(z,['id','kind','minMm','maxMm',...(socket?['plugProjectionMm','plugAxis']:[])]) &&
      typeof z.id==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(z.id) && !ids.has(z.id) &&
      ['sill','radiator','riser','pipe','socket','service','rail','other'].includes(z.kind) &&
      triple(z.minMm) && triple(z.maxMm) && z.minMm.every((n,i)=>n<z.maxMm[i]),'zones need unique ids, kind and ordered XYZ bounds');
    if (socket) check(distance(z.plugProjectionMm) && ['+X','-X','+Y','-Y','+Z','-Z'].includes(z.plugAxis),
      'zones.'+z.id+' requires plugProjectionMm and plugAxis');
    ids.add(z.id);
  }
  return room;
}

function roomLimits(room) {
  const {toleranceMm:t}=room;
  const floors=room.levels.map(s=>s.floorYMm),ceilings=room.levels.map(s=>s.ceilingYMm);
  const zones=room.zones.map(({id,kind,minMm,maxMm,plugProjectionMm,plugAxis})=>{
    const lo=minMm.map(n=>mm(n-t)),hi=maxMm.map(n=>mm(n+t));
    if (kind==='socket') {
      const i='XYZ'.indexOf(plugAxis[1]);
      if (plugAxis[0]==='+') hi[i]=mm(hi[i]+plugProjectionMm);
      else lo[i]=mm(lo[i]-plugProjectionMm);
    }
    return {id,kind,minMm:lo,maxMm:hi};
  });
  return {floorDeltaMm:mm(Math.max(...floors)-Math.min(...floors)),
    ceilingDeltaMm:mm(Math.max(...ceilings)-Math.min(...ceilings)),
    floorYMm:mm(Math.max(...floors)+t+(room.floorBuildUpMm??0)),ceilingYMm:mm(Math.min(...ceilings)-t),zones};
}

function wallSlopes(room) {
  const tangent=delta=>delta%45===0 ? delta/45 : Math.tan(delta*Math.PI/180);
  return {left:tangent(room.leftAngleDeg-90),right:tangent(room.rightAngleDeg-90)};
}

// A return ends at sign * worldZ = zMm. Obstacle clearance expands it,
// while proof of screw concealment requires the shorter surveyed extent.
export function revealStop(room,side,plus,depth,allowanceMm=room.toleranceMm) {
  const end=room.revealDepthMm?.[side];
  if (end===undefined) return;
  return {sign:plus?1:-1,zMm:mm(end+allowanceMm-(plus?0:depth))};
}

// The legacy straight motion frame always faces -Z. Corner motion and all
// static engineering checks already use the final world coordinates.
export function roomMotionInputs(room,depth,frontFacing,isCorner) {
  const {zones,ceilingYMm,floorYMm}=roomLimits(validateRoomEnvelope(room));
  const reflect=!isCorner && frontFacing==='+Z';
  // Inside a section nx*X + nz*Z >= limit(Y). Both wings share the
  // same world walls, even when the moving front itself faces ±X.
  const plus=isCorner && frontFacing==='+Z', slope=wallSlopes(room);
  // Signed penetration from the rear of A. The survey error enlarges
  // the solid return both along its normal and at the depth stop.
  const stop=side=>{
    const plane=revealStop(room,side,plus,depth);
    return plane?{stop:plane}:{};
  };
  const sideWalls=['left','right'].map(side=>{
    const nx=side==='left'?1:-1, nz=plus?slope[side]:-slope[side];
    return {id:'wall/'+side,...stop(side),normal:[nx,0,nz],rows:room.sections.map(s=>({
      y:s.yMm,limit:(nx*um(s.leftMm)-(nx<0?um(s.widthMm):0)+um(room.toleranceMm))/1000
        -(plus?0:depth*slope[side])
    }))};
  });
  const reveals=['top','bottom'].filter(side=>room.revealDepthMm?.[side]!==undefined)
    .map(side=>({id:'wall/'+side,...stop(side),yMm:side==='top'?ceilingYMm:floorYMm}));
  return {ceilingYMm,sideWalls,...(reveals.length?{reveals}:{}),obstacles:zones.map(({id,minMm:lo,maxMm:hi})=>({id:'zone/'+id,
    minMm:reflect?[lo[0],lo[1],mm(depth-hi[2])]:lo,
    maxMm:reflect?[hi[0],hi[1],mm(depth-lo[2])]:hi}))};
}

// Piecewise-linear height, straight depth. One test at each cell vertex
// bounds the whole rectangle. Subtract measured datums in microns before
// converting to mm. Neither fractional interpolation nor tangent is rounded.
function sectionAt(sections,yMm) {
  const i=sections.findIndex(s=>s.yMm>=yMm);
  const b=sections[i];
  const edge=(s,right)=>um(s.leftMm)+(right?um(s.widthMm):0);
  function at(right) {
    if (b.yMm===yMm) return edge(b,right);
    const a=sections[i-1],start=edge(a,right);
    const delta=(edge(b,right)-start)*(um(yMm)-um(a.yMm));
    check(Number.isSafeInteger(delta),'section interpolation exceeds exact range');
    return start+delta/(um(b.yMm)-um(a.yMm));
  }
  return {yMm,leftUm:at(false),rightUm:at(true)};
}

function scribe(panel,rows,frontDepthMm,rearDepthMm,slope,room,issues) {
  const {identity:id,worldMinMm:lo,worldMaxMm:hi}=panel;
  const side=panel.panelId==='filler-left'?'left':'right',stockMm=mm(hi[0]-lo[0]);
  const t=room.toleranceMm;
  const points=rows.map(row=>{
    const startUm=side==='left'?um(hi[0])-row.leftUm:row.rightUm-um(lo[0]);
    // Cancel exact 1:1 runs before converting to mm at the stock limit.
    const start=startUm/1000, exact=Number.isInteger(slope[side]);
    const keepMm=exact?(startUm+um(frontDepthMm)*slope[side])/1000:start+frontDepthMm*slope[side];
    const rearKeepMm=exact?(startUm+um(rearDepthMm)*slope[side])/1000:start+rearDepthMm*slope[side];
    return {yMm:row.yMm,keepMm,trimMm:stockMm-keepMm,rearKeepMm,rearTrimMm:stockMm-rearKeepMm};
  });
  const widths=points.flatMap(p=>[p.keepMm,p.rearKeepMm]);
  if (Math.min(...widths)<=t) issues.push({code:'SCRIBE_NO_WIDTH',id});
  const limit=(um(stockMm)-um(t)-um(room.scribeReserveMm))/1000;
  if (Math.max(...widths)>limit) issues.push({code:'SCRIBE_STOCK_SHORT',id});
  return {id,side,stockMm,frontDepthMm,rearDepthMm,points};
}

function stations(sections,low,high) {
  return [low,...sections.filter(s=>s.yMm>low && s.yMm<high).map(s=>s.yMm),high]
    .map(y=>sectionAt(sections,y));
}

// On wing B only the terminal face of a finite return can cover the
// screw. Require the outward normal to point at that face, the outlet
// plane to coincide with the surveyed front limit, and the full bounding
// square of the hole to fit stock even at intermediate survey stations.
export function coversReturnOutlet(room,plus,depth,[x,y,z],normalZ,radius) {
  const {sections,toleranceMm:t}=room;
  const low=y-radius,high=y+radius;
  if (normalZ!==(plus?-1:1) || !sections?.length ||
      low<sections[0].yMm || high>sections[sections.length-1].yMm) return false;
  const slopes=wallSlopes(room);
  return ['left','right'].some(side=>{
    const stop=revealStop(room,side,plus,depth);
    if (!stop || stop.sign*z!==stop.zMm) return false;
    const end=room.revealDepthMm[side],slope=slopes[side];
    const drift=end*slope+t*Math.abs(slope);
    return stations(sections,low,high).every(row=>{
      const overlap=side==='left'?row.leftUm/1000-x:x-row.rightUm/1000;
      return overlap>=radius+t+drift;
    });
  });
}

function gapAt({lo,hi,rear,front,ends},row,side,slope,t) {
  if (ends[side]!==undefined) {
    if (rear>=ends[side]) return Infinity;
    front=Math.min(front,ends[side]);
  }
  const drift=Math.min(rear*slope[side],front*slope[side]);
  const gapUm=side==='left'?um(lo[0])-row.leftUm:row.rightUm-um(hi[0]);
  return (gapUm-um(t))/1000+drift;
}

function clearance(asm,objects,{zones,ceilingYMm},room,slope,issues) {
  const {id,shadowGap,liftOffClearanceMm}=asm;
  if (shadowGap===undefined && liftOffClearanceMm===undefined && asm.kitchenUse!=='wall') return;
  check([shadowGap,liftOffClearanceMm].every(v=>v===undefined || distance(v)),'invalid clearance on '+id);
  // Translation straight up. A rail can catch a lower projecting part even
  // when the crown itself clears. Contact at rest leaves zero travel.
  let availableMm=Infinity,limitId='ceiling';
  const {sections,toleranceMm:t}=room;
  for (const part of objects) {
    if (part.owner!==id || part.reserved) continue;
    const {lo,hi,rows}=part;
    const gap=mm((part.aboveCap??ceilingYMm)-hi[1]);
    if (gap<availableMm) { availableMm=gap; limitId='ceiling'; }
    function stop(key,min,max) {
      if (min[1]<hi[1] || ![0,2].every(k=>lo[k]<max[k] && hi[k]>min[k])) return;
      const gap=mm(min[1]-hi[1]);
      if (gap<availableMm) { availableMm=gap; limitId=key; }
    }
    for (const q of objects) if (q.owner!==id) stop(q.id,q.lo,q.hi);
    for (const z of zones) stop('zone/'+z.id,z.minMm,z.maxMm);
    if (!rows || !liftOffClearanceMm || !part.withinSides) continue;
    // Each rectangular part sweeps its entire closed volume (checked
    // below) and the slab above its OWN top. A taper can reverse before
    // the end of the stroke. Missing survey height is not free space.
    const end=mm(hi[1]+liftOffClearanceMm), last=sections[sections.length-1].yMm;
    if (end>last) {
      issues.push({code:'ROOM_SECTION_COVERAGE',id:part.id});
      if (mm(last-hi[1])<availableMm) { availableMm=mm(last-hi[1]); limitId='wall/sections'; }
    }
    const sweep=stations(sections,hi[1],Math.min(end,last));
    for (const side of ['left','right']) {
      if (part.rear>=part.ends[side]) continue;
      const gap=row=>gapAt(part,row,side,slope,t);
      // A fitted scribe already follows the wall. Any inward slope along
      // that edge catches immediately, unlike the rectangular stock.
      const fitted=part.scribed===side;
      if (fitted && rows.some((r,i)=>i>0 && gap(r)<gap(rows[i-1])) && availableMm>0) {
        availableMm=0; limitId='wall/'+side;
      }
      const datum=fitted?gap(sweep[0]):0;
      for (let j=1;j<sweep.length;j++) {
        const a=sweep[j-1],b=sweep[j],start=gap(a)-datum,finish=gap(b)-datum;
        if (finish>=0) continue;
        const contact=mm(a.yMm-hi[1])+(start<=0?0:mm(b.yMm-a.yMm)*start/(start-finish));
        if (contact<availableMm) { availableMm=contact; limitId='wall/'+side; }
        break;
      }
    }
  }
  if (!Number.isFinite(availableMm)) {
    issues.push({code:'ROOM_CLEARANCE_UNSURVEYED',id});
    return;
  }
  if (shadowGap!==undefined && availableMm<shadowGap) issues.push({code:'SHADOW_GAP',id});
  if (liftOffClearanceMm===undefined) issues.push({code:'MISSING_LIFT_OFF_CLEARANCE',id});
  else if (availableMm<liftOffClearanceMm) issues.push({code:'LIFT_OFF_CLEARANCE',id});
  return {id,availableMm,limitId,...(shadowGap!==undefined?{shadowGap}:{}),
    ...(liftOffClearanceMm!==undefined?{liftOffClearanceMm}:{})};
}

export function assessRoomEnvelope(room,recipe,siteCeilingYMm) {
  const {sections,toleranceMm:t}=validateRoomEnvelope(room);
  const limits=roomLimits(room);
  if (siteCeilingYMm!==undefined) {
    check(distance(siteCeilingYMm) && siteCeilingYMm>0,'site ceiling');
    limits.ceilingYMm=Math.min(limits.ceilingYMm,siteCeilingYMm);
  }
  const {projectBoundsMm,frontFacing,corner,assemblies}=recipe;
  const depthMm=corner?.A.depthMm??projectBoundsMm.depth;
  const slope=wallSlopes(room);
  const issues=[],scribes=[],clearances=[],objects=[];
  if (room.measurementStage!==undefined) {
    limits.clearHeightMm=mm(limits.ceilingYMm-limits.floorYMm);
    limits.openingClearances=[];
    if (room.measurementStage==='rough') issues.push({code:'FINISHED_SURVEY_REQUIRED',id:'site'});
  }
  if (corner && room[corner.turn+'AngleDeg']!==90) issues.push({code:'CORNER_ANGLE',id:corner.B.anchorId});
  const motion=recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion;
  for (const asm of assemblies) {
    const pull=Math.max(motion?.handleProjectionMm??0,corner?.handleMm?.[asm.wing]??0);
    for (const p of asm.panels) {
      const face=['door','drawer-facade','dishwasher-facade'].includes(p.role);
      const {minMm:lo,maxMm:hi}=movingEnvelope({id:p.identity,...installedPanelBounds(asm,p,frontFacing),
        handleProjectionMm:face?pull:0},asm.frontFacing??frontFacing);
      if (limits.openingClearances && p.role==='door' && p.hingeSide!=='top') {
        const path=room.openingPath,id=p.identity;
        if (!path) issues.push({code:'OPENING_PATH_UNVERIFIED',id});
        else {
          // A side-hung door stays at constant Y. The surveyed maximum over
          // the full swept area bounds every angle, including between samples.
          const high=Math.max(limits.floorYMm,mm(path.floorMaxYMm+(room.floorBuildUpMm??0)+t));
          const availableMm=mm(lo[1]-high-path.rugMm-path.sagMm);
          limits.openingClearances.push({id,floorYMm:high,availableMm,minimumMm:8});
          if (availableMm<8) issues.push({code:'OPENING_FLOOR_CLEARANCE',id,availableMm,minimumMm:8});
        }
      }
      objects.push({id:p.identity,lo,hi,owner:asm.id,p,wing:asm.wing});
    }
    for (const g of golaObstacles(asm)) objects.push({id:g.id,lo:g.minMm,hi:g.maxMm,owner:asm.id});
  }
  for (const box of kitchenKeepouts(recipe)) objects.push({id:box.id,lo:box.min,hi:box.max,owner:box.owner,reserved:true});
  for (const rail of recipe.wardrobeRails??[]) for (const part of rail.parts) {
    objects.push({id:part.id,lo:part.minMm,hi:part.maxMm,owner:rail.assemblyId,reserved:part.kind==='clothing'});
  }
  // An inserted plug occupies its own surveyed socket. The LED constructor
  // checks that connection, while the socket itself still blocks all movers.
  for (const box of recipe.ledObstacles??[]) {
    const {id,minMm:lo,maxMm:hi,assemblyId:owner}=box;
    const kind=id.slice(owner.length+1).split('/')[0];
    objects.push({id,lo,hi,owner,reserved:['vent','service','plug'].includes(kind),
      socketId:socketForLed(recipe,room,box)});
  }
  // The insertion space and finger approach can be obstructed even when
  // the thin metal webs and lips still clear the measured service zone.
  for (const asm of assemblies) for (const q of golaObstacles(asm,true)) {
    for (const z of limits.zones) if (q.minMm.every((v,k)=>v<z.maxMm[k] && q.maxMm[k]>z.minMm[k]))
      issues.push({code:'ROOM_ZONE',id:q.id,zoneId:z.id});
  }
  const plus=frontFacing==='+Z';
  const ends=Object.fromEntries(Object.entries(room.revealDepthMm??{}).map(([k,v])=>[k,mm(v+t)]));
  for (const part of objects) {
    const {id,lo,hi,p,wing}=part;
    const rear=plus?lo[2]:mm(projectBoundsMm.depth-hi[2]);
    const front=plus?hi[2]:mm(projectBoundsMm.depth-lo[2]);
    const withinSides=!(rear>=ends.left && rear>=ends.right);
    Object.assign(part,{rear,front,ends,withinSides});
    if (rear>=ends.top) part.aboveCap=siteCeilingYMm??Infinity;
    if (!(rear>=ends.bottom) && lo[1]<limits.floorYMm) issues.push({code:'ROOM_FLOOR',id});
    if (hi[1]>(part.aboveCap??limits.ceilingYMm)) issues.push({code:'ROOM_CEILING',id});
    for (const z of limits.zones) if (lo.every((n,k)=>n<z.maxMm[k] && hi[k]>z.minMm[k])) {
      if (z.id===part.socketId) continue;
      issues.push({code:'ROOM_ZONE',id,zoneId:z.id});
    }
    if (p?.role==='filler' && front>(room.revealDepthMm?.[p.panelId==='filler-left'?'left':'right']??Infinity)) {
      issues.push({code:'SCRIBE_BEYOND_REVEAL',id});
    }
    if (!withinSides) continue;
    if (lo[1]<sections[0].yMm || hi[1]>sections[sections.length-1].yMm) {
      issues.push({code:'ROOM_SECTION_COVERAGE',id});
      continue;
    }
    const rows=stations(sections,lo[1],hi[1]);
    part.rows=rows;
    if (p?.role==='filler' && wing==='B') issues.push({code:'SCRIBE_RETURN_UNMEASURED',id});
    else if (p?.role==='filler') {
      const cut=scribe(p,rows,front,rear,slope,room,issues);
      part.scribed=cut.side;
      scribes.push(cut);
      continue;
    }
    for (const side of ['left','right']) {
      const gap=Math.min(...rows.map(r=>gapAt(part,r,side,slope,t)));
      if (gap<0) issues.push({code:p?.role==='countertop'?'COUNTERTOP_WALL_CONFLICT':'ROOM_WALL',id,side,gapMm:gap});
    }
  }
  for (const asm of assemblies) {
    const row=clearance(asm,objects,limits,room,slope,issues);
    if (row) clearances.push(row);
  }
  return {ok:!issues.length,survey:room,...(siteCeilingYMm!==undefined?{siteCeilingYMm}:{}),...limits,
    depthMm,leftDriftMm:depthMm*slope.left,rightDriftMm:depthMm*slope.right,clearances,scribes,issues};
}

export function verifyRoomEnvelope(recipe,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)) {
  const report=recipe.roomEnvelope;
  if (report===undefined) {
    check(!recipe.assemblies.some(a=>a.shadowGap!==undefined || a.liftOffClearanceMm!==undefined),'missing room report');
    return;
  }
  const expected=assessRoomEnvelope(report.survey,recipe,report.siteCeilingYMm);
  check(same(report,expected),'report differs from survey or installed panels');
}
