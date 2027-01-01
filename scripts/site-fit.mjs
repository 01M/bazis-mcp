// Survey notebook for a straight, two-leaf cabinet. Partial observations are
// useful constraints, never a substitute for a surveyed room envelope.
import {analyzeMeasuredMotion,validateMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {installedPanelBounds} from './room-envelope.mjs';
import {doorPolygonXZ} from './opening-kinematics.mjs';
import {evaluateDelivery} from './delivery-erection.mjs';

const round=n=>Math.round(n*1e6)/1e6+0; // canonicalise negative zero for JSON
const min=values=>values.length?Math.min(...values):null;
const delta=(x,...losses)=>[x,...losses].includes(null)?null:round(x-losses.reduce((a,b)=>a+b,0));
const sum=values=>values.includes(null)?null:round(values.reduce((a,b)=>a+b,0));
const distance=v=>Number.isFinite(v) && v>=0 && v<=100000 && Math.round(v*1000)/1000===v;
const label=v=>typeof v==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(v);
function check(ok,field) {
  if (!ok) throw Error('site fit: '+field);
}
function fields(item,allowed) {
  check(item && typeof item==='object' && !Array.isArray(item) &&
    Object.keys(item).every(k=>allowed.includes(k)),'unsupported survey fields');
}
function rows(items,limit=32) {
  check(Array.isArray(items) && items.length<=limit && new Set(items.map(s=>s?.id)).size===items.length &&
    items.every(s=>label(s?.id)),'observation ids');
  return items;
}
function readings(mm,limit=64) {
  check(Array.isArray(mm) && mm.length<=limit && Array.from(mm).every(v=>distance(v) && v>0),'readings');
  return mm;
}

// Convex opening ABCD clockwise from upper left. AB and DC are widths,
// AD and BC heights. Unfold triangle ABC and ADC on opposite sides of AC.
// No square angle or particular orientation of the opening is assumed.
function closure(w,h,[ac,bd]) {
  if (w.length<2 || h.length<2 || !ac || !bd) return {};
  const top=w[0],bottom=w.at(-1),left=h[0],right=h.at(-1);
  const point=(a,b)=>{
    if (a+b<=ac || Math.abs(a-b)>=ac) return null;
    const x=(a*a+ac*ac-b*b)/(2*ac);
    return [x,Math.sqrt(Math.max(0,a*a-x*x))];
  };
  const b=point(top,right),d=point(left,bottom);
  if (!b || !d) return {invalid:true};
  const intersect=(b[0]*d[1]+d[0]*b[1])/(b[1]+d[1]);
  if (!(intersect>0 && intersect<ac)) return {invalid:true};
  const expected=Math.hypot(b[0]-d[0],b[1]+d[1]);
  return {expected:round(expected),error:round(bd-expected)};
}

function observations(s,g,unknown,issue) {
  const planes=rows(s.planes).map(row=>{
    fields(row,['id','widthsMm','heightsMm','diagonalsMm','leftMm','bottomMm']);
    const {id}=row,w=readings(row.widthsMm),h=readings(row.heightsMm),d=readings(row.diagonalsMm,2);
    const widthMm=min(w),heightMm=min(h);
    if (w.length<2 || h.length<2 || d.length<2) unknown.add(id+'.measurements');
    const diagonalMm=widthMm && heightMm ? round(Math.hypot(widthMm,heightMm)) : null;
    const c=closure(w,h,d);
    // A closure residual flags disagreement between recorded dimensions.
    // It cannot identify which dimension was taken on a different datum.
    if (c.invalid) issue('INVALID_TRIANGLES',id);
    if (c.error) issue('DIAGONAL_CLOSURE',id);
    if (d.some(n=>n<g.bodyDiagonalMm)) issue('SHORT_DIAGONAL',id);
    return {id,widthMm,heightMm,widthReserveMm:delta(widthMm,g.widthMm),
      heightReserveMm:delta(heightMm,g.heightMm),diagonalMm,
      diagonalDeltasMm:d.map(v=>delta(v,diagonalMm)),diagonalsVsBodyMm:d.map(v=>delta(v,g.bodyDiagonalMm)),
      expectedSecondDiagonalMm:c.expected??null,closureMm:c.error??null};
  });
  for (const id of ['entry','middle','rear']) if (!planes.some(p=>p.id===id)) unknown.add(id);
  // A string of widths can look adequate while the two edges drift together.
  // Intersect all measured spans when their origins share a datum.
  function span(size,origin) {
    const lo=[],hi=[];
    for (const p of s.planes) {
      if (p[origin]==null) { unknown.add(p.id+'.'+origin); continue; }
      const a=p[origin];
      check(Array.isArray(a) && a.length===p[size].length && Array.from(a).every(x=>distance(Math.abs(x)) &&
        Number.isFinite(x)),origin);
      a.forEach((x,i)=>{lo.push(x);hi.push(x+p[size][i]);});
    }
    const samples=s.planes.flatMap(p=>p[size]);
    if (s.commonDatum && lo.length) samples.push(round(Math.min(...hi)-Math.max(...lo)));
    return min(samples);
  }
  const depths=rows(s.depths).map(row=>{
    fields(row,['id','datum','valuesMm']);
    const {id,datum}=row,valuesMm=readings(row.valuesMm);
    check(datum===null || datum==='stone-face','depth datum');
    if (!datum || !valuesMm.length) unknown.add(id+'.depthDatum');
    // offsetsMm is just a comparison with D. Only a finished survey on
    // the same datum can bound a flush installation at the stone face.
    const offsetsMm=valuesMm.map(d=>delta(d,g.installedDepthMm));
    const verifiedDatum=datum==='stone-face' && s.commonDatum && s.stage==='finished' &&
      valuesMm.length>0 && s.toleranceMm!==null;
    const rearAllowanceMm=verifiedDatum?delta(min(offsetsMm),s.toleranceMm,s.toleranceMm):null;
    if (rearAllowanceMm!==null && rearAllowanceMm<0) issue('FLUSH_DEPTH_SHORT',id);
    return {id,datum,valuesMm:[...valuesMm],offsetsMm,verifiedDatum,rearAllowanceMm};
  });
  if (depths.length<2) unknown.add('depths');
  return {planes,depths,availableWidth:span('widthsMm','leftMm'),availableHeight:span('heightsMm','bottomMm')};
}

function cabinet(recipe) {
  validateMeasuredDraftRecipe(recipe);
  const [asm]=recipe.assemblies;
  const facing=recipe.frontFacing;
  check(recipe.assemblies.length===1 && !recipe.corner && ['+Z','-Z'].includes(facing) &&
    asm.panels.every(p=>!p.curve && ['side','top','bottom','shelf','door','back'].includes(p.role)),
    'requires one straight rectangular cabinet');
  const shape=asm.panels.map(p=>({id:p.identity,role:p.role,shelfRole:p.shelfRole,hingeSide:p.hingeSide,frontFacing:facing,
    ...installedPanelBounds(asm,p,facing)}));
  const body=shape.filter(p=>p.role!=='door' && p.shelfRole!=='removable');
  const low=(parts,i)=>Math.min(...parts.map(p=>p.minMm[i]));
  const high=(parts,i)=>Math.max(...parts.map(p=>p.maxMm[i]));
  const span=(parts,i)=>round(high(parts,i)-low(parts,i));
  const widthMm=span(body,0),heightMm=span(body,1),bodyDepthMm=span(body,2);
  const cfg=recipe.roomMotion??recipe.hingeMotion??recipe.openingMotion??{};
  check(!cfg.handleProjectionMm && !cfg.hingeKinematics && !cfg.extraDoors?.length &&
    !cfg.drawers?.length && !recipe.kitchenMotion,'unsupported moving hardware');
  const base=analyzeMeasuredMotion(recipe,{...cfg,enforce:false});
  const fronts=shape.filter(p=>p.role==='door').sort((a,b)=>a.minMm[0]-b.minMm[0]);
  check(fronts.length===2 && fronts[0].hingeSide==='left' && fronts[1].hingeSide==='right' &&
    base.sidePivots?.length===2,'two animated side-hung leaves required');
  const sign=facing==='+Z'?1:-1;
  const face=sign>0?high(fronts,2):low(fronts,2);
  const doors=fronts.map(p=>{
    const axis=base.sidePivots.find(k=>k.doorId===p.id);
    check(axis?.trajectory==='pivot' && (sign>0?p.maxMm:p.minMm)[2]===face,'door basis');
    const {angleDeg,pivotEdge}=axis;
    const leaf={...p,pivotEdge,angleDeg};
    const width=span([p],0),thickness=span([p],2);
    // Free edge reaches furthest before or after 90 degrees depending
    // on which thickness corner is further from the rotation axis.
    const angle=Math.atan2(thickness,width)*180/Math.PI;
    const far=Math.min(angleDeg,90+(pivotEdge==='front'?angle:-angle));
    const sweep=Math.max(...doorPolygonXZ(leaf,far).map(([,z])=>sign*(z-face)));
    return {...leaf,width,thickness,sweep,pivotX:axis.installedWorldXZMm[0]};
  });
  const g={widthMm,heightMm,bodyDepthMm,installedDepthMm:span(shape,2),
    bodyDiagonalMm:round(Math.hypot(widthMm,heightMm)),doorBottomMm:round(low(fronts,1)-low(body,1)),
    doorWidthMm:Math.max(...doors.map(d=>d.width)),doorThicknessMm:Math.max(...doors.map(d=>d.thickness)),
    doorSweepMm:round(Math.max(...doors.map(d=>d.sweep)))};
  return {g,shape,doors,base,cfg,lo:low(body,0),hi:high(body,0),y0:low(body,1),y1:high(body,1),
    faceZ:sign>0 ? recipe.projectBoundsMm.depth-face : face};
}

function extraction({shape,doors},held) {
  const sides=shape.filter(p=>p.role==='side').sort((a,b)=>a.minMm[0]-b.minMm[0]);
  check(sides.length===2,'side panels');
  const [left,right]=doors.map(d=>doorPolygonXZ(d,Math.min(held??d.angleDeg,d.angleDeg)).map(([x])=>x));
  // Straight withdrawal has a fixed lateral position throughout travel.
  // The two limiting corners need not occur in the same depth plane.
  const lo=Math.max(sides[0].maxMm[0],...left),hi=Math.min(sides[1].minMm[0],...right);
  const openingMm=round(hi-lo);
  return shape.filter(p=>p.role==='shelf' && p.shelfRole==='removable').map(p=>{
    const widthMm=round(p.maxMm[0]-p.minMm[0]),thicknessMm=round(p.maxMm[1]-p.minMm[1]);
    const diagonal=Math.hypot(widthMm,thicknessMm);
    const tilt=openingMm>=widthMm ? 0 : openingMm<thicknessMm ? null :
      Math.acos(openingMm/diagonal)+Math.atan2(thicknessMm,widthMm);
    const above=shape.filter(q=>q.role!=='door' && q.minMm[1]>=p.maxMm[1]);
    const headroom=min(above.map(q=>q.minMm[1]-p.minMm[1]));
    const tiltHeightMm=tilt===null?null:round(widthMm*Math.sin(tilt)+thicknessMm*Math.cos(tilt));
    // Rotating a rectangular plank initially INCREASES its projected width.
    // Only report the angle as a lower bound. Support release is not simulated.
    const bay=sides[1].minMm[0]-sides[0].maxMm[0];
    return {identity:p.id,widthMm,thicknessMm,openingMm,straightReserveMm:delta(openingMm,widthMm),
      leftReserveMm:delta(p.minMm[0],lo),rightReserveMm:delta(hi,p.maxMm[0]),
      tiltDeg:tilt===null?null:round(tilt*180/Math.PI),tiltHeightMm,
      initialTiltReserveMm:delta(bay,diagonal),doorsOffOpeningMm:round(bay),
      tiltHeadroomMm:delta(headroom,tiltHeightMm),removalVerified:false};
  });
}

function opening(recipe,s,model,entry,unknown,issue) {
  const {base,g,doors,faceZ,lo,hi,y0,y1}=model;
  const stepDeg=Math.min(0.1,model.cfg.stepDeg??0.1);
  const actual=rows(s.walls??[],16),cases=rows(s.scenarios??[],16);
  const sides=new Set();
  // Measured walls use distances from the cabinet, never a guessed centre.
  // Scenarios use distances from the entry assuming the cabinet is centred.
  // Projection is positive toward the operator from the installed face.
  const extras=[];
  function wall(row,hypothetical) {
    const {id,side,projectionMm}=row;
    fields(row,['id','side',hypothetical?'offsetMm':'distanceMm','projectionMm']);
    check(['left','right'].includes(side) && distance(Math.abs(projectionMm)) && Number.isFinite(projectionMm),'wall');
    const offset=hypothetical?row.offsetMm:row.distanceMm;
    check(distance(offset),'wall offset');
    if (!hypothetical) {
      check(s.commonDatum && s.toleranceMm!==null,'wall datum');
      sides.add(side);
    }
    const gap=hypothetical ? entry?.widthReserveMm : 0;
    const left=side==='left',leaf=doors[left?0:1];
    const edge=left?lo:hi,sign=left?-1:1;
    const angles=[leaf.angleDeg,Math.min(90,leaf.angleDeg)];
    const sideReachMm=round(Math.max(0,...angles.flatMap(a=>doorPolygonXZ(leaf,a).map(([x])=>sign*(x-leaf.pivotX)))));
    const name=(hypothetical?'scenario/':'site/')+id;
    const item={...row,hypothetical,angleDeg:leaf.angleDeg,sideReachMm,pivotDistanceMm:null,
      checked:false,firstConflictAngleDeg:null,catalogFirstConflictAngleDeg:null};
    if (gap==null) return item;
    const t=hypothetical?0:s.toleranceMm;
    const wallX=edge+sign*(gap/2+offset-t);
    item.pivotDistanceMm=round(sign*(wallX-leaf.pivotX));
    // Same front-normal frame as analyzeMeasuredMotion. The rectangle
    // extends beyond the swept width and back to the cabinet rear.
    const z=faceZ-projectionMm-t;
    if (z>=faceZ+g.installedDepthMm) return item;
    const extent=g.widthMm+g.installedDepthMm;
    extras.push({item,obstacle:{id:name,minMm:[left?wallX-extent:wallX,y0,z],
      maxMm:[left?wallX:wallX+extent,y1,faceZ+g.installedDepthMm]}});
    return item;
  }
  const walls=actual.map(r=>wall(r,false)),scenarios=cases.map(r=>wall(r,true));
  for (const side of ['left','right']) if (!sides.has(side)) unknown.add(side+'.wall');
  const obstacles=[...(model.cfg.obstacles??[]),...extras.map(x=>x.obstacle)];
  const cfg={...model.cfg,obstacles,stepDeg,enforce:false};
  const run=extras.length?analyzeMeasuredMotion(recipe,cfg):base;
  const hinge=s.hingeHypothesis;
  let alternative;
  if (hinge!=null) {
    fields(hinge,['table','tbMm','edgeRadiusMm']);
    alternative=analyzeMeasuredMotion(recipe,{...cfg,
      hingeKinematics:doors.map(d=>({...hinge,identity:d.id}))});
    check(alternative.sidePivots.every(p=>p.trajectory==='catalog-envelope'),'no catalogue row for hypothesis');
  }
  for (const {item,obstacle} of extras) {
    const first=result=>min((result?.conflicts??[]).filter(c=>c.obstacleId===obstacle.id &&
      c.kind==='door-vs-obstacle').map(c=>round(c.firstConflictAngleDeg)));
    item.checked=true;
    item.firstConflictAngleDeg=first(run);
    item.catalogFirstConflictAngleDeg=first(alternative);
  }
  for (const row of walls) {
    if (!row.checked) unknown.add(row.id+'.wallCoverage');
    if (row.firstConflictAngleDeg!==null) issue('WALL_SWING',row.id);
    else if (row.catalogFirstConflictAngleDeg!==null) issue('WALL_HINGE_REVIEW',row.id);
  }
  if (!base.ok) issue('CABINET_MOTION');
  const actualIds=new Set(walls.map(w=>'site/'+w.id));
  return {checkedObstacles:base.checkedObstacles+walls.filter(w=>w.checked).length,
    conflicts:[...base.conflicts,...run.conflicts.filter(c=>actualIds.has(c.obstacleId))],
    stepDeg,nativeKinematicsVerified:false,walls,scenarios,hingeHypothesis:hinge??null,
    sidePivots:base.sidePivots};
}

export function analyzeSiteFit(recipe,s) {
  const model=cabinet(recipe),{g}=model;
  fields(s,['source','stage','commonDatum','toleranceMm','planes','depths','headsMm','sideGapsMm',
    'topGapMm','baseLiftMm','stoneRiseMm','sagMm','liftTravelMm','approachMm','doorRemovalMm',
    'delivery','walls','scenarios','hingeHypothesis','holdAnglesDeg']);
  check(typeof s.source==='string' && s.source.trim() && s.source.length<=512 &&
    ['rough','finished','unknown'].includes(s.stage) && typeof s.commonDatum==='boolean','survey provenance');
  const unknown=new Set(),issues=[];
  const issue=(code,id)=>issues.push(id===undefined?{code}:{code,id});
  if (!s.commonDatum) unknown.add('commonDatum');
  if (s.stage!=='finished') unknown.add('finishedSurvey');
  for (const k of ['toleranceMm','topGapMm','baseLiftMm','stoneRiseMm','sagMm','liftTravelMm','approachMm','doorRemovalMm']) {
    check(s[k]===null || distance(s[k]),k);
    if (s[k]===null) unknown.add(k);
  }
  for (const k of ['headsMm','sideGapsMm']) {
    check(Array.isArray(s[k]) && s[k].length===2 && Array.from(s[k]).every(v=>v===null || distance(v)),k);
    if (s[k].includes(null)) unknown.add(k);
  }
  const {planes,depths,availableWidth,availableHeight}=observations(s,g,unknown,issue);
  const {toleranceMm:t,baseLiftMm:lift,stoneRiseMm:rise,sagMm:sag}=s;
  const nominalSpareMm=delta(availableWidth,g.widthMm);
  const withHeadsMm=sum([g.widthMm,...s.headsMm]);
  const requiredMm=sum([withHeadsMm,...s.sideGapsMm,t,t]);
  const width={availableMm:availableWidth,nominalSpareMm,
    centeredPerSideMm:nominalSpareMm===null?null:nominalSpareMm/2,withHeadsMm,requiredMm,
    reserveMm:delta(availableWidth,requiredMm)};
  const height={availableMm:availableHeight,nominalSpareMm:delta(availableHeight,g.heightMm),
    topReserveMm:delta(availableHeight,g.heightMm,lift,s.topGapMm,t,t),
    liftReserveMm:delta(availableHeight,g.heightMm,lift,s.liftTravelMm,t,t),
    stoneClearanceMm:delta(sum([g.doorBottomMm,lift]),rise,sag,t)};
  // In-place quarter turns of the stripped carcass. Without measured
  // projections the bare panel diagonal is a lower bound, not a fit.
  const turnWidthMm=round(Math.hypot(withHeadsMm??g.widthMm,g.bodyDepthMm));
  const turnHeightMm=round(Math.hypot(g.heightMm,g.bodyDepthMm));
  const delivery=s.delivery==null ? recipe.deliveryAndErection??null : evaluateDelivery(s.delivery,recipe);
  if (!delivery) unknown.add('delivery');
  else if ([delivery,recipe.deliveryAndErection].some(v=>v && (!v.ok || !v.modules[0].route.ok)))
    issue('DELIVERY_REVIEW');
  const motion=opening(recipe,s,model,planes.find(p=>p.id==='entry'),unknown,issue);
  // Space before fitting or unclipping each leaf. The hinge's engagement
  // stroke is not a door radius. Keep its allowance and the physical test separate.
  const doors=model.doors.map(d=>({
    identity:d.id,side:d.hingeSide,widthMm:d.width,heightMm:delta(d.maxMm[1],d.minMm[1]),
    headroomMm:delta(availableHeight,d.maxMm[1]-model.y0,lift,t,t),
    openingProjectionMm:round(d.sweep),
    removalReserveMm:delta(s.approachMm,d.sweep,s.doorRemovalMm,t),
    blockedBy:motion.conflicts.filter(c=>c.doorId===d.id && c.obstacleId).map(c=>c.obstacleId),
    attachmentVerified:false,removalVerified:false
  }));
  const handling={turnWidthMm,turnHeightMm,turnWidthLowerBound:withHeadsMm===null,
    turnWidthReserveMm:delta(availableWidth,turnWidthMm),turnHeightReserveMm:delta(availableHeight,turnHeightMm),
    feedDepthReserveMm:delta(s.approachMm,g.bodyDepthMm,t),
    doorRemovalReserveMm:delta(s.approachMm,g.doorSweepMm,s.doorRemovalMm,t),delivery,doors,
    straightFeedVerified:false,doorRemovalVerified:false};
  const shelves=extraction(model);
  const heldOpenings=readings(s.holdAnglesDeg??[],12).map(angleDeg=>{
    check(model.doors.every(d=>angleDeg<=d.angleDeg),'angle exceeds actual stop');
    return {angleDeg,shelves:extraction(model,angleDeg)};
  });
  for (const [code,value] of [['NOMINAL_WIDTH',nominalSpareMm],['NOMINAL_HEIGHT',height.nominalSpareMm],
    ['WIDTH_RESERVE',width.reserveMm],['HEIGHT_RESERVE',height.topReserveMm],['LIFT_TRAVEL',height.liftReserveMm],
    ['FEED_DEPTH',handling.feedDepthReserveMm],['DOOR_REMOVAL',handling.doorRemovalReserveMm]]) {
    if (value!==null && value<0) issue(code);
  }
  if (height.stoneClearanceMm!==null && height.stoneClearanceMm<=0) issue('STONE_CONTACT');
  if (withHeadsMm!==null && availableWidth!==null && withHeadsMm>availableWidth) issue('HEAD_PROJECTION');
  for (const shelf of shelves) {
    if (shelf.leftReserveMm<0 || shelf.rightReserveMm<0) issue('STRAIGHT_SHELF_BLOCKED',shelf.identity);
  }
  return {status:unknown.size || issues.length?'blocked':'review',source:s.source,stage:s.stage,
    commonDatum:s.commonDatum,unknowns:[...unknown],issues,geometry:g,planes,depths,width,height,
    handling,motion,shelves,heldOpenings,siteFitVerified:false,engineeringApproved:false,productionApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false};
}
