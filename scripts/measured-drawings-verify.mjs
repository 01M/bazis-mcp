// Independent pure zero-dependency verifier for ESKD 2D drawing packs.
// Kept strictly separate from scripts/measured-drawings-model.mjs so the builder
// can never self-approve missing panels, bores, grooves, non-standard scales,
// out-of-frame geometry, or colliding dimension labels.

import { isStandardDrawingScale } from './gost-rules.mjs';
import { drawerSlots, panelSemantics } from './measured-panel-semantics.mjs';

const EPS = 0.05;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const round3 = v => Math.round(v * 1000) / 1000;

function expectedCutSizeMm(panel) {
  let cutLen = panel.faceSizeMm[0];
  let cutWid = panel.faceSizeMm[1];
  const isSide = panel.localZ[0] !== 0;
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
      out.push({ x, y, z, d: round3(b.d), t: round3(b.t), kindLabel });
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

function matchBoreList(expected, actual) {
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
      (!e.through || (a.sign===e.sign && a.startMm===e.startMm && a.endMm===e.endMm)) &&
      Math.abs(a.centerMm - e.centerMm) <= EPS &&
      Math.abs(a.widthMm - e.widthMm) <= EPS &&
      Math.abs(a.depthMm - e.depthMm) <= EPS
    );
    if (idx < 0) return false;
    used[idx] = true;
  }
  return true;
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
  const dimensions = sheet.dimensions ?? [];
  const labels = sheet.labels ?? [];
  if (dimensions.length !== 3 || labels.filter(l => l.kind === 'dimension').length !== 3)
    issue('MODULE_DIMENSION_COUNT');
  for (const [i, axis] of ['w', 'h', 'd'].entries()) {
    const expected = round3(hi[i] - lo[i]);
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
  const rear = p => (frontFacing === '+Z' ? p.worldMinMm[2] - lo[2] : hi[2] - p.worldMaxMm[2]) * scale;
  for (const p of asm.panels) {
    const layer = p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR';
    const x = originX + (p.worldMinMm[0] - lo[0]) * scale;
    const y = frontBotY - (p.worldMaxMm[1] - lo[1]) * scale;
    const z = rear(p);
    const [w, h, d] = p.worldMaxMm.map((v, i) => (v - p.worldMinMm[i]) * scale);
    if (!take(layer, x, y, w, h) || !take(layer, sideOriginX + z, y, d, h) ||
        !take(layer, x, topViewY + z, w, d)) issue('MODULE_PANEL_PROJECTION', { identity: p.identity });
    if (p.panelId !== 'countertop') continue;
    for (const g of p.grooves ?? []) {
      if (g.through && !take('CONTOUR', originX + (g.worldMinMm[0] - lo[0]) * scale, topViewY + rear(g),
        (g.worldMaxMm[0] - g.worldMinMm[0]) * scale, (g.worldMaxMm[2] - g.worldMinMm[2]) * scale, g.sign))
        issue('MODULE_WINDOW_PROJECTION', { sign: g.sign });
    }
  }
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

function verifyDoorSymbols(recipe, sheets, kinematics, addIssue) {
  const overviews = sheets.filter(s => s.kind === 'overview');
  if (overviews.length !== 1) return addIssue('OVERVIEW_COUNT');
  const sheet = overviews[0], scale = sheet.scaleRatio;
  const { originX, frontBottomY, planTopY } = sheet.sourceCoverage ?? {};
  if (![originX, frontBottomY, planTopY, scale].every(Number.isFinite) || scale <= 0 ||
      typeof sheet.scale !== 'string' || scale !== 1 / Number(sheet.scale.split(':')[1])) return addIssue('OVERVIEW_LAYOUT');
  const lines = (sheet.primitives?.lines ?? []).filter(l => l.layer === 'KINEMATICS');
  const arcs = sheet.primitives?.arcs ?? [];
  const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) <= 0.005001;
  let expectedLines = 0, expectedArcs = 0;
  for (const asm of recipe.assemblies) {
    const slots = drawerSlots(asm.spec);
    for (const p of asm.panels) {
      const { role, hingeSide } = panelSemantics(p, slots);
      if (role !== 'door') continue;
      const left = hingeSide === 'left', identity = p.identity;
      const lo = p.worldMinMm, hi = p.worldMaxMm;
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
      const angle = expectedDoorAngle(p, hingeSide, asm, kinematics);
      if (angle === null) continue;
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
  const receiptArtPos = new Map();
  if (options.receipt?.inspection?.assemblies) {
    for (const asm of options.receipt.inspection.assemblies) {
      for (const p of asm.panels ?? []) {
        if (typeof p.identity === 'string' && typeof p.articlePosition === 'string' && p.articlePosition.trim()) {
          receiptArtPos.set(p.identity, p.articlePosition.trim());
        }
      }
    }
  }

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
        artPos: receiptArtPos.get(p.identity)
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
    if (Math.abs(bp.cutLengthMm - exp.cutLengthMm) > EPS || Math.abs(bp.cutWidthMm - exp.cutWidthMm) > EPS) {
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

  verifyDoorSymbols(recipe, pack.sheets, options.kinematics, addIssue);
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
