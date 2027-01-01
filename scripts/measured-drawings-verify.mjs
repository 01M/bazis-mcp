// Independent pure zero-dependency verifier for ESKD 2D drawing packs.
// Kept strictly separate from scripts/measured-drawings-model.mjs so the builder
// can never self-approve missing panels, bores, grooves, non-standard scales,
// out-of-frame geometry, or colliding dimension labels.

import { isStandardDrawingScale } from './gost-rules.mjs';
import {analyzeSiteFit} from './site-fit.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { verifyDrawingInventory,expectedAreaUm2,expectedBoardM2,expectedPercent,expectedHardware,expectedBoardArticle } from './drawing-inventory.mjs';
import { hasCuttingInputs } from './measured-cutting.mjs';
import { textWidthMm } from './measured-drawings-fonts.mjs';
import { printedOutline } from './measured-drawings-render.mjs';
import { verifyInstallationReports } from './measured-draft-plan.mjs';
import { checkedReceiptPositions } from './measured-receipt-positions.mjs';
import { drawerSlots, panelSemantics } from './measured-panel-semantics.mjs';

const EPS = 0.05;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const round3 = v => Math.round(v * 1000) / 1000;

function expectedCutSizeMm(panel) {
  let cutLen = panel.faceSizeMm[0];
  let cutWid = panel.faceSizeMm[1];
  for (const band of panel.bands ?? []) {
    if (!band.clipPanel) continue;
    if (band.edge === 'left' || band.edge === 'right') cutLen -= band.thicknessMm;
    else if (band.edge === 'bottom' || band.edge === 'top') cutWid -= band.thicknessMm;
    else if (band.edge === 'front') {
      if (panel.localY[panel.frontAxis??2] === 0) cutLen -= band.thicknessMm;
      else cutWid -= band.thicknessMm;
    }
  }
  return [round3(cutLen), round3(cutWid)];
}

function expectedLocalBores(panel, blockOriginMm, fittings) {
  const origin = panel.panelOriginMm.map((v, i) => v + blockOriginMm[i]);
  const out = [];
  for (const f of fittings ?? []) {
    for (const b of f.bores ?? []) {
      if (b.panelId !== panel.identity) continue;
      const rel = b.at.map((v, i) => v - origin[i]);
      const x = round3(dot(rel, panel.localX));
      const y = round3(dot(rel, panel.localY));
      const z = round3(dot(rel, panel.localZ));
      const dz = round3(dot(b.axis, panel.localZ));
      const mode = b.calculatedDrillMode ?? b.drillMode;
      const kindLabel = mode === 1 ? 'скв.' : Math.abs(dz) > 0.5 ? (dz > 0 ? 'лиц.' : 'тыл.') : 'торц.';
      out.push({ x, y, z, dx:dot(b.axis,panel.localX), dy:dot(b.axis,panel.localY), dz,kind:f.kind,
        d: round3(b.d), t: round3(b.t), kindLabel });
    }
  }
  return out;
}

function aabbOverlaps(a, b, pad = 0.05) {
  return (
    a.x < b.x + b.w - pad &&
    a.x + a.w - pad > b.x &&
    a.y < b.y + b.h - pad &&
    a.y + a.h - pad > b.y
  );
}

function boxInsideFrame(box, frame, eps = 0.15) {
  return (
    Number.isFinite(box.x) &&
    Number.isFinite(box.y) &&
    Number.isFinite(box.w) &&
    Number.isFinite(box.h) &&
    box.w >= 0 &&
    box.h >= 0 &&
    box.x >= frame.x - eps &&
    box.y >= frame.y - eps &&
    box.x + box.w <= frame.x + frame.w + eps &&
    box.y + box.h <= frame.y + frame.h + eps
  );
}

function matchBoreList(expected, actual, withAxes = false) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false;
  const used = new Array(actual.length).fill(false);
  for (const e of expected) {
    const idx = actual.findIndex((a, i) =>
      !used[i] &&
      Math.abs(a.x - e.x) <= EPS &&
      Math.abs(a.y - e.y) <= EPS &&
      Math.abs(a.z - e.z) <= EPS &&
      Math.abs(a.d - e.d) <= EPS &&
      Math.abs(a.t - e.t) <= EPS &&
      (!withAxes || (a.dx===e.dx && a.dy===e.dy && a.dz===e.dz)) &&
      a.kindLabel === e.kindLabel
    );
    if (idx < 0) return false;
    used[idx] = true;
  }
  return true;
}

function matchGrooveList(expected, actual) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false;
  const used = new Array(actual.length).fill(false);
  for (const e of expected) {
    const idx = actual.findIndex((a, i) =>
      !used[i] &&
      a.axis === e.axis && a.through===e.through && a.opId===e.opId && a.role===e.role &&
      a.sign === (e.sign || e.name) && a.highFace === e.highFace && a.stopped === e.stopped &&
      a.startMm === e.startMm && a.endMm === e.endMm &&
      Math.abs(a.centerMm - e.centerMm) <= EPS &&
      Math.abs(a.widthMm - e.widthMm) <= EPS &&
      Math.abs(a.depthMm - e.depthMm) <= EPS
    );
    if (idx < 0) return false;
    used[idx] = true;
  }
  return true;
}

// Use the unrounded projection. The apex can incur two rounds of 0.005 mm
// (endpoint and midpoint). Both strokes must share exactly the same apex.
function liftSymbolMatches(lines, identity, x, y, w, h) {
  const pair = lines.filter(l => l.doorId === identity).sort((a,b) => a.x1 - b.x1);
  return pair.length === 2 && pair[0].x2 === pair[1].x2 && pair[0].y2 === pair[1].y2 &&
    pair.every((l,i) => l.style === 'dashed' && [l.x1,l.x2,l.y1,l.y2].every(Number.isFinite) &&
      Math.abs(l.x1 - (x + i*w)) <= 0.005001 && Math.abs(l.y1 - (y+h)) <= 0.005001 &&
      Math.abs(l.x2 - (x+w/2)) <= 0.010001 && Math.abs(l.y2 - y) <= 0.005001);
}

// Only the page layout comes from the sheet. Derive all three extents and
// projected panel rectangles from the recipe, independently of the drawing BOM.
function moduleStock(recipe,asm,expected,sheet,issue) {
  const shared=recipe.assemblies.flatMap(a=>a.panels).filter(p=>p.sharedAssemblyIds?.includes(asm.id));
  const refs=sheet?.labels.filter(l=>l.kind==='shared-stock');
  if(refs && (refs.length!==Number(shared.length>0) ||
      shared.length && refs[0]?.text!=='Общие детали, поз. '+shared.map(b=>expected.get(b.identity).artPos).join(', ')+
      '   /   виды в пределах модуля')) issue('MODULE_SHARED_STOCK');
  if(!shared.length) return asm;
  const panels=asm.panels.filter(p=>!p.sharedAssemblyIds);
  const axis=asm.quarterTurn?2:0,sign=asm.quarterTurn===1?-1:1;
  for(const p of shared) {
    const worldMinMm=p.worldMinMm.slice(),worldMaxMm=p.worldMaxMm.slice();
    const ends=[worldMinMm[axis],worldMaxMm[axis]];
    const first=p.sharedAssemblyIds[0]===asm.id,last=p.sharedAssemblyIds.at(-1)===asm.id;
    if(!first) ends[sign<0?1:0]=asm.blockOriginMm[axis];
    if(!last) ends[sign<0?0:1]=asm.blockOriginMm[axis]+sign*asm.spec.widthMm;
    [worldMinMm[axis],worldMaxMm[axis]]=ends;
    const grooves=(p.grooves??[]).filter(g=>g.worldMinMm[axis]>=ends[0]&&g.worldMaxMm[axis]<=ends[1]);
    if(p.role==='plinth' && grooves.length) {
      worldMaxMm[1]=grooves[0].worldMinMm[1];
      grooves.length=0;
    }
    panels.push({...p,worldMinMm,worldMaxMm,grooves});
  }
  return {...asm,panels};
}

// References come from the installed assembly or the physical shelf edges.
// Check the actual strokes, including both lips of a C-channel.
function verifyKitchenView(sheet,asm,projection,base,{left,front,station},issue) {
  const s=asm.spec,sc=sheet.scaleRatio,stack=s.applianceStack,g=s.gola;
  const forView=v=>v.assemblyId===asm.id && v.projection===projection;
  const outlines=sheet.primitives.rects.filter(forView),profiles=sheet.primitives.polygons.filter(forView);
  const fail=kind=>issue('KITCHEN_PROJECTION',{assemblyId:asm.id,projection,kind});
  function box(kind,x,y,w,h,fill='none') {
    const i=outlines.findIndex(r=>r.kitchen===kind);
    if(i<0) return fail(kind);
    const [r]=outlines.splice(i,1);
    if(r.layer!=='REGISTER' || r.style!==(fill==='none' || kind==='shaft'?'dashed':'thin') ||
        r.fill!==fill || ![r.x-x,r.y-base+sc*(y+h),r.w-w*sc,r.h-h*sc].every(n=>Math.abs(n)<.000501))
      fail(kind);
  }
  const h=s.heightMm,t=s.panelThicknessMm,w=s.widthMm;
  for(const p of [g?.top,...g?.middle??[]].filter(Boolean)) {
    const top=p===g.top,id=top?'L':'C'+(1+g.middle.indexOf(p));
    const grip=top?p.frontDropMm:p.frontGapMm;
    if(left!==undefined) box(id,left,top?h-grip:p.centerYmm-grip/2,w,grip,'side');
    if(front===undefined) continue;
    const x=front-p.depthMm*sc,y=base-(top?h:p.centerYmm+p.heightMm/2)*sc;
    const lower=y+p.heightMm*sc,a=x+p.wallMm*sc,b=y+p.wallMm*sc;
    const bottom=lower-p.wallMm*sc;
    const edges=[[front,y],[x,y],[x,lower],...(top?[[a,lower]]:[[front,lower],[front,bottom],[a,bottom]]),
      [a,b],[front,b]];
    const index=profiles.findIndex(q=>q.kitchen===id);
    if(index<0) {fail(id);continue;}
    const [q]=profiles.splice(index,1);
    if(q.layer!=='REGISTER' || q.fill!=='side' || q.style!=='thin' || q.points.length!==edges.length ||
       edges.some((v,i)=>v.some((u,j)=>!(Math.abs(q.points[i]?.[j]-u)<.000501)))) fail(id);
  }
  if(stack && (station===undefined || station>t && station<w-t)) {
    const part=id=>asm.panels.find(p=>p.panelId===id);
    if(left!==undefined) box('inlet',left+t*sc,part('plinth').worldMaxMm[1]-asm.blockOriginMm[1],
      w-2*t,stack.inletHeightMm,'strip');
    if(front!==undefined) box('shaft',front-s.depthMm*sc,0,stack.shaftDepthMm,
      h+(s.countertop?.thicknessMm??0),'strip');
    stack.bays.forEach((bay,i)=>{
      if(bay.kind==='open') return;
      const lower=part(i?'appliance-support-'+i:'bottom').worldMaxMm[1];
      const upper=part(i===stack.bays.length-1?'top':'appliance-support-'+(i+1)).worldMinMm[1];
      const key=bay.kind+'-'+i,level=lower-asm.blockOriginMm[1];
      if(left!==undefined) box(key,left+t*sc,level,w-2*t,upper-lower);
      if(front!==undefined) box(key,front-bay.depthMm*sc,level,bay.depthMm,upper-lower);
    });
  }
  if(s.dishwasher) {
    if(left!==undefined) box('dishwasher-0',left,0,w,h);
    if(front!==undefined) box('dishwasher-0',front-s.depthMm*sc,0,s.depthMm,h);
  }
  if(outlines.length||profiles.length) fail('extra');
}

function verifyRailPlans(sheet,panels,issue) {
  const rails=sheet.primitives.rects.filter(r=>r.kitchen==='rail');
  for(const p of panels) if(['rail-front','rail-rear','rail-upright'].includes(p.role)) {
    const plan=sheet.primitives.rects.find(r=>r.view==='plan'&&r.identity===p.identity);
    const k=rails.findIndex(r=>r.identity===p.identity);
    const mark=k<0?null:rails.splice(k,1)[0];
    if(!plan || !mark || mark.layer!=='REGISTER' || mark.style!=='dashed' ||
        ['x','y','w','h'].some(n=>mark[n]!==plan[n])) issue('RAIL_PLAN',{identity:p.identity});
  }
  if(rails.length) issue('RAIL_PLAN');
}

function verifyPlinthRelief(sheet,panels,issue) {
  const {originX,frontBottomY}=sheet.sourceCoverage;
  const sc=sheet.scaleRatio;
  const marks=sheet.primitives.rects.filter(r=>r.kitchen==='plinth-drop');
  for(const p of panels.filter(p=>p.panelId==='plinth')) {
    const r=sheet.primitives.rects.find(r=>r.view==='elevation'&&r.identity===p.identity);
    const holes=(p.grooves??[]).filter(g=>g.through);
    const cuts=[];
    for(const g of holes) {
      const i=marks.findIndex(m=>m.identity===p.identity);
      if(i<0) {issue('PLINTH_RELIEF');continue;}
      const [m]=marks.splice(i,1);
      cuts.push(m);
      if(m.layer!=='REGISTER' || m.fill!=='window' || ![m.x-originX-g.worldMinMm[0]*sc,
        m.y-frontBottomY+g.worldMaxMm[1]*sc,m.w-(g.worldMaxMm[0]-g.worldMinMm[0])*sc,
        m.h-(g.worldMaxMm[1]-g.worldMinMm[1])*sc].every(d=>Math.abs(d)<.005001)) issue('PLINTH_RELIEF');
    }
    checkNotchInk(r,cuts,issue);
  }
  if(marks.length) issue('PLINTH_RELIEF');
}

// Check the printed installation references independently of the workshop
// export. The datum and the order of each pair are part of the dimension.
function verifyVentLabel(sheet,stack,issue) {
  const printed=sheet.labels.filter(l=>l.kind==='vent' && /\d/.test(l.text));
  const expected=stack ? ['Вентиляция / шахта '+mmText(stack.shaftDepthMm)+
    ' мм · вход в цоколе '+mmText(stack.inletHeightMm)+' мм'] : [];
  if (!same(printed.map(l=>l.text.replace(/ +/g,' ')),expected)) issue('VENT_LABEL');
}

function verifyModuleSheet(asm, frontFacing, sheet, addIssue) {
  const { originX, frontBotY, sideOriginX, topViewY } = sheet.sourceCoverage;
  const scale = sheet.scaleRatio;
  const issue = (code, detail = {}) => addIssue(code, { assemblyId: asm.id, ...detail });
  if (!asm.panels.length || ![originX, frontBotY, sideOriginX, topViewY, scale].every(Number.isFinite) ||
      scale <= 0 || typeof sheet.scale !== 'string' || scale !== 1 / Number(sheet.scale.split(':')[1]) || asm.panels.some(p =>
        [0, 1, 2].some(i => !Number.isFinite(p.worldMinMm?.[i]) || !Number.isFinite(p.worldMaxMm?.[i]) ||
          p.worldMinMm[i] >= p.worldMaxMm[i]))) {
    issue('MODULE_GEOMETRY_INVALID');
    return;
  }
  const lo = [0, 1, 2].map(i => Math.min(...asm.panels.map(p => p.worldMinMm[i])));
  const hi = [0, 1, 2].map(i => Math.max(...asm.panels.map(p => p.worldMaxMm[i])));
  const width = asm.quarterTurn ? 2 : 0, depth = 2 - width;
  const dimensions = sheet.dimensions ?? [];
  const labels = sheet.labels ?? [];
  if(!labels.some(l=>l.kind==='view-title' && l.text==='Вид слева' && l.y>frontBotY && l.y<topViewY))
    issue('MODULE_DIRECTION');
  const slots = drawerSlots(asm.spec);
  const {dishwasher:dw,gola,applianceStack}=asm.spec;
  verifyVentLabel(sheet,applianceStack,issue);
  const printed=kind=>labels.filter(l=>l.kind===kind).map(l=>l.text.replace(/ +/g,' '));
  if (!same(printed('dishwasher'),dw ? [
    'ПММ / проём '+[dw.openingWidthMm,asm.spec.heightMm,asm.spec.depthMm].map(mmText).join('×')+' мм',
    'Понижение цоколя '+mmText(dw.plinthDropMm)+' мм · ось от пола '+mmText(dw.pivotHeightMm)+' мм',
    'Ось от передней плоскости корпуса вглубь '+mmText(dw.pivotInsetMm)+' мм'
  ] : [])) issue('DISHWASHER_LABEL');
  const grips=[];
  if (gola && !asm.panels.some(p=>panelSemantics(p,slots).role==='door')) {
    if (gola.top) grips.push('L / отступ '+mmText(gola.top.frontDropMm)+' мм');
    if (gola.middle) grips.push('C / зазоры '+gola.middle.map(c=>mmText(c.frontGapMm)).join(', ')+' мм');
  }
  if (!same(printed('gola').filter(text=>/\d/.test(text)),grips.length?['Gola · '+grips.join(' · ')]:[]))
    issue('GOLA_LABEL');
  if (dimensions.length !== 3 || labels.filter(l => l.kind === 'dimension').length !== 3)
    issue('MODULE_DIMENSION_COUNT');
  for (const [i, axis] of ['w', 'h', 'd'].entries()) {
    const k = [width, 1, depth][i];
    const expected = round3(hi[k] - lo[k]);
    const d = dimensions.find(item => item.chainId === `mod-${asm.id}-${axis}`);
    const printed = mmText(expected);
    if (!d || d.orientation !== (i === 1 ? 'vertical' : 'horizontal') ||
        d.startMm !== 0 || d.endMm !== expected || d.valueMm !== expected || d.text !== printed ||
        !labels.some(l => l.kind === 'dimension' && l.text === printed &&
          l.x === d.labelBox?.x && l.y === d.labelBox?.y)) {
      issue('MODULE_DIMENSION_MISMATCH', { axis, expected });
    }
  }
  const niche = asm.spec.niche;
  if (niche) {
    const numbers = kind => labels.find(l => l.kind === kind && typeof l.text === 'string')?.text.match(/-?\d+(?:[.,]\d+)?/g)
      ?.map(n => Number(n.replace(',', '.')));
    const gaps = ['left', 'right', 'rear', 'front'].map(side => niche[side + 'GapMm'] ?? 0);
    const actual = numbers('installation-gaps');
    const size = numbers('niche');
    if (size?.length !== 2 || size[0] !== niche.widthMm || size[1] !== niche.depthMm ||
        actual?.length !== 4 || gaps.some((gap, i) => actual[i] !== gap)) issue('MODULE_NICHE_MISMATCH');
  }

  const rects = (sheet.primitives?.rects ?? []).filter(r => ['CONTOUR', 'HIDDEN'].includes(r.layer));
  // The drawing rounds each projected endpoint to 0.01 mm of paper. Consume
  // rectangles once, even when two panels coincide in one projection.
  function take(layer, x, y, w, h, cutoutSign) {
    const index = rects.findIndex(r => r.layer === layer && r.cutoutSign === cutoutSign &&
      [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0 &&
      Math.abs(r.x - x) <= 0.005001 && Math.abs(r.y - y) <= 0.005001 &&
      Math.abs(r.w - w) <= 0.010001 && Math.abs(r.h - h) <= 0.010001);
    if (index < 0) return false;
    rects.splice(index, 1);
    return true;
  }
  const positive = asm.quarterTurn ? asm.frontFacing === '+X' : frontFacing === '+Z';
  const origin=asm.blockOriginMm;
  const face=origin[depth]+(frontFacing==='+Z'?(asm.quarterTurn||1)*asm.spec.depthMm:0);
  verifyKitchenView(sheet,asm,'module',frontBotY+(lo[1]-origin[1])*scale,{
    left:originX+(asm.quarterTurn===1?hi[2]-origin[2]:origin[width]-lo[width])*scale,
    front:sideOriginX+(positive?face-lo[depth]:hi[depth]-face)*scale
  },issue);
  verifyRailPlans(sheet,asm.panels,issue);
  const rear = p => (positive ? p.worldMinMm[depth] - lo[depth] : hi[depth] - p.worldMaxMm[depth]) * scale;
  const left = p => originX + (asm.quarterTurn === 1 ? hi[2] - p.worldMaxMm[2] : p.worldMinMm[width] - lo[width]) * scale;
  const extent = (p, i) => (p.worldMaxMm[i] - p.worldMinMm[i]) * scale;
  const lines = (sheet.primitives?.lines ?? []).filter(l => l.layer === 'KINEMATICS');
  let expectedLines = 0;
  for (const p of asm.panels) {
    const layer = p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR';
    const x = left(p);
    const y = frontBotY - (p.worldMaxMm[1] - lo[1]) * scale;
    const z = rear(p);
    const [w, h, d] = [width, 1, depth].map(i => extent(p, i));
    const {role,hingeSide}=panelSemantics(p,slots);
    const occluded=role==='shelf' && asm.panels.some(q=>panelSemantics(q,slots).role==='side' &&
      left(q)+extent(q,width)<=x+1e-8 && [depth,1].every(i=>q.worldMinMm[i]<=p.worldMinMm[i] &&
        q.worldMaxMm[i]>=p.worldMaxMm[i]));
    if (!take(layer, x, y, w, h) || !take(occluded?'HIDDEN':layer, sideOriginX + z, y, d, h) ||
        !take(layer, x, topViewY + z, w, d) ||
        occluded && !sheet.primitives.rects.some(r=>r.view==='side' && r.identity===p.identity &&
          r.layer==='HIDDEN' && r.style==='dashed')) issue('MODULE_PANEL_PROJECTION', { identity: p.identity });
    if (hingeSide === 'top') {
      expectedLines += 2;
      if (!liftSymbolMatches(lines, p.identity, x, y, w, h)) issue('MODULE_LIFT_SYMBOL', { identity: p.identity });
    } else if (role==='door') {
      expectedLines+=2;
      const leftHinge=hingeSide==='left';
      const pair=lines.filter(l=>l.doorId===p.identity).sort((a,b)=>a.y1-b.y1);
      if (pair.length!==2 || pair.some((l,i)=>l.style!=='dashed' ||
          !(Math.abs(l.y1-y-i*h)<=0.005001 && Math.abs(l.y2-y-h/2)<=0.010001 &&
            Math.abs(l.x1-x-(leftHinge?w:0))<=0.005001 && Math.abs(l.x2-x-(leftHinge?0:w))<=0.005001)))
        issue('MODULE_HINGE_SYMBOL',{identity:p.identity});
    }
    if (p.panelId !== 'countertop') continue;
    for (const g of p.grooves ?? []) {
      if (g.through && !take('CONTOUR', left(g), topViewY + rear(g), extent(g,width), extent(g,depth), g.sign))
        issue('MODULE_WINDOW_PROJECTION', { sign: g.sign });
    }
  }
  if (lines.length !== expectedLines || sheet.primitives?.arcs?.some(a => a.layer === 'KINEMATICS'))
    issue('MODULE_DOOR_SYMBOL_COUNT');
  if (rects.length) issue('MODULE_EXTRA_PROJECTION');
}

// Decode legacy evidence separately from the drawing BOM. A custom pivot or
// several competing records cannot establish a simple corner sweep.
function expectedDoorAngle(p, hingeSide, asm, kinematics) {
  if (p.openingAngleDeg !== undefined) return p.openingAngleDeg;
  const angles = new Set();
  let animated = false, reported = false;
  for (const b of asm.animatedBlocks ?? []) {
    if (!b.panelIdentities.includes(p.identity)) continue;
    const motion = b.animation;
    if (animated || b.panelIdentities.length !== 1 || motion.kind !== 'rotate' ||
        motion.axisStartMm || motion.axisEndMm || (motion.doorShiftMm ?? 0) !== 0 ||
        b.salonType !== (hingeSide === 'right' ? 'doorRight' : 'doorLeft')) return null;
    animated = true;
    angles.add(motion.doorAngleDeg);
  }
  for (const d of Array.isArray(kinematics?.doors) ? kinematics.doors : []) {
    if (d.id !== p.identity) continue;
    if (reported || (d.hingeSide !== undefined && d.hingeSide !== hingeSide)) return null;
    if (d.pivotOffsetMm !== undefined && (!Array.isArray(d.pivotOffsetMm) ||
        d.pivotOffsetMm.length !== 2 || d.pivotOffsetMm.some(v => v !== 0))) return null;
    reported = true;
    angles.add(d.effectiveAngleDeg);
  }
  const [angle] = angles;
  return angles.size === 1 && Number.isFinite(angle) && angle >= 1 && angle <= 180 ? angle : null;
}

// Compare the printed XZ plan against world extents. A stack of panels can
// legitimately have coincident footprints. Consume each projection once.
function verifyCornerPlan(recipe, sheet, addIssue) {
  const {originX,planTopY} = sheet.sourceCoverage, scale = sheet.scaleRatio;
  const {width, depth} = recipe.projectBoundsMm;
  const rects = sheet.primitives.rects.filter(r =>
    ['CONTOUR','HIDDEN'].includes(r.layer) && r.y >= planTopY);
  function consume(p, box, sign) {
    const lo = box.worldMinMm, hi = box.worldMaxMm;
    const x = originX + lo[0] * scale;
    const y = planTopY + (recipe.frontFacing === '+Z' ? lo[2] : depth-hi[2]) * scale;
    const w = (hi[0]-lo[0]) * scale, h = (hi[2]-lo[2]) * scale;
    const i = rects.findIndex(r => r.layer === (p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR') &&
      r.cutoutSign === sign && [r.x,r.y,r.w,r.h].every(Number.isFinite) && r.w > 0 && r.h > 0 &&
      Math.abs(r.x-x) <= 0.005001 && Math.abs(r.y-y) <= 0.005001 &&
      Math.abs(r.w-w) <= 0.010001 && Math.abs(r.h-h) <= 0.010001);
    if (i < 0) addIssue('CORNER_PLAN_PROJECTION', {identity:p.identity, sign});
    else rects.splice(i,1);
  }
  for (const asm of recipe.assemblies) for (const p of asm.panels) {
    consume(p,p);
    if (p.panelId === 'countertop') for (const g of p.grooves ?? []) if (g.through) consume(p,g,g.sign);
  }
  if (rects.length) addIssue('CORNER_PLAN_EXTRA');
  const spans=[['ov-total-x',width],['ov-plan-x',width],['ov-depth',depth]];
  if (recipe.corner) {
    const reach=(wing,k,plus,size)=>Math.max(...recipe.assemblies.filter(a=>a.wing===wing)
      .flatMap(a=>a.panels).filter(p=>p.panelId!=='corner-support')
      .map(p=>plus?p.worldMaxMm[k]:round3(size-p.worldMinMm[k])));
    const east=recipe.corner.turn==='left', b=reach('B',0,east,width);
    spans.push(['ov-a-depth',reach('A',2,recipe.frontFacing==='+Z',depth)],['ov-b-depth',b,east?0:round3(width-b)]);
  }
  for (const [chainId,size,start=0] of spans) {
    const dims = sheet.dimensions.filter(d => d.chainId === chainId);
    if (dims.length !== 1 || !(size>0) || dims[0].startMm !== start || dims[0].endMm !== round3(start+size) ||
        dims[0].orientation!==(chainId==='ov-a-depth'||chainId==='ov-depth'?'vertical':'horizontal') ||
        dims[0].text !== mmText(size))
      addIssue('CORNER_PLAN_DIMENSION', {chainId});
  }
}

function verifyPlanWindows(recipe,sheets,overview,expected,issue) {
  const expectedRows=[], tags=overview.labels.filter(l=>l.kind==='window');
  const {originX,planTopY}=overview.sourceCoverage, sc=overview.scaleRatio;
  for (const a of recipe.assemblies) for (const p of a.panels) if (p.panelId==='countertop') {
    for (const slot of p.grooves??[]) if (slot.through) {
      const min=slot.worldMinMm,max=slot.worldMaxMm, no=String(expectedRows.length+1);
      const x=min[0], y=recipe.frontFacing==='+Z'?min[2]:recipe.projectBoundsMm.depth-max[2];
      const w=max[0]-x, h=max[2]-min[2];
      expectedRows.push([no,expected.get(p.identity).artPos,...[x,y,w,h].map(mmText)]);
      const j=tags.findIndex(l=>l.text===no), label=tags[j];
      if (label) {
        tags.splice(j,1);
        if (!(Math.abs(label.x+label.w/2-originX-(x+w/2)*sc)<0.014 &&
              Math.abs(label.y+label.h/2-planTopY-(y+h/2)*sc)<0.014))
          issue('PLAN_WINDOW_TAG',{no});
      } else if (w*sc>=2*no.length+2 && h*sc>=5) issue('PLAN_WINDOW_TAG',{no});
    }
  }
  const tables=[overview,...sheets.filter(s=>s.kind==='windows')].flatMap(s=>s.tables.filter(t=>t.id==='plan-windows'));
  if (tags.length || tables.some(t=>!t.rows.length ||
      t.title!=='Вырезы столешниц, мм   /   от левого верхнего угла плана' ||
      !same(t.headers,['№','Поз.','Слева','Сверху','Ширина','Глубина'])) ||
      !same(tables.flatMap(t=>t.rows),expectedRows)) issue('PLAN_WINDOWS');
}

// The overview has room for the first four roll groups only when at least
// 70 mm remain beside the full door sweep. Compare to recipe stock, not BOM.
function verifyBandLegend(sheet, bands, right, addIssue) {
  const legends = (sheet.tables ?? []).filter(t => t.id === 'ov-legend');
  const x = onPaper(Math.max(sheet.titleBlockMm.x, right + 18));
  const fits = onPaper(sheet.frameMm.x + sheet.frameMm.w - x - 3) >= 70;
  if (!fits && !legends.length) return;
  const expected = bands.slice(0, 4).map(b => [
    'Кромка ' + mmText(b.thicknessMm) + '×' + mmText(b.widthMm) + ' мм',
    b.code ? b.code + ' · ' + b.material : b.material
  ]);
  const rows = legends[0]?.rows;
  const actual = Array.isArray(rows) && rows.filter(r => String(r?.[0]).startsWith('Кромка'));
  if (legends.length !== 1 || !same(actual, expected)) addIssue('OVERVIEW_BAND_LEGEND');
}

function verifyDoorSymbols(recipe, sheets, kinematics, addIssue, bands) {
  const overviews = sheets.filter(s => s.kind === 'overview');
  if (overviews.length !== 1) return addIssue('OVERVIEW_COUNT');
  const sheet = overviews[0], scale = sheet.scaleRatio;
  const { originX, frontBottomY, planTopY } = sheet.sourceCoverage ?? {};
  if (![originX, frontBottomY, planTopY, scale].every(Number.isFinite) || scale <= 0 ||
      typeof sheet.scale !== 'string' || scale !== 1 / Number(sheet.scale.split(':')[1])) return addIssue('OVERVIEW_LAYOUT');
  const lines = (sheet.primitives?.lines ?? []).filter(l => l.layer === 'KINEMATICS');
  const arcs = sheet.primitives?.arcs ?? [];
  const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) <= 0.005001;
  let expectedLines = 0, expectedArcs = 0, right = recipe.projectBoundsMm.width;
  for (const asm of recipe.assemblies) {
    const slots = drawerSlots(asm.spec);
    for (const p of asm.panels) {
      const { role, hingeSide } = panelSemantics(p, slots);
      if (role !== 'door') continue;
      const left = hingeSide === 'left', identity = p.identity;
      const lo = p.worldMinMm, hi = p.worldMaxMm;
      const angle = expectedDoorAngle(p, hingeSide, asm, kinematics);
      if (hingeSide === 'top') {
        const config = recipe.liftMotion;
        const maximum = config ? config.doorMaxAngleDeg : 180;
        const limit = config ? (config.doorLimiters?.[identity] ?? maximum) : angle;
        const owners = (asm.animatedBlocks ?? []).filter(b => b.panelIdentities.includes(identity));
        if (!Number.isFinite(maximum) || maximum > 180 || !Number.isFinite(angle) ||
            angle < 1 || angle > maximum || angle !== limit || owners.length > 1 ||
            (config && owners.length !== Number(config.animated)) ||
            owners.some(b => b.salonType !== 'doorLift' || b.animation?.kind !== 'rotate' ||
              b.animation.doorAngleDeg !== (recipe.frontFacing === '+Z' ? -angle : angle)))
          addIssue('LIFT_ANGLE_MISMATCH', { identity });
        // Wing B is seen edge-on here. Its front symbol belongs on the module sheet.
        if (asm.quarterTurn) continue;
        expectedLines += 2;
        const x = originX + lo[0]*scale, y = frontBottomY - hi[1]*scale;
        const w = (hi[0]-lo[0])*scale, h = (hi[1]-lo[1])*scale;
        if (!liftSymbolMatches(lines, identity, x, y, w, h) ||
            !sheet.primitives?.rects?.some(r => r.layer === 'CONTOUR' && r.fill === 'facade' &&
              close(r.x,x) && close(r.y,y) && close(r.x+r.w,x+w) && close(r.y+r.h,y+h)))
          addIssue('LIFT_FRONT_PROJECTION', { identity });
        continue;
      }
      const owners=(asm.animatedBlocks??[]).filter(b=>b.panelIdentities.includes(identity));
      const anim=owners[0]?.animation;
      const explicit=!!(anim?.axisStartMm || anim?.axisEndMm);
      const face=explicit && angle>90;
      if (explicit) {
        // Verify the actual native axis after moving from the model seat
        // to the installed plane, independently of the drawn arc centre.
        const facing=asm.frontFacing??recipe.frontFacing, depth=asm.quarterTurn?0:2;
        const positive=facing[0]==='+';
        const d=p.sectionId?asm.spec.sections.find(s=>s.id===p.sectionId)?.doors:asm.spec?.doors;
        const shift=recipe.frontDatums && d?.workingGapMm!==undefined ?
          (positive?1:-1)*(d.workingGapMm-d.modelGapMm):0;
        const atDepth=(face===positive?hi:lo)[depth];
        const width=2-depth, atWidth=(left===(asm.quarterTurn===1)?hi:lo)[width];
        const matches=(v,y)=>Array.isArray(v) && v.length===3 && [0,1,2].every(i=>Number.isFinite(v[i]) &&
          Math.abs(v[i]+asm.blockOriginMm[i]-(i===depth?atDepth-shift:i===width?atWidth:y))<1e-8);
        if (owners.length!==1 || owners[0].id!==identity || Math.abs(anim.doorAngleDeg)!==angle ||
            !matches(anim.axisStartMm,lo[1]) || !matches(anim.axisEndMm,hi[1]))
          addIssue('DOOR_SWEEP_AXIS',{identity});
      }
      if (asm.quarterTurn) {
        // A side-on leaf has no front triangle.
        if (angle === null) continue;
        const plus = asm.frontFacing === '+X';
        const hingeZ = (left === (asm.quarterTurn === 1) ? hi : lo)[2];
        const pivotX = (plus===face ? hi : lo)[0];
        const cx = originX + pivotX * scale;
        const cy = planTopY + (recipe.frontFacing === '+Z' ? hingeZ : recipe.projectBoundsMm.depth-hingeZ) * scale;
        const span = (hi[2] - lo[2]) * scale;
        if (plus) right = Math.max(right, pivotX + hi[2] - lo[2]);
        const pieces = arcs.filter(a => a.doorId === identity).sort((a,b) => a.startDeg - b.startDeg);
        const intervals = !plus ? (left ? [[90,90+angle]] : [[270-angle,270]])
          : angle <= 90 ? (left ? [[270,270+angle]] : [[90-angle,90]])
          : left ? [[0,angle-90],[270,360]] : [[0,90],[450-angle,360]];
        expectedArcs += intervals.length;
        if (intervals.length !== pieces.length || pieces.some((a,i) =>
          a.layer !== 'KINEMATICS' || !close(a.cx,cx) || !close(a.cy,cy) || !close(a.r,span) ||
          !(Math.abs(a.startDeg-intervals[i][0]) < 1e-10 && Math.abs(a.endDeg-intervals[i][1]) < 1e-10)))
          addIssue('DOOR_SWEEP_MISMATCH', {identity});
        continue;
      }
      const hinge = originX + (left ? lo : hi)[0] * scale;
      const latch = originX + (left ? hi : lo)[0] * scale;
      const edges = lines.filter(l => l.doorId === identity).sort((a,b) => a.y1 - b.y1);
      const middle = frontBottomY - (lo[1] + hi[1]) * scale / 2;
      expectedLines += 2;
      if (edges.length !== 2 || edges.some((l, i) => !close(l.x1, latch) || !close(l.x2, hinge) ||
          !close(l.y1, frontBottomY - (i ? lo : hi)[1] * scale) ||
          !Number.isFinite(l.y2) || Math.abs(l.y2 - middle) > 0.010001)) {
        addIssue('DOOR_HINGE_SYMBOL', { identity });
      }
      if (angle === null) continue;
      if (!left) right = Math.max(right, hi[0] - (hi[0]-lo[0])*Math.cos(angle*Math.PI/180));
      expectedArcs++;
      const pivotDepth = recipe.frontFacing === '+Z' ?
        (face?hi:lo)[2] : recipe.projectBoundsMm.depth - (face?lo:hi)[2];
      const arc = arcs.find(a => a.doorId === identity);
      if (!arc || arc.layer !== 'KINEMATICS' || !close(arc.cx, hinge) ||
          !close(arc.cy, planTopY + pivotDepth * scale) || !close(arc.r, (hi[0] - lo[0]) * scale) ||
          arc.startDeg !== (left ? 0 : 180 - angle) || arc.endDeg !== (left ? angle : 180)) {
        addIssue('DOOR_SWEEP_MISMATCH', { identity });
      }
    }
  }
  if (arcs.length !== expectedArcs || lines.length !== expectedLines) addIssue('DOOR_SYMBOL_COUNT');
  verifyBandLegend(sheet, bands, originX + right*scale, addIssue);
  if (recipe.corner) verifyCornerPlan(recipe, sheet, addIssue);
}

const mmText = v => String(Math.round(v*1000)/1000).replace('.', ',');
const onPaper = v => Math.round(v*100)/100;

// The layout supplies only a paper origin and a scale. Recover the three
// facing planes from world extents, including rotated returns; no drawing
// coordinates, profile signatures, or builder transforms are reused.
function verifyAxonometry(recipe, sheet, layout, id, assembly, issue) {
  if (!layout || layout.id!==id || ![layout.cx,layout.cy,layout.sc].every(Number.isFinite) ||
      !isStandardDrawingScale(layout.scale) || layout.sc!==1/Number(layout.scale.split(':')[1])) {
    issue('AXON_LAYOUT',{id});
    return;
  }
  const {cx,cy,sc}=layout;
  const all=assembly?[assembly]:recipe.assemblies, panels=all.flatMap(a=>a.panels);
  const side=!assembly && all.some(a=>a.quarterTurn && a.frontFacing==='-X');
  const rear=id==='rear', width=assembly?.quarterTurn?2:0, depth=2-width;
  const min=assembly?[0,1,2].map(i=>Math.min(...panels.map(p=>p.worldMinMm[i]))):[0,0,0];
  const max=assembly?[0,1,2].map(i=>Math.max(...panels.map(p=>p.worldMaxMm[i]))):
    [recipe.projectBoundsMm.width,recipe.projectBoundsMm.height,recipe.projectBoundsMm.depth];
  const dx=max[width]-min[width], dz=max[depth]-min[depth];
  const reverseX=assembly?assembly.quarterTurn===1:side!==rear;
  const reverseZ=assembly?.quarterTurn?assembly.frontFacing==='-X':(recipe.frontFacing==='+Z')===rear;
  function extent(p,i,negative=false) {
    if (negative) return [max[i]-p.worldMaxMm[i],max[i]-p.worldMinMm[i]];
    return [p.worldMinMm[i]-min[i],p.worldMaxMm[i]-min[i]];
  }
  const faces=sheet.primitives.polygons.filter(q=>q.view===id);
  let expected=0;
  for (const a of all) {
    const slots=drawerSlots(a.spec);
    for (const p of a.panels) {
      const role=panelSemantics(p,slots).role, facade=role==='door'||role==='drawer-facade'||role==='dishwasher-facade';
      if (id==='open' && facade) continue;
      function checkFace(face,fill,solid=p) {
        const x=extent(solid,width,reverseX), y=extent(solid,1), z=extent(solid,depth,reverseZ);
        const sign=solid===p?undefined:solid.sign;
        const match=faces.filter(q=>q.face===face && q.identity===p.identity && q.cutoutSign===sign);
        expected++;
        const q=match[0];
        const corners=face==='x'?[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]:
          face==='z'?[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]:[[0,1,0],[1,1,0],[1,1,1],[0,1,1]];
        const valid=match.length===1 && q.fill===fill && q.layer==='AXON' && q.points?.length===4 &&
          corners.every(([i,j,k],n)=>{
            const px=cx+(side?-1:1)*sc*Math.sqrt(0.75)*((x[i]-dx/2)-(z[k]-dz/2));
            const py=cy+sc*((x[i]+z[k])/2-y[j]);
            const at=q.points[n];
            return Math.abs(at?.[0]-px)<=0.000501 && Math.abs(at?.[1]-py)<=0.000501 &&
              at[0]>=sheet.frameMm.x && at[0]<=sheet.frameMm.x+sheet.frameMm.w &&
              at[1]>=sheet.frameMm.y && at[1]<=sheet.titleBlockMm.y;
          });
        if (!valid) issue('AXON_FACE',{id,identity:p.identity,face});
      }
      checkFace('x',!assembly && facade && a.quarterTurn?'facade':'side');
      checkFace('z',facade?'facade':'panel');
      checkFace('y','top');
      if (p.panelId==='countertop') for (const slot of p.grooves??[]) if (slot.through) checkFace('opening','window',slot);
    }
  }
  if (faces.length!==expected || (!expected && id==='open' &&
      !sheet.labels.some(l=>l.kind==='no-frame' && l.text==='Только фасады'))) issue('AXON_FACE_COUNT',{id});
}

// Resolve each printed position through the independent receipt/recipe map.
// Check both line segments and the material under the dot. A covered face
// cannot serve as the target of an assembly leader.
function verifyPositionRails(sheet, expectedByIdentity, counts, issue) {
  const labels=sheet.labels.filter(l=>l.kind==='callout');
  const lines=sheet.primitives.lines.filter(l=>l.layer==='CALLOUT' && l.labelId);
  const dots=sheet.primitives.circles.filter(c=>c.layer==='CALLOUT');
  const leaders=lines.filter(l=>l.style==='thin');
  const splits=(a,b)=>{
    const side=(x,y)=>(x-a.x1)*(a.y2-a.y1)-(y-a.y1)*(a.x2-a.x1);
    return side(b.x1,b.y1)*side(b.x2,b.y2)<0;
  };
  for (const [i,l] of leaders.entries()) if (leaders.slice(0,i).some(m=>
    l.view===m.view && splits(l,m) && splits(m,l))) issue('POSITION_CROSSING',{view:l.view});
  if (lines.length!==labels.length*2 || dots.length!==labels.length ||
      labels.length!==Object.values(counts).reduce((n,v)=>n+v,0) ||
      Object.entries(counts).some(([view,n])=>dots.filter(d=>d.view===view).length!==n))
    issue('POSITION_COUNT');
  for (const label of labels) {
    const dot=dots.find(d=>d.labelId===label.id);
    const [lead,shelf]=lines.filter(l=>l.labelId===label.id);
    const record=expectedByIdentity.get(dot?.identity);
    if (!record || !lead || !shelf || record.artPos!==label.text || label.layer!=='CALLOUT' ||
        !dot.fill || dot.r!==0.57 || [lead,shelf].some(l=>l.identity!==dot.identity || l.view!==dot.view) ||
        lead.x1!==dot.cx || lead.y1!==dot.cy || lead.x2!==shelf.x1 || lead.y2!==shelf.y1 ||
        shelf.y1!==shelf.y2 || Math.abs(shelf.y1-label.y-5.1)>0.000001 ||
        Math.abs(shelf.x1+shelf.x2-2*label.x-label.w)>0.021 || Math.abs(Math.abs(shelf.x1-shelf.x2)-11)>0.000001) {
      issue('POSITION_LEADER',{label:label.id});
      continue;
    }
    let target;
    if (sheet.kind==='overview' || sheet.kind==='sections' || sheet.kind==='return' || sheet.kind==='rd-body') {
      target=sheet.primitives.rects.findLast(r=>(r.cut===dot.view || r.view===dot.view) &&
        dot.cx>=r.x && dot.cx<=r.x+r.w && dot.cy>=r.y && dot.cy<=r.y+r.h);
    } else {
      target=sheet.primitives.polygons.findLast(f=>{
        if (f.view!==dot.view || f.points?.length!==4) return false;
        const crosses=f.points.map(([x,y],i)=>{
          const next=f.points[(i+1)%4];
          return (next[0]-x)*(dot.cy-y)-(next[1]-y)*(dot.cx-x);
        });
        return Math.min(...crosses)>=0 || Math.max(...crosses)<=0;
      });
    }
    if (target?.identity!==dot.identity || target.cutoutSign) issue('POSITION_TARGET',{label:label.id});
  }
}

function verifySpatialSheets(recipe,sheets,expectedByIdentity,kinematics,issue) {
  const overview=sheets.find(s=>s.kind==='overview');
  const view=sheets.find(s=>s.kind==='views'), cover=sheets.find(s=>s.kind==='title');
  if (!view || !cover || !overview) return issue('SPATIAL_SHEETS');
  verifyAxonometry(recipe,cover,cover.sourceCoverage.iso,'cover',null,issue);
  if (!cover.labels.some(l=>l.kind==='view-title' && l.text.endsWith('М '+cover.sourceCoverage.iso?.scale)))
    issue('AXON_COVER_SCALE');
  if (overview.sourceCoverage.iso) verifyAxonometry(recipe,overview,overview.sourceCoverage.iso,'overview',null,issue);
  const modules=overview.tables.find(t=>t.id==='ov-modules');
  const legend=overview.tables.find(t=>t.id==='ov-legend');
  const needsTable=legend?.w>86 &&
    overview.titleBlockMm.y-(legend.y+legend.h+6)-12>=recipe.assemblies.length*5.6;
  if (Boolean(modules)!==needsTable) issue('OVERVIEW_MODULE_TABLE');
  if (modules) {
    const expected=recipe.assemblies.map(a=>{
      const {panels}=moduleStock(recipe,a,expectedByIdentity,null,issue);
      const dims=(a.quarterTurn?[2,1,0]:[0,1,2]).map(i=>mmText(
        Math.max(...panels.map(p=>p.worldMaxMm[i]))-Math.min(...panels.map(p=>p.worldMinMm[i]))));
      return [expectedByIdentity.get(a.panels[0].identity).assemblyName,...dims,String(a.panels.length)];
    });
    if (!same(modules.rows,expected)) issue('OVERVIEW_MODULE_SIZE');
    const needsIso=overview.titleBlockMm.y-(modules.y+modules.h+12)>=39;
    if (needsIso!==Boolean(overview.sourceCoverage.iso) || (needsIso &&
        !overview.labels.some(l=>l.kind==='view-title' && l.text.endsWith('М '+overview.sourceCoverage.iso.scale))))
      issue('AXON_OVERVIEW_SCALE');
  }
  const views=view.sourceCoverage.views;
  if (views?.length!==3 || view.scaleRatio!==views?.[0]?.sc ||
      !same(view.labels.filter(l=>l.kind==='view-scale').map(l=>l.text),views?.map(v=>'М '+v.scale)))
    issue('AXON_SCALES');
  for (const [i,id] of ['front','open','rear'].entries())
    verifyAxonometry(recipe,view,views?.[i],id,null,issue);
  verifyPositionRails(view,expectedByIdentity,{front:views?.[0]?.callouts,open:views?.[1]?.callouts},issue);
  for (const s of sheets.filter(v=>v.kind==='module')) {
    const asm=recipe.assemblies.find(a=>a.id===s.sourceCoverage.assemblyId);
    if (!asm) continue;
    if (!same(s.labels.filter(l=>l.kind==='front-datum').map(l=>l.text),datumText(recipe,asm,false)))
      issue('INSTALLATION_DATUM',{assemblyId:asm.id});
    const iso=s.sourceCoverage.iso;
    verifyAxonometry(recipe,s,iso,'module',asm,issue);
    if (!s.labels.some(l=>l.kind==='view-title' && l.text==='Аксонометрия   /   М '+iso?.scale))
      issue('AXON_MODULE_SCALE',{assemblyId:asm.id});
    verifyPositionRails(s,expectedByIdentity,{module:iso?.callouts},issue);
    const slots=drawerSlots(asm.spec), openings=[];
    for (const p of asm.panels) {
      const {role,hingeSide}=panelSemantics(p,slots);
      if (role!=='door') continue;
      const angle=expectedDoorAngle(p,hingeSide,asm,kinematics);
      openings.push([expectedByIdentity.get(p.identity).artPos,
        hingeSide==='left'?'Слева':hingeSide==='right'?'Справа':'Сверху',
        angle===null?'Нет данных':String(angle).replace('.',',')+'°']);
    }
    const schedules=s.tables.filter(t=>t.id.startsWith('opening-'));
    if (schedules.some(t=>!same(t.headers,['Поз.','Петля','Угол'])) ||
        !same(openings,schedules.flatMap(t=>t.rows))) issue('MODULE_OPENING_SCHEDULE',{assemblyId:asm.id});
  }
  verifyPositionRails(overview,expectedByIdentity,{elevation:overview.sourceCoverage.callouts},issue);
  const {frontBottomY,originX}=overview.sourceCoverage, sc=overview.scaleRatio;
  verifyRailPlans(overview,recipe.assemblies.flatMap(a=>a.panels),issue);
  verifyPlinthRelief(overview,recipe.assemblies.filter(a=>!a.quarterTurn).flatMap(a=>a.panels),issue);
  for(const asm of recipe.assemblies) if(!asm.quarterTurn)
    verifyKitchenView(overview,asm,'elevation',frontBottomY-asm.blockOriginMm[1]*sc,
      {left:originX+asm.blockOriginMm[0]*sc},issue);
  const rects=overview.primitives.rects.filter(r=>r.view==='elevation');
  if (rects.length!==expectedByIdentity.size) issue('ELEVATION_COUNT');
  for (const {panel:p} of expectedByIdentity.values()) {
    const r=rects.find(item=>item.identity===p.identity), a=p.worldMinMm,b=p.worldMaxMm;
    if (!r || !['CONTOUR','HIDDEN'].includes(r.layer) ||
        ![r.x-originX-sc*a[0],r.x+r.w-originX-sc*b[0],r.y-frontBottomY+sc*b[1],r.y+r.h-frontBottomY+sc*a[1]]
          .every(v=>Math.abs(v)<=0.005001)) issue('ELEVATION_PANEL',{identity:p.identity});
  }
  if (!recipe.corner) verifyCornerPlan(recipe,overview,issue);
  verifyPlanWindows(recipe,sheets,overview,expectedByIdentity,issue);
  verifySectionMaterial(recipe,sheets,overview,expectedByIdentity,issue);
  verifyReturnView(recipe,sheets,expectedByIdentity,issue);
}

// Determine the station sequence from the installed section widths. Coincident
// tiers must not duplicate one section at the expense of a different stack.
function expectedAxes(recipe) {
  const result=[];
  for(const f of recipe.fittings??[]) if(f.kind==='ejector') {
    const body=f.panelIds?.[0],id=f.panelIds?.[1];
    const point=f.bores?.find(b=>body===b.panelId)?.at??f.position;
    result.push({id,point});
  }
  for(const h of recipe.doorHardware??[]) if(h.ejector && result.every(r=>r.id!==h.identity))
    result.push({id:h.identity,point:h.ejector.centerMm});
  return result.filter(r=>r.point?.length===3 && r.point.every(Number.isFinite));
}

function checkedPlanes(panels,axes,start,width,primary) {
  const intersect=[];
  for(const p of panels) {
    const low=Math.max(p.worldMinMm[0],start),high=Math.min(p.worldMaxMm[0],start+width);
    if(high>low) intersect.push({id:p.identity,low,high,role:panelSemantics(p).role});
  }
  const doors=intersect.filter(p=>p.role==='door'),targets=doors.length?doors:intersect.filter(p=>p.role==='shelf');
  const onLeaf=(x,id)=>targets.some(t=>(!id || id===t.id) && x>t.low && x<t.high);
  const choices=doors.length ? axes.filter(a=>a.id && onLeaf(a.point[0],a.id)).map(a=>a.point[0]) : [];
  if(!targets.length || onLeaf(primary)) choices.push(primary);
  for(const {low,high} of targets) choices.push(round3((low+high)*0.5));
  choices.push(round3(start+width*0.83),round3(start+width*0.17));
  return choices.filter(x=>!targets.length || onLeaf(x));
}

function expectedStations(recipe) {
  const result=[], signatures=new Set(), panels=recipe.assemblies.flatMap(a=>a.panels);
  let budget=4;
  for (const a of recipe.assemblies) {
    if (a.quarterTurn) continue;
    const t=a.spec.panelThicknessMm;
    const sections=a.spec.sections?.map(s=>s.openingWidthMm??s.clearWidthMm);
    const nested=Number.isFinite(t) && sections?.length && sections.every(w=>w>0);
    let start=a.blockOriginMm[0]+(nested?t:0);
    for (const w of nested?sections:[a.spec.widthMm]) {
      if (!budget--) return result;
      const centre=round3(start+w/2), first=a.panels[0];
      const primary=a.panels.some(p=>p.worldMinMm[0]<=centre && centre<=p.worldMaxMm[0]) || !first
        ? centre:round3((first.worldMinMm[0]+first.worldMaxMm[0])/2);
      for (const plane of checkedPlanes(a.panels,expectedAxes(recipe),start,w,primary)) {
        const intersect=panels.filter(p=>plane>=p.worldMinMm[0] && plane<=p.worldMaxMm[0]);
        const signature=JSON.stringify(intersect.map(p=>[p.identity,(p.grooves??[]).filter(g=>g.through &&
          plane>g.worldMinMm[0] && plane<g.worldMaxMm[0]).map(g=>g.sign)]));
        if (!intersect.length || signatures.has(signature) || result.some(x=>Math.abs(x-plane)<0.05)) continue;
        signatures.add(signature);
        result.push(plane);
        break;
      }
      start+=w+t;
    }
  }
  return result;
}

// Recover the return's paper X directly from world Z. Do not use the
// builder's quarter-turn transform, station, BOM, or precomputed rectangles.
function verifyReturnView(recipe,sheets,expected,issue) {
  const returns=sheets.filter(s=>s.kind==='return');
  if (returns.length!==Number(!!recipe.corner)) return issue('RETURN_COUNT');
  if (!recipe.corner) return;
  const s=returns[0], {originX,frontBottomY}=s.sourceCoverage, sc=s.scaleRatio;
  const {width,depth,height}=recipe.projectBoundsMm;
  const east=recipe.corner.turn==='left', reversed=east===(recipe.frontFacing==='+Z');
  if (s.title!=='Крыло Б   /   развёртка и разрез' ||
      sheets.find(v=>v.kind==='overview')?.title!=='Крыло А   /   план   ·   Б '+(east?'слева':'справа'))
    issue('RETURN_ORIENTATION');
  const along=n=>round3(reversed?depth-n:n), across=n=>round3(east?n:width-n);
  function local(p) {
    const [a,b]=[along(p.worldMinMm[2]),along(p.worldMaxMm[2])].sort((x,y)=>x-y);
    const [c,d]=[across(p.worldMinMm[0]),across(p.worldMaxMm[0])].sort((x,y)=>x-y);
    return {...p,worldMinMm:[a,p.worldMinMm[1],c],worldMaxMm:[b,p.worldMaxMm[1],d],
      grooves:(p.grooves??[]).filter(g=>g.through).map(local)};
  }
  const panels=new Map(), rects=s.primitives.rects.filter(r=>r.view==='elevation');
  const kinematics=s.primitives.lines.filter(l=>l.layer==='KINEMATICS');
  let strokes=0, opening;
  const assemblies=recipe.assemblies.filter(a=>a.wing==='B');
  for (const a of assemblies) {
    const slots=drawerSlots(a.spec);
    verifyKitchenView(s,a,'elevation',frontBottomY-a.blockOriginMm[1]*sc,
      {left:originX+along(a.blockOriginMm[2])*sc},issue);
    for (const p of a.panels) {
      const {role,hingeSide}=panelSemantics(p,slots), panel=local(p);
      panels.set(p.identity,{...expected.get(p.identity),panel});
      if (p.panelId==='countertop') opening??=panel.grooves[0];
      const [x0,y0]=panel.worldMinMm, [x1,y1]=panel.worldMaxMm;
      const x=originX+x0*sc,y=frontBottomY-y1*sc,w=(x1-x0)*sc,h=(y1-y0)*sc;
      const r=rects.find(r=>r.identity===p.identity);
      if (!r || r.layer!==(role==='back'?'HIDDEN':'CONTOUR') ||
          r.fill!==(role==='door'||role==='drawer-facade'||role==='dishwasher-facade'?'facade':role==='back'?'none':'panel') ||
          ![r.x-x,r.y-y,r.x+r.w-x-w,r.y+r.h-y-h].every(v=>Math.abs(v)<=0.005001))
        issue('RETURN_PANEL',{identity:p.identity});
      if (role!=='door') continue;
      strokes+=2;
      const pair=kinematics.filter(l=>l.doorId===p.identity).sort((a,b)=>a.y1-b.y1);
      const left=hingeSide==='left';
      if (hingeSide==='top'?!liftSymbolMatches(pair,p.identity,x,y,w,h):
          pair.length!==2 || pair.some((l,i)=>l.style!=='dashed' ||
            !(Math.abs(l.x1-x-(left?w:0))<=0.005001 && Math.abs(l.y1-y-i*h)<=0.005001 &&
              Math.abs(l.x2-x-(left?0:w))<=0.005001 && Math.abs(l.y2-y-h/2)<=0.010001)))
        issue('RETURN_HINGE',{identity:p.identity});
    }
  }
  if (!panels.size || rects.length!==panels.size || strokes!==kinematics.length ||
      !s.labels.some(l=>l.kind==='datum' && l.text.startsWith('База X = 0 на левом краю')))
    return issue('RETURN_INVENTORY');
  verifyPlinthRelief(s,[...panels.values()].map(v=>v.panel),issue);
  const boundaries=[0,depth,...assemblies.flatMap(a=>{
    const start=along(a.blockOriginMm[2]);
    return [start,round3(start+a.spec.widthMm)];
  })].sort((a,b)=>a-b).filter((x,i,xs)=>!i || x-xs[i-1]>0.05);
  for (const [id,points] of [['ov-total-x',[0,depth]],['ov-total-y',[0,height]],['ov-bay-x',boundaries.length>2?boundaries:[]]]) {
    const chain=s.dimensions.filter(d=>d.chainId===id);
    if (chain.length!==Math.max(0,points.length-1) ||
        chain.some((d,i)=>d.startMm!==points[i] || d.endMm!==points[i+1])) issue('RETURN_CHAIN',{id});
  }
  const anchor=assemblies.find(a=>a.spec.applianceStack)??assemblies.find(a=>a.id===recipe.corner.B?.anchorId)??assemblies[0];
  const origin=along(anchor.blockOriginMm[2]);
  const station=opening?round3((opening.worldMinMm[0]+opening.worldMaxMm[0])/2):
    checkedPlanes(anchor.panels.map(local),[],origin,anchor.spec.widthMm,round3(origin+anchor.spec.widthMm/2))[0];
  const flat=assemblies.map(a=>({...a,quarterTurn:0,blockOriginMm:[along(a.blockOriginMm[2]),a.blockOriginMm[1],
    across(a.blockOriginMm[0])-(recipe.frontFacing==='+Z'?0:a.spec.depthMm)]}));
  verifySectionMaterial({assemblies:flat,projectBoundsMm:{height,depth:width},frontFacing:'+Z'},[s],s,panels,issue,station);
}

function verifySectionMaterial(recipe,sheets,overview,expectedByIdentity,issue,returnStation=null) {
  const folded=returnStation!==null;
  const section=sheets.filter(s=>s.kind===(folded?'return':'sections'));
  const stations=folded?[returnStation]:expectedStations(recipe), s=section[0], layouts=s?.sourceCoverage?.layouts;
  const letters=folded?'Д':'АБВГ';
  if (section.length!==1 || !stations.length || layouts?.length!==stations.length ||
      !same(s?.sourceCoverage?.cuts,[...letters].slice(0,stations.length)) ||
      !same(s?.sourceCoverage?.cuts,overview.sourceCoverage.sectionCuts) ||
      s?.scaleRatio!==1/Number(s?.scale?.split(':')[1])) return issue('SECTION_LAYOUT');
  const {height,depth}=recipe.projectBoundsMm;
  const sc=s.scaleRatio, plus=recipe.frontFacing==='+Z';
  const outlines=s.primitives.rects.filter(r=>r.layer==='CONTOUR' && !(folded && r.view==='elevation'));
  const hatch=s.primitives.lines.filter(l=>l.layer==='HATCH');
  const levels=[];
  const roles=new Map(recipe.assemblies.flatMap(a=>{
    const slots=drawerSlots(a.spec);
    return a.panels.map(p=>[p.identity,panelSemantics(p,slots).role]);
  }));
  const coords=values=>{
    const result=[];
    for (const n of values.sort((a,b)=>a-b)) if (!result.length || n-result.at(-1)>0.05) result.push(round3(n));
    return result;
  };
  const bounds=l=>({x:Math.min(l.x1,l.x2),y:Math.min(l.y1,l.y2),w:Math.abs(l.x1-l.x2),h:Math.abs(l.y1-l.y2)});
  const dimsInk=overview.primitives.lines.filter(l=>l.layer==='DIMENSION').map(bounds);
  let expectedLines=0;
  for (const [i,x] of stations.entries()) {
    const letter=letters[i], {originX,botY}=layouts[i];
    const cuts=overview.primitives.lines.filter(l=>l.layer==='SECTION_LINE' && l.cut===letter);
    const stationX=onPaper(overview.sourceCoverage.originX+x*overview.scaleRatio);
    const bottom=overview.sourceCoverage.frontBottomY;
    const ends=[onPaper(bottom-onPaper(height*overview.scaleRatio)-3.5),onPaper(bottom+3.5)];
    const arrows=overview.primitives.lines.filter(l=>l.layer==='CALLOUT' && l.arrow===letter);
    if (arrows.some(a=>dimsInk.some(d=>aabbOverlaps(bounds(a),d,-0.4)) ||
        overview.labels.some(l=>l.kind==='dimension' && aabbOverlaps(bounds(a),l,-0.4))))
      issue('SECTION_ARROW_CLEARANCE',{letter});
    if (arrows.length!==6 || ends.some(y=>[-0.85,0,0.85].some(dy=>
        !arrows.some(l=>l.x1===stationX && l.y1===y && l.x2===onPaper(stationX-(dy?2.5:4)) &&
          l.y2===onPaper(y+dy))))) issue('SECTION_ARROW',{letter});
    const tags=overview.labels.filter(l=>l.kind==='section-tag' && l.text===letter);
    if (layouts[i].letter!==letter || layouts[i].cutXMm!==x || cuts.length!==2 ||
        ends.some(y=>!cuts.some(l=>l.style==='terminal' && l.x1===stationX && l.x2===stationX &&
          l.y1===y-2.5 && l.y2===y+2.5)) ||
        tags.length!==2 || !tags.some(l=>l.y+l.h<ends[0]+3.5) || !tags.some(l=>l.y>bottom) ||
        !s.labels.some(l=>l.kind==='section-station' && l.text==='X = '+mmText(x)+' мм') ||
        !s.labels.some(l=>l.kind==='view-title' && l.text==='Разрез '+letter+'–'+letter))
      issue('SECTION_STATION',{letter});
    const panels=[...expectedByIdentity.values()].map(e=>e.panel).filter(p=>x>=p.worldMinMm[0] && x<=p.worldMaxMm[0]);
    const shafts=recipe.assemblies.filter(a=>a.spec.applianceStack && !a.quarterTurn &&
      a.blockOriginMm[0]<x && x<a.blockOriginMm[0]+a.spec.widthMm);
    if (folded) verifyVentLabel(s,shafts[0]?.spec.applianceStack,issue);
    const sides=shafts.map(a=>expectedByIdentity.get(a.id+'/side-left')?.panel??
      expectedByIdentity.get(a.panels.find(p=>p.panelId==='side-left')?.identity)?.panel).filter(Boolean);
    const lo=Math.min(...[...panels,...sides].map(p=>p.worldMinMm[2]));
    const hi=Math.max(...[...panels,...sides].map(p=>p.worldMaxMm[2]));
    for(const asm of recipe.assemblies) if(!asm.quarterTurn) {
      const [left,bottom,rear]=asm.blockOriginMm;
      if(left<x&&x<left+asm.spec.widthMm)
        verifyKitchenView(s,asm,letter,botY-bottom*sc,{station:x-left,
          front:originX+(plus?rear+asm.spec.depthMm-lo:hi-rear)*sc},issue);
    }
    // Diagnostic, uncompiled fixture plans may exceed the declared height.
    const yEnd=Math.max(height,...panels.map(p=>p.worldMaxMm[1]));
    if(!folded && s.paper==='A3' && stations.length===1 && recipe.assemblies.length===1) {
      const rows=panels.filter(p=>p.panelId==='bottom'||p.panelId==='top'||roles.get(p.identity)==='shelf')
        .sort((p,q)=>p.worldMinMm[1]-q.worldMinMm[1]);
      const spans=rows.slice(1).map((p,j)=>[rows[j].worldMaxMm[1],p.worldMinMm[1]]);
      const expected=rows.length>2 && rows[0].panelId==='bottom' && rows.at(-1).panelId==='top' &&
        spans.every(([start,end])=>(end-start)*sc>=9)?spans:[];
      const chains=s.dimensions.filter(d=>d.chainId.startsWith('section-opening-'));
      if(chains.length!==expected.length || expected.some(([start,end],j)=>{
        const d=chains[j],x=onPaper(originX+onPaper((hi-lo)*sc)+6.5);
        return d?.startMm!==start || d.endMm!==end || d.text!==mmText(end-start) ||
          !s.labels.some(l=>l.kind==='dimension' && l.text===d.text && l.x===d.labelBox.x && l.y===d.labelBox.y) ||
          !s.primitives.lines.some(l=>l.layer==='DIMENSION' && l.x1===x && l.x2===x &&
            Math.abs(l.y1-onPaper(botY-start*sc))<1e-8 && Math.abs(l.y2-onPaper(botY-end*sc))<1e-8);
      })) issue('SECTION_OPENING');
    }
    const vertical=[0,height], horizontal=[0,round3(hi-lo)];
    for(const side of sides) {
      const a=shafts.find(a=>a.panels.some(p=>p.identity===side.identity));
      horizontal.push((plus?side.worldMinMm[2]-lo:hi-side.worldMaxMm[2])+a.spec.applianceStack.shaftDepthMm);
    }
    for (const [axis,total] of [['d',round3(hi-lo)],['y',yEnd]]) {
      const dims=s.dimensions.filter(d=>d.chainId==='sec-'+letter+'-'+axis);
      if (dims[0]?.startMm!==0 || dims.at(-1)?.endMm!==total ||
          dims.some((d,j)=>d.text!==mmText(round3(d.endMm-d.startMm)) || (j && d.startMm!==dims[j-1].endMm) ||
            (dims.length>1 && d.valueMm*sc<(axis==='d'?2.5:5)) ||
            !s.labels.some(l=>l.kind==='dimension' && l.text===d.text && l.x===d.labelBox.x && l.y===d.labelBox.y)))
        issue('SECTION_CHAIN',{letter,axis});
    }
    for (const [k,p] of panels.entries()) {
      const holes=(p.grooves??[]).filter(g=>g.through && g.worldMinMm[0]<x && g.worldMaxMm[0]>x);
      // Recompute on the world Z axis. Project every interval of stock
      // whose midpoint is outside all apertures cut by this plane.
      const ys=[p.worldMinMm[1],p.worldMaxMm[1],...holes.flatMap(g=>[g.worldMinMm[1],g.worldMaxMm[1]])].sort((a,b)=>a-b);
      if (!['door','drawer-facade','dishwasher-facade','back'].includes(roles.get(p.identity)))
        vertical.push(...ys);
      for(let n=1;n<ys.length;n++) {
      const low=ys[n-1],high=ys[n],midY=(low+high)/2;
      if(high===low) continue;
      const open=holes.filter(g=>g.worldMinMm[1]<midY&&midY<g.worldMaxMm[1]);
      const zs=[p.worldMinMm[2],p.worldMaxMm[2],...open.flatMap(g=>[g.worldMinMm[2],g.worldMaxMm[2]])].sort((a,b)=>a-b);
      if (p.panelId==='plinth' || holes.length) horizontal.push(...zs.map(z=>plus?z-lo:hi-z));
      for (let j=1;j<zs.length;j++) {
        const start=zs[j-1], end=zs[j], mid=(start+end)/2;
        if (start===end || open.some(g=>mid>g.worldMinMm[2] && mid<g.worldMaxMm[2])) continue;
        const index=outlines.findIndex(r=>r.cut===letter && r.identity===p.identity && r.fill==='section' &&
          Math.abs(r.x-originX-(plus?start-lo:hi-end)*sc)<=0.005001 &&
          Math.abs(r.y-botY+high*sc)<=0.005001 &&
          Math.abs(r.w-(end-start)*sc)<=0.005001 &&
          Math.abs(r.h-(high-low)*sc)<=0.005001);
        if (index<0) {issue('SECTION_MATERIAL',{letter,identity:p.identity});continue;}
        const [r]=outlines.splice(index,1);
        const count=Math.max(1,Math.ceil((r.w+r.h)/3.2));
        expectedLines+=count;
        const found=new Set();
        for (const l of hatch) {
          if (l.cut!==letter || l.identity!==p.identity) continue;
          const reverse=['back','door','drawer-facade','dishwasher-facade'].includes(roles.get(p.identity));
          const u1=reverse?r.x+r.w-l.x1:l.x1-r.x, u2=reverse?r.x+r.w-l.x2:l.x2-r.x;
          const v1=l.y1-r.y, v2=l.y2-r.y, pitch=(r.w+r.h)/count;
          const step=Math.floor((u1+v1)/pitch);
          if (step<0 || step>=count || !(Math.abs(u1+v1-(step+0.5)*pitch)<0.00101 &&
              Math.abs(u2+v2-(step+0.5)*pitch)<0.00101 &&
              Math.abs(Math.min(u1,r.h-v1))<0.00051 && Math.abs(Math.min(r.w-u2,v2))<0.00051)) continue;
          found.add(step);
        }
        if (found.size!==count) issue('SECTION_HATCH',{letter,identity:p.identity});
      }
      }
    }
    levels.push([letter,...[vertical,horizontal].map(values=>coords(values).map(mmText).join(' · '))]);
  }
  const registers=s.tables.filter(t=>t.id==='section-levels');
  if (registers.length!==1 || !same(registers[0].headers,['Разрез','Высота от низа','Глубина от тыла']) ||
      !same(registers[0].rows,levels)) issue('SECTION_LEVELS');
  if (outlines.length || hatch.length!==expectedLines) issue('SECTION_EXTRA');
  const counts=Object.fromEntries(layouts.map(l=>[l.letter,l.callouts]));
  if (folded) counts.elevation=s.sourceCoverage.callouts;
  verifyPositionRails(s,expectedByIdentity,counts,issue);
}

// Recover the local edge from the world datum, without using bandSides or the
// profile signature. Rotating (x,y) to (y,L-x) also rotates the four edge codes.
function expectedEdges(p, block, rotated) {
  const sides = ['bottom','top','left','right'];
  const labels = rotated ? ['W1','W2','L2','L1'] : ['L1','L2','W1','W2'];
  const entries = [];
  for (const band of p.bands ?? []) {
    let side = band.edge;
    if (side === 'front') {
      const axis = p.frontAxis ?? 2;
      const low = Math.abs(p.frontPlaneZ - block[axis] - p.panelOriginMm[axis]) <= 0.001;
      side = p.localX[axis] ? (low?'left':'right') : (low?'bottom':'top');
    }
    entries.push([labels[sides.indexOf(side)],band]);
  }
  return entries.sort(([a],[b])=>a.localeCompare(b));
}

function sameProfile(a,b) {
  const x = a.panel, y = b.panel;
  const geometry = p => p.curve ? {...p.curve,id:undefined} : null;
  return x.material === y.material && x.coreThicknessMm === y.coreThicknessMm &&
    x.frontFace === y.frontFace && x.textureOrientation === y.textureOrientation &&
    same(x.faceSizeMm,y.faceSizeMm) && same(x.plastics??[],y.plastics??[]) &&
    a.paintedSides===b.paintedSides && same(a.edges,b.edges) && same(x.mitreCuts??[],y.mitreCuts??[]) &&
    same(geometry(x),geometry(y)) &&
    matchGrooveList(a.grooves,b.grooves) && matchBoreList(a.bores,b.bores,true);
}

function checkProfiles(pack, expected, addIssue) {
  const remaining = new Set(expected.keys());
  const profiles = new Map();
  for (const group of pack.bom?.uniquePanelProfiles ?? []) {
    const ids = group.identities;
    const first = expected.get(group.representative?.identity);
    if (!first || !Array.isArray(ids) || !ids.includes(first.panel.identity) ||
        group.qty !== ids.length || profiles.has(group.profileIndex) ||
        ids.some(id => !remaining.delete(id) || !sameProfile(first,expected.get(id)))) {
      addIssue('BOM_PROFILE_MISMATCH',{profile:group.profileIndex});
      continue;
    }
    profiles.set(group.profileIndex,ids);
  }
  if (remaining.size || profiles.size !== pack.bom?.totals?.uniqueProfiles)
    addIssue('BOM_PROFILE_MISMATCH');
  return profiles;
}

function printedMaterial(name,board=false) {
  const [base,article] = String(name??'').split(/\r\n?|\n/).map(v=>v.trim());
  const code=board?expectedBoardArticle(base,article):article;
  return (code?code+' · ':'')+(base||'Не задан');
}

function checkMachiningSection(sheet,exp,table,issue) {
  const {panel,grooves,bores,finishedThicknessMm:t}=exp;
  const slots=grooves.filter(g=>!g.through);
  const bevel=panel.mitreCuts?.[0], [slot]=slots;
  const face=bores.filter(h=>Math.abs(h.dz)>.5&&h.kindLabel!=='скв.'&&h.t<t)
    .sort((a,b)=>b.d-a.d || a.kindLabel.localeCompare(b.kindLabel) || a.t-b.t)[0];
  const size=bevel?t:slot?slot.widthMm:face?.d;
  const depth=bevel?t:slot?slot.depthMm:face?.t;
  const contour=sheet.primitives.lines.filter(l=>l.detail);
  const hatch=sheet.primitives.lines.filter(l=>l.layer==='HATCH');
  const captions=sheet.labels.filter(l=>['profile-heading','profile-note'].includes(l.kind));
  const top=onPaper(table.y+table.h+15);
  if (slots.length>1 || slot?.role==='led' ||
      !(size>0 && depth>0 && size+40<table.w && depth<=t && top+t+12<sheet.titleBlockMm.y)) {
    if (contour.length||captions.length||hatch.length) issue('CARD_SECTION');
    return;
  }
  const code=bevel?'З'+(grooves.length+1):slot?'П1':'Ø'+mmText(size);
  const upper=bevel?bevel.high:slot?slot.highFace:face.dz<0;
  const right=bevel && sheet.sourceCoverage.rotated && bevel.axis===0 ? !bevel.max:bevel?.max;
  const label='Профиль операции   /   '+code+'   ·   М 1:1   ·   Z+ сверху';
  const note=(bevel?'Запил 45°':(slot?'Паз ':'Сверление Ø')+mmText(size)+' × '+mmText(depth)+
    '    ·    остаток '+mmText(t-depth))+'    ·    Z'+(upper?'+':'−');
  if (captions.length!==2||!captions.some(l=>l.text===label&&l.checked)||
      !captions.some(l=>l.text===note&&l.checked)) issue('CARD_SECTION');
  // Normalize the physical contour back to a top-entering operation. The
  // notch opening must have the specified width and leave exactly T-H stock.
  const width=size+(bevel?28:36);
  const left=onPaper(table.x+(table.w-width)/2);
  // Subtraction at a reflected endpoint can round to -0. Canonicalize
  // signed zero before deep equality without turning NaN into a valid point.
  const local=(x,y)=>[round3(right?left+width-x:x-left)+0,round3(upper?y-top:top+t-y)+0];
  const points=bevel?[[0,t],[t,0],[width,0],[width,t]]:
    [[0,t],[0,0],[18,0],[18,depth],[width-18,depth],[width-18,0],[width,0],[width,t]];
  if (contour.length!==points.length || contour.some((l,i)=>l.layer!=='MACHINING'||l.detail!==code||
      !same(local(l.x1,l.y1),points[i].map(round3))||
      !same(local(l.x2,l.y2),points[(i+1)%points.length].map(round3)))) issue('CARD_SECTION');
  const low=bevel?t:0, n=Math.ceil((width+t-low)/3.2);
  const pitch=(width+t-low)/n, coverage=Array(n).fill(0);
  for (const line of hatch) {
    const {x1,x2,y1,y2}=line;
    const ends=[local(x1,y1),local(x2,y2)];
    const outside=ends.some(([x,y])=>x<-.001||x>width+.001||y<-.001||y>t+.001);
    const c=ends[0][0]+ends[0][1], i=Math.floor((c-low)/pitch);
    // On the diagonal u+v=c, the pocket is 18<u<width-18 and u>c-depth.
    const first=Math.min(ends[0][0],ends[1][0]),last=Math.max(ends[0][0],ends[1][0]);
    const voidHit=bevel?c<t-.001 :
      Math.min(last,width-18)-Math.max(first,18,c-depth)>.00101;
    if (line.cut!==code || outside || voidHit || i<0 || i>=n ||
        ends.some(([u,v])=>Math.abs(u+v-low-(i+.5)*pitch)>.00101)) issue('CARD_SECTION');
    else coverage[i]+=Math.abs(x1-x2);
  }
  // Every section line must span exactly the stock intersected by its ray.
  for (const [i,covered] of coverage.entries()) {
    const c=low+(i+.5)*pitch;
    const cut=bevel?0:Math.max(0,Math.min(width-18,c)-Math.max(18,c-depth));
    if (Math.abs(covered+cut-(Math.min(c,width)-Math.max(0,c-t)))>.00301) issue('CARD_SECTION');
  }
}

// Reconstruct every strip from the recipe, without using the workshop's
// overlap list or relying on the number of profiles the builder declared.
function verifyGrooveSections(pack,profiles,expected,issue) {
  const sheets=pack.sheets.filter(s=>s.kind==='profiles');
  if(pack.includePanelSheets) for(const [index,ids] of profiles) {
    const rec=expected.get(ids[0]), {grooves,core,finishedLengthMm:L,finishedWidthMm:W}=rec;
    const blind=grooves.filter(g=>!g.through);
    if(blind.length<=1 && !blind.some(g=>g.role==='led')) continue;
    const rotated=!rec.panel.curve && L<W*.45;
    const ops=blind.map((g,i)=>{
      const u=g.centerMm-g.widthMm/2,v=g.centerMm+g.widthMm/2;
      const [x1,x2,y1,y2]=g.axis?[u,v,g.startMm,g.endMm]:[g.startMm,g.endMm,u,v];
      const limits=rotated?[y1,y2,L-x2,L-x1]:[x1,x2,y1,y2];
      return {code:'П'+(1+i),name:g.role==='led'?'LED · '+g.opId:'Задник',limits,
        top:g.highFace?g.depthMm:0,bottom:g.highFace?0:g.depthMm,width:g.widthMm};
    });
    const items=ops.slice();
    for(const high of ops.filter(r=>r.top)) for(const low of ops.filter(r=>r.bottom)) {
      const limits=high.limits.map((v,i)=>i%2?Math.min(v,low.limits[i]):Math.max(v,low.limits[i]));
      const dx=limits[1]-limits[0],dy=limits[3]-limits[2];
      if(Math.min(dx,dy)>1e-8) items.push({code:high.code+' / '+low.code,
        name:'Встречные · по '+(dx<=dy+1e-8?'X':'Y'),limits,width:Math.min(dx,dy),top:high.top,bottom:low.bottom});
    }
    const positions=Array.from(new Set(ids.map(id=>expected.get(id).artPos)));
    const compact=pack.paperFormat==='A4', left=compact?82:105, rowH=compact?26:29;
    for(let part=1;items.length;part++) {
      const page=sheets.shift(), rows=items.splice(0,compact?5:7);
      if(!page) return issue('GROOVE_SECTION_MISSING');
      const t=page.tables[0], sc=page.scaleRatio;
      const label='Сверху Z+   /   цветом показана выборка   ·   T = '+mmText(core)+' мм';
      if(!same(page.sourceCoverage,{kind:'profiles',profileIndex:index,part}) ||
          page.title!=='Сечения пазов   /   Поз. '+positions.join(', ')+'   ·   '+part ||
          !same(page.labels.filter(l=>l.kind==='profile-datum').map(l=>l.text),[label,
            'Для одиночного паза остаток дан без встречных выборок. В строках пар показана только общая зона.']) ||
          page.tables.length!==1 || t?.id!=='groove-sections'||t.x!==left||t.y!==28||t.headerH!==8||t.rowH!==rowH||
          !same(t.headers,['Паз','Назначение','X по карте','Y по карте','С Z+','С Z−','Остаток']) ||
          t.rows.length!==rows.length) issue('GROOVE_SECTION_TABLE');
      const rects=page.primitives.rects.filter(r=>!['TITLEBLOCK','FRAME'].includes(r.layer));
      for(const [i,{code,name,limits,width,top,bottom}] of rows.entries()) {
        const remaining=core-bottom-top;
        const span=k=>mmText(limits[k])+' … '+mmText(limits[k+1]);
        if(!same(t?.rows?.[i],[code,name,span(0),span(2),top?mmText(top):'—',
          bottom?mmText(bottom):'—',mmText(remaining)])) issue('GROOVE_SECTION_TABLE',{operation:code});
        const cy=36+rowH*(i+.5), cx=(22+left)/2;
        let z=core;
        for(const [height,stock] of [[top,false],[remaining,true],[bottom,false]]) {
          if(!height) continue;
          const r=rects.shift();
          if(!r || r.section!==code || r.layer!==(stock?'CONTOUR':'GROOVE') || r.fill!==(stock?'side':'groove') ||
             !(r.w>0&&r.h>0&&r.w<=left-32.0&&r.x>=22&&r.x+r.w<left&&r.h<rowH) ||
             ![r.x+width*sc/2-cx,r.y+(z-core/2)*sc-cy,r.w-width*sc,r.h-height*sc]
               .every(delta=>Math.abs(delta)<=.000501)) issue('GROOVE_SECTION_INK',{operation:code});
          z-=height;
        }
      }
      if(rects.length) issue('GROOVE_SECTION_INK');
    }
  }
  if(sheets.length) issue('GROOVE_SECTION_EXTRA');
}

// Recreate the two outside dimensions and the actual X/Y arrows from the
// finished corners. Merely finding a tick anywhere cannot prove legibility.
function checkCardInk(sheet,x,y,right,top,issue) {
  const {lines,circles}=sheet.primitives;
  const matches=(actual,expected)=>actual.length===expected.length && expected.every(points=>{
    const i=actual.findIndex(l=>[l.x1,l.y1,l.x2,l.y2].every((v,j)=>Math.abs(v-points[j])<.005001));
    if (i<0) return false;
    actual.splice(i,1);
    return true;
  });
  const dim=lines.filter(l=>l.layer==='DIMENSION');
  const u=right+10,v=top-10;
  const ticks=[[x,v],[right,v],[u,y],[u,top]];
  if (sheet.dimensions.length!==2 || sheet.labels.filter(l=>l.kind==='dimension').length!==2 ||
      !matches(dim.filter(l=>l.style==='tick'),ticks.map(([a,b])=>[a-.9,b+.9,a+.9,b-.9])) ||
      !matches(dim.filter(l=>l.style!=='tick'),[
        [x,v,right,v],[u,y,u,top],[x,top-1,x,v-1.5],[right,top-1,right,v-1.5],
        [right+1,y,u+1.5,y],[right+1,top,u+1.5,top]
      ])) issue('CARD_DIMENSION_INK');
  const textAt=(kind,text,cx,cy)=>sheet.labels.some(l=>l.kind===kind && l.text===text &&
    l.layer==='ACCENT' && l.fontMm>=2.6 && Math.abs(l.x+l.w/2-cx)<.005001 && Math.abs(l.y+l.h/2-cy)<.02);
  const arrows=lines.filter(l=>l.layer==='ACCENT');
  if (arrows.length!==6 || sheet.labels.filter(l=>l.kind==='datum-axis').length!==2 ||
      !textAt('origin','0,0',x-8,y+8) || !textAt('datum-axis','X',x+14,y+8) ||
      !textAt('datum-axis','Y',x-8,y-14) ||
      !matches(arrows.filter(l=>l.axis==='X'),[
        [x-4,y+8,x+11,y+8],[x+11,y+8,x+8,y+6.9],[x+11,y+8,x+8,y+9.1]]) ||
      !matches(arrows.filter(l=>l.axis==='Y'),[
        [x-8,y+4,x-8,y-11],[x-8,y-11,x-9.1,y-8],[x-8,y-11,x-6.9,y-8]]))
    issue('CARD_AXES');

  // Independent segment clipping against the final printed boxes. A leader
  // may touch only its own text. Physical bore outlines never cover numbers.
  function clips(l,b) {
    let lo=0,hi=1;
    for (const [p,q,min,max] of [[l.x1,l.x2,b.x-.16,b.x+b.w+.16],[l.y1,l.y2,b.y-.16,b.y+b.h+.16]]) {
      if (p===q) { if (p<min || p>max) return false; continue; }
      const a=(min-p)/(q-p),z=(max-p)/(q-p);
      lo=Math.max(lo,Math.min(a,z));
      hi=Math.min(hi,Math.max(a,z));
    }
    return hi>=lo;
  }
  const labels=sheet.labels.filter(l=>['bore-index','machining-tag','dimension','origin','datum-axis'].includes(l.kind));
  const borders=sheet.primitives.rects.filter(r=>['CONTOUR','GROOVE'].includes(r.layer))
    .flatMap(r=>[0,1].flatMap(i=>[
      {x1:r.x,y1:r.y+i*r.h,x2:r.x+r.w,y2:r.y+i*r.h},
      {x1:r.x+i*r.w,y1:r.y,x2:r.x+i*r.w,y2:r.y+r.h}
    ]));
  const struck=labels.some(b=>borders.some(l=>clips(l,b)) || lines.some(l=>
    !(l.ref!==undefined && l.ref===b.ref && l.layer===b.layer) && clips(l,b)) ||
    circles.some(c=>Math.hypot(Math.max(b.x-c.cx,c.cx-b.x-b.w,0),Math.max(b.y-c.cy,c.cy-b.y-b.h,0))<c.r+.15));
  if (struck) issue('CARD_TEXT_STRUCK');

  function crossed(a,b) {
    const side=(l,x,y)=>(x-l.x1)*(l.y2-l.y1)-(y-l.y1)*(l.x2-l.x1);
    if (a.x1===b.x1 && a.y1===b.y1 && side(a,b.x2,b.y2)!==0) return false;
    for (const k of ['x','y']) if (Math.min(a[k+1],a[k+2])>Math.max(b[k+1],b[k+2]) ||
      Math.max(a[k+1],a[k+2])<Math.min(b[k+1],b[k+2])) return false;
    return side(a,b.x1,b.y1)*side(a,b.x2,b.y2)<=0 && side(b,a.x1,a.y1)*side(b,a.x2,a.y2)<=0;
  }
  const leaders=lines.filter(l=>l.ref!==undefined);
  if (leaders.some(l=>!labels.some(b=>l.ref===b.ref && l.layer===b.layer)) ||
      lines.filter(l=>l.layer==='CALLOUT').length!==labels.filter(l=>l.kind==='bore-index').length)
    issue('CARD_CALLOUT');
  const obstacles=[...arrows,...dim,...lines.filter(l=>l.grain)];
  if (leaders.some((l,i)=>obstacles.some(o=>crossed(l,o)) || leaders.slice(i+1).some(o=>crossed(l,o)) ||
      circles.some(c=>{
        const dx=l.x2-l.x1,dy=l.y2-l.y1,u=c.cx-l.x1,v=c.cy-l.y1;
        const t=Math.max(0,Math.min(1,(dx*u+dy*v)/(dx*dx+dy*dy)));
        return Math.hypot(u,v)>c.r+.1 && Math.hypot(u-dx*t,v-dy*t)<c.r+.1;
      }))) issue('CARD_LEADER_COLLISION');
}

// Independently classify the four boundaries of each void and all intervals
// of the nominal rectangle. No remaining stroke may bridge the open edge.
function checkNotchInk(stock,cuts,issue) {
  if(!stock || !cuts.length) {
    if(stock?.segments || cuts.length) issue('NOTCH_OUTLINE');
    return;
  }
  const corners=r=>[r.x,onPaper(r.x+r.w),r.y,onPaper(r.y+r.h)];
  const outer=corners(stock),holes=cuts.map(corners);
  function match(r,expected) {
    if(!Array.isArray(r.segments) || r.segments.length!==expected.length ||
        expected.some((e,i)=>!same(e,r.segments[i]))) issue('NOTCH_OUTLINE');
  }
  const remaining=[];
  for(const [n,hole] of holes.entries()) {
    const edges=[[hole[0],hole[2],hole[0],hole[3]],[hole[1],hole[2],hole[1],hole[3]],
      [hole[0],hole[2],hole[1],hole[2]],[hole[0],hole[3],hole[1],hole[3]]];
    const keep=edges.filter((_,i)=>Math.abs(hole[i]-outer[i])>.011);
    if(keep.length!==2 && keep.length!==3) issue('NOTCH_OUTLINE');
    match(cuts[n],keep);
  }
  for(let i=0;i<4;i++) {
    const d=i<2?2:0;
    const at=outer[i], openings=holes.filter(h=>Math.abs(h[i]-at)<=.011);
    const borders=[outer[d],outer[d+1],...openings.flatMap(h=>h.slice(d,d+2))].sort((a,b)=>a-b);
    for(let j=1;j<borders.length;j++) {
      const u=borders[j-1],v=borders[j],mid=(u+v)/2;
      if(v-u<=.011 || openings.some(h=>h[d]<mid&&mid<h[d+1])) continue;
      remaining.push(d?[at,u,at,v]:[u,at,v,at]);
    }
  }
  match(stock,remaining);
}

function checkEntryViews(sheet,exp,recipe,viewWidth,viewHeight,issue) {
  const {panel,bores}=exp,{rotated,originX,botY}=sheet.sourceCoverage;
  const plain=sheet.paper==='A3' && !panel.curve && !exp.grooves.length && !panel.mitreCuts?.length &&
    bores.length>0 && bores.every(b=>Math.abs(b.dz)>.5);
  const through=bores.filter(b=>b.kindLabel==='скв.'),blind=bores.filter(b=>b.kindLabel!=='скв.');
  const side=plain && exp.role==='side' && viewHeight<=32 && through.length>0 && blind.length>0 &&
    through.every(b=>b.d===8 && b.kind==='connector' && b.dz===through[0].dz) &&
    blind.every(b=>b.dz===-through[0].dz);
  const door=plain && exp.role==='door' && viewWidth<=70 && viewHeight<=145 &&
    bores.every(b=>b.dz===1 && b.kind==='hinge');
  const clip=plain && exp.role==='shelf' && !rotated && viewHeight<=32 && exp.finishedThicknessMm<=18 &&
    bores.every(b=>b.dz===1 && b.kind==='shelfSupport') &&
    recipe.fittings.find(f=>f.diagnosticStud==='2574 50' && f.panelIds[1]===panel.identity);
  const {rects,circles,lines,polygons}=sheet.primitives;
  const entry=o=>o.view==='direct-entry'||o.view==='reverse-entry';
  const frames=rects.filter(entry),dots=circles.filter(entry),strokes=lines.filter(entry);
  const words=sheet.labels.filter(l=>l.kind==='drill-side');
  const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<.00501;
  const fail=()=>issue('CARD_DRILL_SIDE');
  const note=(text,x,y)=>{
    const l=words.shift();
    if(!l || !l.checked || l.text!==text || l.fontMm<3 || !near(l.x,x) || !near(l.y,y)) fail();
  };
  function view(group,left,top,title) {
    const direction=group[0].dz>0?-1:1;
    const tag=direction<0?'reverse-entry':'direct-entry';
    const frame=frames.shift(),bottom=top+viewHeight;
    if(!frame || frame.view!==tag || frame.layer!=='CUT_PART' || frame.fill!=='top' ||
        !near(frame.x,left)||!near(frame.y,top)||!near(frame.w,viewWidth)||!near(frame.h,viewHeight)) fail();
    const x=door?left-6:26;
    note(title+'   /   М '+sheet.scale,x,top-11);
    note(direction<0?'Z−   /   0 справа внизу, X влево, Y вверх':'Z+   /   0 слева внизу, X вправо, Y вверх',x,bottom+6);
    const origin=direction<0?left+viewWidth:left;
    function line(layer,...points) {
      const i=strokes.findIndex(l=>l.view===tag && l.layer===layer &&
        [l.x1,l.y1,l.x2,l.y2].every((n,j)=>near(n,points[j])));
      if(i<0) fail();else strokes.splice(i,1);
    }
    line('CUT_PART',origin,bottom+3,origin+direction*12,bottom+3);
    for(const offset of [-.8,.8]) line('CUT_PART',origin+direction*12,bottom+3,origin+direction*10,bottom+3+offset);
    for(const b of group) {
      const u=rotated?b.y:b.x,v=rotated?round3(exp.finishedLengthMm-b.x):b.y;
      const cx=onPaper(origin+direction*u*sheet.scaleRatio),cy=onPaper(bottom-v*sheet.scaleRatio);
      const r=round3(b.d*sheet.scaleRatio/2);
      const pass=b.kindLabel==='скв.';
      for(const layer of pass?['CUT_PART','BAND']:['CUT_PART']) {
        const i=dots.findIndex(c=>c.view===tag && c.layer===layer && !c.fill && near(c.cx,cx) && near(c.cy,cy) &&
          c.r===round3(r+(layer==='BAND'?.75:0)));
        if(i<0) fail();else dots.splice(i,1);
      }
      const layer=pass?'MACHINING':'CUT_PART';
      line(layer,cx-r-.75,cy,cx+r+.75,cy);
      line(layer,cx,cy-r-.75,cx,cy+r+.75);
    }
  }
  if(side) {
    view(through,originX,48,'Снаружи   /   Ø8 сквозные   ·   '+through.length+' шт.');
    view(blind,originX,190,'Изнутри   /   глухие   ·   '+blind.length+' шт.');
    note('Двойное кольцо — сквозной проход Ø8. Потай отдельно не задан.',26,98);
    note('Общая карта   /   номера и координаты по виду Z+',26,106);
  } else if(door) {
    view(bores,onPaper(originX+viewWidth+44),onPaper(botY-viewHeight),'Изнутри   /   сверлить здесь');
    note('Снаружи   /   только отсчёт',originX-9,botY-viewHeight-27);
    note('Перевернуть вокруг вертикальной оси. Не менять верх и низ.',26,233);
  } else if(clip) {
    view(bores,originX,190,'Снизу   /   сверлить гнёзда');
    note('Координаты по виду сверху. Сверление с обратной стороны.',26,105);
  }
  if(words.length || dots.length || frames.length || strokes.length) fail();
  const section=o=>o.view==='flipper-section';
  const shapes=polygons.filter(section),marks=lines.filter(section),labels=sheet.labels.filter(l=>l.kind==='flipper-section');
  if(!clip) {
    if(shapes.length||marks.length||labels.length) issue('CARD_FLIPPER_SECTION');
    return false;
  }
  // Independent section in finished shelf coordinates. The removed strip
  // starts at the shelf edge and has only one shoulder inside the stock.
  const [pin,cup]=clip.bores,axis=pin.axis[0]===0?2:0;
  const sign=-pin.axis[axis];
  const support=recipe.assemblies.flatMap(a=>a.panels).find(p=>p.identity===pin.panelId);
  const inner=(sign>0?support.worldMaxMm:support.worldMinMm)[axis];
  const edge=(sign>0?panel.worldMinMm:panel.worldMaxMm)[axis];
  const gap=round3((edge-inner)*sign),offset=round3((cup.at[axis]-edge)*sign);
  const carrier=round3((cup.at[axis]-inner)*sign),width=support.worldMaxMm[axis]-support.worldMinMm[axis];
  const t=exp.finishedThicknessMm,web=t-cup.t,cut=gap+offset+cup.d/2,y=pin.at[1]-panel.worldMinMm[1];
  const upper=y+pin.d/2,lower=y-pin.d/2;
  const outline=(n,fill,path)=>shapes[n]?.layer==='CUT_PART' && shapes[n].fill===fill &&
    same(shapes[n].points,path.map(([u,v])=>[round3(78+u*2.5),round3(92-v*2.5)]));
  const notes=[''+mmText(carrier),mmText(offset),'Зазор '+mmText(gap),
    'FLIPPER   /   разрез по оси','М 2,5:1   ·   присадка, мм',
    'Стойка   Ø'+mmText(pin.d)+' × '+mmText(pin.t),'Полка   Ø'+mmText(cup.d)+' × '+mmText(cup.t)+' снизу',
    'Остаток '+mmText(web)+' мм','От стойки   '+mmText(carrier),'От торца полки   '+mmText(offset),
    'Посадку проверить на образце'];
  const axisX=78+carrier*2.5;
  const span=(from,to,at)=>marks.some(l=>near(l.x1,from)&&near(l.x2,to)&&near(l.y1,at)&&near(l.y2,at));
  const hatch=marks.filter(l=>l.layer==='HATCH');
  // Verify the strokes against a stock rectangle minus the bored rectangle
  // independently of the polygon used by the renderer.
  function hatched(lean,x1,y1,x2,y2,a,b,c,d) {
    const lo=lean>0?x1+y1:Math.min(x1-b,c-y2),range=x2+lean*(lean>0?y2:y1)-lo,n=Math.ceil(range/3.2);
    for(let i=0;i<n;i++) {
      const intercept=lo+(i+.5)*range/n;
      const left=Math.max(x1,intercept-lean*(lean>0?y2:y1));
      const right=Math.min(x2,intercept-lean*(lean>0?y1:y2));
      const low=Math.max(a,intercept-lean*(lean>0?d:b));
      const high=Math.min(c,intercept-lean*(lean>0?b:d));
      const runs=high<=low?[[left,right]]:[[left,Math.min(right,low)],[Math.max(left,high),right]];
      for(const [u,v] of runs) if(v-u>.001) {
        const idx=hatch.findIndex(l=>near(l.x1,u)&&near(l.x2,v)&&
          near(l.y1,lean*(intercept-u))&&near(l.y2,lean*(intercept-v)));
        if(idx<0) return false;
        hatch.splice(idx,1);
      }
    }
    return true;
  }
  const edgeX=78+gap*2.5,top=92-t*2.5;
  if(!(offset<cup.d/2 && gap>=0 && web>0) || shapes.length!==2 ||
      !hatched(1,78-width*2.5,top-3,78,98,78-pin.t*2.5,92-upper*2.5,78,92-lower*2.5) ||
      !hatched(-1,edgeX,top,130,92,edgeX,92-cup.t*2.5,78+cut*2.5,92) || hatch.length ||
      !outline(0,'section',[[-width,t+1.2],[0,t+1.2],[0,upper],[-pin.t,upper],[-pin.t,lower],[0,lower],[0,-2.4],[-width,-2.4]]) ||
      !outline(1,'facade',[[gap,t],[20.8,t],[20.8,0],[cut,0],[cut,cup.t],[gap,cup.t]]) ||
      !same(notes,labels.map(l=>l.text)) || labels.some(l=>!l.checked || l.fontMm<3) ||
      !span(78,axisX,33) || !span(78+gap*2.5,axisX,41) || !span(78,78+gap*2.5,97) ||
      !marks.some(l=>near(l.x1,axisX)&&near(l.x2,axisX)&&l.y1===31&&l.y2===95) ||
      lines.some(l=>l.detail) || sheet.labels.some(l=>l.kind==='profile-heading')) issue('CARD_FLIPPER_SECTION');
  return true;
}

function checkCard(sheet, exp, addIssue, shop, supplements,overflow,recipe) {
  const c = sheet.sourceCoverage, sc = sheet.scaleRatio;
  const {originX:x,botY:y,rotated,profileIndex} = c;
  const {panel,finishedLengthMm:L,finishedWidthMm:W,finishedThicknessMm:T} = exp;
  const issue = code => addIssue(code,{identity:panel.identity,sheetNumber:sheet.sheetNumber});
  const [w,h] = rotated ? [W,L] : [L,W];
  const prefix = 'panel-'+profileIndex+'-';
  const info = sheet.tables.find(t=>t.id===prefix+'info')?.rows;
  const [cw,ch] = rotated ? [exp.cutWidthMm,exp.cutLengthMm] : [exp.cutLengthMm,exp.cutWidthMm];
  const extents = [w,h].map((span,i) => {
    const d = sheet.dimensions.filter(v => v.chainId==='p-'+profileIndex+(i?'-W':'-L'));
    return d.length === 1 && d[0].orientation === (i?'vertical':'horizontal') &&
      d[0].startMm === 0 && d[0].endMm === span && d[0].text === mmText(span) &&
      sheet.labels.some(l=>l.kind==='dimension' && l.text===d[0].text && l.x===d[0].labelBox?.x && l.y===d[0].labelBox?.y);
  });
  if (typeof rotated !== 'boolean' || ![x,y,sc].every(Number.isFinite) || sc<=0 ||
      sc !== 1/Number(sheet.scale?.split(':')[1]) || !extents.every(Boolean) ||
      !same(c.finishedSizeMm,[L,W,T]) || !same(c.cutSizeMm,[exp.cutLengthMm,exp.cutWidthMm]) ||
      info?.[2]?.[1] !== [w,h,T].map(mmText).join('×')+' / '+[cw,ch].map(mmText).join('×')+' мм')
    issue('CARD_SIZE_MISMATCH');

  const edges = rotated ? expectedEdges(panel,exp.block,true) : exp.edges;
  const summary = exp.enamel?exp.enamel:edges.map(([label,b])=>label+'('+mmText(b.thicknessMm)+')').join(', ') || '—';
  const marks = sheet.primitives.lines.filter(l=>l.layer==='GROOVE');
  const top = onPaper(y-onPaper(h*sc)), right = onPaper(x+onPaper(w*sc));
  checkCardInk(sheet,x,y,right,top,issue);
  const mark = {L1:[x,y-1.4,right,y-1.4], L2:[x,top+1.4,right,top+1.4],
    W1:[x+1.4,top,x+1.4,y], W2:[right-1.4,top,right-1.4,y]};
  if (c.bandSummary !== summary || info?.[3]?.[1] !== summary || marks.length !== edges.length ||
      edges.some(([label])=>!marks.some(l=>same([l.x1,l.y1,l.x2,l.y2],mark[label]?.map(onPaper)))))
    issue('CARD_BAND_MISMATCH');

  // Graphic checks below start at the two actual nominal edges, including a
  // radius if present. A label and a dimension alone do not prove a profile.
  const lines=sheet.primitives.lines;
  const outlines=sheet.primitives.rects.filter(r=>r.layer==='CONTOUR'&&!r.cutoutSign);
  const strokes=lines.filter(l=>l.layer==='CONTOUR');
  const arcs=sheet.primitives.arcs.filter(a=>a.layer==='CONTOUR');
  const coords=l=>[l.x1,l.y1,l.x2,l.y2];
  const near=(a,b)=>a.length===b.length && a.every((v,i)=>Number.isFinite(v)&&Math.abs(v-b[i])<0.005001);
  if (panel.curve?.kind==='round') {
    const r=onPaper(panel.curve.radiusMm*sc);
    const endpoints=[[x,y,right,y],[right,y,right,top+r],[right-r,top,x,top],[x,top,x,y]];
    if (outlines.length || arcs.length!==1 || strokes.length!==4 ||
        !near([arcs[0].cx,arcs[0].cy,arcs[0].r,arcs[0].startDeg,arcs[0].endDeg],[right-r,top+r,r,270,360]) ||
        endpoints.some(pair=>!strokes.some(l=>near(coords(l),pair)))) issue('CARD_OUTLINE');
  } else if (arcs.length || strokes.length || outlines.length!==1 ||
      !same([outlines[0].x,outlines[0].y,outlines[0].w,outlines[0].h],[x,top,onPaper(w*sc),onPaper(h*sc)]))
    issue('CARD_OUTLINE');

  const table=(suffix,rows,headers)=>{
    const found=sheet.tables.filter(t=>t.id===prefix+suffix);
    if(['machining','webs'].includes(suffix)) {
      const more=overflow.flatMap(p=>p.tables).filter(t=>t.id===prefix+suffix);
      if(more.length) return !found.length && more.every(t=>t.rows.length&&same(t.headers,headers)) &&
        same(more.flatMap(t=>t.rows),rows);
    }
    return found.length===(rows.length?1:0) && found.every(t=>same(t.rows,rows)&&same(t.headers,headers));
  };
  const bandRows=edges.map(([code,b])=>[code,printedMaterial(b.material),
    mmText(b.thicknessMm)+' × '+mmText(b.widthMm),b.clipPanel?'да':'нет']);
  if (!table('bands',bandRows,['Торец','Материал','Толщ. × шир.','Вычет'])) issue('CARD_BAND_TABLE');
  const layers=[];
  if (panel.plastics?.length) {
    for (const face of [0,1]) {
      for (const [i,pl] of panel.plastics.filter(a=>a.side===face).entries()) layers.push([
        (face?'Z−':'Z+')+' · '+(i+1)+' · '+(pl.textureOrientation===2?'—':
          (pl.textureOrientation===1)!==rotated?'X':'Y'),printedMaterial(pl.material),mmText(pl.thicknessMm)]);
      if (!face) layers.push(['Основа',printedMaterial(panel.material,true),mmText(panel.coreThicknessMm)]);
    }
  }
  if (info?.[1]?.[1]!==printedMaterial(panel.material,true)+' ('+mmText(panel.coreThicknessMm)+' мм)' ||
      !table('layers',layers,['Пласть · № · ось','Материал','Толщ., мм'])) issue('CARD_MATERIAL');

  // Recompute the cutting grain, not a veneer code. Clockwise cards exchange
  // both paper axes even when a material-specific override was supplied.
  const grain=shop?.grainByMaterial?.[panel.material]??shop?.grain??
    ({0:'y',1:'x',2:'none'})[panel.textureOrientation];
  const directed=grain==='x'||grain==='y', horizontal=(grain==='x')!==rotated;
  const reference=directed?(horizontal?'X':'Y'):grain==='none'?'без направления':'не задана';
  const datum=sheet.labels.filter(l=>l.kind==='card-datum');
  const zero=sheet.primitives.circles.filter(c=>c.layer==='DIMENSION');
  if (zero.length!==1 || zero[0].cx!==x || zero[0].cy!==y || zero[0].r!==1 ||
      sheet.labels.filter(l=>l.kind==='origin' && l.text==='0,0' && l.checked).length!==1 ||
      !sheet.labels.some(l=>l.kind==='card-reference' && l.text==='От габарита готовой детали. Z+ видимая пласть, Z− обратная (Z = 0).') ||
      datum.length!==1 || datum[0].text!=='БАЗА   /   0,0    ·    X вправо, Y вверх    ·    Текстура основы   '+reference ||
      !sheet.labels.some(l=>l.kind==='view-title' && l.text==='Вид со стороны Z+   /   '+
        (rotated?'поворот 90° по часовой':'оси детали')+'   /   М '+sheet.scale)) issue('CARD_DATUM');
  const arrow=lines.filter(l=>l.layer==='GRAIN');
  const shaft=arrow.find(l=>horizontal ? l.y1===l.y2 : l.x1===l.x2);
  if (!directed ? arrow.length : arrow.length!==5 || !shaft ||
      Math.hypot(shaft.x2-shaft.x1,shaft.y2-shaft.y1)<8-1e-6) issue('CARD_GRAIN');
  else if (directed) {
    const pos=horizontal?[shaft.x1,shaft.x2]:[shaft.y1,shaft.y2];
    const cross=horizontal?shaft.y1:shaft.x1;
    for (const [i,v] of pos.entries()) for (const dy of [-1.2,1.2]) {
      const back=v+(i?-3:3);
      const pts=horizontal?[v,cross,back,cross+dy]:[cross,v,cross+dy,back];
      if (!arrow.some(l=>near(coords(l),pts))) issue('CARD_GRAIN');
    }
    const [cx,cy]=[(shaft.x1+shaft.x2)/2,(shaft.y1+shaft.y2)/2];
    if (!(cx>x&&cx<right&&cy>top&&cy<y) && !(cy>=sheet.frameMm.y+11 && cy<sheet.frameMm.y+22))
      issue('CARD_GRAIN');
  }

  // One checked callout terminates at its own labelled edge, hole, slot or bevel.
  function checkTag(ref,text,layer,ax,ay,kind='machining-tag') {
    const labels=sheet.labels.filter(l=>l.kind===kind && l.checked && l.text===text && l.layer===layer && l.ref===ref &&
      (kind!=='bore-index' || l.fontMm>=2.6));
    const links=lines.filter(l=>l.ref===ref && l.layer===layer);
    if (labels.length!==1) return issue('CARD_CALLOUT');
    const l=labels[0];
    const target=[ax,ay,Math.min(l.x+l.w,Math.max(ax,l.x)),Math.min(l.y+l.h,Math.max(ay,l.y))];
    if (Math.hypot(target[2]-ax,target[3]-ay)<=0.05) {
      if (links.length || kind==='bore-index') issue('CARD_CALLOUT');
    } else if (links.length!==1 || !near(coords(links[0]),target)) issue('CARD_CALLOUT');
  }
  function atLine(code,label,layer,[a,b,d,e],step=3) {
    checkTag(code,label,layer,onPaper(a+(d-a)*step/8),onPaper(b+(e-b)*step/8));
  }
  for (const [code,b] of edges)
    atLine(code,code+' · '+mmText(b.thicknessMm),'BAND',mark[code].map(onPaper));
  const machining=[];
  const point=(u,v)=>rotated?[onPaper(x+v*sc),onPaper(y-(L-u)*sc)] : [onPaper(x+u*sc),onPaper(y-v*sc)];
  const windows=lines.filter(l=>l.window);
  const webs=[];
  const notches=[];
  for (const g of exp.grooves) {
    const code=g.through?'В'+(machining.length+1):'П'+(1+machining.filter(row=>row[0].startsWith('П')).length);
    const a=rotated&&g.axis===0?L-g.endMm:g.startMm;
    const b=rotated&&g.axis===0?L-g.startMm:g.endMm;
    const mid=rotated&&g.axis===1?L-g.centerMm:g.centerMm;
    const alongY=(g.axis===1)!==rotated;
    const xy=(along,cross)=>g.axis===0?point(along,cross):point(cross,along);
    const type=/^GOLA-([LC])-/.exec(g.sign)?.[1];
    const op=type?'Gola '+type:/^DW-/.test(g.sign)?'Цоколь ПММ':g.role==='cable-entry'?'Ввод скв.':'Вырез скв.';
    machining.push([code,g.through?op:(g.role==='led'?'LED':'Паз')+(g.highFace?' Z+':' Z−'),
      (alongY?'Y   ':'X   ')+mmText(a)+' … '+mmText(b),
      (alongY?'X   ':'Y   ')+mmText(mid),mmText(g.widthMm),
      g.through?'скв.':mmText(g.depthMm)]);
    const [x1,y1]=xy(g.startMm,g.centerMm-g.widthMm/2);
    const [x2,y2]=xy(g.endMm,g.centerMm+g.widthMm/2);
    const cx=onPaper((x1+x2)/2),cy=onPaper((y1+y2)/2);
    if (!g.through) {
      const dense=exp.grooves.filter(g=>!g.through).length>5;
      const fraction=dense&&!alongY?31/32:(g.highFace?5:3)/8;
      const along=(a,b)=>onPaper(Math.min(a,b)+Math.abs(b-a)*fraction);
      checkTag(code,dense?code:code+' · '+(alongY?'X ':'Y ')+mmText(mid),'MACHINING',
        alongY?cx:along(x1,x2),alongY?along(y1,y2):cy);
    } else {
      checkTag(code,code+'  СКВ.','MACHINING',cx,cy);
      const start=mid-g.widthMm/2,end=mid+g.widthMm/2;
      webs.push([code,...(alongY?[start,w-end,a,h-b]:[a,w-b,start,h-end]).map(mmText)]);
      const rect=sheet.primitives.rects.find(r=>r.cutoutSign===g.sign);
      if (!rect || rect.fill!=='panel' || rect.layer!=='CONTOUR') issue('CARD_WINDOW_MARK');
      if (rect && (type||/^DW-/.test(g.sign))) notches.push(rect);
      else if(rect?.segments) issue('NOTCH_OUTLINE');
      for (const u of [x1,x2]) for (const v of [y1,y2]) {
        const i=windows.findIndex(l=>l.window===code&&l.layer==='MACHINING'&&l.x1===u&&l.y1===v&&
          (l.x2-u)*(cx-u)>0&&(l.y2-v)*(cy-v)>0&&Math.abs(l.x2-u)<Math.abs(cx-u)&&
          Math.abs(l.y2-v)<Math.abs(cy-v)&&
          Math.abs((l.x2-u)/(x2-x1))<=.381 &&
          Math.abs((l.x2-u)*Math.abs(y2-y1)-Math.sign((cx-u)*(cy-v))*(l.y2-v)*Math.abs(x2-x1))
            <=0.005001*(Math.abs(y2-y1)+Math.abs(x2-x1)));
        if (i<0) issue('CARD_WINDOW_MARK');
        else windows.splice(i,1);
      }
    }
  }
  if (windows.length) issue('CARD_WINDOW_MARK');
  checkNotchInk(outlines[0],notches,issue);
  if (!table('webs',webs,['№','До W1','До W2','До L1','До L2'])) issue('CARD_WEB');
  const bevels=lines.filter(l=>l.bevel);
  if (bevels.length!==(panel.mitreCuts?.length??0) || c.mitreCutCount!==bevels.length) issue('CARD_BEVEL');
  for (const m of panel.mitreCuts??[]) {
    const code='З'+(machining.length+1);
    const side=(m.axis===1)!==rotated?'L':'W';
    const max=rotated&&m.axis===0?!m.max:m.max;
    const d=T*sc;
    const offset=side==='W'?onPaper(max?right-d:x+d):onPaper(max?top+d:y-d);
    const span=side==='W'?[offset,top,offset,y]:[x,offset,right,offset];
    if (!bevels.some(l=>l.bevel===code && l.layer==='MACHINING' &&
        l.style===(m.high?'solid':'dashed') && same(coords(l),span))) issue('CARD_BEVEL');
    atLine(code,code+' · 45°','MACHINING',span,5);
    machining.push([code,'Запил 45°',side+(max?'2':'1')+(m.high?'    Z+':'    Z−'),'—',mmText(T),'—']);
  }
  if (!table('machining',machining,['№','Операция','Ход по оси','Центр','Шир.','Глуб.']))
    issue('CARD_OPERATIONS');
  if (sheet.labels.filter(l=>l.kind==='machining-tag').length!==edges.length+machining.length)
    issue('CARD_CALLOUT');

  // Check the physical rectangles, including stopped blind slots. A through
  // window also has its own signed projection check below.
  const grooves = sheet.primitives.rects.filter(r=>r.layer==='GROOVE');
  const project = (u,v) => rotated ? [v,round3(L-u)] : [u,v];
  for (const [index,g] of exp.grooves.filter(g=>!g.through).entries()) {
    const corner = (along,cross) => g.axis===0 ? project(along,cross) : project(cross,along);
    const [u,v] = corner(g.startMm,g.centerMm-g.widthMm/2);
    const [a,b] = corner(g.endMm,g.centerMm+g.widthMm/2);
    const idx = grooves.findIndex(r=>r.detail==='П'+(index+1) && r.style===(g.highFace?'solid':'dashed') &&
      Math.abs(r.x-x-Math.min(u,a)*sc)<=0.005001 &&
      Math.abs(r.y-y+Math.max(v,b)*sc)<=0.005001 && Math.abs(r.w-Math.abs(u-a)*sc)<=0.010001 &&
      Math.abs(r.h-Math.abs(v-b)*sc)<=0.010001);
    if (idx<0) issue('CARD_GROOVE_GEOMETRY');
    else grooves.splice(idx,1);
  }
  if (grooves.length) issue('CARD_GROOVE_GEOMETRY');

  // Match each table row, physical centre and edge-bore travel exactly once.
  const tables = [sheet,...supplements].flatMap(s=>s.tables.filter(t=>t.id.startsWith(prefix+'bores')));
  const openHousing=checkEntryViews(sheet,exp,recipe,onPaper(w*sc),onPaper(h*sc),issue);
  if (tables.length && !openHousing) checkMachiningSection(sheet,exp,tables[0],issue);
  const entries=tables.flatMap(t=>t.rows);
  const rows=entries.filter(r=>r.length>1);
  const rings=sheet.primitives.circles.filter(c=>c.layer==='MACHINING');
  const crosses=lines.filter(l=>l.layer==='BORE_FACE'||l.layer==='BORE_THROUGH');
  const expectedGroups=new Map();
  if (sheet.labels.filter(l=>l.kind==='bore-index').length!==exp.bores.length) issue('CARD_CALLOUT');
  const circles = sheet.primitives.circles.filter(v=>v.layer.startsWith('BORE_'));
  const paths = sheet.primitives.lines.filter(v=>v.layer==='BORE_EDGE');
  const indices = new Set();
  // The stock begins at local zero. Verify the offset independently against
  // the raw layer stack and express the printed entry in finished micrometres.
  let backUm=0,frontUm=0;
  for (const layer of panel.plastics??[]) {
    const t=Math.round(layer.thicknessMm*1000);
    if (!(t>0) || t/1000!==layer.thicknessMm || ![0,1].includes(layer.side))
      issue('CARD_LAYER_DATUM');
    if (layer.side===1) backUm+=t;
    else frontUm+=t;
  }
  if (exp.bores.length && ((panel.coreOffsetZMm!==undefined && panel.coreOffsetZMm!==backUm/1000) ||
      (Math.round(panel.coreThicknessMm*1000)+frontUm+backUm)/1000!==T)) issue('CARD_LAYER_DATUM');
  if (!tables.length || c.boreCount !== exp.bores.length ||
      supplements.some(s=>!s.labels.some(l=>l.kind==='drilling-datum' &&
        l.text==='По виду карты   /   0,0 слева внизу   ·   X вправо, Y вверх   ·   Z+ видимая пласть, Z− обратная (Z = 0)')) ||
      tables.some((t,i)=>t.id!==prefix+'bores'+(i?'-'+i:'') || t.rowH<4 || t.fontMm<2.5 ||
        t.title!=='Присадка от 0,0   /   '+exp.bores.length+' отв.'+(i?'   ·   продолжение '+i:'')+
          (i+1<tables.length?'   ·   далее':'') ||
        !same(t.headers,['№','Ø','Глуб.','X от 0','Y от 0','Z','Вход']))) issue('CARD_BORE_TABLE');
  for (const hole of exp.bores) {
    const [u,v] = project(hole.x,hole.y);
    const [cx,cy] = [onPaper(x+u*sc),onPaper(y-v*sc)];
    const through = hole.kindLabel==='скв.', edge = hole.kindLabel==='торц.';
    const [ux,uy]=rotated?[hole.dy,-hole.dx]:[hole.dx,hole.dy];
    const side=Math.abs(hole.dz)>0.5 ? (hole.dz<0?'Z+':'Z−') :
      Math.abs(ux)>0.5 ? (ux<0?'W2':'W1') : (uy<0?'L2':'L1');
    const entryZ=(Math.round(hole.z*1000)+backUm)/1000;
    if (!Number.isFinite(entryZ) || entryZ<0 || entryZ>T || !(hole.d>0 && Number.isFinite(hole.d)) ||
        (hole.dz && entryZ!==(hole.dz<0?T:0))) issue('CARD_ENTRY_DATUM');
    const fields = [mmText(hole.d),through?'скв.':mmText(hole.t),
      mmText(u),mmText(v),mmText(entryZ),side];
    const key='Ø'+fields[0]+' × '+fields[1]+'   /   '+side;
    expectedGroups.set(key,(expectedGroups.get(key)??0)+1);
    const idx = rows.findIndex(r=>same(r.slice(1),fields));
    const index = idx < 0 ? NaN : Number(rows.splice(idx,1)[0][0]);
    if (!Number.isInteger(index) || index<1 || index>exp.bores.length || indices.has(index)) issue('CARD_BORE_TABLE');
    indices.add(index);
    const layer = edge?'BORE_EDGE':through?'BORE_THROUGH':'BORE_FACE';
    const r = edge?0.7:round3(hole.d*sc/2);
    const hit = circles.findIndex(p=>p.cx===cx && p.cy===cy && p.r===r && p.layer===layer);
    if (hit<0) issue('CARD_BORE_GEOMETRY');
    else circles.splice(hit,1);
    checkTag(index,String(index),'CALLOUT',cx,cy,'bore-index');
    if (!edge) {
      const ch=onPaper(r+1);
      for (const segment of [[cx-ch,cy,cx+ch,cy],[cx,cy-ch,cx,cy+ch]]) {
        const i=crosses.findIndex(l=>l.layer===layer && near(coords(l),segment));
        if (i<0) issue('CARD_BORE_GEOMETRY');
        else crosses.splice(i,1);
      }
    }
    if (through) {
      const i=rings.findIndex(c=>c.cx===cx && c.cy===cy && c.r===round3(r+0.75) && c.through===index);
      if (i<0) issue('CARD_BORE_GEOMETRY');
      else rings.splice(i,1);
    }
    if (edge) {
      const [du,dv] = rotated ? [hole.dy,-hole.dx] : [hole.dx,hole.dy];
      const k = paths.findIndex(p=>p.x1===cx && p.y1===cy &&
        p.x2===onPaper(x+(u+du*hole.t)*sc) && p.y2===onPaper(y-(v+dv*hole.t)*sc));
      if (k<0) issue('CARD_BORE_GEOMETRY');
      else paths.splice(k,1);
    }
  }
  let group,remain=0;
  if (!exp.bores.length && !same(entries,[['Без присадки']])) issue('CARD_BORE_TABLE');
  if (exp.bores.length) for (const row of entries) {
    if (row.length===1) {
      const parts=row[0].split(' отв. ');
      if (remain || parts.length!==2 || String(expectedGroups.get(parts[1]))!==parts[0]) issue('CARD_BORE_TABLE');
      group=parts[1];
      remain=expectedGroups.get(group);
      expectedGroups.delete(group);
    } else if (--remain<0 || group!=='Ø'+row[1]+' × '+row[2]+'   /   '+row[6]) issue('CARD_BORE_TABLE');
  }
  if (rows.length || remain || expectedGroups.size) issue('CARD_BORE_TABLE');
  if (circles.length || paths.length || crosses.length || rings.length) issue('CARD_BORE_GEOMETRY');
}

// Reconstruct printable stock and operations from the recipe. The profile
// partition has already been checked against the independent machining oracle.
function expectedCaption(panel,slots) {
  if (panel.displayName !== undefined) return panel.displayName;
  if(panel.name && panel.name!==panel.panelId) return panel.name;
  const {role,hingeSide}=panelSemantics(panel,slots);
  const hand=/-(left|right)$/.exec(panel.panelId)?.[1];
  const side=hand==='left'?'левая':hand==='right'?'правая':'';
  if(role==='side') return 'Боковина '+side;
  if(role==='drawer-side') return 'Боковина ящика, '+side;
  if(role==='door') return {left:'Фасад левый',right:'Фасад правый',top:'Фасад подъёмный'}[hingeSide]||'Панель';
  return ({back:'Задняя стенка',bottom:'Дно',top:'Верхняя панель',partition:'Перегородка',
    plinth:'Цоколь',countertop:'Столешница',filler:'Доборная планка',shelf:'Полка',
    'rail-front':'Царга передняя','rail-rear':'Царга задняя','rail-upright':'Царга задняя вертикальная',
    'appliance-support':'Полка несущая','stack-back':'Задник отсека','dishwasher-facade':'Фасад ПММ',
    'corner-support':'Угловая опора','corner-filler':'Угловая планка','corner-plinth':'Угловой цоколь',
    'drawer-bottom':'Дно ящика','drawer-back':'Задняя стенка ящика',
    'drawer-facade':'Фасад ящика','drawer-front':'Передняя стенка ящика'})[role]||'Панель';
}

function expectedOperations({panel:p,bores,grooves}) {
  const ops=[];
  if (bores.length) ops.push(bores.length+' отв.');
  if (grooves.filter(g=>!g.through).length) ops.push('Паз');
  if (grooves.filter(g=>g.through).length) ops.push('Вырез');
  if ((p.mitreCuts??[]).length) ops.push('Скос 45°');
  if (p.curve) ops.push((p.curve.kind==='bend'?'Гиб':'Рад.')+' R'+mmText(p.curve.radiusMm));
  return ops.join(', ')||'—';
}

function verifySchedules(pack,profiles,expected,issue) {
  const cards=new Map();
  for(const s of pack.sheets.filter(s=>s.kind==='panel'))
    for(const id of s.sourceCoverage.panelIdentities??[]) cards.set(id,String(s.sheetNumber));
  const records=[];
  for (const ids of profiles.values()) {
    const rec=expected.get(ids[0]), p=rec.panel;
    const rows=[];
    for(const id of ids) {
      const {panel,artPos}=expected.get(id);
      const name=expected.get(id).caption;
      const designation=expected.get(id).mark;
      const old=rows.find(r=>r[0]===artPos && r[1]===designation && r[2]===name);
      if(old) old[3]=String(+old[3]+1);
      else rows.push([artPos,designation,name,'1']);
    }
    const card=pack.sheets[Number(cards.get(p.identity))-1];
    if(card){
      const labels=[...new Set(rows.map(r=>r[2]))];
      const caption=labels.length>2?'Общая карта обработки':labels.join(' / ');
      const positions=Array.from(new Set(rows.map(r=>r[0])));
      if(card.title!=='Деталировка: Поз. '+positions.join(',')+' — '+caption)
        issue('CARD_CAPTION',{id:p.identity});
      const prefix='panel-'+card.sourceCoverage.profileIndex+'-';
      const info=card.tables.find(t=>t.id===prefix+'info');
      if(!same(info?.rows?.filter(r=>r[0]==='Обработка'),[['Обработка',expectedOperations(rec)]]))
        issue('CARD_OPERATIONS',{id:p.identity});
      const ref=rows.length>1?'см. спецификацию':rows[0][1];
      if(info?.rows?.[0]?.[1]!==positions.join(', ')+'  ('+ref+')') issue('CARD_DESIGNATION',{id:p.identity});
      if(info?.title!=='Деталь   /   '+ids.length+' шт.') issue('CARD_QUANTITY',{id:p.identity});
      for(const s of pack.sheets.filter(s=>s.kind==='drilling' && s.sourceCoverage?.profileIndex===card.sourceCoverage.profileIndex)){
        if(s.title!=='Присадка   /   Поз. '+positions.join(', ')+'   ·   '+caption)
          issue('CARD_CONTINUATION_CAPTION',{id:p.identity});
      }
      const uses=card.tables.filter(t=>t.id===prefix+'uses');
      const compact=card.paper==='A4', pitch=compact?4.6:6.6;
      const earlier=card.tables.filter(t=>['info','layers','bands','machining','webs']
        .some(suffix=>t.id===prefix+suffix) && t.x===info?.x);
      const top=Math.round(100*Math.max(...earlier.map(t=>t.y+t.h)))/100+(compact?3:5);
      const room=card.titleBlockMm.y-top;
      const needed=rows.length>1 && room>4.6+pitch*(rows.length+1)+0.6+(compact?3:5)+14+2*pitch;
      if(uses.length!==Number(needed) || uses.some(t=>!same(t.headers,['Поз.','Обозначение','Деталь','Шт.']) ||
          !same(t.rows,rows))) issue('CARD_USES',{id:p.identity});
    }
    const [name,code='']=String(p.material??'').split(/\r\n?|\n/).map(t=>t.trim());
    const stock=name||'Не задан', core=p.coreThicknessMm+' мм';
    const title=[stock,stock.includes(core)?'':core,expectedBoardArticle(stock,code)].filter(Boolean).join(' · ');
    const band=rec.enamel||rec.edges.map(([side,b])=>side+'('+mmText(b.thicknessMm)+')').join(', ')||'—';
    const sizes=[
      [rec.finishedLengthMm,rec.finishedWidthMm,rec.finishedThicknessMm].map(mmText).join('×'),
      [rec.cutLengthMm,rec.cutWidthMm].map(mmText).join('×'),expectedOperations(rec),band,cards.get(p.identity)??'—'];
    for(const row of rows) records.push({title,info:[...row,...sizes]});
  }
  const headers=['Поз.', 'Обозначение', 'Деталь', 'Шт.', 'Габарит, мм', 'Основа, мм', 'Обработка', 'Кромка L1, L2, W1, W2', 'Лист'];
  for(const t of pack.sheets.filter(s=>s.kind==='spec').flatMap(s=>s.tables).filter(t=>t.id.startsWith('spec-panels-'))) {
    if (!same(headers,t.headers) || !t.rows.length) issue('SPEC_COLUMNS',{id:t.id});
    for(const row of t.rows){
      const i=records.findIndex(r=>r.title===t.title && same(r.info,row));
      if(i<0 || !row[2]) issue('SPEC_PANEL',{id:t.id,position:row[0]});
      else records.splice(i,1);
    }
  }
  if(records.length) issue('SPEC_PANEL_MISSING',{count:records.length});
}

function verifyRegister(cuts,index,map,pack,issue) {
  if (!map) return;
  const stock=cuts.sheets[index], {x,y}=map.sourceCoverage;
  const k=map.scaleRatio, frame=(layer,d)=>map.primitives.rects.filter(r=>r.layer===layer &&
    r.x===x+d*k && r.y===y+d*k && r.w===(cuts.lengthMm-2*d)*k && r.h===(cuts.widthMm-2*d)*k).length===1;
  if(!frame('CONTOUR',0) || (cuts.trimMm>0 && !frame('HIDDEN',cuts.trimMm))) issue('CUT_OUTLINE',{index});
  const area=expectedAreaUm2(cuts.lengthMm,cuts.widthMm);
  const used=stock.parts.reduce((a,p)=>a+expectedAreaUm2(p.w,p.h),0n);
  const summary=[(index+1)+' / '+cuts.sheetCount,String(stock.material??'').split(/[\r\n]/)[0].trim()||'Не задан',
    String(stock.parts.length),mmText(expectedPercent(used,area)),mmText(expectedPercent(area-used,area)),cuts.kerfMm+' / '+cuts.trimMm+' мм'];
  const reported=map.tables.filter(t=>t.id==='cut-summary');
  const headers=['Лист','Материал','Деталей','КИМ, %','Остаток %','Пропил / Опиловка'];
  if (reported.length!==1 || !same(reported[0].headers,headers) || !same(reported[0].rows,[summary])) issue('CUT_SUMMARY',{index});
  const pages=[map,...pack.sheets.filter(s=>s.kind==='cut-list' && s.sourceCoverage.index===index)];
  const registers=pages.flatMap(s=>s.tables.filter(t=>t.id==='cut-register'));
  const expected=stock.parts.map((p,j)=>[String(j+1),String(p.position),p.w+'×'+p.h,p.x+' / '+p.y,p.rotate?'90°':'0°']);
  if(pages.some((p,i)=>p.sheetNumber!==map.sheetNumber+i) || registers.length!==pages.length ||
      registers.some(t=>!t.rows.length || !same(t.headers,['№','Поз.','X × Y','Отступ X / Y','Угол'])) ||
      !same(registers.flatMap(t=>t.rows),expected)) issue('CUT_REGISTER',{index});
  const labels=map.labels.filter(l=>l.kind==='cut-part');
  for(const [i,p] of stock.parts.entries()) {
    const id='blank-'+(i+1), label=labels.find(l=>l.id===id);
    const box={x:x+p.x*k,y:y+p.y*k,w:p.w*k,h:p.h*k};
    if (!label && box.w>=10 && box.h>=5.1 || label && (!boxInsideFrame(label,box) ||
      ![String(i+1),'№ '+(i+1)+'   /   поз. '+p.position].includes(label.text))) issue('CUT_LABEL',{id});
  }
  const arrows=map.primitives.lines.filter(l=>l.layer==='GRAIN');
  const caption=stock.grain==='none'?'БЕЗ НАПРАВЛЕНИЯ ТЕКСТУРЫ':'ТЕКСТУРА ЛИСТА   /   X';
  const grainLabels=map.labels.filter(l=>l.kind==='header' && l.layer==='ACCENT');
  const tip=arrows[0];
  const intact=arrows.length===3 && [[38,0],[4,1.5],[4,-1.5]].every(([dx,dy])=>
    arrows.some(a=>a.x2===tip.x2 && a.y2===tip.y2 && a.x2-a.x1===dx && a.y2-a.y1===dy));
  if (!same(grainLabels.map(l=>l.text),[caption]) || (stock.grain==='none' ? arrows.length!==0 : !intact))
    issue('CUT_GRAIN',{index});
}

// An extra instruction can also claim a header/stamp kind. Account for the
// entire sheet and confine the standard labels to their reserved areas.
function installationFrameLabels(sheet,title,cfg) {
  if(typeof cfg?.productName!=='string') return false;
  const {sheetNumber:n,totalSheets:total,titleBlockMm:stamp}=sheet;
  const header={...sheet.frameMm,h:10};
  const fixed=sheet.labels.filter(l=>l.kind!=='site-note'&&l.kind!=='wire-view');
  // Even a run consisting only of narrow characters occupies 0.38 em
  // per character in the title block layout.
  if(fixed.some(l=>typeof l.text!=='string' || l.w<0.38*l.fontMm*l.text.length)) return false;
  const heading=fixed.slice(0,4),fields=fixed.slice(4);
  const rows=['Должность','ФИО','Подп.','Дата','Конструктор',cfg.designer,cfg.date,'Дизайнер','Заказчик',cfg.customer].filter(Boolean);
  const company=cfg.company.split(' / ');
  const foot=['Монтаж','Размеры в мм','Лист '+n+' из '+total,...(company.length===2?company:[cfg.company]),
    ...(cfg.revision?['Ред. '+cfg.revision]:[]),'Формат '+sheet.paper];
  const product=fields.slice(rows.length,-foot.length);
  return same(heading.map(l=>[l.kind,l.text]),[
    ['folio',String(n).padStart(2,'0')+' / '+total+'     МОНТАЖ'],['header',title],
    ['header',cfg.orderNumber],['status','НЕ В ПРОИЗВОДСТВО']]) &&
    heading.every(l=>boxInsideFrame(l,header)) &&
    fields.every(l=>l.kind==='stamp' && boxInsideFrame(l,stamp)) &&
    same(fields.slice(0,rows.length).map(l=>l.text),rows) && same(fields.slice(-foot.length).map(l=>l.text),foot) &&
    product.length>=1 && product.length<=3 && product.map(l=>l.text).join(' ')===cfg.productName.replace(/\s+/g,' ');
}

function verifyWiringViews(recipe,s,issue) {
  const labels=s.labels.filter(l=>l.kind==='wire-view');
  const wire=s.tables.find(t=>t.id.startsWith('site-wire-'));
  const views=s.sourceCoverage.views;
  if(!wire) {
    if(labels.length || views!==undefined) issue('WIRE_EXTRA');
    return;
  }
  if(!Array.isArray(views)||views.length!==2||s.tables.length!==1||s.sourceCoverage.group!=='led'||
      labels.length!==3||labels[2].text!=='Синий — БП, оранжевый — вилка.') return issue('WIRE_LAYOUT');
  const lines=s.primitives.lines.filter(l=>l.layer==='MACHINING');
  const rects=s.primitives.rects.filter(l=>l.layer==='REGISTER');
  const near=(a,b)=>Math.abs(a-b)<=.000501;
  for(const [i,k] of [2,1].entries()) {
    const {x0,y0,scale}=views[i],sc=1/Number(scale?.split(':')[1]);
    if(views[i].k!==k||!isStandardDrawingScale(scale)||labels[i].text!=='X вправо, '+'XYZ'[k]+' вверх   ·   М '+scale)
      issue('WIRE_LAYOUT');
    const valid=(x,y)=>x>wire.x+wire.w&&x<s.frameMm.x+s.frameMm.w&&y>labels[i].y+5&&y<labels[i+1].y;
    const X=p=>x0+sc*p[0], Y=p=>y0-sc*p[k];
    for(const d of recipe.ledDrivers??[]) {
      const e=d.electricalProfileRef;
      for(const [a,size,fill] of [[d.positionMm,d.sizeMm,'side'],[e.socketMm,e.plugSizeMm,'groove']]) {
        const q=rects.shift();
        if(q?.view!==k||q.fill!==fill||!near(q.x,X(a))||!near(q.y,Y(a)-size[k]*sc)||
            !near(q.w,size[0]*sc)||!near(q.h,size[k]*sc)||!valid(q.x,q.y)||!valid(q.x+q.w,q.y+q.h))
          issue('DRIVER_PROJECTION');
      }
    }
    for(const c of recipe.ledChannels??[]) {
      const route=c.cable.routeMm;
      for(let j=1;j<route.length;j++) {
        const a=route[j-1],b=route[j];
        if(round3(X(a))===round3(X(b))&&round3(Y(a))===round3(Y(b))) continue;
        const l=lines.shift();
        if(l?.view!==k||!near(l.x1,X(a))||!near(l.x2,X(b))||!near(l.y1,Y(a))||!near(l.y2,Y(b))||
          !valid(l.x1,l.y1)||!valid(l.x2,l.y2)) issue('CABLE_PROJECTION');
      }
    }
  }
  if(lines.length||rects.length) issue('WIRE_EXTRA');
}

// Reconstruct every visible row from the checked recipe and actual assembly
// order, not from the exported schedule. A continuation needs its own heading.
function verifyInstallation(recipe,{sheets,titleBlock},expected,issue) {
  try { verifyInstallationReports(recipe); }
  catch { return issue('INSTALLATION_SOURCE'); }
  const site=sheets.filter(s=>s.kind==='installation');
  if(sheets.some(s=>s.kind!=='installation' && s.tables.some(t=>t.id.startsWith('site-'))))
    issue('INSTALLATION_EXTRA');
  const r=recipe.roomEnvelope,d=recipe.deliveryAndErection;
  const groups=[...(r?['room']:[]),...(d?['delivery']:[]),...(recipe.ledDrivers?.length?['led']:[])];
  if(!same(groups,[...new Set(site.map(s=>s.sourceCoverage?.group))])) issue('INSTALLATION_PAGES');
  if(!groups.length) return;
  const names=new Map(recipe.assemblies.map(a=>[a.id,expected.get(a.panels[0].identity).assemblyName]));
  const name=id=>expected.get(id)?.mark??names.get(id)??id;
  const pair=(a,b)=>[a,b].map(mmText).join(' / ');
  const mmOrDash=v=>v===undefined?'—':mmText(v);
  const dims=values=>values.map(mmText).join('×');
  const rows=[];
  let group;
  function pages(key,title,notes) {
    group=key;
    for(const sheet of site.filter(s=>s.sourceCoverage?.group===key)) {
      verifyWiringViews(recipe,sheet,issue);
      const labels=sheet.labels.filter(l=>l.kind==='site-note');
      if(!sheet.tables.length || sheet.sourceCoverage.kind!=='installation' || sheet.title!==title ||
          sheet.subtitle!=='Размеры в мм' || !same(labels.map(l=>l.text),notes) ||
          !installationFrameLabels(sheet,title,titleBlock) ||
          labels.some((l,i)=>l.x!==25 || l.y!==sheet.titleBlockMm.y+2+7.5*i ||
            l.layer!==(i?'TEXT':'ACCENT') || l.align!=='left' || l.rotate!==0 ||
            l.x+l.w>=sheet.titleBlockMm.x || l.fontMm<2.5 || l.h<l.fontMm ||
            l.w<textWidthMm(l.text,l.fontMm)))
        issue('INSTALLATION_NOTES',{sheet:sheet.sheetNumber});
      for(const t of sheet.tables) {
        if(t.y<17 || t.y+t.h>sheet.titleBlockMm.y-3 || t.fontMm<2.7 ||
            t.fontMm*1.5>Math.min(t.rowH,t.headerH) || t.colWidths.some(w=>w<20))
          issue('INSTALLATION_LAYOUT',{id:t.id});
        rows.push({group,t});
      }
    }
  }
  function check(key,title,headers,values) {
    const prefix='site-'+key+'-',printed=[];
    let part=0;
    while(rows.length && rows[0].t.id.startsWith(prefix)) {
      const {group:actual,t}=rows.shift();
      if(t.id!==prefix+(++part) || actual!==group || !t.rows.length ||
          !same(headers,t.headers) || t.title!==title) issue('INSTALLATION_HEADER',{key});
      printed.push(...t.rows);
    }
    if(!same(printed,values)) issue('INSTALLATION_ROWS',{key});
  }
  if(r) {
    const s=r.survey;
    const isZone=id=>s.zones.some(z=>'zone/'+z.id===id);
    const wall=id=>id==='wall/left'?'Левая стена':id==='wall/right'?'Правая стена':
      id==='wall/sections'?'Недостаточно сечений':undefined;
    const stops=[];
    for(const {ids,code} of recipe.verdict.issues) {
      if(code==='door-vs-ceiling') stops.push([name(ids[0]),'Открывание фасада','Потолок']);
      if(code==='rail-vs-obstacle') stops.push([name(ids[0]),'Штанга / пантограф',
        wall(ids[1])??(ids[1].startsWith('zone/')?ids[1].slice(5):ids[1])]);
      if((code==='door-vs-obstacle' || code==='drawer-vs-obstacle') && (isZone(ids[1]) || wall(ids[1])))
        stops.push([name(ids[0]),code.startsWith('door')?'Открывание фасада':'Выдвижение ящика',wall(ids[1])??ids[1].slice(5)]);
    }
    const hasCuts=Boolean(r.scribes.length);
    pages('room',hasCuts?'Обмер помещения и подрезка доборов':'Обмер помещения',[
      r.issues.length+stops.length?'СТОП   /   Есть конфликты на объекте':'Проверить на объекте перед '+(hasCuts?'подрезкой':'монтажом'),
      'Единый ноль. Y вверх. Координаты зон по осям проекта.',
      'Положительный уход расширяет нишу. Сечение на задней стене.',
      hasCuts?'Подрезать у стены. Глубину считать от задней стены.':'Глубину считать от задней стены.']);
    const floor=s.levels.map(p=>p.floorYMm),ceiling=s.levels.map(p=>p.ceilingYMm);
    const spread=values=>mmText(Math.max(...values)-Math.min(...values));
    const inclination=angle=>angle===45?-1:angle===135?1:Math.tan((angle-90)*Math.PI/180);
    const offset=angle=>r.depthMm*inclination(angle);
    check('survey','Ограничения   /   отметки пола и потолка с учётом допуска',
      ['Допуск ±','Пол, макс.','Перепад пола','Потолок, мин.','Перепад потолка','Глубина','Угол Л / П, °','Уход Л / П'],
      [[mmText(s.toleranceMm),mmText(Math.max(...floor)+s.toleranceMm+(s.floorBuildUpMm??0)),spread(floor),
        mmText(Math.min(Math.min(...ceiling)-s.toleranceMm,r.siteCeilingYMm??Infinity)),spread(ceiling),
        mmText(r.depthMm),pair(s.leftAngleDeg,s.rightAngleDeg),pair(offset(s.leftAngleDeg),offset(s.rightAngleDeg))]]);
    if (s.measurementStage) {
      const rise=s.floorBuildUpMm??0,path=s.openingPath;
      const high=Math.max(...floor)+rise+s.toleranceMm;
      const low=Math.min(Math.min(...ceiling)-s.toleranceMm,r.siteCeilingYMm??Infinity);
      check('datum','Чистовой просвет   /   от пола до потолка',
        ['Этап замера','Отметки пола','Подъём пола','Просвет'],[
          [s.measurementStage==='rough'?'Черновой':'Чистовой',s.floorDatum==='rough'?'Черновые':'Чистовые',
            mmText(rise),mmText(low-high)]]);
      const swing=[];
      if(path) for(const asm of recipe.assemblies) for(const p of asm.panels) {
        if(p.role!=='door' || p.hingeSide==='top') continue;
        const limit=Math.max(high,path.floorMaxYMm+rise+s.toleranceMm);
        swing.push([name(p.identity),...[limit,path.rugMm,path.sagMm,p.worldMinMm[1]-limit-path.rugMm-path.sagMm,8].map(mmText)]);
      }
      check('swing','Просвет на всём пути открывания   /   с допуском, ковром и провисанием',
        ['Фасад','Пол, макс.','Ковёр','Провисание','Просвет','Минимум'],swing);
    }
    check('walls','Ниша   /   контрольные сечения',['Высота Y','Левая стена X','Правая стена X','Ширина в свету'],
      s.sections.map(({yMm,leftMm,widthMm,interpolated})=>[interpolated?mmText(yMm)+' (интерполяция)':mmText(yMm),mmText(leftMm),mmText(widthMm+leftMm),mmText(widthMm)]));
    const kind={other:'Препятствие',service:'Доступ',socket:'Розетка',rail:'Планка',pipe:'Труба',
      sill:'Подоконник',riser:'Стояк',radiator:'Радиатор'};
    check('zones','Препятствия и сервисный доступ   /   границы с допуском и выступом вилки',
      ['Зона','Назначение','X от / до','Y от / до','Z от / до','Вилка'],s.zones.map(z=>{
        const a=z.minMm.map(v=>v-s.toleranceMm),b=z.maxMm.map(v=>v+s.toleranceMm);
        if(z.kind==='socket') {
          const i='XYZ'.indexOf(z.plugAxis.at(-1));
          if(z.plugAxis.startsWith('+')) b[i]+=z.plugProjectionMm;
          else a[i]-=z.plugProjectionMm;
        }
        return [z.id,kind[z.kind],pair(a[0],b[0]),pair(a[1],b[1]),pair(a[2],b[2]),
          !z.plugAxis?'—':[z.plugAxis,mmText(z.plugProjectionMm)].join(' ')];
      }));
    check('clearance','Просвет над модулем   /   для навешивания и снятия',
      ['Модуль','Ограничение','Просвет, мин.','Теневой шов','На съём'],r.clearances.map(c=>{
        const ref=c.limitId;
        const limit=ref==='ceiling'?'Потолок':isZone(ref)?'Зона '+ref.slice(5):wall(ref)??name(ref);
        return [names.get(c.id),limit,mmText(c.availableMm),mmOrDash(c.shadowGap),mmOrDash(c.liftOffClearanceMm)];
      }));
    // Reconstruct both widths at the installed panel faces. A width
    // reading alone cannot locate a leaning wall, so retain left X.
    const cuts=[];
    const um=v=>Math.round(v*1000);
    for(const asm of recipe.assemblies) for(const p of asm.panels) {
      if(asm.wing==='B' || p.role!=='filler') continue;
      const [x,y,z]=p.worldMinMm,[X,Y,Z]=p.worldMaxMm;
      if(y<s.sections[0].yMm || Y>s.sections.at(-1).yMm) continue;
      const left=p.panelId==='filler-left',D=recipe.projectBoundsMm.depth;
      const [front,back]=recipe.frontFacing==='+Z'?[Z,z]:[round3(D-z),round3(D-Z)];
      const slope=inclination(left?s.leftAngleDeg:s.rightAngleDeg);
      const stock=round3(X-x);
      const datum=m=>um(m.leftMm)+(left?0:um(m.widthMm));
      for(const h of [y,...s.sections.map(v=>v.yMm).filter(v=>v>y && v<Y),Y]) {
        const upper=s.sections.findIndex(v=>v.yMm>=h);
        const b=s.sections[upper],a=s.sections[Math.max(upper-1,0)];
        const edge=b.yMm===h?datum(b):
          datum(a)+(um(h)-um(a.yMm))*(datum(b)-datum(a))/(um(b.yMm)-um(a.yMm));
        const zero=(left?um(X)-edge:edge-um(x))/1000,face=zero+slope*front,rear=zero+slope*back;
        cuts.push([expected.get(p.identity).mark,left?'Левая':'Правая',mmText(h)+(b.yMm!==h||b.interpolated?' *':''),mmText(stock),
          pair(front,back),pair(face,rear),pair(stock-face,stock-rear)]);
      }
    }
    check('scribe','Карта подрезки доборов   /   лицо и тыл   ·   запас от '+mmText(s.scribeReserveMm)+' мм   ·   * интерполяция',
      ['Добор','Стена','Y','Ширина','Глубина лиц. / тыл','Оставить лиц. / тыл','Снять лиц. / тыл'],cuts);
    const causes={ROOM_SECTION_COVERAGE:'Недостаточно сечений',ROOM_FLOOR:'Пол',ROOM_CEILING:'Потолок',
      FINISHED_SURVEY_REQUIRED:'Нужен чистовой замер',OPENING_PATH_UNVERIFIED:'Промерьте пол по пути створки',
      OPENING_FLOOR_CLEARANCE:'Просвет над полом менее 8 мм',
      ROOM_WALL:'Стена',COUNTERTOP_WALL_CONFLICT:'Столешница у стены',CORNER_ANGLE:'Угол стыка',
      ROOM_ZONE:'Зона препятствия или доступа',SCRIBE_RETURN_UNMEASURED:'Домерьте стену крыла Б',
      SCRIBE_STOCK_SHORT:'Не хватает ширины добора',SCRIBE_NO_WIDTH:'Нет места для добора',
      MISSING_LIFT_OFF_CLEARANCE:'Уточните зазор съёма',SHADOW_GAP:'Теневой шов',LIFT_OFF_CLEARANCE:'Зазор съёма'};
    check('stop','Блокирующие расхождения   /   монтаж и подрезка запрещены',
      ['Объект','Причина','Зона'],r.issues.map(e=>[name(e.id),causes[e.code]??e.code,e.zoneId??'—']).concat(stops));
  }
  if(d) {
    const verdict=v=>v==='lift-ok'?'Можно поднять':v==='assemble-upright-required'?'Сборка стоя':'Разделить или перепланировать';
    const parts=d.parts.filter(p=>p.route.ok===false);
    pages('delivery','Пронос и подъём корпусов',[verdict(d.verdict),
      'Деталей проверено '+expected.size+'   ·   не проходят '+parts.length,
      'Без упаковки. Габарит при проносе дан поперёк, вверх, вдоль.',
      'Диагонали без запаса. Сверить маршрут и место для поворота.']);
    const {doors,turns,elevator}=d.survey;
    const gate=(label,g)=>[label,mmText(g.widthMm),mmText(g.heightMm),mmOrDash(g.depthMm),
      mmOrDash(g.entryWidthMm),mmOrDash(g.exitWidthMm)];
    const gates=doors.map((g,i)=>gate('Проём '+(i+1),g));
    for(const [i,t] of (turns??[]).entries()) gates.push(gate('Поворот '+(1+i),t));
    if(elevator) gates.push(gate('Дверь лифта',elevator.door),gate('Кабина лифта',elevator));
    gates.push(['Зона сборки, минимум','—',mmText(d.clearHeightMm),'—','—','—']);
    check('route','Маршрут   /   запас по каждой оси '+mmText(d.survey.clearanceMm)+' мм',
      ['Участок','Ширина','Высота','Глубина','Вход','Выход'],gates);
    const um=v=>Math.round(v*1000);
    check('lift','Подъём с пола   /   диагонали по глубине и ширине   ·   запас учтён в решении',
      ['Модуль','Ш×В×Г','Пронос','По глубине','По ширине','Решение на объекте'],d.modules.map(m=>{
        const [w,h,z]=m.sizeMm.map(um);
        const free=um(d.clearHeightMm)-um(d.clearanceMm);
        const diagonal=n=>{
          const square=h*h+n*n;
          return mmText(Math.ceil(Math.sqrt(square))/1000)+(free>=0 && square<=free*free?' да':' нет');
        };
        const route=m.route.orientation?dims(m.route.orientation):m.verdict==='split-or-replan-required'?'Нет':'По деталям';
        return [names.get(m.id),dims(m.sizeMm),route,diagonal(z),diagonal(w),verdict(m.verdict)];
      }));
    const blocked=[];
    for(const p of d.modules.concat(d.parts)) for(const b of p.route.blockers) {
      const [key,index]=b.split('-');
      const label=key==='turn'?'Поворот '+index:key==='door'?'Проём '+index:
        b==='elevator-door'?'Дверь лифта':b==='elevator'?'Кабина':'Ориентация';
      blocked.push([name(p.id),dims(p.sizeMm),label]);
    }
    check('blocked','Не проходят целиком   /   проверить разборку или сменить маршрут',
      ['Модуль или деталь','Габарит Ш×В×Г','Препятствие'],blocked);
  }
  if(recipe.ledDrivers?.length) {
    pages('led','Подсветка   /   профили, питание и кабельные вводы',[
      'Расчётные позиции. Оснащение не подтверждено.',
      'Координаты X / Y / Z в системе проекта, мм.','Проверить монтаж и обслуживание БП.']);
    const lights=recipe.ledChannels??[];
    const mark=(led,entry=false)=>{
      const id=led.opId+(entry?'-entry':'');
      const item=Array.from(expected.values()).find(p=>p.assemblyId===led.assemblyId &&
        p.grooves.some(g=>g.opId===id&&g.role===(entry?'cable-entry':'led')));
      if(!item) return '—';
      const i=item.grooves.findIndex(g=>g.opId===id);
      const code=entry?'В'+(i+1):'П'+item.grooves.slice(0,i+1).filter(g=>!g.through).length;
      return item.mark+' · '+code;
    };
    const coord=p=>p.map(mmText).join(' / ');
    check('led','Профили и ленты   /   длины без припусков',
      ['Деталь · паз','Канал','Профиль','Лента','Длина','Вт/м','БП'],lights.map(c=>[mark(c),c.opId,
        c.profileRef,c.stripRef.article,mmText(c.endMm-c.startMm),mmText(c.stripRef.wattsPerM),c.driverId]));
    check('power','Блоки питания   /   расчётная и паспортная мощность',
      ['Модуль','БП','Артикул','Положение','Габарит','В','Вт / ном., Вт'],
      recipe.ledDrivers.map(p=>[name(p.assemblyId),p.id,p.article,coord(p.positionMm),dims(p.sizeMm),
        mmText(p.electricalProfileRef.voltageV),pair(p.loadW,p.electricalProfileRef.ratedW)]));
    check('service','Доступ и вентиляция   /   зазоры и подключение',
      ['Модуль','БП','Обслуживание','Вентиляция','Розетка','Вилка'],
      recipe.ledDrivers.map(p=>[name(p.assemblyId),p.id,dims(p.serviceClearanceMm),dims(p.ventilationRef.clearanceMm),
        coord(p.electricalProfileRef.socketMm),dims(p.electricalProfileRef.plugSizeMm)]));
    check('cable','Кабель   /   выход по исходной оси паза до поворота карты',
      ['Канал','Выход','Ввод','Деталь · ввод','Ø','Разъём','R мин.','Длина'],lights.map(c=>{
        const w=c.cable;
        return [c.opId,w.exit==='end'?'Конец':'Начало',w.entryRef.article??'Снаружи',mark(c,true),
          mmText(w.cableDiameterMm),dims(w.connectorSizeMm),mmText(w.minBendRadiusMm),mmText(w.lengthMm)];
      }));
    check('wire','Трасса от профиля к БП   /   вершины до скругления поворотов',
      ['Модуль','Канал','Узел','X','Y','Z','БП'],lights.flatMap(c=>c.cable.routeMm.map(([x,y,z],i)=>
        [names.get(c.assemblyId),c.opId,String(1+i),mmText(x),mmText(y),mmText(z),c.driverId])));
  }
  if(rows.length) issue('INSTALLATION_EXTRA');
}

// Check section ink against actual panel faces and the independently supplied
// 3D part boxes. In particular, lowered garments translate and stay upright.
function verifyRailSheets(recipe,pack,expected,issue) {
  const pages=pack.sheets.filter(s=>s.kind==='equipment');
  for(const r of recipe.wardrobeRails??[]) {
    const s=pages.shift(), c=s?.sourceCoverage;
    if(c?.kind!=='equipment'||c.identity!==r.identity) {issue('RAIL_PAGE');continue;}
    const {primitives:ink,tables,scaleRatio:sc}=s, {x0,y0}=c;
    const asm=recipe.assemblies.find(a=>a.id===r.assemblyId);
    const byId=id=>asm.panels.find(q=>q.panelId===id);
    const name=expected.get(asm.panels[0].identity).assemblyName;
    const f=asm.frontFacing??recipe.frontFacing, k=f[1]==='X'?0:2, sign=f[0]==='+'?1:-1;
    const lo=byId(r.lowerPanelId),hi=byId(r.upperPanelId),back=byId('back');
    const rear=sign>0?back.worldMaxMm[k]:-back.worldMinMm[k];
    const depth=Math.min(...asm.panels.filter(q=>r.doorIds.includes(q.identity))
      .map(q=>(sign>0?q.worldMinMm[k]:-q.worldMaxMm[k])-rear));
    const lower=lo.worldMaxMm[1],upper=hi.worldMinMm[1];
    const p=r.productRef, h=r.hangingEnvelope, m=r.motionProfileRef;
    const title=(m?'Пантограф':'Штанга')+'   /   '+name+'   ·   '+r.id;
    const notes=['Вид сбоку   /   фасад справа   ·   '+f,'Оснащение не подтверждено',
      'Рамка — просвет. Одежда висит вертикально.'];
    if(m) notes.push('Штриховая дуга — ход оси при открытых дверях.');
    if(s.title!==title||!same(notes,s.labels.filter(l=>l.kind==='rail-note').map(l=>l.text)))
      issue('RAIL_CAPTION');
    const axis=r.axisStartMm.map((a,i)=>(a+r.axisEndMm[i])/2);
    const length=Math.abs(r.axisStartMm[2-k]-r.axisEndMm[2-k]), top=axis[1]+p.profileHeightMm*.5;
    const drop=m?m.armLengthMm:0, pivot=axis.slice(),end=axis.slice();
    pivot[1]-=drop;
    if(m) {
      const theta=m.sweepDeg*Math.PI/180;
      end[k]+=sign*drop*Math.sin(theta);
      end[1]=pivot[1]+drop*Math.cos(theta);
    }
    const tuple=(...d)=>d.map(mmText).join(' / ');
    const rows=[
      ['Одежда',r.use==='short-clothing'?'Короткая':'Длинная'],
      ['Изделие / опоры Л и П',[p.article,r.supportRefs[0].article,r.supportRefs[1].article].join(' / ')],
      ['Низ / верх проёма',expected.get(lo.identity).mark+' / '+expected.get(hi.identity).mark],
      ['Ширина / полезная глубина',tuple(length+r.supportRefs[0].widthMm+r.supportRefs[1].widthMm,depth)],
      ['Длина реза',mmText(length)],['Профиль В × Г',mmText(p.profileHeightMm)+'×'+mmText(p.profileDepthMm)],
      ['Ось X / Y / Z',tuple(...axis)],['Верх Y / от пола',tuple(top,top-r.floorYMm)],
      ['От верха до низа / до полки',tuple(top-lower,upper-top)],
      ['Отступ оси от переднего торца',mmText(r.frontInsetMm)],
      ['Одежда Ш × В × Г',[h.widthMm,h.heightMm,h.depthMm].map(mmText).join('×')],
      ['Нагрузка / мин. / макс., кг',tuple(r.designLoadKg,p.minLoadKg,p.maxLoadKg)]];
    if(m) rows.push(['Шарнир X / Y / Z',tuple(...pivot)],['Рычаг / поворот, °',tuple(drop,m.sweepDeg)],
      ['Опущенная ось X / Y / Z',tuple(...end)],['Рукоятка, длина',mmText(m.handleLengthMm)]);
    if(tables.length!==1||tables[0].id!=='rail'||!same(rows,tables[0].rows)||
       !same(tables[0].headers,['Параметр','Размер в мм / обозначение'])||
       tables[0].title!=='Координаты проекта   /   высота Y от общего нуля') issue('RAIL_DIMENSIONS');

    const rects=ink.rects.filter(q=>!['FRAME','TITLEBLOCK'].includes(q.layer));
    const lines=ink.lines.filter(q=>!['FRAME','TITLEBLOCK'].includes(q.layer));
    const near=(a,b)=>Math.abs(a-b)<=.000501;
    const X=q=>x0+sign*q[k]*sc, Y=q=>y0-q[1]*sc;
    const bounds=(x,y)=>x>=22&&x<(s.paper==='A4'?135:184)&&y>=27&&y<s.titleBlockMm.y;
    function box(key,x,y,w,height,layer,fill) {
      const v=rects.shift();
      if(v?.rail!==key||v.fill!==fill||v.layer!==layer||!near(v.x,x)||!near(v.y,y)||
         !near(v.w,w)||!near(v.h,height)||!bounds(x,y)||!bounds(x+w,y+height)) issue('RAIL_PROJECTION',{key});
    }
    box('opening',x0+rear*sc,y0-upper*sc,depth*sc,(upper-lower)*sc,'HIDDEN','blank');
    for(const [i,q] of (m?[axis,end]:[axis]).entries()) {
      const parts=i?r.motion.loweredParts:r.parts;
      for(const part of ['clothing','rail']) {
        const {minMm:a,maxMm:b}=parts.find(v=>v.kind===part);
        const fabric=part==='clothing';
        box(part+'-'+i,Math.min(X(a),X(b)),Y(b),(b[k]-a[k])*sc,(b[1]-a[1])*sc,
          fabric?(i?'KINEMATICS':'REGISTER'):'CONTOUR',fabric?(i?'none':'facade'):'side');
      }
      if(!m) continue;
      const arm=lines.shift(), handle=lines.shift();
      if(arm?.rail!=='arm-'+i||arm.layer!=='ACCENT'||!near(arm.x1,X(pivot))||!near(arm.y1,Y(pivot))||
          !near(arm.x2,X(q))||!near(arm.y2,Y(q))||
          handle?.rail!=='handle-'+i||handle.layer!=='MACHINING'||handle.x1!==handle.x2||
          !near(handle.x1,X(q))||!near(handle.y1,Y(q))||!near(handle.y2,Y(q)+m.handleLengthMm*sc))
        issue('RAIL_LINKAGE');
    }
    const arcs=ink.arcs, dot=ink.circles[0];
    if(m && (!dot||dot.r!==1||!near(dot.cx,X(pivot))||!near(dot.cy,Y(pivot))||dot.layer!=='ACCENT'||
        arcs.length!==(m.sweepDeg>90?2:1) ||
        arcs.some((a,i)=>!near(a.cx,X(pivot))||!near(a.cy,Y(pivot))||a.layer!=='KINEMATICS'||
          !near(a.r,drop*sc)||a.startDeg!==(i?0:270)||!near(a.endDeg,i?m.sweepDeg-90:Math.min(270+m.sweepDeg,360)))))
      issue('PANTOGRAPH_TRAJECTORY');
    if(rects.length||lines.length||ink.circles.length!==(m?1:0)||!m&&arcs.length) issue('RAIL_EXTRA');
  }
  if(pages.length) issue('RAIL_PAGE');
}

function verifyContents(pack,recipe,bores,bandMm,profiles,issue,hardware,options) {
  const {sheets}=pack, cover=sheets[0];
  if(cover?.kind!=='title') return issue('COVER_MISSING');
  const {width,height,depth}=recipe.projectBoundsMm;
  const panels=recipe.assemblies.flatMap(a=>a.panels);
  const fittings=hardware.reduce((sum,h)=>sum+h.qty,0);
  const painted=(recipe.paintedEdges??[]).flatMap(({identity,edges})=>{
    const panel=panels.find(p=>p.identity===identity);
    return edges.map(e=>panel?.faceSizeMm[e==='T'||e==='B'?0:1]);
  });
  const paintOnly=painted.length && !panels.some(p=>p.bands?.length);
  function form(n,...words) {
    const last=n%10;
    return words[Math.floor(n/10)%10===1?2:last===1?0:[2,3,4].includes(last)?1:2];
  }
  const captions=[form(recipe.assemblies.length,'шкаф','шкафа','шкафов'),
    form(panels.length,'деталь','детали','деталей'),
    form(profiles.size,'Вариант','Варианта','Вариантов')+' обработки',
    hardware.some(h=>h.scope)?'Изделия по ведомости':form(fittings,'место','места','мест')+' установки',
    recipe.craft?.layout?'Отверстий по картам':'Расчётных отверстий',
    paintOnly?'Эмаль '+mmText(painted.reduce((a,b)=>a+b,0)/1000)+' м · ПВХ нет':'Кромка, м'];
  if(!same(cover.labels.filter(l=>l.kind==='metric-caption').map(l=>l.text),captions)) issue('COVER_CAPTIONS');
  const rev=String(options.titleBlock?.revision??pack.titleBlock.revision??'').trim();
  if(rev && (pack.titleBlock.revision!==rev || sheets.some(s=>
    !s.labels.some(l=>l.kind==='stamp' && l.text==='Ред. '+rev)))) issue('STAMP_REVISION');
  const metrics=[[width,height,depth].map(mmText).join('   ×   ')+'  мм',
    String(recipe.assemblies.length),String(recipe.assemblies.reduce((n,a)=>n+a.panels.length,0)),
    String(profiles.size),String(fittings),String(bores),paintOnly?painted.length+' '+form(painted.length,'торец','торца','торцов'):
      (Math.round(bandMm)/1000).toFixed(2)];
  if (!same(cover.labels.filter(l=>l.kind==='metric').map(l=>l.text),metrics)) issue('COVER_METRICS');
  const index=cover.tables.filter(t=>t.id==='album-index');
  const groups=pack.layout==='compact-rd'?{spec:'Спецификация','rd-assembly':'Сборка и ниша','rd-body':'Открытый корпус'}:
    {spec:'Спецификация',views:'Аксонометрия',overview:'Фасады и план',
    sections:'Разрезы',installation:'Монтаж и пронос',module:'Сборочные чертежи',panel:'Детали и присадка',cutting:'Карты раскроя'};
  const entries=[];
  let i=1;
  if(sheets.some(s=>s.kind==='equipment')) groups.module='Сборка и оснащение';
  const normalize=kind=>({'cut-list':'cutting',drilling:'panel',profiles:'panel',machining:'panel',equipment:'module',return:'overview',windows:'overview'})[kind]??kind;
  for(const [kind,label] of Object.entries(groups)){
    const start=i;
    while(i<sheets.length && normalize(sheets[i].kind)===kind) i++;
    if(i>start) entries.push([label,i===start+1?String(i):(start+1)+'–'+i]);
  }
  if(i!==sheets.length || index.length!==1 || !same(index[0].rows,entries)) issue('ALBUM_INDEX');
  const ruler=cover.primitives.lines.filter(l=>l.layer==='ACCENT' && l.y1>cover.titleBlockMm.y);
  if(ruler.length!==1 || ruler[0].x2-ruler[0].x1!==100 || ruler[0].y1!==ruler[0].y2) issue('PRINT_CONTROL');
}

function verifyCompactClearance(recipe,s,expected,issue) {
  const depths=recipe.roomEnvelope?.survey.revealDepthMm, depth=recipe.projectBoundsMm.depth;
  const labels=[],extra=[],bars=s.primitives.rects.filter(r=>r.view==='reveal');
  const guides=s.primitives.lines.filter(l=>l.view==='reveal');
  const printed=v=>Number.isFinite(v)?mmText(v):'—';
  if(depths) {
    const values=[depths.left,depths.right,depths.top,depths.bottom];
    extra.push('Откосы от тыла    Л / П / В / Н    ·    мм',values.map(printed).join(' / '));
    const longest=Math.max(depth,...values.map(v=>v??0));
    const scale=[1,2,2.5,4,5,10,15,20,25,40,50,75,100,200].find(n=>longest<=48*n);
    if(scale) {
      labels.push(['Z    М 1:'+scale,169,178]);
      for(const [index,side] of ['left','right','top','bottom'].entries()) {
        if(values[index]===undefined) continue;
        const centre=160+6*index;
        labels.push(['ЛПВН'[index],centre,185]);
        const r=bars.shift();
        if(!r || r.side!==side || r.layer!=='BORE_FACE' || r.w!==3.2 || r.x!==centre-1.6 || r.y!==192 ||
          !(Math.abs(r.h*scale-values[index])<0.0005)) issue('RD_REVEAL');
      }
      for(const y of [192,192+depth/scale]) {
        const l=guides.shift();
        if(!l || l.layer!=='HIDDEN' || l.x1!==156 || l.x2!==182 || l.y1!==l.y2 || !(Math.abs(l.y1-y)<0.0005))
          issue('RD_REVEAL');
      }
    }
  }
  const tags=s.labels.filter(l=>l.kind==='reveal');
  if(bars.length || guides.length || labels.length!==tags.length || labels.some(([text,x,y],i)=>
    tags[i].text!==text || tags[i].align!=='center' || Math.abs(tags[i].x+tags[i].w/2-x)>0.01 || tags[i].y!==y))
    issue('RD_REVEAL');
  const hinges=recipe.hingeClearances??[];
  if(hinges.length) {
    const many=hinges.length>2;
    const shown=many?hinges.toSorted((a,b)=>(a.clearanceMm??Infinity)-(b.clearanceMm??Infinity)).slice(0,1):hinges;
    extra.push('F факт / минимум / запас    ·    расчёт, проверить');
    for(const door of shown) {
      const {gapMm:g,minGapMm:m,clearanceMm:c}=door;
      if(panelSemantics(expected.get(door.doorId).panel).role!=='door' ||
        (Number.isFinite(g) && Number.isFinite(m)?!(Math.abs(g-m-c)<=0.001 && Number.isFinite(c)):c!=null))
        issue('RD_CLEARANCE');
      const {artPos,panel}=expected.get(door.doorId);
      const group=[...expected.values()].filter(r=>r.artPos===artPos && panelSemantics(r.panel).role==='door');
      let tag='';
      if(group.length>1) {
        const side=panelSemantics(panel).hingeSide;
        const sameHand=group.filter(r=>panelSemantics(r.panel).hingeSide===side);
        const ordinal=sameHand.length>1?String(1+sameHand.findIndex(r=>r.panel.identity===door.doorId)):'';
        tag=' ('+(side==='left'?'Л':side==='right'?'П':'В')+ordinal+')';
      }
      extra.push((many?'Худший запас    ':'')+'Поз. '+artPos+tag+
        '    '+printed(g)+' / '+printed(m)+' / '+printed(c)+(c<0?'    Дефицит':''));
    }
    if(many) extra.push('Всего створок    '+hinges.length+'    Без оценки    '+
      hinges.reduce((n,h)=>n+Number(h.clearanceMm==null),0));
  }
  const ink=s.labels.filter(l=>l.kind==='clearance');
  if(!same(ink.map(l=>l.text),extra) || ink.some(l=>l.fontMm<3 || l.x!==302 || l.y+l.h>249 ||
    l.layer!==(l.text.endsWith('Дефицит')?'CALLOUT':'ACCENT'))) issue('RD_CLEARANCE');
}

function verifyCompactRows(recipe,b,front,expected,body,min,span,check,issue) {
  const {x,bot}=b.sourceCoverage,sc=b.scaleRatio;
  const records=new Map(body.map(row=>[row.panel.identity,row]));
  const levels=b.primitives.lines.filter(l=>l.view==='shelf-level');
  const crosses=b.primitives.lines.filter(l=>l.view==='conflict');
  const faces=front.primitives.lines.filter(l=>l.view==='conflict');
  const near=(a,b)=>Math.abs(a-b)<0.00051;
  const shelves=new Map((recipe.workshopHardware?.shelves??[]).map(r=>[r.identity,r]));
  const pins=Map.groupBy((recipe.craft?.layout?.sites??[]).filter(f=>
    ['shelfSupport','reserve'].includes(f.kind)),f=>f.panelIds[1]);
  const rows=(recipe.craft?.layout?.rows??[]).map(row=>{
    const {below,above,pitchMm,yMm}=row;
    const shelf=records.get(row.identity);
    const heights=Array.from({length:below+above+1},(_,i)=>Math.round((yMm+(i-below)*pitchMm)*1e6)/1e6);
    if(!same(heights,row.levelsMm) || panelSemantics(shelf.panel).role!=='shelf' || row.carrierIds.length!==2)
      issue('RD_RESERVE');
    const fromBase=n=>mmText(n-min[1]);
    const size=Math.min(9,sc*(shelf.panel.worldMaxMm[0]-shelf.panel.worldMinMm[0])/5);
    // Derive both axes from the actual shelf ends and inset contract.
    // A union of two depths cannot prove one pair per level and carrier.
    const spec=shelves.get(row.identity);
    const plus=recipe.frontFacing==='+Z';
    const rear=shelf.panel.worldMinMm[2]-min[2],front=shelf.panel.worldMaxMm[2]-min[2];
    const zs=[(plus?rear:span[2]-front)+spec?.rearInsetMm,
      (plus?front:span[2]-rear)-spec?.frontInsetMm];
    const drills=(pins.get(row.identity)??[]).flatMap(f=>f.bores.filter(d=>d.panelId!==row.identity));
    if(drills.length!==4*heights.length || !zs.every(Number.isFinite)) issue('RD_PIN_DEPTH');
    const supports=row.carrierIds.map((id,i)=>{
      const {panel,artPos}=records.get(id);
      const start=x+sc*((i===0?panel.worldMaxMm[0]:panel.worldMinMm[0])-min[0]);
      for(const [index,h] of heights.entries()) {
        const bores=drills.filter(d=>d.panelId===id && near(d.at[1],h));
        if(bores.length!==2 || zs.some(z=>!bores.some(d=>near(d.at[2],min[2]+(plus?z:span[2]-z)))))
          issue('RD_PIN_DEPTH');
        const l=levels.shift();
        if(!l || l.carrier!==id || l.identity!==row.identity || l.layer!=='BORE_FACE' ||
          l.style!==(index===below?'tick':'dashed') || !near(l.x1,start) || !near(l.x2,start+(i?-size:size)) ||
          l.y1!==l.y2 || !near(l.y1,bot-sc*(h-min[1]))) issue('RD_RESERVE');
      }
      return artPos;
    });
    const sign=above===0?'−':below===0?'+':'±';
    return [shelf.artPos,supports.join(' / '),fromBase(yMm),sign+mmText(pitchMm),heights.map(fromBase).join(' / '),
      zs.map(mmText).join(' / ')];
  });
  check('reserve',['Полка','Опоры Л / П','Ось Y','Шаг','Все отметки Y','Оси Z'],rows,'rd-body',
    'Оси присадки   /   Y от низа, Z от тыла корпуса, мм');
  const legend=b.labels.filter(l=>l.kind==='reserve');
  if(levels.length || legend.length!==Number(!!rows.length) || rows.length && (legend[0].layer!=='BORE_FACE' ||
    legend[0].text!=='Пунктиром показаны запасные ряды. Дополнительных полок в ведомости нет.')) issue('RD_RESERVE');
  const conflicts=[];
  for(const q of recipe.verdict?.issues??[]) {
    const bore=['BORE_WALL_BELOW_MIN','BORE_BREAKTHROUGH'].includes(q.code);
    if(bore && (!expected.has(q.id) || !Array.isArray(q.atMm) || q.atMm.length!==3 ||
      !q.atMm.every(Number.isFinite) || !Number.isFinite(q.remainingMm) ||
      (q.code==='BORE_WALL_BELOW_MIN' && !Number.isFinite(q.minWallMm)))) {
      issue('RD_CONFLICT');
      continue;
    }
    if(!q.atMm || !expected.has(q.id)) continue;
    const xyz=q.atMm.map((v,i)=>v-min[i]);
    if(recipe.frontFacing==='-Z') xyz[2]=span[2]-xyz[2];
    const bodyPart=records.has(q.id);
    const u=bodyPart?x+xyz[0]*sc:front.sourceCoverage.x+q.atMm[0]*front.scaleRatio;
    const v=bodyPart?bot-xyz[1]*sc:front.sourceCoverage.bottom-q.atMm[1]*front.scaleRatio;
    for(const dy of [2,-2]) {
      const l=(bodyPart?crosses:faces).shift();
      if(!l || l.identity!==q.id || l.layer!=='CALLOUT' || l.style!=='tick' || !near(l.x1,u-2) ||
        !near(l.x2,u+2) || !near(l.y1,v+dy) || !near(l.y2,v-dy)) issue('RD_CONFLICT');
    }
    const reason=({
      MACHINING_INTERSECTION:'Пересечение',MACHINING_WEB_BELOW_MIN:'Тонкая перемычка',
      MACHINING_BREAKTHROUGH:'Сквозное сверление',SHELF_ROW_OCCUPIED:'Уровень занят',
      HINGE_PLATE_CLEARANCE:'Помеха планке',HINGE_SHELF_CLEARANCE:'Петля и полка',
      HINGE_RESERVE_CLEARANCE:'Петля и запасной ряд',VISIBLE_CONFIRMAT:'Видимый конфирмат',
      SHELF_ROW_EDGE:'Ряд у края',EJECTOR_FLANGE_OVERHANG:'Выступ фланца',
      WORKSHOP_BORE_OUTSIDE:'Выход сверления',BORE_WALL_BELOW_MIN:'Тонкая стенка',
      BORE_BREAKTHROUGH:'Пробой стенки'
    })[q.code]??q.code;
    const wall=n=>Number.isFinite(n)?mmText(n):'—';
    const site=bore && recipe.craft?.layout?.sites.find(site=>site.id===q.site);
    const value=bore?wall(q.remainingMm)+' / '+wall(q.minWallMm):wall(q.webMm)+' / '+wall(q.minWebMm);
    conflicts.push([expected.get(q.id).artPos,site?.article?reason+' · '+site.article:reason,
      xyz.map(mmText).join(' / '),value]);
  }
  check('conflicts',['Поз.','Причина','X / Y / Z','Стенка / мин.'],conflicts,'rd-body','Конфликты   /   Z от тыла корпуса, мм');
  const stop=b.labels.filter(l=>l.kind==='conflict');
  if(crosses.length || faces.length || stop.length!==Number(!!conflicts.length) || conflicts.length &&
    (stop[0].layer!=='CALLOUT' || stop[0].text!=='Крестом отмечены конфликты. Сверление запрещено.')) issue('RD_CONFLICT');
}

// Three outside dimensions on the assembly and two on the open body.
// Check every segment against the view it measures, including both witnesses.
// Recover projection datums from the installed panels and the actual bore,
// independently of the section builder, paper callouts and hardware symbols.
function verifyTipSection(recipe,s,overview,expected,issue) {
  const compact=s.kind==='rd-body', [a]=recipe.assemblies;
  const sites=[];
  if(recipe.assemblies.length===1 && !a.quarterTurn && a.blockOriginMm[0]===0) {
    const sign=recipe.frontFacing==='+Z'?1:-1;
    for(const f of recipe.fittings??[]) {
      if(f.kind!=='ejector' || f.mechanism!=='magnetic' || !f.requiredMemberPatterns?.includes('956A1002') ||
          !f.requiredMemberPatterns.includes('955.1008')) continue;
      const p=expected.get(f.panelIds?.[0])?.panel,leaf=expected.get(f.panelIds?.[1]);
      if(p?.panelId!=='bottom' || p.worldMinMm[1]!==0 || leaf?.panel.role!=='door') continue;
      const port=f.bores?.find(h=>h.panelId===p.identity && h.axis[2]===-sign);
      const face=sign>0?p.worldMaxMm[2]:p.worldMinMm[2];
      if(port?.d!==10 || port.t!==76 || port.at[2]!==face) continue;
      const {worldMinMm:lo,worldMaxMm:hi}=leaf.panel;
      sites.push({id:leaf.panel.identity,position:leaf.artPos,X:port.at[0],Y:port.at[1],lower:lo[1],
        panel:p.worldMaxMm[1],thickness:round3(hi[2]-lo[2]),gap:round3(sign>0?lo[2]-face:face-hi[2])});
    }
  }
  if(overview) {
    const targets=overview.paper==='A3' && !recipe.corner && sites.length<=2 &&
      !overview.tables.some(t=>t.id==='plan-windows')?sites:[];
    const dots=overview.primitives.circles.filter(c=>c.view==='press');
    const lines=overview.primitives.lines.filter(l=>l.view==='press');
    const tables=overview.tables.filter(t=>t.id==='press-axes');
    if(dots.length!==targets.length || lines.length!==2*targets.length || tables.length!==Number(!!targets.length) ||
        targets.some(({X,Y,position,id},i)=>{
          const x=round3(overview.sourceCoverage.originX+X*overview.scaleRatio);
          const y=round3(overview.sourceCoverage.frontBottomY-Y*overview.scaleRatio);
          return !same(tables[0].rows[i],[position,mmText(X),mmText(Y),'Ø10 × 76']) ||
            !dots.some(c=>c.identity===id && c.cx===x && c.cy===y && c.r===.35 && c.fill && c.layer==='MACHINING') ||
            [-1.35,1.35].some(dx=>!lines.some(l=>l.identity===id && l.layer==='MACHINING' &&
              l.x1===x && l.y1===y && l.x2===x+dx && l.y2===y-3.5));
        })) issue('PRESS_AXIS');
  }
  const parts=s.primitives.rects.filter(r=>r.view==='tip-section');
  const ink=s.primitives.lines.filter(l=>l.view==='tip-section');
  const notes=s.labels.filter(l=>l.kind==='tip-section').map(l=>l.text);
  const fits=compact || s.paper==='A3' && s.sourceCoverage.layouts?.length===1 &&
    s.dimensions.filter(d=>d.chainId==='sec-А-d').at(-1)?.endMm*s.scaleRatio<=60;
  const site=sites.find(({gap,panel,Y,lower,thickness})=>gap>=1 && gap<=6 && panel<=20 && panel>=Y+5 &&
    Y>=5 && Y<=10 && Math.abs(lower)<=4 && thickness<=26);
  if(!site || !fits) {
    if(parts.length || ink.length || notes.length) issue('TIP_SECTION');
    return [];
  }
  const {X,Y,gap,lower,thickness,panel}=site;
  const expectedNotes=['TIP-ON    /    Ø10 × 76    ·    М 1:1    ·    X = '+mmText(X),'76',
    'Ось Y = '+mmText(Y)+'    ·    снизу '+mmText(Y-5)+' мм','Зазор '+mmText(gap)+' мм    ·    955.1008',
    'Дно – фасад   '+mmText(lower)+' мм','Фасад – пластина   '+mmText(Y-lower-6.5)+' мм'];
  if(!compact) expectedNotes.push('Нижние кромки    /    М 5:1');
  if(expectedNotes.some(v=>!notes.includes(v)) || !notes.some(v=>v.includes('радиус кромки'))) issue('TIP_LABEL');
  const scales=compact?[1]:[1,5], mouth=compact?109:358, floor=compact?239:79;
  const near=(x,y)=>Math.abs(x-y)<.00051;
  if(parts.length!==scales.length*2) issue('TIP_SECTION');
  for(const k of scales) {
    const z=k===1?mouth:314, base=k===1?floor:200, y=base-Y*k, x=z+gap*k;
    const door=parts.find(r=>r.name==='door-'+k),plate=parts.find(r=>r.name==='strike-'+k);
    if(!door || !plate || door.fill!=='facade' || door.layer!=='REGISTER' || door.innerStrokeMm!==.2 ||
        !near(door.x,x) || !near(door.w,k===1?thickness:31) || !near(door.y+door.h,base-k*lower) ||
        plate.fill!=='groove' || plate.layer!=='MACHINING' || plate.innerStrokeMm!==.25 ||
        !near(plate.x+plate.w,x) || plate.w!==k || plate.h!==13*k || !near(plate.y+plate.h/2,y))
      issue('TIP_SECTION');
    const take=(x1,y1,x2,y2,style,layer='REGISTER')=>{
      const i=ink.findIndex(l=>l.layer===layer && l.style===style && near(l.x1,x1) &&
        near(l.y1,y1) && near(l.x2,x2) && near(l.y2,y2));
      if(i<0) issue('TIP_INK'); else ink.splice(i,1);
    };
    const rear=z-(k===1?82:38), stop=k===1?z-76:rear;
    take(rear-1,y,x+4,y,'dashdot','MACHINING');
    for(const dir of [-1,1]) {
      const outer=dir===1?base:base-panel*k, inside=y+dir*5*k;
      const line=(u,v,U,V)=>dir===1?take(u,v,U,V,'tick'):take(U,V,u,v,'tick');
      line(rear,outer,z,outer);
      line(z,outer,z,inside);
      line(z,inside,stop,inside);
    }
    if(k===1) {
      take(stop,y+5,stop,y-5,'tick');
      take(stop,base+5,z,base+5,undefined,'DIMENSION');
      for(const e of [stop,z]) {
        take(e,base+1,e,base+6.5,'thin','DIMENSION');
        take(e-.9,base+5.9,e+.9,base+4.1,'tick','DIMENSION');
      }
    } else {
      take(x+21,base-5*lower,x+21,210,'thin');
      take(x+21,210,x+34,210,'thin');
      take(x-2.5,y+32.5,x-2.5,220,'thin','MACHINING');
      take(x-2.5,220,x+34,220,'thin','MACHINING');
      take(z,base,x+34,base,'dashed');
    }
  }
  if(ink.length) issue('TIP_INK');
  return [[false,mouth-76,mouth,floor,floor+5]];
}

function verifyCompactDimensions(sheet,chains,issue) {
  const ink=sheet.primitives.lines.filter(l=>l.layer==='DIMENSION');
  const round=n=>Math.round(n*100)/100;
  const take=(x1,y1,x2,y2,style)=>{
    const i=ink.findIndex(l=>l.style===style && [l.x1,l.y1,l.x2,l.y2]
      .every((v,k)=>Math.abs(v-round([x1,y1,x2,y2][k]))<0.00001));
    if(i===-1) issue('RD_DIMENSION_INK');
    else ink.splice(i,1);
  };
  for(const [vertical,start,end,datum,offset] of chains) {
    const a=round(start),b=round(end),v=round(offset);
    if(vertical) take(v,a,v,b);
    else take(a,v,b,v);
    for(const n of [a,b]) {
      if(vertical) take(datum-1,n,v-1.5,n,'thin');
      else take(n,datum+1,n,v+1.5,'thin');
      const [x,y]=vertical?[v,n]:[n,v];
      take(x-.9,y+.9,x+.9,y-.9,'tick');
    }
  }
  if(ink.length) issue('RD_DIMENSION_INK');
}

// Each diagonal is clipped by two opposing sides of one material cell.
// Remove it exactly once so extra ink, even inside a void, is detectable.
function verifyCompactHatch(r,lines,issue,reverse) {
  const width=r.w,height=r.h;
  const steps=Math.max(1,Math.ceil((width+height)/3.2));
  const seen=new Set();
  for(let i=lines.length-1;i>=0;i--) {
    const l=lines[i],u=reverse?r.x+width-l.x1:l.x1-r.x,v=l.y1-r.y,
      x=reverse?r.x+width-l.x2:l.x2-r.x,y=l.y2-r.y;
    const step=Math.floor((u+v)*steps/(width+height));
    if(step<0 || step>=steps || seen.has(step)) continue;
    const diagonal=(step+.5)*(width+height)/steps;
    if(!(Math.abs(u+v-diagonal)<.00101 && Math.abs(x+y-diagonal)<.00101 &&
      Math.abs(Math.min(u,height-v))<.00051 && Math.abs(Math.min(width-x,y))<.00051)) continue;
    lines.splice(i,1);
    seen.add(step);
  }
  if(seen.size!==steps) issue('RD_HATCH',{identity:r.identity,view:r.view});
}

// Subtract neighbouring stock from both X boundaries of every strip.
// Shared seams must not appear as joints in the projected opening.
function verifyHorizontalOutline(cells,x,y,sc,issue) {
  const X=u=>round3(x+u*sc),Y=v=>round3(y+v*sc);
  for(const {left,right,lo,hi,segments} of cells) {
    const edges=[lo,hi].map(d=>[X(left),Y(d),X(right),Y(d)]);
    for(const side of [left,right]) {
      let spans=[[lo,hi]];
      for(const row of cells) if((side===left?row.right:row.left)===side) {
        spans=spans.flatMap(([a,b])=>[[a,Math.min(b,row.lo)],[Math.max(a,row.hi),b]])
          .filter(([a,b])=>a<b);
      }
      for(const [a,b] of spans) edges.push([X(side),Y(a),X(side),Y(b)]);
    }
    if(!Array.isArray(segments) || !same(edges.sort(),segments.slice().sort())) issue('RD_SECTION_OUTLINE');
  }
}

// A row means all combinations of the listed X/Y/Z entries. Expand
// those sets independently and consume the exact multiset of body drills.
function verifyBodyAxes(recipe,body,hardware,s,min,span,issue) {
  const target=new Map(),dots=new Map(),active=new Set();
  const {x,bot}=s.sourceCoverage;
  const ids=new Set(body.map(r=>r.panel.identity));
  const remaining=()=>[...target.values()].reduce((n,k)=>n+k,0);
  for(const f of recipe.fittings??[]) {
    const i=hardware.findIndex(h=>h.fittingIds.includes(f.fittingId||f.id));
    if(i<0) continue;
    for(const bore of f.bores??[]) if(ids.has(bore.panelId)) {
      const [a,b,z]=bore.at.map((v,index)=>round3(v-min[index]));
      const coords=[a,b,recipe.frontFacing==='+Z'?z:span[2]-z].map(mmText);
      const pos='Ф'+(i+1);
      active.add(pos);
      const key=JSON.stringify([pos,[bore.d,bore.t].map(mmText).join('×'),...coords]);
      target.set(key,1+(target.get(key)??0));
      dots.set([a,b].join(),[x+a*s.scaleRatio,bot-b*s.scaleRatio]);
    }
  }
  const marks=s.primitives.circles.filter(c=>c.view==='working-axis');
  if(marks.length!==dots.size || [...dots.values()].some(([u,v])=>!marks.some(c=>
    c.layer==='BORE_FACE' && c.fill===true && c.r===.55 && Math.abs(c.cx-u)<.00051 && Math.abs(c.cy-v)<.00051)))
    issue('RD_WORKING_AXIS');
  function matches(rows) {
    for(const [pos,size,a,b,z] of rows) {
      const [xs,ys,zs]=[a,b,z].map(cell=>String(cell).split(' / '));
      if(xs.length*ys.length*zs.length>remaining()) return false;
      for(const X of xs) for(const Y of ys) for(const Z of zs) {
        const key=JSON.stringify([pos,size,X,Y,Z]);
        const n=target.get(key);
        if(!n) return false;
        target.set(key,n-1);
      }
    }
    return remaining()===0;
  }
  return {active,matches};
}

function verifyCompact(recipe,pack,expected,hardware,bands,options,issue) {
  const {sheets}=pack,cover=sheets[0],stock=sheets.filter(s=>s.kind==='spec');
  const assembly=sheets.filter(s=>s.kind==='rd-assembly'),open=sheets.filter(s=>s.kind==='rd-body');
  if(pack.paperFormat!=='A3' || pack.includePanelSheets!==false || recipe.corner || cover?.kind!=='title' ||
    stock.length===0 || assembly.length!==1 || !open.length) return issue('RD_PAGES');
  const revision=options.titleBlock?.revision===undefined?pack.titleBlock.revision:String(options.titleBlock.revision).trim()||'01';
  const status=cover.labels.filter(l=>l.kind==='status');
  if(status.length!==1 || status[0].layer!=='CALLOUT' ||
    status[0].text!==(recipe.verdict?.ok===false?'ЗАБЛОКИРОВАНО':'ДЛЯ ПРОВЕРКИ')+'    /    НЕ В ПРОИЗВОДСТВО')
    issue('RD_STATUS');
  if(!revision || revision!==pack.titleBlock.revision ||
    !cover.labels.some(l=>l.kind==='revision' && l.text==='Ревизия    '+revision) ||
    !same(cover.labels.filter(l=>l.kind==='appendix').map(l=>l.text),[
      'Обзорный выпуск   /   ведомость, сборка и открытый корпус',
      'Карты присадки и раскроя в этот выпуск не входят.'])) issue('RD_COVER');
  const layout=recipe.craft?.layout;
  const counts=cover.labels.filter(l=>l.kind==='planned-bores');
  if(counts.length!==Number(!!layout) || layout &&
    (!cover.labels.some(l=>l.kind==='metric-caption' && l.text==='Отверстий по картам') ||
      counts[0].layer!=='CALLOUT' ||
      counts[0].text!=='Расчётных отверстий вне карт    '+layout.sites.flatMap(f=>f.bores).length+
        (layout.catalogCalibrationRequired?'    ·    Нужна калибровка':'    ·    Проверить привязку'))) issue('RD_BORE_SCOPE');
  verifyAxonometry(recipe,cover,cover.sourceCoverage.iso,'cover',null,issue);
  try {
    verifyInstallationReports(recipe);
  } catch { issue('INSTALLATION_SOURCE'); }
  const panels=[...expected.values()];
  const rows=[];
  for(const pages of [stock,open]) for(const [index,s] of pages.entries()) {
    if(!s.tables.length || s.sourceCoverage.part!==index+1 ||
      (index && !s.title.includes('продолжение '+(index+1)))) issue('RD_CONTINUATION');
    for(const t of s.tables) {
      if(t.x<(pages===open?224:25) || t.y<20 || t.y+t.h>246.01 || t.fontMm<3 || t.rowH<6 || t.headerH!==8 ||
        !t.rows.length || [t.headers,...t.rows].some((row,i)=>row.length!==t.headers.length ||
          row.some((value,j)=>typeof value!=='string' || textWidthMm(value,t.fontMm,!i||!j)>t.colWidths[j]-3.1)))
        issue('RD_READABILITY',{id:t.id});
      rows.push({kind:s.kind,t});
    }
  }
  function check(key,headers,data,kind='spec',title) {
    const prefix='rd-'+key+'-',observed=[];
    let part=0;
    while(rows[0]?.t.id.startsWith(prefix)) {
      const row=rows.shift(),t=row.t;
      part++;
      if(row.kind!==kind || t.id!==prefix+part || !same(t.headers,headers)) issue('RD_TABLE',{key});
      if(title!==undefined && t.title!==title) issue('RD_TABLE',{key});
      for(const cells of t.rows) {
        if(cells[0]!=='' || !observed.length) observed.push(cells.slice());
        else cells.forEach((value,i)=>{observed.at(-1)[i]+=value;});
      }
    }
    if(typeof data==='function') {
      if(!data(observed)) issue('RD_DATA',{key});
    } else {
      if(!same(observed,data)) issue('RD_DATA',{key});
    }
  }
  const material=(name,code)=>code?code+' · '+name:name;
  const size=values=>values.map(mmText).join('×');
  const groups=Map.groupBy(panels,p=>JSON.stringify([p.material,p.core]));
  if(stock.some(s=>!same(s.labels.filter(l=>l.kind==='stock-note').map(l=>l.text),
    ['Размеры в мм по осям детали X × Y × толщина. Номинал основы без припуска. Раскрой не утверждён.'])))
    issue('RD_STOCK_NOTE');
  check('panels',['Поз.','Деталь','Материал','Основа','Готовая деталь','Номинал основы','Ось','Торцы и отделка'],
    [...groups.values()].flatMap(list=>list.map(r=>{
      const paint=(recipe.paintedEdges??[]).filter(p=>p.identity===r.panel.identity).flatMap(p=>p.edges);
      const total=paint.reduce((sum,key)=>sum+(['T','B'].includes(key)?r.finishedLengthMm:r.finishedWidthMm),0);
      const edges=[];
      if(paint.length) edges.push((paint.length===4?'Все 4 торца, эмаль в цвет':'Эмаль · '+paint.join(''))+' · '+mmText(total)+' мм');
      if(r.edges.length) edges.push(r.edges.map(([k,b])=>k+'('+mmText(b.thicknessMm)+')').join(', '));
      return [r.artPos,r.caption,printedMaterial(r.material,true),mmText(r.core),
        size([r.finishedLengthMm,r.finishedWidthMm,r.finishedThicknessMm]),size([r.cutLengthMm,r.cutWidthMm]),
        ({0:'Y',1:'X',2:'—'})[r.texture]??'?',edges.join(' / ')||'—'];
    })));
  check('bands',['№','Материал','Толщина × ширина','Отрезков','Длина, мм'],bands.map((b,i)=>[
    String(1+i),material(b.material,b.code),size([b.thicknessMm,b.widthMm]),String(b.count),mmText(b.lengthMm)]));
  const purchases=hardware.map((h,i)=>['Ф'+(i+1),h.name,h.article,String(h.qty),
    h.kind==='accessory'?'Сопутствующие':h.fittingIds.length?'По привязке':'Расчёт',
    h.fittingIds.some(id=>recipe.fittings?.find(f=>(f.fittingId||f.id)===id)?.requiredMemberPatterns?.length>1)?'компл.':'шт.']);
  check('hardware',['Поз.','Наименование','Артикул или состав комплекта','Кол-во','Основание','Ед.'],
    purchases.length?purchases:[['—','Не заданы','—','0','—','—']]);
  const body=panels.filter(r=>!['door','dishwasher-facade','drawer-facade'].includes(panelSemantics(r.panel).role));
  const min=[0,1,2].map(i=>Math.min(...body.map(r=>r.panel.worldMinMm[i])));
  const span=min.map((v,i)=>round3(Math.max(...body.map(r=>r.panel.worldMaxMm[i]))-v));
  check('body',['Поз.','Деталь','X от – до','Y от – до'],body.map(r=>[r.artPos,r.caption,
    ...[0,1].map(i=>mmText(r.panel.worldMinMm[i]-min[i])+' – '+mmText(r.panel.worldMaxMm[i]-min[i]))]),'rd-body');
  verifyCompactRows(recipe,open[0],assembly[0],expected,body,min,span,check,issue);
  const {active,matches}=verifyBodyAxes(recipe,body,hardware,open[0],min,span,issue);
  const local=purchases.flatMap((row,i)=>{
    const h=hardware[i];
    return h.scope==='door'||(h.kind==='hinge'||h.kind==='ejector')&&!active.has(row[0])?[]:[row.slice(0,4)];
  });
  check('local',['Поз.','Изделие','Артикул или состав','Кол-во'],local.length?local:[['—','Не задана','—','0']],'rd-body');
  check('axes',['Поз.','Ø × глуб.','X','Y','Z'],matches,'rd-body','Точки входа в корпус   /   X слева, Y снизу, Z от тыла, мм');
  if(rows.length || assembly[0].tables.length || cover.tables.length!==1) issue('RD_TABLE');
  const checkDimension=(s,chainId,value)=>{
    const d=s.dimensions.filter(d=>d.chainId===chainId);
    if(d.length!==1 || d[0].startMm!==0 || d[0].endMm!==value) issue('RD_DIMENSION',{chainId});
  };
  const b=open[0],c=b.sourceCoverage,scale=b.scaleRatio;
  checkDimension(b,'rd-body-width',span[0]);
  checkDimension(b,'rd-body-height',span[1]);
  const tip=verifyTipSection(recipe,b,null,expected,issue);
  verifyCompactDimensions(b,[[false,c.x,c.x+span[0]*scale,c.bot,c.bot+10],
    [true,c.bot,c.bot-span[1]*scale,c.x,45],...tip],issue);
  if(!b.labels.some(l=>l.kind==='view-title' && l.text==='Корпус    /    '+span.map(mmText).join(' × ')+' мм'))
    issue('RD_DIMENSION');
  const near=(a,b)=>Math.abs(a-b)<0.00051;
  const stockRects=b.primitives.rects.filter(r=>r.view==='body');
  if(stockRects.length!==body.length) issue('RD_BODY');
  for(const {panel:p} of body) {
    const r=stockRects.find(t=>t.identity===p.identity);
    const [x,y]=p.worldMinMm,[X,Y]=p.worldMaxMm;
    if(!r || r.layer!=='CONTOUR' || !near(r.x,c.x+(x-min[0])*scale) ||
      !near(r.y,c.bot-(Y-min[1])*scale) || !near(r.w,(X-x)*scale) || !near(r.h,(Y-y)*scale)) issue('RD_BODY');
  }
  verifyPositionRails(b,expected,{body:c.count},issue);
  const dots=b.primitives.circles.filter(l=>l.view==='body');
  if(!dots.length || dots.length!==new Set(dots.map(d=>d.identity)).size) issue('RD_BODY_POSITIONS');
  const s=assembly[0],{width:W,depth:D,height:H}=recipe.projectBoundsMm,sc=s.scaleRatio;
  const {iso,x,bottom,side,plan,cut,horizontal}=s.sourceCoverage;
  verifyAxonometry(recipe,s,iso,'front',null,issue);
  for(const [axis,value] of [['height',H],['width',W],['depth',D]]) checkDimension(s,'rd-'+axis,value);
  verifyCompactDimensions(s,[[true,bottom,bottom-H*sc,x,x-14],
    [false,x,x+W*sc,plan+D*sc,plan+D*sc+6],[false,side,side+D*sc,bottom,bottom+6]],issue);
  const axis=expectedAxes(recipe).find(({id,point})=>{
    const leaf=expected.get(id)?.panel;
    return leaf && panelSemantics(leaf).role==='door' && point[0]>leaf.worldMinMm[0] && point[0]<leaf.worldMaxMm[0];
  });
  const X=axis?axis.point[0]:expectedStations(recipe)[0],Y=round3(H*0.45);
  const terminals=s.primitives.lines.filter(l=>l.layer==='SECTION_LINE');
  const arrows=s.primitives.lines.filter(l=>l.view==='cut-arrow');
  const tags=s.labels.filter(l=>l.kind==='section-tag');
  const tag=(name,u,v)=>tags.some(l=>l.text===name && l.align==='center' &&
    Math.abs(l.x+l.w/2-u)<.01 && Math.abs(l.y-v)<.01);
  const arrow=(cut,u,v,dx,dy)=>arrows.some(l=>l.cut===cut && l.layer==='ACCENT' &&
    near(l.x1,u) && near(l.y1,v) && near(l.x2,u+dx) && near(l.y2,v+dy));
  if(terminals.length!==4 || arrows.length!==12 || tags.length!==4 ||
    X!==s.sourceCoverage.X || Y!==s.sourceCoverage.Y ||
    !s.labels.some(l=>l.kind==='view-title' && l.text==='02    Слева    /    лицо справа') ||
    !s.labels.some(l=>l.text==='А–А    X = '+mmText(X)) ||
    !s.labels.some(l=>l.text==='Б–Б    Y = '+mmText(Y))) issue('RD_STATION');
  for(const sign of [-1,1]) {
    const A=terminals.shift(),B=terminals.shift();
    const ax=x+X*sc,ay=bottom-(sign<0?H*sc:0)+sign*4;
    const bx=x+(sign>0?W*sc:0)+sign*4,by=bottom-Y*sc;
    if(A?.cut!=='А' || A?.x1!==x+X*sc || A?.x2!==A?.x1 ||
      !near(A.y1,ay-sign*2.5) || !near(A.y2,ay+sign*2.5) ||
      B?.cut!=='Б' || B.y1!==by || B.y2!==B.y1 ||
      !near(B.x1,bx-sign*2.5) || !near(B.x2,bx+sign*2.5) ||
      !tag('А',ax+4,ay-2) || !tag('Б',bx,by+2) || !arrow('А',ax,ay,-7,0) || !arrow('Б',bx,by,0,-7) ||
      [-1,1].some(v=>!arrow('А',ax,ay,-2.4,v) || !arrow('Б',bx,by,v,-2.4))) issue('RD_STATION');
  }
  const plus=recipe.frontFacing==='+Z',marks=s.primitives.circles.filter(p=>p.view==='vertical');
  if(marks.length!==Number(!!axis) || axis && (marks[0].identity!==axis.id || marks[0].layer!=='CALLOUT' ||
    !near(marks[0].cx,cut+sc*(plus?axis.point[2]:D-axis.point[2])) || !near(marks[0].cy,bottom-sc*axis.point[1]) ||
    !s.labels.some(l=>l.kind==='ejector' && l.text==='Ось толкателя    Y = '+mmText(axis.point[1])))) issue('RD_EJECTOR');
  const leaders=s.primitives.lines.filter(l=>l.view==='ejector');
  if(axis ? leaders.length!==2 || leaders[0].x1!==marks[0]?.cx || leaders[0].y1!==marks[0]?.cy ||
    leaders[0].x2!==leaders[1].x1 || leaders[0].y2!==leaders[1].y1 || leaders[1].x2<=leaders[1].x1 :
    leaders.length || s.labels.some(l=>l.kind==='ejector')) issue('RD_EJECTOR');
  const n=recipe.assemblies[0].spec.niche;
  const outline=s.primitives.rects.filter(r=>r.view==='niche');
  if(outline.length!==Number(!!n) || n && !outline.some(r=>r.style==='dashed' && r.layer==='HIDDEN' &&
    near(r.x,x) && near(r.y,bottom-H*sc) && near(r.w,W*sc) && near(r.h,H*sc))) issue('RD_NICHE');
  const leaf=axis?expected.get(axis.id):panels.find(({panel:p})=>panelSemantics(p).role==='door' &&
    p.worldMinMm[0]<X && X<p.worldMaxMm[0]);
  const asm=leaf?recipe.assemblies.find(a=>a.id===leaf.assemblyId):recipe.assemblies[0];
  const number=v=>Number.isFinite(v)?mmText(v):'—';
  const niche=n?['Ниша    Ш × В × Г    '+[n.widthMm,n.heightMm,n.depthMm].map(number).join(' × '),
    'Запас Л / П / В / Н    '+[n.leftGapMm,n.rightGapMm,n.topGapMm,n.bottomGapMm].map(number).join(' / ')]:
    [options.siteSurvey?'Ниша    /    см. обмер в ведомости':'Ниша не задана'];
  const leaves=asm.panels.filter(p=>panelSemantics(p).role==='door').sort((a,b)=>a.worldMinMm[0]-b.worldMinMm[0]);
  if(asm.spec.doors?.mode==='overlay-double' && leaves.length===2) {
    const [l,r]=leaves,[ox,oy]=asm.blockOriginMm;
    niche.push('Фасады слева / справа    поз. '+leaves.map(p=>expected.get(p.identity).artPos).join(' / '),
      'Шов между створками    '+mmText(r.worldMinMm[0]-l.worldMaxMm[0]),
      'Створки Ш × В    '+leaves.map(p=>mmText(p.worldMaxMm[0]-p.worldMinMm[0])).join(' / ')+
        ' × '+mmText(l.worldMaxMm[1]-l.worldMinMm[1]),
      'Отступ Л / П / В / Н    '+[l.worldMinMm[0]-ox,asm.spec.widthMm+ox-r.worldMaxMm[0],
        asm.spec.heightMm+oy-l.worldMaxMm[1],l.worldMinMm[1]-oy].map(number).join(' / '));
  }
  if(leaf) {
    const base=asm.panels.find(p=>p.panelId==='bottom');
    const gap=base && (plus?leaf.panel.worldMinMm[2]-base.worldMaxMm[2]:base.worldMinMm[2]-leaf.panel.worldMaxMm[2]);
    niche.push('А–А    Зазор за фасадом по Z    '+number(gap));
    if(base) {
      const thick=p=>p.worldMaxMm[2]-p.worldMinMm[2];
      const back=asm.panels.find(p=>panelSemantics(p).role==='back' &&
        (plus?p.worldMaxMm[2]===base.worldMinMm[2]:p.worldMinMm[2]===base.worldMaxMm[2]));
      const chain=[...(back?[thick(back)]:[]),thick(base),gap,thick(leaf.panel)];
      niche.push('Глубина    '+chain.map(number).join(' + ')+' = '+number(chain.reduce((n,t)=>n+t,0)));
    }
  }
  const stockAtX=asm.panels.filter(p=>['bottom','shelf','top'].includes(panelSemantics(p).role) &&
    p.worldMinMm[0]<X && p.worldMaxMm[0]>X).sort((a,b)=>a.worldMinMm[1]-b.worldMinMm[1]);
  const spaces=stockAtX.slice(1).map((p,i)=>p.worldMinMm[1]-stockAtX[i].worldMaxMm[1]);
  const heights=s.labels.filter(l=>l.kind==='clear-height');
  const strokes=s.primitives.lines.filter(l=>l.view==='clear-height');
  if(spaces.length && Math.min(...spaces)>0) {
    const text=spaces.map(number).join(' / ');
    if(text.length<=31) niche.push('Просветы снизу    '+text);
    for(const [i,h] of spaces.entries()) if(h*sc>=9) {
      const p=stockAtX[i],lo=bottom-sc*p.worldMaxMm[1],hi=bottom-sc*stockAtX[i+1].worldMinMm[1];
      const witness=cut+sc*(plus?p.worldMinMm[2]:D-p.worldMaxMm[2])-1;
      const u=cut-6,l=heights.shift();
      const segment=(x,y,x2,y2)=>{
        const line=strokes.shift();
        if(!line || line.layer!=='REGISTER' || !near(line.x1,x) || !near(line.x2,x2) ||
          !near(line.y1,y) || !near(line.y2,y2)) issue('RD_HEIGHT_CHAIN');
      };
      if(l?.text!==number(h) || l.align!=='right' || Math.abs(l.x+l.w-u+2)>.01 ||
        Math.abs(l.y+1.9-(lo+hi)/2)>.01) issue('RD_HEIGHT_CHAIN');
      segment(u,lo,u,hi);
      for(const y of [lo,hi]) {
        segment(witness,y,u-1.5,y);
        segment(u,y,u-.7,y+(y===lo?-2:2));
        segment(u,y,u+.7,y+(y===lo?-2:2));
      }
    }
  }
  if(heights.length || strokes.length) issue('RD_HEIGHT_CHAIN');
  const shelf=stockAtX.find(p=>panelSemantics(p).role==='shelf');
  const sides=asm.panels.filter(p=>panelSemantics(p).role==='side').sort((a,b)=>a.worldMinMm[0]-b.worldMinMm[0]);
  if(asm.spec.doors?.mode==='overlay-double' && shelf && sides.length===2) {
    const width=sides[1].worldMinMm[0]-sides[0].worldMaxMm[0];
    niche.push('Проём и полка поз. '+expected.get(shelf.identity).artPos+'    '+number(width)+' = '+
      [shelf.worldMinMm[0]-sides[0].worldMaxMm[0],shelf.worldMaxMm[0]-shelf.worldMinMm[0],
        sides[1].worldMinMm[0]-shelf.worldMaxMm[0]].map(number).join(' + '));
  }
  for (const a of recipe.assemblies) niche.push(...datumText(recipe,a,true));
  const samples=recipe.roomEnvelope?.survey.sections.filter(p=>p.interpolated).length??0;
  if(samples) niche.push('Интерполированных сечений    '+samples);
  if(!same(s.labels.filter(l=>l.kind==='niche').map(l=>l.text),niche))
    issue('RD_NICHE');
  verifyCompactClearance(recipe,s,expected,issue);
  const rects=s.primitives.rects.filter(r=>r.layer==='CONTOUR' || r.fill==='section' || r.view==='side' ||
    r.view==='horizontal' || r.view==='vertical');
  const hatch=Map.groupBy(s.primitives.lines.filter(l=>l.layer==='HATCH'),l=>l.identity);
  const hinges=s.primitives.lines.filter(l=>l.layer==='KINEMATICS');
  let symbols=0;
  for(const {panel:p} of panels) {
    const [a,b,z]=p.worldMinMm,[A,B,Z]=p.worldMaxMm;
    const rear=plus?z:D-Z;
    const {role,hingeSide}=panelSemantics(p);
    const covered=role==='shelf' && panels.some(({panel:q})=>panelSemantics(q).role==='side' &&
      q.worldMaxMm[0]<=a && [1,2].every(i=>q.worldMinMm[i]<=p.worldMinMm[i] && p.worldMaxMm[i]<=q.worldMaxMm[i]));
    function consume(view,l,t,w,h,section=false,outline=false) {
      const hidden=view==='side' && covered;
      const at=rects.findIndex(r=>r.layer===(hidden?'HIDDEN':'CONTOUR') && r.style===(hidden?'dashed':'thin') &&
        (!hidden || r.fill==='none') && r.identity===p.identity && r.view===view && near(r.x,l) && near(r.y,t) &&
        near(r.w,w*sc) && near(r.h,h*sc) && (!section || r.fill==='section'));
      if(at<0) issue('RD_GEOMETRY',{view,identity:p.identity});
      else {
        const [r]=rects.splice(at,1);
        if(section) verifyCompactHatch(r,hatch.get(p.identity)??[],issue,
          ['back','door','drawer-facade','dishwasher-facade'].includes(role));
        if(!outline && r.segments!==undefined) issue('RD_SECTION_OUTLINE');
        return r;
      }
    }
    consume('front',x+a*sc,bottom-B*sc,A-a,B-b);
    consume('side',side+rear*sc,bottom-B*sc,Z-z,B-b);
    consume('plan',x+a*sc,plan+rear*sc,A-a,Z-z);
    if(role==='door') {
      symbols+=2;
      const pair=hinges.filter(l=>l.doorId===p.identity).sort((a,b)=>a.y1-b.y1);
      const latch=hingeSide==='left'?A:a,hinge=hingeSide==='left'?a:A;
      if(hingeSide==='top'?!liftSymbolMatches(pair,p.identity,x+a*sc,bottom-B*sc,(A-a)*sc,(B-b)*sc):
        pair.length!==2 || pair.some((l,i)=>l.style!=='dashed' || !near(l.x1,x+latch*sc) ||
          !near(l.x2,x+hinge*sc) || !near(l.y1,bottom-(i?b:B)*sc) || !near(l.y2,bottom-(b+B)*sc/2)))
        issue('RD_KINEMATICS',{identity:p.identity});
    }
    const spans=(holes,i)=>[p.worldMinMm[i],...holes.flatMap(g=>[g.worldMinMm[i],g.worldMaxMm[i]]),
      p.worldMaxMm[i]].sort((u,v)=>u-v);
    for(const [k,plane] of [X,Y].entries()) {
      const inside=(obj,i,t)=>obj.worldMinMm[i]<t && t<obj.worldMaxMm[i];
      if(!inside(p,k,plane)) continue;
      const voids=(p.grooves??[]).filter(g=>g.through && inside(g,k,plane));
      const bounds=spans(voids,1-k);
      const cells=[];
      for(let i=1;i<bounds.length;i++) {
        const lo=bounds[i-1],hi=bounds[i];
        if(lo===hi) continue;
        const holes=voids.filter(g=>inside(g,1-k,(lo+hi)/2));
        const zs=spans(holes,2);
        for(let j=1;j<zs.length;j++) {
          const start=zs[j-1],end=zs[j];
          if(end===start || holes.some(g=>inside(g,2,(start+end)/2))) continue;
          const offset=sc*(plus?start:D-end);
          if(k===0) consume('vertical',cut+offset,bottom-hi*sc,end-start,hi-lo,true);
          else {
            const r=consume('horizontal',horizontal+lo*sc,plan+offset,hi-lo,end-start,true,voids.length>0);
            if(voids.length) cells.push({left:lo,right:hi,lo:plus?start:D-end,hi:plus?end:D-start,segments:r?.segments});
          }
        }
      }
      if(cells.length) verifyHorizontalOutline(cells,horizontal,plan,sc,issue);
    }
  }
  if(hinges.length!==symbols || s.primitives.arcs.some(a=>a.layer==='KINEMATICS')) issue('RD_KINEMATICS');
  if([...hatch.values()].some(lines=>lines.length)) issue('RD_HATCH');
  if(rects.length) issue('RD_GEOMETRY');
}


function datumText(recipe,a,compact) {
  const label=compact?'М'+String(recipe.assemblies.indexOf(a)+1).padStart(2,'0')+'    ':'';
  const k=a.quarterTurn?0:2;
  const depth=mmText(Math.max(...a.panels.map(p=>p.worldMaxMm[k]))-Math.min(...a.panels.map(p=>p.worldMinMm[k])));
  const specs=[a.spec?.doors,...(a.spec?.sections??[]).map(s=>s.doors)];
  return [...new Set(specs.filter(d=>d?.workingGapMm!==undefined).map(d=>label+'Монтаж Г '+depth+
    ' · зазор '+mmText(d.workingGapMm)+(d.modelGapMm!==d.workingGapMm?' · условно в модели '+mmText(d.modelGapMm):'')+' мм'))];
}

function verifyPrintedSurvey(recipe,pack,survey,issue) {
  const pages=pack.sheets.filter(s=>s.labels.some(l=>l.kind==='site-fit'));
  if(survey==null) {
    if(pack.siteFit!==undefined || pages.length) issue('UNSOURCED_SITE_SURVEY',{});
    return;
  }
  const fit=analyzeSiteFit(recipe,survey);
  if(!same(fit,pack.siteFit)) issue('SITE_SURVEY_MISMATCH',{});
  const compact=pack.layout==='compact-rd';
  const target=pack.sheets.findLast(s=>s.kind===(compact?'spec':'sections'));
  const labels=target?.labels.filter(l=>l.kind==='site-fit')??[];
  const {geometry:g,width:w,height:h,handling:m}=fit;
  const mm=n=>Number.isFinite(n)?String(Math.round(n*100)/100).replace('.',','):'—';
  const rows=[
    '01    Обмер   /   контроль ниши','Минимумы Ш × В    '+mm(w.availableMm)+' × '+mm(h.availableMm),
    'Корпус    '+mm(g.widthMm)+' × '+mm(g.heightMm)+'    /    глубина '+mm(g.bodyDepthMm),
    'Остаток Ш × В    '+mm(w.nominalSpareMm)+' × '+mm(h.nominalSpareMm),
    'На сторону по центру    '+mm(w.centeredPerSideMm),'Без монтажных зазоров и головок',
    '02    Занос   /   без дверей','Поворот в плане от    '+mm(m.turnWidthMm),
    'Подъём с наклоном от    '+mm(m.turnHeightMm),
    'Сверить диагонали, расхождение    '+mm(fit.planes.find(p=>p.id==='entry')?.closureMm),
    'Подъём на навеску, запас    '+mm(h.liftReserveMm),'Проверить прямую подачу и крепление',
    '03    Доступ   /   фасады','Глубина с дверями    '+mm(g.installedDepthMm),
    'Просвет над камнем    '+mm(h.stoneClearanceMm),'Первая полка, ширина    '+mm(fit.shelves[0]?.widthMm),
    'Запас при прямом съёме    '+mm(fit.shelves[0]?.straightReserveMm),
    fit.status==='blocked'?'Монтаж заблокирован   /   уточнить обмер':'Монтаж требует проверки'
  ];
  if(pages.length!==1 || labels.length!==rows.length || rows.some((text,i)=>{
    const l=labels[i],col=Math.floor(i/6),row=i%6;
    return l.text!==text || l.checked!==true || l.fontMm!==(row?3.4:4) || l.rotate!==0 ||
      l.layer!==(row===0?'ACCENT':i===17?'CALLOUT':'TEXT') ||
      l.x!==(compact?25+130*col:26) || l.y!==(compact?192:37+64*col)+row*8.5;
  })) issue('PRINTED_SITE_SURVEY_MISMATCH',{});
}

export function verifyMeasuredDrawingPack(recipe, pack, options = {}) {
  const issues = [];
  const addIssue = (code, detail) => issues.push({ code, ...detail });

  if (!recipe || !Array.isArray(recipe.assemblies)) {
    throw new TypeError('Expected compiled measured-draft recipe');
  }
  if (!pack || typeof pack !== 'object' || !Array.isArray(pack.sheets)) {
    throw new TypeError('Expected measured drawing pack with sheets array');
  }

  // 1. Approval flags MUST remain strictly false.
  for (const flag of [
    'engineeringApproved',
    'productionApproved',
    'manufacturingBlankSizesVerified',
    'attachmentVerified'
  ]) {
    if (pack[flag] !== false) {
      addIssue('APPROVAL_FLAG_NOT_FALSE', { flag, actual: pack[flag] });
    }
  }

  // 2. Independently derive ground-truth panel, cut-size, board-area, band, groove, and bore inventory.
  verifyPrintedSurvey(recipe,pack,options.siteSurvey,addIssue);
  const receiptArtPos = checkedReceiptPositions(recipe, options.receipt, issues);

  const expectedByIdentity = new Map();
  let boardUm2 = 0n;
  let expectedBandLengthMm = 0;
  let expectedBoresTotal = 0;
  let expectedGroovesTotal = 0;

  for (const [assemblyIndex,asm] of recipe.assemblies.entries()) {
    const slots=drawerSlots(asm.spec);
    const number='М'+String(assemblyIndex+1).padStart(2,'0');
    const names=[number];
    if (asm.displayName !== undefined) names.push(asm.displayName);
    else if (asm.blockName && ![asm.id,'Measured '+asm.id].includes(asm.blockName)) names.push(asm.blockName);
    else {
      if (recipe.corner) names.push(asm.quarterTurn?'крыло Б':'крыло А');
      if (/(^|\/)base$/.test(asm.id)) names.push('низ');
      if (/(^|\/)upper$/.test(asm.id)) names.push('верх');
    }
    for (const [panelIndex,p] of (asm.panels??[]).entries()) {
      const [cutLen, cutWid] = expectedCutSizeMm(p);
      if (!(cutLen>0 && cutWid>0 && Number.isFinite(cutLen) && Number.isFinite(cutWid)))
        addIssue('NONPOSITIVE_BLANK',{identity:p.identity,cutLen,cutWid});
      const area = expectedAreaUm2(cutLen,cutWid);
      const areaM2 = expectedBoardM2(area);
      boardUm2 += area;
      for (const b of p.bands ?? []) {
        expectedBandLengthMm = round3(expectedBandLengthMm + b.lengthMm);
      }
      const bores = expectedLocalBores(p, asm.blockOriginMm, recipe.fittings);
      expectedBoresTotal += bores.length;
      expectedGroovesTotal += (p.grooves ?? []).length;
      const generated=/^[A-Z][A-Z0-9_-]*\.\d+\.(.+)$/.exec(p.designation??'');
      const mark=(!p.designation || p.designation===p.identity || generated?.[1]===p.panelId)
        ?number+'.'+String(panelIndex+1).padStart(2,'0'):p.designation;
      const paintedSides=(recipe.paintedEdges??[]).filter(r=>r.identity===p.identity)
        .flatMap(row=>row.edges).sort().join('')||undefined;
      expectedByIdentity.set(p.identity, {
        paintedSides,enamel:paintedSides && (paintedSides.length===4?'Все 4 торца, эмаль в цвет':'Эмаль на торцах'),
        mark,assemblyName:names.join(' · '),
        panel:p, role:panelSemantics(p,slots).role,caption:expectedCaption(p,slots), block:asm.blockOriginMm, edges:expectedEdges(p,asm.blockOriginMm,false),
        material:p.material,core:p.coreThicknessMm,texture:p.textureOrientation,
        assemblyId: asm.id,
        finishedLengthMm: p.faceSizeMm[0],
        finishedWidthMm: p.faceSizeMm[1],
        finishedThicknessMm: p.finishedThicknessMm,
        cutLengthMm: cutLen,
        cutWidthMm: cutWid,
        areaM2,
        bores,
        grooves: p.grooves ?? [],
        artPos: receiptArtPos.get(p.identity) ?? String(expectedByIdentity.size+1)
      });
    }
  }

  const expectedBoardAreaM2=expectedBoardM2(boardUm2);
  // 3. Reconcile BOM independently against recipe ground truth.
  const bomPanels = pack.bom?.panels ?? [];
  if (bomPanels.length !== expectedByIdentity.size) {
    addIssue('BOM_PANEL_COUNT_MISMATCH', { expected: expectedByIdentity.size, actual: bomPanels.length });
  }
  const seenBomIds = new Set();
  for (const bp of bomPanels) {
    const exp = expectedByIdentity.get(bp.identity);
    if (!exp) {
      addIssue('BOM_UNEXPECTED_PANEL', { identity: bp.identity });
      continue;
    }
    if (seenBomIds.has(bp.identity)) {
      addIssue('BOM_DUPLICATE_PANEL', { identity: bp.identity });
      continue;
    }
    seenBomIds.add(bp.identity);
    const p = exp.panel;
    if ((bp.hingeSide === 'top' || p.hingeSide === 'top') &&
        (bp.role !== 'door' || bp.hingeSide !== p.hingeSide || bp.panelId !== p.panelId ||
         bp.openingAngleDeg !== p.openingAngleDeg || !same(bp.worldMinMm,p.worldMinMm) ||
         !same(bp.worldMaxMm,p.worldMaxMm))) addIssue('BOM_LIFT_MISMATCH', { identity: p.identity });
    if(bp.name!==exp.caption || bp.designation!==(p.designation||p.identity))
      addIssue('BOM_CAPTION',{identity:bp.identity});
    if(bp.mark!==exp.mark || bp.assemblyName!==exp.assemblyName || bp.machiningNote!==expectedOperations(exp))
      addIssue('BOM_OPERATIONS',{identity:p.identity});
    if (bp.enamel!==(exp.enamel && true) || bp.paintedSides!==exp.paintedSides ||
        bp.assemblyId !== exp.assemblyId || bp.material !== exp.material || bp.frontFace !== p.frontFace ||
        bp.textureOrientation !== exp.texture || bp.coreThicknessMm !== exp.core ||
        bp.finishedLengthMm !== exp.finishedLengthMm || bp.finishedWidthMm !== exp.finishedWidthMm ||
        bp.finishedThicknessMm !== exp.finishedThicknessMm ||
        !same(bp.bands,p.bands??[]) || !same(bp.plastics,p.plastics??[]) ||
        !same(bp.grooves,exp.grooves) || !same(bp.mitreCuts,p.mitreCuts??[]) ||
        (p.curve?.id !== undefined && p.curve.id !== p.panelId) ||
        !same(bp.curve,p.curve??null) || !matchBoreList(exp.bores,bp.bores,true))
      addIssue('BOM_PROFILE_MISMATCH',{identity:bp.identity});
    if (![bp.cutLengthMm,bp.cutWidthMm].every(Number.isFinite) ||
        bp.cutLengthMm<=0 || bp.cutWidthMm<=0 ||
        Math.abs(bp.cutLengthMm - exp.cutLengthMm) > EPS || Math.abs(bp.cutWidthMm - exp.cutWidthMm) > EPS) {
      addIssue('BOM_CUT_SIZE_MISMATCH', {
        identity: bp.identity,
        expected: [exp.cutLengthMm, exp.cutWidthMm],
        actual: [bp.cutLengthMm, bp.cutWidthMm]
      });
    }
    if (exp.artPos !== undefined && String(bp.articlePosition ?? '').trim() !== exp.artPos) {
      addIssue('BOM_ARTPOS_MISMATCH', { identity: bp.identity, expected: exp.artPos, actual: bp.articlePosition });
    }
  }
  for (const id of expectedByIdentity.keys()) {
    if (!seenBomIds.has(id)) addIssue('BOM_MISSING_PANEL', { identity: id });
  }

  const actualBoardAreaM2 = pack.bom?.totals?.totalBoardAreaM2;
  if (actualBoardAreaM2 !== expectedBoardAreaM2) {
    addIssue('BOM_BOARD_AREA_MISMATCH', { expected: expectedBoardAreaM2, actual: actualBoardAreaM2 });
  }
  const actualBandLenMm = Number(pack.bom?.totals?.totalBandLengthMm);
  if (!Number.isFinite(actualBandLenMm) || Math.abs(actualBandLenMm - expectedBandLengthMm) > 0.5) {
    addIssue('BOM_BAND_LENGTH_MISMATCH', { expected: expectedBandLengthMm, actual: actualBandLenMm });
  }
  const compact=pack.layout==='compact-rd';
  if((options.layout!==undefined && options.layout!==(pack.layout??'detailed')) ||
      (pack.layout!==undefined && !compact)) addIssue('DRAWING_LAYOUT');
  const hardware=expectedHardware(recipe);
  const expectedFittings = hardware.reduce((sum,h)=>sum+h.qty,0);
  const hwQtySum = (pack.bom?.hardware ?? []).reduce((s, h) => s + (Number(h.qty) || 0), 0);
  if (hwQtySum !== expectedFittings || pack.bom?.totals?.fittings!==expectedFittings) {
    addIssue('BOM_HARDWARE_COUNT_MISMATCH', { expected: expectedFittings, actual: hwQtySum });
  }

  const profiles = checkProfiles(pack,expectedByIdentity,addIssue);
  for(const record of expectedByIdentity.values()) record.operations=expectedOperations(record);
  for(const sheet of pack.sheets.filter(s=>s.kind==='module')) {
    const asm=recipe.assemblies.find(a=>a.id===sheet.sourceCoverage.assemblyId);
    if(!asm) continue;
    const list=[];
    for(const p of asm.panels) {
      const r=expectedByIdentity.get(p.identity);
      if(list.some(old=>old.artPos===r.artPos && old.caption===r.caption && sameProfile(old,r))) continue;
      list.push(r);
    }
    const printed=sheet.tables.find(t=>t.id==='mod-'+asm.id+'-panels');
    const rows=list.slice(0,sheet.paper==='A4'?11:19).map(r=>[r.artPos,r.caption,r.operations]);
    if(sheet.title!=='Сборочный чертёж   /   '+list[0]?.assemblyName || printed?.headers[4]!=='Обработка' ||
        !same(printed.rows.map(r=>[r[0],r[1],r[4]]),rows)) addIssue('MODULE_OPERATIONS',{id:asm.id});
  }
  verifyContents(pack,recipe,expectedBoresTotal,expectedBandLengthMm,profiles,addIssue,hardware,options);
  const bands = verifyDrawingInventory(recipe, pack, addIssue, expectedByIdentity);
  if (recipe.frontDatums) {
    recipe={...recipe,assemblies:recipe.assemblies.map(a=>({...a,panels:a.panels.map(p=>{
      if (p.role!=='door') return p;
      const d=p.sectionId?a.spec.sections.find(s=>s.id===p.sectionId).doors:a.spec.doors;
      if (d?.workingGapMm===undefined) return p;
      const facing=a.frontFacing??recipe.frontFacing,axis=facing[1]==='Z'?2:0;
      const shift=(d.workingGapMm-d.modelGapMm)*(facing[0]==='-'?-1:1);
      const move=xyz=>xyz.map((v,k)=>k===axis?round3(v+shift):v);
      const installed={...p,worldMinMm:move(p.worldMinMm),worldMaxMm:move(p.worldMaxMm)};
      const bp=bomPanels.find(q=>q.identity===p.identity);
      if (!same(bp?.worldMinMm,installed.worldMinMm) || !same(bp?.worldMaxMm,installed.worldMaxMm))
        addIssue('INSTALLATION_DATUM',{identity:p.identity});
      expectedByIdentity.get(p.identity).panel=installed;
      return installed;
    })}))};
  }
  if(compact) verifyCompact(recipe,pack,expectedByIdentity,hardware,bands,options,addIssue);
  else {
    verifySchedules(pack,profiles,expectedByIdentity,addIssue);
    verifyGrooveSections(pack,profiles,expectedByIdentity,addIssue);
    verifyInstallation(recipe,pack,expectedByIdentity,addIssue);
    verifyRailSheets(recipe,pack,expectedByIdentity,addIssue);
    verifyDoorSymbols(recipe, pack.sheets, options.kinematics, addIssue, bands);
    verifySpatialSheets(recipe,pack.sheets,expectedByIdentity,options.kinematics,addIssue);
    const section=pack.sheets.find(s=>s.kind==='sections');
    if(section) verifyTipSection(recipe,section,pack.sheets.find(s=>s.kind==='overview'),expectedByIdentity,addIssue);
    const views=pack.sheets.filter(s=>s.kind==='views');
    if (views.length!==1 || !views[0].primitives.lines.length ||
        views[0].primitives.lines.some(l=>Math.max(l.y1,l.y2)>views[0].titleBlockMm.y && l.layer!=='TITLEBLOCK' && ['KINEMATICS','CONTOUR'].includes(l.layer)))
      addIssue('VIEWS_FRAME');
  }
  const cuts=pack.cutting;
  const maps=pack.sheets.filter(s=>s.kind==='cutting');
  for(const page of pack.sheets.filter(s=>s.kind==='cut-list'))
    if(!maps[page.sourceCoverage.index]) addIssue('CUT_REGISTER');

  const complete=hasCuttingInputs(options.shopProfile);
  if (complete && !cuts) addIssue('MISSING_CUTTING');
  if (cuts) {
    const {lengthMm:L,widthMm:W,kerfMm:k,trimMm:t,sheets}=cuts;
    const profile=options.shopProfile, size=profile?.sheetSizeMm;
    if (!complete || ![L,W,k,t].every(n=>Number.isFinite(n)&&n>=0) || Math.min(L,W)<=2*t ||
        L!==(size.lengthMm??size[0]) || W!==(size.widthMm??size[1]) ||
        k!==profile.kerfMm || t!==profile.trimMm) addIssue('CUT_STOCK');
    const remaining=new Map(expectedByIdentity);
    let used=0n;
    for (const [i,sheet] of sheets.entries()) {
      const map=maps[i], cov=map?.sourceCoverage;
      if(!compact) verifyRegister(cuts,i,map,pack,addIssue);
      const rects=map?.primitives.rects.filter(r=>r.layer==='CUT_PART')??[];
      if (!compact && (!map || !cov || !(cov.x>=map.frameMm.x && cov.y>=map.frameMm.y &&
          cov.x+L*map.scaleRatio<=map.frameMm.x+map.frameMm.w &&
          cov.y+W*map.scaleRatio<=map.titleBlockMm.y))) addIssue('CUT_FRAME');
      if (!sheet.parts.length || (!compact && (rects.length!==sheet.parts.length || cov?.index!==i))) addIssue('CUT_MAP');
      let requiredGrain='none';
      for (const [j,p] of sheet.parts.entries()) {
        const e=remaining.get(p.identity);
        const grain=profile?.grainByMaterial?.[e?.material] ?? profile?.grain ?? (e?.texture===0?'y':e?.texture===1?'x':'none');
        if (grain!=='none' && requiredGrain==='none') requiredGrain=grain;
        if (!e || p.position!==e.artPos || sheet.material!==e.material || sheet.thicknessMm!==e.core ||
            typeof p.rotate!=='boolean' || (grain!=='none' && (grain==='y')!==p.rotate) ||
            p.w!==(p.rotate?e.cutWidthMm:e.cutLengthMm) || p.h!==(p.rotate?e.cutLengthMm:e.cutWidthMm))
          addIssue('CUT_PART',{identity:p.identity});
        remaining.delete(p.identity);
        used+=expectedAreaUm2(p.w,p.h);
        if (![p.x,p.y,p.w,p.h].every(Number.isFinite) || Math.min(p.w,p.h)<=0 || p.x<t || p.y<t ||
            p.x+p.w>L-t+1e-7 || p.y+p.h>W-t+1e-7) addIssue('CUT_BOUNDS');
        for (const q of sheet.parts.slice(0,j)) {
          if (Math.max(q.x-p.x-p.w,p.x-q.x-q.w,q.y-p.y-p.h,p.y-q.y-q.h)<k-1e-7)
            addIssue('CUT_OVERLAP',{identity:p.identity,other:q.identity});
        }
        const r=rects[j], sc=map?.scaleRatio;
        if (!compact && (!r || ![r.x-cov?.x-p.x*sc,r.y-cov?.y-p.y*sc,r.w-p.w*sc,r.h-p.h*sc]
          .every(v=>Math.abs(v)<0.006))) addIssue('CUT_RENDER');
      }
      if (sheet.grain!==requiredGrain) addIssue('CUT_GRAIN',{index:i});
    }
    const stock=expectedAreaUm2(L,W)*BigInt(sheets.length);
    const waste=sheets.length?expectedPercent(stock-used,stock):0;
    if (remaining.size || maps.length!==(compact?0:sheets.length) || sheets.length!==cuts.sheetCount ||
        waste!==cuts.wastePercent) addIssue('CUT_TOTALS');
  } else if (maps.length) addIssue('CUT_MAP');

  // 4. Inspect every sheet for numbering, GOST 2.302-68 scale, bounds, label collisions, and geometry coverage.
  let labelOverlaps = 0;
  let outOfBounds = 0;
  let nonStandardScales = 0;
  const coveredModuleIds = new Set();
  const coveredPanelSheetIds = new Map();

  for (let idx = 0; idx < pack.sheets.length; idx++) {
    const sheet = pack.sheets[idx];
    if (sheet.sheetNumber !== idx + 1 || sheet.totalSheets !== pack.sheets.length) {
      addIssue('SHEET_NUMBERING_INVALID', {
        sheetIndex: idx,
        sheetNumber: sheet.sheetNumber,
        totalSheets: sheet.totalSheets,
        expectedTotal: pack.sheets.length
      });
    }

    // GOST 2.302-68 scale check on all scaled technical sheets.
    const requiresScale = ['cutting','views','return','profiles','equipment','rd-assembly'].includes(sheet.kind) || sheet.kind==='rd-body'&&sheet.sourceCoverage.part===1 || sheet.kind === 'overview' || sheet.kind === 'sections' || sheet.kind === 'module' || sheet.kind === 'panel';
    if (requiresScale) {
      if (typeof sheet.scale !== 'string' || !isStandardDrawingScale(sheet.scale)) {
        nonStandardScales++;
        addIssue('NON_STANDARD_ESKD_SCALE', { sheetNumber: sheet.sheetNumber, kind: sheet.kind, scale: sheet.scale });
      }
    }

    if (requiresScale && sheet.scaleRatio!==1/Number(String(sheet.scale).split(':')[1])) {
      nonStandardScales++;
      addIssue('WRONG_SCALE_RATIO',{sheetNumber:sheet.sheetNumber});
    }
    const frame = sheet.frameMm;
    const [paperW, paperH] = sheet.paperMm ?? [0, 0];

    const a3=pack.paperFormat==='A3';
    const size=a3?[420,297]:[297,210];
    if ((!a3 && pack.paperFormat!=='A4') || sheet.paper!==pack.paperFormat || !same(sheet.paperMm,size) ||
        !same(frame,{x:20,y:5,w:size[0]-25,h:size[1]-10}) ||
        !same(sheet.titleBlockMm,a3?{x:230,y:250,w:185,h:42}:{x:147,y:171,w:145,h:34}) ||
        !sheet.primitives.rects.some(r=>r.layer==='FRAME' && r.x===20 && r.y===5 && r.w===frame.w && r.h===frame.h))
      addIssue('PAPER_FRAME',{sheetNumber:sheet.sheetNumber});
    if (idx>0 && !sheet.labels.some(l=>l.kind==='header' && l.text===sheet.title && l.y<15))
      addIssue('SHEET_HEADING',{sheetNumber:sheet.sheetNumber});
    if (!sheet.labels.some(l=>l.kind==='status' && l.text.includes('НЕ В ПРОИЗВОДСТВО')) ||
        !sheet.labels.some(l=>l.kind==='stamp' && l.text===(sheet.scale?'М '+sheet.scale+'  ':'')+'Лист '+(idx+1)+' из '+pack.sheets.length))
      addIssue('SHEET_STAMP',{sheetNumber:sheet.sheetNumber});

    // Check finite coordinates and sheet bounds on primitives.
    const checkPt = (x, y, tag) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 19.999 || y < 4.999 || x > paperW - 4.999 || y > paperH - 4.999) {
        outOfBounds++;
        addIssue('PRIMITIVE_OUT_OF_BOUNDS', { sheetNumber: sheet.sheetNumber, tag, x, y });
      }
    };
    for (const l of sheet.primitives?.lines ?? []) {
      checkPt(l.x1, l.y1, 'line');
      checkPt(l.x2, l.y2, 'line');
    }
    for (const r of sheet.primitives?.rects ?? []) {
      if(['overview','sections','return','module','rd-assembly','rd-body'].includes(sheet.kind) &&
          r.layer==='CONTOUR' && r.identity && !r.segments && (r.cut||r.view)) {
        // The outermost ink must stay within the actual material. Measure
        // both edges of the stroke in paper mm, even below label precision.
        const width=r.innerStrokeMm;
        const invalid=()=>addIssue('PRINT_STROKE',{sheetNumber:sheet.sheetNumber,identity:r.identity});
        if(!Number.isFinite(width) || width<Math.min(.16,Math.min(r.w,r.h)*.35) ||
           width>.35 || 2*width>=Math.min(r.w,r.h)) invalid();
        else {
          const ink=printedOutline(r);
          if(![ink.x-r.x-width/2,ink.y-r.y-width/2,ink.x+ink.w+width/2-r.x-r.w,
            ink.y+ink.h+width/2-r.y-r.h].every(n=>Math.abs(n)<=.001001)) invalid();
        }
      }
      if(r.segments!==undefined) {
        const card=sheet.kind==='panel'&&r.layer==='CONTOUR';
        const relief=['overview','return'].includes(sheet.kind) && (r.kitchen==='plinth-drop' ||
          (r.view==='elevation'&&expectedByIdentity.get(r.identity)?.panel.panelId==='plinth'));
        const aperture=sheet.kind==='rd-assembly' && r.view==='horizontal' && r.fill==='section' && r.layer==='CONTOUR';
        if(!card&&!relief&&!aperture || !Array.isArray(r.segments) || !r.segments.length ||
            r.segments.some(l=>!Array.isArray(l)||l.length!==4||!l.every(Number.isFinite))) addIssue('NOTCH_OUTLINE');
      }
      checkPt(r.x, r.y, 'rect');
      checkPt(r.x + r.w, r.y + r.h, 'rect');
    }
    for(const polygon of sheet.primitives.polygons??[]) {
      for(const [x,y] of polygon.points) checkPt(x,y,'polygon');
    }
    for (const c of sheet.primitives?.circles ?? []) {
      checkPt(c.cx - c.r, c.cy - c.r, 'circle');
      checkPt(c.cx + c.r, c.cy + c.r, 'circle');
    }
    for (const a of sheet.primitives?.arcs ?? []) {
      if (![a.cx, a.cy, a.r, a.startDeg, a.endDeg].every(Number.isFinite) ||
          a.r <= 0 || a.startDeg < 0 || a.endDeg > 360 || a.startDeg >= a.endDeg) {
        outOfBounds++;
        addIssue('ARC_INVALID', { sheetNumber: sheet.sheetNumber, arc: a });
        continue;
      }
      for (const deg of [a.startDeg, 90, 180, 270, a.endDeg]) {
        if (deg < a.startDeg || deg > a.endDeg) continue;
        const x = a.cx + a.r * Math.cos(deg * Math.PI / 180);
        const y = a.cy + a.r * Math.sin(deg * Math.PI / 180);
        checkPt(x, y, 'arc');
        if (a.layer === 'KINEMATICS' && (x < frame.x || x > frame.x + frame.w ||
            y < frame.y || y > sheet.titleBlockMm.y)) addIssue('DOOR_SWEEP_FRAME');
      }
    }

    // Check tables fit strictly inside ESKD frame.
    for (const t of sheet.tables ?? []) {
      if (![t.x,t.y,t.w,t.h,t.headerH,t.rowH,t.fontMm].every(Number.isFinite) ||
          t.fontMm<=0 || !(t.rowH>0 && t.headerH>0) ||
          !t.colWidths.every(v=>Number.isFinite(v)&&v>0) || t.headers.length!==t.colWidths.length ||
          t.rows.some(r=>r.length!==1 && r.length!==t.headers.length) ||
          Math.abs(t.w-t.colWidths.reduce((a,b)=>a+b,0))>0.005001 ||
          Math.abs(t.h-t.rows.length*t.rowH-t.headerH-(t.title?4.6:0))>0.005001)
        addIssue('TABLE_GRID',{id:t.id,sheet:sheet.sheetNumber});
      if (!boxInsideFrame(t, frame)) {
        outOfBounds++;
        addIssue('TABLE_OUT_OF_FRAME', { sheetNumber: sheet.sheetNumber, tableId: t.id, box: { x: t.x, y: t.y, w: t.w, h: t.h } });
      }
    }

    // Check checked labels lie inside frame AND have zero pairwise AABB overlaps.
    const checkedLabels = sheet.labels ?? [];
    for(const [j,t] of sheet.tables.entries()){
      if(aabbOverlaps(t,sheet.titleBlockMm) || sheet.tables.slice(0,j).some(v=>aabbOverlaps(v,t)) ||
          checkedLabels.some(l=>aabbOverlaps(l,t))) {
        labelOverlaps++;
        addIssue('TABLE_OVERLAP',{sheet:sheet.sheetNumber,id:t.id,labels:checkedLabels.filter(l=>aabbOverlaps(l,t)).map(l=>l.id)});
      }
    }
    for (const l of checkedLabels) {
      if (l.checked!==true || !Number.isFinite(l.fontMm) || !(l.w>0 && l.h>0 && l.fontMm>0))
        addIssue('LABEL_METRICS',{id:l.id,sheet:sheet.sheetNumber});
      if (!boxInsideFrame(l, frame)) {
        outOfBounds++;
        addIssue('LABEL_OUT_OF_FRAME', { sheetNumber: sheet.sheetNumber, labelId: l.id, text: l.text });
      }
    }
    for (let i = 0; i < checkedLabels.length; i++) {
      for (let j = i + 1; j < checkedLabels.length; j++) {
        if (aabbOverlaps(checkedLabels[i], checkedLabels[j])) {
          labelOverlaps++;
          addIssue('LABEL_OVERLAP', {
            sheetNumber: sheet.sheetNumber,
            kind: sheet.kind,
            first: { id: checkedLabels[i].id, text: checkedLabels[i].text },
            second: { id: checkedLabels[j].id, text: checkedLabels[j].text }
          });
        }
      }
    }

    // The rendered sheet must retain both annotation and actual dimension ink.
    if(sheet.dimensions.length && !sheet.primitives.lines.some(l=>l.layer==='DIMENSION' && l.style==='tick'))
      addIssue('DIMENSION_MARKS',{sheetNumber:sheet.sheetNumber});
    // Check every dimension annotation matches its numeric endpoints.
    for (const d of sheet.dimensions ?? []) {
      const span = round3(d.endMm - d.startMm);
      if (!Number.isFinite(span) || !Number.isFinite(d.valueMm) || d.valueMm <= 0 ||
          d.valueMm!==span || d.text!==mmText(span) || !checkedLabels.some(l=>l.kind==='dimension' &&
            l.text===d.text && l.x===d.labelBox?.x && l.y===d.labelBox?.y)) {
        addIssue('DIMENSION_VALUE_MISMATCH', { sheetNumber: sheet.sheetNumber, chainId: d.chainId, expected: span, actual: d.valueMm });
      }
    }

    if (sheet.kind === 'module') {
      const assemblyId = sheet.sourceCoverage?.assemblyId;
      const asm = recipe.assemblies.find(a => a.id === assemblyId);
      if (!asm || coveredModuleIds.has(assemblyId)) addIssue('MODULE_ID_INVALID', { assemblyId });
      else {
        coveredModuleIds.add(assemblyId);
        verifyModuleSheet(moduleStock(recipe,asm,expectedByIdentity,sheet,addIssue), recipe.frontFacing, sheet, addIssue);
      }
    }
    if (sheet.kind==='drilling') {
      const {profileIndex,part}=sheet.sourceCoverage??{};
      const card=pack.sheets[idx-part];
      if (!Number.isSafeInteger(part)||part<1||sheet.sourceCoverage.kind!=='drilling'||card?.kind!=='panel'||
          card.sourceCoverage?.profileIndex!==profileIndex || !sheet.tables.length || sheet.tables.length>2 ||
          sheet.tables.some(t=>!t.id.startsWith('panel-'+profileIndex+'-bores-')))
        addIssue('CARD_CONTINUATION',{sheetNumber:sheet.sheetNumber});
    }
    if(sheet.kind==='machining') {
      const {profileIndex,part}=sheet.sourceCoverage;
      const card=pack.sheets.find(s=>s.kind==='panel'&&s.sourceCoverage.profileIndex===profileIndex);
      const prefix='panel-'+profileIndex+'-';
      if(!card||sheet.sourceCoverage.kind!=='machining'||sheet.tables.length!==1||
         ![prefix+'machining',prefix+'webs'].includes(sheet.tables[0].id)||
         sheet.title!=='Обработка   /   Поз. '+card.sourceCoverage.positions.join(', ')+'   ·   '+part||
         part!==pack.sheets.slice(0,idx+1).filter(s=>s.kind==='machining'&&s.sourceCoverage.profileIndex===profileIndex).length)
        addIssue('CARD_MACHINING_CONTINUATION');
    }
    if (sheet.kind === 'panel') {
      const cov = sheet.sourceCoverage ?? {};
      const ids = Array.isArray(cov.panelIdentities) ? cov.panelIdentities : [];
      const positions = [...new Set(ids.map(id=>expectedByIdentity.get(id)?.artPos))];
      const positionCell = sheet.tables.find(t=>t.id==='panel-'+cov.profileIndex+'-info')?.rows?.[0]?.[1];
      if (!same(cov.positions,positions) || !positionCell?.startsWith(positions.join(', ')+'  ('))
        addIssue('CARD_POSITION_MISMATCH',{sheetNumber:sheet.sheetNumber});
      if (!same(profiles.get(cov.profileIndex),ids)) addIssue('BOM_PROFILE_MISMATCH',{sheetNumber:sheet.sheetNumber});
      if (cov.qty !== ids.length || ids.length === 0) {
        addIssue('PANEL_SHEET_QTY_MISMATCH', { sheetNumber: sheet.sheetNumber, qty: cov.qty, identities: ids.length });
      }
      for (const id of ids) {
        if (coveredPanelSheetIds.has(id)) {
          addIssue('PANEL_SHEET_DUPLICATE_IDENTITY', { sheetNumber: sheet.sheetNumber, identity: id });
        }
        coveredPanelSheetIds.set(id, sheet);
        const exp = expectedByIdentity.get(id);
        if (!exp) {
          addIssue('PANEL_SHEET_UNKNOWN_IDENTITY', { sheetNumber: sheet.sheetNumber, identity: id });
          continue;
        }
        const supplements=pack.sheets.filter(s=>s.kind==='drilling'&&s.sourceCoverage?.profileIndex===cov.profileIndex);
        const overflow=pack.sheets.filter(s=>s.kind==='machining'&&s.sourceCoverage?.profileIndex===cov.profileIndex);
        checkCard(sheet, exp, addIssue, options.shopProfile, supplements,overflow,recipe);
        if (!matchBoreList(exp.bores, cov.bores)) {
          addIssue('PANEL_SHEET_BORES_MISMATCH', {
            sheetNumber: sheet.sheetNumber,
            identity: id,
            expectedCount: exp.bores.length,
            actualCount: cov.bores?.length ?? 0
          });
        }
        const windows=exp.grooves.filter(g=>g.through);
        const contours=sheet.primitives.rects.filter(r=>r.cutoutSign);
        if (contours.length!==windows.length) addIssue('CUTOUT_CARD_COUNT');
        for (const g of windows) {
          const r=contours.find(r=>r.cutoutSign===g.sign);
          const cross=g.centerMm-g.widthMm/2,run=g.endMm-g.startMm;
          const [x,y,w,h]=g.axis===0?[g.startMm,cross,run,g.widthMm]:[cross,g.startMm,g.widthMm,run];
          const sc=sheet.scaleRatio;
          const [u,v,a,b]=cov.rotated?[y,exp.finishedLengthMm-x-w,h,w]:[x,y,w,h];
          if (!r || ![r.x-cov.originX-u*sc,r.y-cov.botY+(v+b)*sc,r.w-a*sc,r.h-b*sc]
            .every(delta=>Math.abs(delta)<0.012)) addIssue('CUTOUT_CARD_GEOMETRY');
        }
        if (!matchGrooveList(exp.grooves, cov.grooves)) {
          addIssue('PANEL_SHEET_GROOVES_MISMATCH', {
            sheetNumber: sheet.sheetNumber,
            identity: id,
            expectedCount: exp.grooves.length,
            actualCount: cov.grooves?.length ?? 0
          });
        }
      }
    }
  }

  for (const asm of recipe.assemblies) {
    if (!compact && !coveredModuleIds.has(asm.id)) {
      addIssue('MISSING_MODULE_SHEET', { assemblyId: asm.id });
    }
  }

  if (pack.includePanelSheets) {
    for (const id of expectedByIdentity.keys()) {
      if (!coveredPanelSheetIds.has(id)) {
        addIssue('MISSING_PANEL_SHEET', { identity: id });
      }
    }
  }

  return {
    ok: issues.length === 0,
    sheetCount: pack.sheets.length,
    panelCount: expectedByIdentity.size,
    uniquePanelSheets: pack.sheets.filter(s => s.kind === 'panel').length,
    expectedBoardAreaM2,
    expectedBandLengthMm,
    expectedBoresTotal,
    expectedGroovesTotal,
    labelOverlaps,
    outOfBounds,
    nonStandardScales,
    issues,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
}
