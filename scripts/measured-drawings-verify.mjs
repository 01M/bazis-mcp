// Independent pure zero-dependency verifier for ESKD 2D drawing packs.
// Kept strictly separate from scripts/measured-drawings-model.mjs so the builder
// can never self-approve missing panels, bores, grooves, non-standard scales,
// out-of-frame geometry, or colliding dimension labels.

import { isStandardDrawingScale } from './gost-rules.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { verifyDrawingInventory } from './drawing-inventory.mjs';
import { checkedReceiptPositions } from './measured-receipt-positions.mjs';
import { drawerSlots, panelSemantics } from './measured-panel-semantics.mjs';

const EPS = 0.05;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const round3 = v => Math.round(v * 1000) / 1000;

function expectedCutSizeMm(panel) {
  let cutLen = panel.faceSizeMm[0];
  let cutWid = panel.faceSizeMm[1];
  const isSide = panel.frontAxis === 0 ? panel.localX[0] !== 0 : panel.localZ[0] !== 0;
  for (const band of panel.bands ?? []) {
    if (!band.clipPanel) continue;
    if (band.edge === 'left' || band.edge === 'right') cutLen -= band.thicknessMm;
    else if (band.edge === 'bottom' || band.edge === 'top') cutWid -= band.thicknessMm;
    else if (band.edge === 'front') {
      if (isSide) cutLen -= band.thicknessMm;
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
      out.push({ x, y, z, dx:dot(b.axis,panel.localX), dy:dot(b.axis,panel.localY), dz,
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
      a.axis === e.axis && a.through===e.through &&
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
  if (dimensions.length !== 3 || labels.filter(l => l.kind === 'dimension').length !== 3)
    issue('MODULE_DIMENSION_COUNT');
  for (const [i, axis] of ['w', 'h', 'd'].entries()) {
    const k = [width, 1, depth][i];
    const expected = round3(hi[k] - lo[k]);
    const d = dimensions.find(item => item.chainId === `mod-${asm.id}-${axis}`);
    const printed = String(Math.round(expected * 10) / 10).replace('.', ',');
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
  const rear = p => (positive ? p.worldMinMm[depth] - lo[depth] : hi[depth] - p.worldMaxMm[depth]) * scale;
  const left = p => originX + (asm.quarterTurn === 1 ? hi[2] - p.worldMaxMm[2] : p.worldMinMm[width] - lo[width]) * scale;
  const extent = (p, i) => (p.worldMaxMm[i] - p.worldMinMm[i]) * scale;
  const slots = drawerSlots(asm.spec);
  const lines = (sheet.primitives?.lines ?? []).filter(l => l.layer === 'KINEMATICS');
  let expectedLines = 0;
  for (const p of asm.panels) {
    const layer = p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR';
    const x = left(p);
    const y = frontBotY - (p.worldMaxMm[1] - lo[1]) * scale;
    const z = rear(p);
    const [w, h, d] = [width, 1, depth].map(i => extent(p, i));
    if (!take(layer, x, y, w, h) || !take(layer, sideOriginX + z, y, d, h) ||
        !take(layer, x, topViewY + z, w, d)) issue('MODULE_PANEL_PROJECTION', { identity: p.identity });
    if (panelSemantics(p, slots).hingeSide === 'top') {
      expectedLines += 2;
      if (!liftSymbolMatches(lines, p.identity, x, y, w, h)) issue('MODULE_LIFT_SYMBOL', { identity: p.identity });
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
  for (const [chainId,size] of [['ov-total-x',width],['ov-depth',depth]]) {
    const dims = sheet.dimensions.filter(d => d.chainId === chainId);
    if (dims.length !== 1 || dims[0].startMm !== 0 || dims[0].endMm !== size || dims[0].text !== mmText(size))
      addIssue('CORNER_PLAN_DIMENSION', {chainId});
  }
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
      if (asm.quarterTurn) {
        // A side-on leaf has no front triangle. Determine its rear pivot
        // from the world hinge endpoint and the physical opening direction.
        if (angle === null) continue;
        const plus = asm.frontFacing === '+X';
        const hingeZ = (left === (asm.quarterTurn === 1) ? hi : lo)[2];
        const cx = originX + (plus ? lo : hi)[0] * scale;
        const cy = planTopY + (recipe.frontFacing === '+Z' ? hingeZ : recipe.projectBoundsMm.depth-hingeZ) * scale;
        const span = (hi[2] - lo[2]) * scale;
        if (plus) right = Math.max(right, lo[0] + hi[2] - lo[2]);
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
      const rear = recipe.frontFacing === '+Z' ? lo[2] : recipe.projectBoundsMm.depth - hi[2];
      const arc = arcs.find(a => a.doorId === identity);
      if (!arc || arc.layer !== 'KINEMATICS' || !close(arc.cx, hinge) ||
          !close(arc.cy, planTopY + rear * scale) || !close(arc.r, (hi[0] - lo[0]) * scale) ||
          arc.startDeg !== (left ? 0 : 180 - angle) || arc.endDeg !== (left ? angle : 180)) {
        addIssue('DOOR_SWEEP_MISMATCH', { identity });
      }
    }
  }
  if (arcs.length !== expectedArcs || lines.length !== expectedLines) addIssue('DOOR_SYMBOL_COUNT');
  verifyBandLegend(sheet, bands, originX + right*scale, addIssue);
  if (recipe.corner) verifyCornerPlan(recipe, sheet, addIssue);
}

const mmText = v => String(Math.round(v*10)/10).replace('.', ',');
const onPaper = v => Math.round(v*100)/100;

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
    same(a.edges,b.edges) && same(x.mitreCuts??[],y.mitreCuts??[]) &&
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

function checkCard(sheet, exp, addIssue) {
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
  const summary = edges.map(([label,b])=>label+'('+mmText(b.thicknessMm)+')').join(', ') || '—';
  const marks = sheet.primitives.lines.filter(l=>l.layer==='GROOVE');
  const top = onPaper(y-onPaper(h*sc)), right = onPaper(x+onPaper(w*sc));
  const mark = {L1:[x,y-1.4,right,y-1.4], L2:[x,top+1.4,right,top+1.4],
    W1:[x+1.4,top,x+1.4,y], W2:[right-1.4,top,right-1.4,y]};
  if (c.bandSummary !== summary || info?.[3]?.[1] !== summary || marks.length !== edges.length ||
      edges.some(([label])=>!marks.some(l=>same([l.x1,l.y1,l.x2,l.y2],mark[label]?.map(onPaper)))))
    issue('CARD_BAND_MISMATCH');

  // Check the physical rectangles, including stopped blind slots. A through
  // window also has its own signed projection check below.
  const grooves = sheet.primitives.rects.filter(r=>r.layer==='GROOVE');
  const project = (u,v) => rotated ? [v,round3(L-u)] : [u,v];
  for (const g of exp.grooves.filter(g=>!g.through)) {
    const corner = (along,cross) => g.axis===0 ? project(along,cross) : project(cross,along);
    const [u,v] = corner(g.startMm,g.centerMm-g.widthMm/2);
    const [a,b] = corner(g.endMm,g.centerMm+g.widthMm/2);
    const idx = grooves.findIndex(r=>Math.abs(r.x-x-Math.min(u,a)*sc)<=0.005001 &&
      Math.abs(r.y-y+Math.max(v,b)*sc)<=0.005001 && Math.abs(r.w-Math.abs(u-a)*sc)<=0.010001 &&
      Math.abs(r.h-Math.abs(v-b)*sc)<=0.010001);
    if (idx<0) issue('CARD_GROOVE_GEOMETRY');
    else grooves.splice(idx,1);
  }
  if (grooves.length) issue('CARD_GROOVE_GEOMETRY');

  // Match each table row, physical centre and edge-bore travel exactly once.
  const tables = sheet.tables.filter(t=>/^panel-\d+-bores(?:-[12])?$/.test(t.id));
  const rows = tables.flatMap(t=>t.rows).filter(r=>r.length>1);
  const circles = sheet.primitives.circles.filter(v=>v.layer.startsWith('BORE_'));
  const paths = sheet.primitives.lines.filter(v=>v.layer==='BORE_EDGE');
  const indices = new Set();
  if (!tables.length || c.boreCount !== exp.bores.length ||
      (exp.bores.length && tables.some(t=>!same(t.headers,['№','Ø','H','X','Y','Z','Тип'])))) issue('CARD_BORE_TABLE');
  for (const hole of exp.bores) {
    const [u,v] = project(hole.x,hole.y);
    const [cx,cy] = [onPaper(x+u*sc),onPaper(y-v*sc)];
    const through = hole.kindLabel==='скв.', edge = hole.kindLabel==='торц.';
    const fields = [mmText(hole.d),through?'скв.':mmText(hole.t),mmText(u),mmText(v),mmText(hole.z),hole.kindLabel];
    const idx = rows.findIndex(r=>same(r.slice(1),fields));
    const index = idx < 0 ? NaN : Number(rows.splice(idx,1)[0][0]);
    if (!Number.isInteger(index) || index<1 || index>exp.bores.length || indices.has(index)) issue('CARD_BORE_TABLE');
    indices.add(index);
    const layer = edge?'BORE_EDGE':through?'BORE_THROUGH':'BORE_FACE';
    const radius = edge?0.7:Math.max(0.9,onPaper(hole.d*sc/2));
    for (const r of through?[radius,onPaper(radius*0.55)]:[radius]) {
      const k = circles.findIndex(p=>p.cx===cx && p.cy===cy && p.r===r && p.layer===layer);
      if (k<0) issue('CARD_BORE_GEOMETRY');
      else circles.splice(k,1);
    }
    if (edge) {
      const [du,dv] = rotated ? [hole.dy,-hole.dx] : [hole.dx,hole.dy];
      const k = paths.findIndex(p=>p.x1===cx && p.y1===cy &&
        p.x2===onPaper(x+(u+du*hole.t)*sc) && p.y2===onPaper(y-(v+dv*hole.t)*sc));
      if (k<0) issue('CARD_BORE_GEOMETRY');
      else paths.splice(k,1);
    }
  }
  if (rows.length) issue('CARD_BORE_TABLE');
  if (circles.length || paths.length) issue('CARD_BORE_GEOMETRY');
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
  const receiptArtPos = checkedReceiptPositions(recipe, options.receipt, issues);

  const expectedByIdentity = new Map();
  let expectedBoardAreaM2 = 0;
  let expectedBandLengthMm = 0;
  let expectedBoresTotal = 0;
  let expectedGroovesTotal = 0;

  for (const asm of recipe.assemblies) {
    for (const p of asm.panels ?? []) {
      const [cutLen, cutWid] = expectedCutSizeMm(p);
      const areaM2 = round3((cutLen * cutWid) / 1e6);
      expectedBoardAreaM2 = round3(expectedBoardAreaM2 + areaM2);
      for (const b of p.bands ?? []) {
        expectedBandLengthMm = round3(expectedBandLengthMm + b.lengthMm);
      }
      const bores = expectedLocalBores(p, asm.blockOriginMm, recipe.fittings);
      expectedBoresTotal += bores.length;
      expectedGroovesTotal += (p.grooves ?? []).length;
      expectedByIdentity.set(p.identity, {
        panel:p, block:asm.blockOriginMm, edges:expectedEdges(p,asm.blockOriginMm,false),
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
    if (bp.assemblyId !== exp.assemblyId || bp.material !== exp.material || bp.frontFace !== p.frontFace ||
        bp.textureOrientation !== exp.texture || bp.coreThicknessMm !== exp.core ||
        bp.finishedLengthMm !== exp.finishedLengthMm || bp.finishedWidthMm !== exp.finishedWidthMm ||
        bp.finishedThicknessMm !== exp.finishedThicknessMm ||
        !same(bp.bands,p.bands??[]) || !same(bp.plastics,p.plastics??[]) ||
        !same(bp.grooves,exp.grooves) || !same(bp.mitreCuts,p.mitreCuts??[]) ||
        (p.curve?.id !== undefined && p.curve.id !== p.panelId) ||
        !same(bp.curve,p.curve??null) || !matchBoreList(exp.bores,bp.bores,true))
      addIssue('BOM_PROFILE_MISMATCH',{identity:bp.identity});
    if (![bp.cutLengthMm,bp.cutWidthMm].every(Number.isFinite) ||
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

  const actualBoardAreaM2 = Number(pack.bom?.totals?.totalBoardAreaM2);
  if (!Number.isFinite(actualBoardAreaM2) || Math.abs(actualBoardAreaM2 - expectedBoardAreaM2) > 0.005) {
    addIssue('BOM_BOARD_AREA_MISMATCH', { expected: expectedBoardAreaM2, actual: actualBoardAreaM2 });
  }
  const actualBandLenMm = Number(pack.bom?.totals?.totalBandLengthMm);
  if (!Number.isFinite(actualBandLenMm) || Math.abs(actualBandLenMm - expectedBandLengthMm) > 0.5) {
    addIssue('BOM_BAND_LENGTH_MISMATCH', { expected: expectedBandLengthMm, actual: actualBandLenMm });
  }
  const expectedFittings = (recipe.fittings ?? []).length;
  const hwQtySum = (pack.bom?.hardware ?? []).reduce((s, h) => s + (Number(h.qty) || 0), 0);
  if (hwQtySum !== expectedFittings) {
    addIssue('BOM_HARDWARE_COUNT_MISMATCH', { expected: expectedFittings, actual: hwQtySum });
  }

  const profiles = checkProfiles(pack,expectedByIdentity,addIssue);
  const bands = verifyDrawingInventory(recipe, pack, addIssue, expectedByIdentity);
  verifyDoorSymbols(recipe, pack.sheets, options.kinematics, addIssue, bands);
  const views=pack.sheets.filter(s=>s.kind==='views');
  if (views.length!==1 || !views[0].primitives.lines.length ||
      views[0].primitives.lines.some(l=>Math.max(l.y1,l.y2)>views[0].titleBlockMm.y && l.layer!=='TITLEBLOCK' && ['KINEMATICS','CONTOUR'].includes(l.layer)))
    addIssue('VIEWS_FRAME');
  const cuts=pack.cutting;
  const maps=pack.sheets.filter(s=>s.kind==='cutting');
  if (options.shopProfile?.sheetSizeMm && !cuts) addIssue('MISSING_CUTTING');
  if (cuts) {
    const {lengthMm:L,widthMm:W,kerfMm:k,trimMm:t,sheets}=cuts;
    const profile=options.shopProfile, size=profile?.sheetSizeMm;
    if (![L,W,k,t].every(n=>Number.isFinite(n)&&n>=0) || Math.min(L,W)<=2*t ||
        (size && (L!==(size.lengthMm??size[0]) || W!==(size.widthMm??size[1]) ||
          k!==(profile.kerfMm??0) || t!==(profile.trimMm??0)))) addIssue('CUT_STOCK');
    const remaining=new Map(expectedByIdentity);
    let used=0;
    for (const [i,sheet] of sheets.entries()) {
      const map=maps[i], cov=map?.sourceCoverage;
      const rects=map?.primitives.rects.filter(r=>r.layer==='CUT_PART')??[];
      if (!map || !cov || !(cov.x>=map.frameMm.x && cov.y>=map.frameMm.y &&
          cov.x+L*map.scaleRatio<=map.frameMm.x+map.frameMm.w &&
          cov.y+W*map.scaleRatio<=map.titleBlockMm.y)) addIssue('CUT_FRAME');
      if (!sheet.parts.length || rects.length!==sheet.parts.length || cov?.index!==i) addIssue('CUT_MAP');
      for (const [j,p] of sheet.parts.entries()) {
        const e=remaining.get(p.identity);
        const grain=profile?.grainByMaterial?.[e?.material] ?? profile?.grain ?? (e?.texture===0?'y':e?.texture===1?'x':'none');
        if (!e || sheet.material!==e.material || sheet.thicknessMm!==e.core ||
            typeof p.rotate!=='boolean' || (grain!=='none' && (grain==='y')!==p.rotate) ||
            p.w!==(p.rotate?e.cutWidthMm:e.cutLengthMm) || p.h!==(p.rotate?e.cutLengthMm:e.cutWidthMm))
          addIssue('CUT_PART',{identity:p.identity});
        remaining.delete(p.identity);
        used+=p.w*p.h;
        if (![p.x,p.y,p.w,p.h].every(Number.isFinite) || Math.min(p.w,p.h)<=0 || p.x<t || p.y<t ||
            p.x+p.w>L-t+1e-7 || p.y+p.h>W-t+1e-7) addIssue('CUT_BOUNDS');
        for (const q of sheet.parts.slice(0,j)) {
          if (Math.max(q.x-p.x-p.w,p.x-q.x-q.w,q.y-p.y-p.h,p.y-q.y-q.h)<k-1e-7)
            addIssue('CUT_OVERLAP',{identity:p.identity,other:q.identity});
        }
        const r=rects[j], sc=map?.scaleRatio;
        if (!r || ![r.x-cov?.x-p.x*sc,r.y-cov?.y-p.y*sc,r.w-p.w*sc,r.h-p.h*sc]
          .every(v=>Math.abs(v)<0.006)) addIssue('CUT_RENDER');
      }
    }
    const waste=sheets.length?Math.round((1-used/(L*W*sheets.length))*10000)/100:0;
    if (remaining.size || maps.length!==sheets.length || sheets.length!==cuts.sheetCount ||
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
    const requiresScale = ['cutting','views'].includes(sheet.kind) || sheet.kind === 'overview' || sheet.kind === 'sections' || sheet.kind === 'module' || sheet.kind === 'panel';
    if (requiresScale) {
      if (typeof sheet.scale !== 'string' || !isStandardDrawingScale(sheet.scale)) {
        nonStandardScales++;
        addIssue('NON_STANDARD_ESKD_SCALE', { sheetNumber: sheet.sheetNumber, kind: sheet.kind, scale: sheet.scale });
      }
    }

    const frame = sheet.frameMm;
    const [paperW, paperH] = sheet.paperMm ?? [0, 0];

    // Check finite coordinates and sheet bounds on primitives.
    const checkPt = (x, y, tag) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < -0.5 || y < -0.5 || x > paperW + 0.5 || y > paperH + 0.5) {
        outOfBounds++;
        addIssue('PRIMITIVE_OUT_OF_BOUNDS', { sheetNumber: sheet.sheetNumber, tag, x, y });
      }
    };
    for (const l of sheet.primitives?.lines ?? []) {
      checkPt(l.x1, l.y1, 'line');
      checkPt(l.x2, l.y2, 'line');
    }
    for (const r of sheet.primitives?.rects ?? []) {
      checkPt(r.x, r.y, 'rect');
      checkPt(r.x + r.w, r.y + r.h, 'rect');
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
      if (!boxInsideFrame(t, frame)) {
        outOfBounds++;
        addIssue('TABLE_OUT_OF_FRAME', { sheetNumber: sheet.sheetNumber, tableId: t.id, box: { x: t.x, y: t.y, w: t.w, h: t.h } });
      }
    }

    // Check checked labels lie inside frame AND have zero pairwise AABB overlaps.
    const checkedLabels = (sheet.labels ?? []).filter(l => l.checked);
    for (const l of checkedLabels) {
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

    // Check every dimension annotation matches its numeric endpoints.
    for (const d of sheet.dimensions ?? []) {
      const span = round3(d.endMm - d.startMm);
      if (!Number.isFinite(d.valueMm) || d.valueMm <= 0 || Math.abs(d.valueMm - span) > EPS) {
        addIssue('DIMENSION_VALUE_MISMATCH', { sheetNumber: sheet.sheetNumber, chainId: d.chainId, expected: span, actual: d.valueMm });
      }
    }

    if (sheet.kind === 'module') {
      const assemblyId = sheet.sourceCoverage?.assemblyId;
      const asm = recipe.assemblies.find(a => a.id === assemblyId);
      if (!asm || coveredModuleIds.has(assemblyId)) addIssue('MODULE_ID_INVALID', { assemblyId });
      else {
        coveredModuleIds.add(assemblyId);
        verifyModuleSheet(asm, recipe.frontFacing, sheet, addIssue);
      }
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
        checkCard(sheet, exp, addIssue);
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
          const x=g.startMm,y=g.centerMm-g.widthMm/2,w=g.endMm-x,h=g.widthMm;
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
    if (!coveredModuleIds.has(asm.id)) {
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
