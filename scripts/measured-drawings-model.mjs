import {computePanelCutSizeMm} from './panel-finish-geometry.mjs';
export {computePanelCutSizeMm};
import {planSheetCuts} from './measured-cutting.mjs';
// Deterministic zero-dependency ESKD 2D drawing pack builder (GOST 2.302-68 scales,
// GOST 2.104 sheet frames/title blocks, A3/A4 assembly album, vertical sections,
// module sheets with isometric callouts, collision-free panel drilling/machining cards,
// and material/hardware BOM). Runs inside the source-only mutation sandbox.
// Never certifies engineering, blank sizes, attachment or production approval.

import { isStandardDrawingScale } from './gost-rules.mjs';
import { drawerSlots, panelSemantics } from './measured-panel-semantics.mjs';
import { linearAssembly } from './measured-corner.mjs';

export const DRAWINGS_SCHEMA_VERSION = 1;

export const PAPER_FORMATS_MM = Object.freeze({
  A3: Object.freeze({ name: 'A3', widthMm: 420, heightMm: 297, titleBlockW: 185, titleBlockH: 42 }),
  A4: Object.freeze({ name: 'A4', widthMm: 297, heightMm: 210, titleBlockW: 145, titleBlockH: 34 })
});

// Official GOST 2.302-68 reduction scales (largest to smallest).
const REDUCTION_SCALES = Object.freeze([
  { label: '1:1', ratio: 1 },
  { label: '1:2', ratio: 1 / 2 },
  { label: '1:2.5', ratio: 1 / 2.5 },
  { label: '1:4', ratio: 1 / 4 },
  { label: '1:5', ratio: 1 / 5 },
  { label: '1:10', ratio: 1 / 10 },
  { label: '1:15', ratio: 1 / 15 },
  { label: '1:20', ratio: 1 / 20 },
  { label: '1:25', ratio: 1 / 25 },
  { label: '1:40', ratio: 1 / 40 },
  { label: '1:50', ratio: 1 / 50 },
  { label: '1:75', ratio: 1 / 75 },
  { label: '1:100', ratio: 1 / 100 },
  { label: '1:200', ratio: 1 / 200 }
]);

const SECTION_LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'И', 'К', 'Л', 'М', 'Н'];
const EPS = 0.001;

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

export function fmtMm(v) {
  const r = Math.round(v * 10) / 10;
  if (Math.abs(r - Math.round(r)) < 1e-6) return String(Math.round(r));
  return r.toFixed(1).replace('.', ',');
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function baseMaterial(name) {
  return String(name ?? '').split(/[\r\n]/)[0].trim() || 'Не задан';
}

function materialCode(name) {
  const parts = String(name ?? '').split(/\r\n?|\n/);
  return parts.length > 1 ? parts[1].trim() : '';
}

function catalogLabel(name, code = materialCode(name)) {
  return (code ? code+' · ' : '') + baseMaterial(name);
}

function estimateTextWidthMm(text, fontMm) {
  const s = String(text ?? '');
  let units = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ('.,:;!|iIl1 '.includes(ch)) units += 0.38;
    else if ('MWЖШЩЮФ'.includes(ch.toUpperCase())) units += 0.78;
    else units += 0.6;
  }
  return round2(Math.max(fontMm * 0.8, units * fontMm) + 0.8);
}

export function boxesOverlap(a, b, pad = 0.35) {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

export function boxInside(inner, outer, eps = 0.05) {
  return (
    inner.x >= outer.x - eps &&
    inner.y >= outer.y - eps &&
    inner.x + inner.w <= outer.x + outer.w + eps &&
    inner.y + inner.h <= outer.y + outer.h + eps
  );
}

export function pickStandardScale(modelW, modelH, boxW, boxH) {
  if (!(modelW > 0) || !(modelH > 0) || !(boxW > 0) || !(boxH > 0)) {
    throw new RangeError('Expected positive finite dimensions for drawing scale selection');
  }
  for (const s of REDUCTION_SCALES) {
    if (modelW * s.ratio <= boxW + 1e-6 && modelH * s.ratio <= boxH + 1e-6) {
      if (!isStandardDrawingScale(s.label)) {
        throw new Error('Selected scale is not a GOST 2.302-68 standard scale: ' + s.label);
      }
      return s;
    }
  }
  return REDUCTION_SCALES[REDUCTION_SCALES.length - 1];
}


// Map every band on a panel to its exact local side: bottom(L1), top(L2), left(W1), right(W2).
export function resolvePanelBandSides(panel, blockOriginMm) {
  const result = { bottom: null, top: null, left: null, right: null };
  const [w, h] = panel.faceSizeMm;
  const origin = panel.panelOriginMm.map((v, i) => v + blockOriginMm[i]);
  for (const band of panel.bands ?? []) {
    let side = band.edge;
    if (side === 'front') {
      const axis = panel.frontAxis ?? 2;
      const offset = panel.frontPlaneZ - origin[axis];
      const high = span => Math.abs(span - offset) < Math.abs(offset);
      side = panel.localX[axis] ? (high(w * panel.localX[axis]) ? 'right' : 'left')
        : high(h * panel.localY[axis]) ? 'top' : 'bottom';
    }
    if (Object.hasOwn(result, side)) {
      result[side] = {
        edge: side,
        code: side === 'bottom' ? 'L1' : side === 'top' ? 'L2' : side === 'left' ? 'W1' : 'W2',
        thicknessMm: band.thicknessMm,
        sign: band.sign || String(band.thicknessMm),
        material: band.material,
        widthMm: band.widthMm,
        lengthMm: band.lengthMm,
        clipPanel: Boolean(band.clipPanel)
      };
    }
  }
  return result;
}

export function formatBandSummary(bandSides) {
  const codes = [];
  for (const key of ['bottom', 'top', 'left', 'right']) {
    const b = bandSides[key];
    if (b) codes.push(`${{bottom:'L1',top:'L2',left:'W1',right:'W2'}[key]}(${fmtMm(b.thicknessMm)})`);
  }
  return codes.length ? codes.join(', ') : '—';
}

// Project all calculated bores belonging to a panel into the panel's local X/Y/Z frame.
export function projectPanelLocalBores(panel, blockOriginMm, fittings) {
  const origin = panel.panelOriginMm.map((v, i) => v + blockOriginMm[i]);
  const bores = [];
  for (const f of fittings ?? []) {
    for (const b of f.bores ?? []) {
      if (b.panelId !== panel.identity) continue;
      const rel = b.at.map((v, i) => v - origin[i]);
      const x = round3(dot(rel, panel.localX));
      const y = round3(dot(rel, panel.localY));
      const z = round3(dot(rel, panel.localZ));
      const dx = round3(dot(b.axis, panel.localX));
      const dy = round3(dot(b.axis, panel.localY));
      const dz = round3(dot(b.axis, panel.localZ));
      const mode = b.calculatedDrillMode ?? b.drillMode;
      const isThrough = mode === 1;
      const isFace = Math.abs(dz) > 0.5;
      let kindLabel;
      let edgeSide = null;
      if (isThrough) {
        kindLabel = 'скв.';
      } else if (isFace) {
        kindLabel = dz > 0 ? 'лиц.' : 'тыл.';
      } else {
        kindLabel = 'торц.';
        if (Math.abs(dx) > 0.5) edgeSide = dx > 0 ? 'left' : 'right';
        else if (Math.abs(dy) > 0.5) edgeSide = dy > 0 ? 'bottom' : 'top';
      }
      bores.push({
        x, y, z, dx, dy, dz,
        d: round3(b.d),
        t: round3(b.t),
        drillMode: mode,
        isThrough,
        isFace,
        edgeSide,
        kindLabel,
        fittingId: f.fittingId || f.id || '',
        fittingKind: f.kind || ''
      });
    }
  }
  bores.sort((a, b) =>
    a.kindLabel.localeCompare(b.kindLabel) ||
    a.d - b.d ||
    a.t - b.t ||
    a.x - b.x ||
    a.y - b.y ||
    a.z - b.z
  );
  return bores.map((b, idx) => ({ ...b, index: idx + 1 }));
}

function panelProfileSignature(item) {
  const bands = ['bottom', 'top', 'left', 'right'].map(k => {
    const b = item.bandSides[k];
    return b ? [k, b.thicknessMm, b.widthMm, b.material, b.clipPanel, b.sign] : null;
  });
  const plastics = item.plastics.map(p => [p.side, p.materialWidthMm, p.thicknessMm, p.material, p.textureOrientation]);
  const grooves = (item.grooves ?? []).map(g => [
    g.sign, g.name, g.axis, g.centerMm, g.startMm, g.endMm, g.widthMm, g.depthMm, g.highFace, g.through, g.stopped
  ]);
  const mitres = (item.mitreCuts ?? []).map(m => [m.sign, m.name, m.axis, m.max, m.high, m.mirrorGroup]);
  const curve = item.curve ? [item.curve.kind, item.curve.radiusMm, item.curve.ccw, item.curve.direction] : null;
  const bores = item.bores.map(b => [b.x, b.y, b.z, b.dx, b.dy, b.dz, b.d, b.t, b.kindLabel]);
  return JSON.stringify({
    material: item.material,
    grain:item.textureOrientation,
    frontFace:item.frontFace,
    core: item.coreThicknessMm,
    finished: item.finishedThicknessMm,
    face: [item.finishedLengthMm, item.finishedWidthMm],
    cut: [item.cutLengthMm, item.cutWidthMm],
    bands,
    plastics,
    grooves,
    mitres,
    curve,
    bores
  });
}

function extractReceiptArtPos(receipt) {
  const map = new Map();
  if (receipt?.inspection?.assemblies) {
    for (const asm of receipt.inspection.assemblies) {
      for (const p of asm.panels ?? []) {
        if (typeof p.identity === 'string' && typeof p.articlePosition === 'string' && p.articlePosition.trim()) {
          map.set(p.identity, p.articlePosition.trim());
        }
      }
    }
  }
  return map;
}

const isFacade = panel => panel.role === 'door' || panel.role === 'drawer-facade';

// Historical recipes can lack an angle. Only a simple rotation of this leaf
// or an explicit per-door result supplies it. Aggregate counts cannot.
function drawingAngle(panel, side, assembly, kinematics) {
  const valid = value => Number.isFinite(value) && value >= 1 && value <= 180;
  if (panel.openingAngleDeg !== undefined) {
    if (!valid(panel.openingAngleDeg)) throw Error('Invalid opening angle on ' + panel.identity);
    return panel.openingAngleDeg;
  }
  const owners = (assembly.animatedBlocks ?? []).filter(b => b.panelIdentities.includes(panel.identity));
  const doors = Array.isArray(kinematics?.doors) ? kinematics.doors.filter(d => d.id === panel.identity) : [];
  if (owners.length > 1 || doors.length > 1) return null;
  const block = owners[0], door = doors[0];
  if (block && (block.panelIdentities.length !== 1 || block.animation.kind !== 'rotate' ||
      block.salonType !== (side === 'left' ? 'doorLeft' : 'doorRight') ||
      block.animation.axisStartMm || block.animation.axisEndMm || (block.animation.doorShiftMm ?? 0) !== 0)) return null;
  if (door && door.hingeSide !== undefined && door.hingeSide !== side) return null;
  if (door?.pivotOffsetMm !== undefined &&
      !(door.pivotOffsetMm?.length === 2 && door.pivotOffsetMm[0] === 0 && door.pivotOffsetMm[1] === 0)) return null;
  const angle = block?.animation.doorAngleDeg ?? door?.effectiveAngleDeg;
  return valid(angle) && (!door || door.effectiveAngleDeg === angle) ? angle : null;
}

export function computeDrawingBom(recipe, receipt = null, kinematics = null) {
  if (!recipe || !Array.isArray(recipe.assemblies) || recipe.assemblies.length === 0) {
    throw new TypeError('Expected compiled measured-draft recipe with non-empty assemblies');
  }
  const receiptArtPos = extractReceiptArtPos(receipt);
  const panelRecords = [];
  let seqPos = 1;

  for (const asm of recipe.assemblies) {
    const slots = drawerSlots(asm.spec);
    for (const p of asm.panels ?? []) {
      const { role, hingeSide } = panelSemantics(p, slots);
      const [cutLengthMm, cutWidthMm] = computePanelCutSizeMm(p);
      const bandSides = resolvePanelBandSides(p, asm.blockOriginMm);
      const bores = projectPanelLocalBores(p, asm.blockOriginMm, recipe.fittings);
      const artPos = receiptArtPos.get(p.identity) ?? String(seqPos);
      seqPos++;
      const grooveTags = [
        ...(p.grooves ?? []).map(g => g.through ? 'Вырез '+fmtMm(g.endMm-g.startMm)+'×'+fmtMm(g.widthMm) :
          (g.sign || g.name || 'Паз') + (g.highFace ? ' Z+' : ' Z−')),
        ...(p.mitreCuts ?? []).map(m => m.sign || 'СП45'),
        ...(p.curve ? [`${p.curve.kind === 'bend' ? 'Гиб' : 'Рад.'} R${fmtMm(p.curve.radiusMm)}`] : [])
      ];
      const rec = {
        identity: p.identity,
        assemblyId: asm.id,
        ...(asm.quarterTurn ? { quarterTurn: asm.quarterTurn, frontFacing: asm.frontFacing } : {}),
        assemblyName: asm.blockName || asm.id,
        panelId: p.panelId,
        role,
        ...(role === 'door' ? { hingeSide, openingAngleDeg: drawingAngle(p, hingeSide, asm, kinematics) } : {}),
        name: p.name || p.panelId,
        designation: p.designation || p.identity,
        articlePosition: artPos,
        material: p.material,
        textureOrientation: p.textureOrientation,
        frontFace: p.frontFace,
        materialBase: baseMaterial(p.material),
        materialCode: materialCode(p.material),
        coreThicknessMm: p.coreThicknessMm,
        finishedThicknessMm: p.finishedThicknessMm,
        finishedLengthMm: p.faceSizeMm[0],
        finishedWidthMm: p.faceSizeMm[1],
        cutLengthMm,
        cutWidthMm,
        areaM2: round3((cutLengthMm * cutWidthMm) / 1e6),
        finishedAreaM2: round3((p.faceSizeMm[0] * p.faceSizeMm[1]) / 1e6),
        bandSides,
        bandSummary: formatBandSummary(bandSides),
        bands: structuredClone(p.bands ?? []),
        plastics: structuredClone(p.plastics ?? []),
        grooves: structuredClone(p.grooves ?? []),
        mitreCuts: structuredClone(p.mitreCuts ?? []),
        curve: structuredClone(p.curve ?? null),
        machiningNote: grooveTags.length ? grooveTags.join(', ') : '—',
        bores,
        worldMinMm: p.worldMinMm?.slice(),
        worldMaxMm: p.worldMaxMm?.slice(),
        panelOriginMm: p.panelOriginMm,
        localX: p.localX,
        localY: p.localY,
        localZ: p.localZ,
        frontPlaneZ: p.frontPlaneZ
      };
      rec.profileSignature = panelProfileSignature(rec);
      panelRecords.push(rec);
    }
  }

  // Group identical panel machining profiles (deduplicates detail sheets cleanly).
  const profileMap = new Map();
  for (const rec of panelRecords) {
    let group = profileMap.get(rec.profileSignature);
    if (!group) {
      group = {
        profileIndex: profileMap.size + 1,
        signature: rec.profileSignature,
        representative: rec,
        qty: 0,
        identities: [],
        positions: [],
        designations: [],
        assemblyIds: []
      };
      profileMap.set(rec.profileSignature, group);
    }
    group.qty++;
    group.identities.push(rec.identity);
    if (!group.positions.includes(rec.articlePosition)) group.positions.push(rec.articlePosition);
    group.designations.push(rec.designation);
    if (!group.assemblyIds.includes(rec.assemblyId)) group.assemblyIds.push(rec.assemblyId);
  }
  const uniquePanelProfiles = [...profileMap.values()];

  // Display names need not be unique across catalog articles.
  const materialMap = new Map();
  for (const rec of panelRecords) {
    const key = JSON.stringify([rec.material, rec.coreThicknessMm]);
    let entry = materialMap.get(key);
    if (!entry) {
      entry = {
        material: rec.materialBase,
        code: rec.materialCode,
        coreThicknessMm: rec.coreThicknessMm,
        panelCount: 0,
        cutAreaM2: 0,
        finishedAreaM2: 0,
        panels: []
      };
      materialMap.set(key, entry);
    }
    entry.panelCount++;
    entry.cutAreaM2 = round3(entry.cutAreaM2 + rec.areaM2);
    entry.finishedAreaM2 = round3(entry.finishedAreaM2 + rec.finishedAreaM2);
    entry.panels.push(rec);
  }

  // Edge banding linear length summary (m).
  const bandMap = new Map();
  let totalBandLengthMm = 0;
  for (const rec of panelRecords) {
    for (const band of rec.bands) {
      const mat = baseMaterial(band.material);
      const key = JSON.stringify([band.material, band.thicknessMm, band.widthMm]);
      let entry = bandMap.get(key);
      if (!entry) {
        entry = {
          material: mat,
          code: materialCode(band.material),
          widthMm: band.widthMm,
          thicknessMm: band.thicknessMm,
          count: 0,
          lengthMm: 0,
          lengthM: 0
        };
        bandMap.set(key, entry);
      }
      entry.count++;
      entry.lengthMm = round3(entry.lengthMm + band.lengthMm);
      entry.lengthM = Math.round(entry.lengthMm) / 1000;
      totalBandLengthMm = round3(totalBandLengthMm + band.lengthMm);
    }
  }

  // Hardware BOM summary grouped by catalogId + kind + member articles.
  const hwMap = new Map();
  for (const f of recipe.fittings ?? []) {
    const patterns = (f.requiredMemberPatterns ?? []).map(p =>
      typeof p === 'string' ? p : `${p.pattern}${p.count > 1 ? ' ×' + p.count : ''}`
    );
    const article = patterns.length ? patterns.join(' + ') : (f.catalogId || f.kind || '—');
    const name = f.name || f.catalogId || f.kind || 'Фурнитура';
    const key = JSON.stringify([f.catalogId || '', f.kind || '', article]);
    let entry = hwMap.get(key);
    if (!entry) {
      entry = {
        catalogId: f.catalogId || '',
        kind: f.kind || '',
        name,
        article,
        qty: 0,
        fittingIds: [],
        boreCount: 0
      };
      hwMap.set(key, entry);
    }
    entry.qty++;
    entry.fittingIds.push(f.fittingId || f.id || `fit-${entry.qty}`);
    entry.boreCount += (f.bores ?? []).length;
  }

  const totalBoardAreaM2 = round3(panelRecords.reduce((s, r) => s + r.areaM2, 0));
  const totalBores = panelRecords.reduce((s, r) => s + r.bores.length, 0);
  const totalGrooves = panelRecords.reduce((s, r) => s + r.grooves.length, 0);

  return {
    panels: panelRecords,
    uniquePanelProfiles,
    materials: [...materialMap.values()],
    edgeBands: [...bandMap.values()],
    hardware: [...hwMap.values()],
    totals: {
      assemblies: recipe.assemblies.length,
      panels: panelRecords.length,
      uniqueProfiles: uniquePanelProfiles.length,
      totalBoardAreaM2,
      totalBandLengthMm,
      totalBandLengthM: Math.round(totalBandLengthMm) / 1000,
      fittings: (recipe.fittings ?? []).length,
      bores: totalBores,
      grooves: totalGrooves
    }
  };
}

// ---------- Sheet geometry & anti-collision label solver ----------

function createSheetBuilder({ kind, title, subtitle, paper, titleBlockCfg }) {
  const frame = {
    x: 20,
    y: 5,
    w: paper.widthMm - 25,
    h: paper.heightMm - 10
  };
  const tb = {
    x: frame.x + frame.w - paper.titleBlockW,
    y: frame.y + frame.h - paper.titleBlockH,
    w: paper.titleBlockW,
    h: paper.titleBlockH
  };
  const headerH = kind === 'title' ? 0 : 10;
  const body = {
    x: frame.x + 2,
    y: frame.y + headerH + 2,
    w: frame.w - 4,
    h: frame.h - headerH - 4
  };
  const primitives = { lines: [], rects: [], circles: [], arcs: [], polygons: [] };
  const labels = [];
  const dimensions = [];
  const tables = [];
  const forbidden = [
    { x: tb.x - 1, y: tb.y - 1, w: tb.w + 1, h: tb.h + 1 }
  ];
  if (headerH > 0) {
    forbidden.push({ x: frame.x, y: frame.y, w: frame.w, h: headerH + 0.5 });
  }

  // Outer ESKD border + header + title block.
  primitives.rects.push({ x: frame.x, y: frame.y, w: frame.w, h: frame.h, layer: 'FRAME' });
  if (headerH > 0) {
    primitives.lines.push({ x1: frame.x, y1: frame.y + headerH, x2: frame.x + frame.w, y2: frame.y + headerH, layer: 'FRAME' });
    const c1 = frame.x + Math.round(frame.w * 0.25);
    const c2 = frame.x + Math.round(frame.w * 0.62);
    primitives.lines.push({ x1: c1, y1: frame.y, x2: c1, y2: frame.y + headerH, layer: 'FRAME' });
    primitives.lines.push({ x1: c2, y1: frame.y, x2: c2, y2: frame.y + headerH, layer: 'FRAME' });
  }

  // Title block grid (GOST 2.104 furniture album stamp).
  primitives.rects.push({ x: tb.x, y: tb.y, w: tb.w, h: tb.h, layer: 'TITLEBLOCK' });
  const signW = Math.round(tb.w * 0.48);
  const rightX = tb.x + signW;
  primitives.lines.push({ x1: rightX, y1: tb.y, x2: rightX, y2: tb.y + tb.h, layer: 'TITLEBLOCK' });
  const rowH = round2(tb.h / 4);
  for (let r = 1; r <= 3; r++) {
    const ry = round2(tb.y + r * rowH);
    primitives.lines.push({ x1: tb.x, y1: ry, x2: rightX, y2: ry, layer: 'TITLEBLOCK' });
  }
  const sCol1 = tb.x + Math.round(signW * 0.34);
  const sCol2 = tb.x + Math.round(signW * 0.66);
  const sCol3 = tb.x + Math.round(signW * 0.82);
  for (const cx of [sCol1, sCol2, sCol3]) {
    primitives.lines.push({ x1: cx, y1: tb.y, x2: cx, y2: tb.y + tb.h, layer: 'TITLEBLOCK' });
  }
  const midY = round2(tb.y + tb.h * 0.44);
  primitives.lines.push({ x1: rightX, y1: midY, x2: tb.x + tb.w, y2: midY, layer: 'TITLEBLOCK' });
  const logoX = round2(tb.x + tb.w - Math.round((tb.w - signW) * 0.36));
  primitives.lines.push({ x1: logoX, y1: midY, x2: logoX, y2: tb.y + tb.h, layer: 'TITLEBLOCK' });

  function addLabel(text, x, y, fontMm = 2.8, opts = {}) {
    const align = opts.align ?? 'left';
    const w = opts.w ?? estimateTextWidthMm(text, fontMm);
    const h = opts.h ?? round2(fontMm * 1.35);
    const bx = align === 'center' ? round2(x - w / 2) : align === 'right' ? round2(x - w) : round2(x);
    const by = round2(y);
    const item = {
      id: opts.id || `lbl-${labels.length + 1}`,
      text: String(text),
      x: bx,
      y: by,
      w: round2(w),
      h: round2(h),
      fontMm,
      align,
      rotate: opts.rotate ?? 0,
      layer: opts.layer ?? 'TEXT',
      kind: opts.kind ?? 'note',
      checked: opts.checked !== false
    };
    labels.push(item);
    return item;
  }

  function addFreeLabel(text, prefX, prefY, fontMm, {
    align = 'center',
    layer = 'DIMENSION',
    kind = 'dimension',
    avoidBoxes = [],
    bounds = body,
    stepDir = [0, -1],
    maxSteps = 12,
    stepMm = 3.6,
    anchorPoint = null
  } = {}) {
    const w = estimateTextWidthMm(text, fontMm);
    const h = round2(fontMm * 1.35);
    const makeBox = (cx, cy) => ({
      x: round2(align === 'center' ? cx - w / 2 : align === 'right' ? cx - w : cx),
      y: round2(cy - h / 2),
      w: round2(w),
      h: round2(h)
    });
    const allBlockers = () => [
      ...forbidden,
      ...avoidBoxes,
      ...labels.filter(l => l.checked)
    ];

    const candidates = [[prefX, prefY]];
    const [dx, dy] = stepDir;
    const perpX = -dy;
    const perpY = dx;
    for (let s = 1; s <= maxSteps; s++) {
      candidates.push([prefX + dx * s * stepMm, prefY + dy * s * stepMm]);
      candidates.push([prefX + perpX * s * stepMm, prefY + perpY * s * stepMm]);
      candidates.push([prefX - perpX * s * stepMm, prefY - perpY * s * stepMm]);
      candidates.push([prefX + dx * s * stepMm + perpX * s * 2.5, prefY + dy * s * stepMm + perpY * s * 2.5]);
      candidates.push([prefX + dx * s * stepMm - perpX * s * 2.5, prefY + dy * s * stepMm - perpY * s * 2.5]);
    }

    const blockers = allBlockers();
    let chosen = null;
    for (const [cx, cy] of candidates) {
      const box = makeBox(cx, cy);
      if (!boxInside(box, bounds, 0.05)) continue;
      if (!blockers.some(b => boxesOverlap(box, b, 0.3))) {
        chosen = { cx, cy, box };
        break;
      }
    }
    if (!chosen) {
      // Fallback: clamp inside bounds and nudge outward.
      const clampedX = Math.max(bounds.x + w / 2 + 0.5, Math.min(bounds.x + bounds.w - w / 2 - 0.5, prefX));
      const clampedY = Math.max(bounds.y + h / 2 + 0.5, Math.min(bounds.y + bounds.h - h / 2 - 0.5, prefY));
      chosen = { cx: clampedX, cy: clampedY, box: makeBox(clampedX, clampedY) };
    }
    const displaced = Math.hypot(chosen.cx - prefX, chosen.cy - prefY) > 2.2;
    if (displaced && anchorPoint) {
      primitives.lines.push({
        x1: round2(anchorPoint[0]),
        y1: round2(anchorPoint[1]),
        x2: round2(chosen.cx),
        y2: round2(chosen.cy + (chosen.cy < anchorPoint[1] ? h / 2 : -h / 2)),
        layer: 'DIMENSION',
        style: 'thin'
      });
    }
    return addLabel(text, chosen.box.x, chosen.box.y, fontMm, {
      align: 'left',
      w: chosen.box.w,
      h: chosen.box.h,
      layer,
      kind,
      checked: true
    });
  }

  // Add a clean horizontal dimension chain (coordsMm sorted ascending in model space).
  // side: 'top' (-Y) or 'bottom' (+Y) relative to viewBox.
  // Returns the outer Y extent reached by this chain's labels so the next tier never collides with its line.
  function addHorizontalChain({
    coordsMm,
    scaleRatio,
    originX,
    refY,
    side = 'bottom',
    tier = 1,
    explicitLineY = null,
    chainId = 'h-chain',
    fontMm = 2.6,
    avoidBoxes = []
  }) {
    if (coordsMm.length < 2) return refY;
    const dir = side === 'top' ? -1 : 1;
    const lineY = explicitLineY !== null ? round2(explicitLineY) : round2(refY + dir * (6.0 + (tier - 1) * 8.5));
    const extStart = round2(refY + dir * 1.0);
    const extEnd = round2(lineY + dir * 1.5);
    const xs = coordsMm.map(c => round2(originX + c * scaleRatio));

    // Extension lines & ticks.
    for (const sx of xs) {
      primitives.lines.push({ x1: sx, y1: extStart, x2: sx, y2: extEnd, layer: 'DIMENSION', style: 'thin' });
      primitives.lines.push({ x1: round2(sx - 0.9), y1: round2(lineY + 0.9), x2: round2(sx + 0.9), y2: round2(lineY - 0.9), layer: 'DIMENSION', style: 'tick' });
    }
    primitives.lines.push({ x1: xs[0], y1: lineY, x2: xs[xs.length - 1], y2: lineY, layer: 'DIMENSION' });
    // Reserve this dimension line strip so subsequent labels never sit on top of it.
    const lineStrip = { x: round2(xs[0] - 1), y: round2(lineY - 1.1), w: round2(xs[xs.length - 1] - xs[0] + 2), h: 2.2 };
    forbidden.push(lineStrip);

    let outerExtentY = lineY;
    for (let i = 0; i < coordsMm.length - 1; i++) {
      const valueMm = round3(coordsMm[i + 1] - coordsMm[i]);
      if (valueMm <= EPS) continue;
      const text = fmtMm(valueMm);
      const midX = round2((xs[i] + xs[i + 1]) / 2);
      const spanSheet = xs[i + 1] - xs[i];
      const estW = estimateTextWidthMm(text, fontMm);
      const tight = spanSheet < estW + 1.8;
      const prefY = round2(lineY + (tight ? dir * (3.6 + (i % 2) * 3.8) : (side === 'top' ? -2.4 : -2.4)));
      const lbl = addFreeLabel(text, midX, prefY, fontMm, {
        align: 'center',
        layer: 'DIMENSION',
        kind: 'dimension',
        avoidBoxes,
        stepDir: [0, dir],
        stepMm: 3.8,
        anchorPoint: [midX, lineY]
      });
      outerExtentY = side === 'top'
        ? Math.min(outerExtentY, lbl.y)
        : Math.max(outerExtentY, round2(lbl.y + lbl.h));
      dimensions.push({
        chainId,
        orientation: 'horizontal',
        tier,
        startMm: coordsMm[i],
        endMm: coordsMm[i + 1],
        valueMm,
        text,
        labelBox: { x: lbl.x, y: lbl.y, w: lbl.w, h: lbl.h }
      });
    }
    return outerExtentY;
  }

  // Add a clean vertical dimension chain (coordsMm sorted ascending upward in model space).
  // side: 'left' (-X) or 'right' (+X) relative to viewBox.
  // Returns the outer X extent reached by this chain's labels so the next tier never collides with its line.
  function addVerticalChain({
    coordsMm,
    scaleRatio,
    originYBottom,
    refX,
    side = 'left',
    tier = 1,
    explicitLineX = null,
    chainId = 'v-chain',
    fontMm = 2.6,
    avoidBoxes = []
  }) {
    if (coordsMm.length < 2) return refX;
    const dir = side === 'left' ? -1 : 1;
    const lineX = explicitLineX !== null ? round2(explicitLineX) : round2(refX + dir * (6.5 + (tier - 1) * 10.5));
    const extStart = round2(refX + dir * 1.0);
    const extEnd = round2(lineX + dir * 1.5);
    const ys = coordsMm.map(c => round2(originYBottom - c * scaleRatio));

    for (const sy of ys) {
      primitives.lines.push({ x1: extStart, y1: sy, x2: extEnd, y2: sy, layer: 'DIMENSION', style: 'thin' });
      primitives.lines.push({ x1: round2(lineX - 0.9), y1: round2(sy + 0.9), x2: round2(lineX + 0.9), y2: round2(sy - 0.9), layer: 'DIMENSION', style: 'tick' });
    }
    primitives.lines.push({ x1: lineX, y1: ys[0], x2: lineX, y2: ys[ys.length - 1], layer: 'DIMENSION' });
    const yLo = Math.min(ys[0], ys[ys.length - 1]);
    const yHi = Math.max(ys[0], ys[ys.length - 1]);
    forbidden.push({ x: round2(lineX - 1.1), y: round2(yLo - 1), w: 2.2, h: round2(yHi - yLo + 2) });

    let outerExtentX = lineX;
    for (let i = 0; i < coordsMm.length - 1; i++) {
      const valueMm = round3(coordsMm[i + 1] - coordsMm[i]);
      if (valueMm <= EPS) continue;
      const text = fmtMm(valueMm);
      const midY = round2((ys[i] + ys[i + 1]) / 2);
      const estW = estimateTextWidthMm(text, fontMm);
      const prefX = round2(lineX + dir * (estW / 2 + 1.8));
      const lbl = addFreeLabel(text, prefX, midY, fontMm, {
        align: 'center',
        layer: 'DIMENSION',
        kind: 'dimension',
        avoidBoxes,
        stepDir: [dir, 0],
        stepMm: 4.2,
        anchorPoint: [lineX, midY]
      });
      outerExtentX = side === 'left'
        ? Math.min(outerExtentX, lbl.x)
        : Math.max(outerExtentX, round2(lbl.x + lbl.w));
      dimensions.push({
        chainId,
        orientation: 'vertical',
        tier,
        startMm: coordsMm[i],
        endMm: coordsMm[i + 1],
        valueMm,
        text,
        labelBox: { x: lbl.x, y: lbl.y, w: lbl.w, h: lbl.h }
      });
    }
    return outerExtentX;
  }

  function addTable({ id, title: tableTitle, x, y, colWidths, headers, rows, rowH: rH = 4.4, headerH: hH = 5.0, fontMm = 2.2 }) {
    const totalW = round2(colWidths.reduce((s, v) => s + v, 0));
    const titleH = tableTitle ? 4.6 : 0;
    const totalH = round2(titleH + hH + rows.length * rH);
    const box = { x: round2(x), y: round2(y), w: totalW, h: totalH };
    tables.push({
      id,
      title: tableTitle || '',
      ...box,
      colWidths,
      headers,
      rows,
      rowH: rH,
      headerH: hH,
      fontMm
    });
    forbidden.push({ x: box.x - 0.5, y: box.y - 0.5, w: box.w + 1, h: box.h + 1 });
    return box;
  }

  function cell(text,width,x,y,font,opts) {
    const size=Math.min(font,font*width*0.88/estimateTextWidthMm(text,font));
    addLabel(text,x,y,Math.floor(size*100)/100,opts);
  }

  // Break extension, dimension and leader strokes around the final text boxes,
  // including strokes added by a later tier. Clip parametrically, also for ticks.
  function maskDimensions() {
    const boxes=labels.filter(l=>l.kind==='dimension');
    primitives.lines=primitives.lines.flatMap(line=>{
      if (line.layer!=='DIMENSION') return [line];
      const {x1,y1,x2,y2}=line, dx=x2-x1, dy=y2-y1;
      let spans=[[0,1]];
      for (const b of boxes) {
        let lo=0, hi=1;
        for (const [v,d,min,max] of [[x1,dx,b.x-0.6,b.x+b.w+0.6],[y1,dy,b.y-0.45,b.y+b.h+0.45]]) {
          if (!d) { if (v<min || v>max) hi=-1; continue; }
          lo=Math.max(lo,((d>0?min:max)-v)/d);
          hi=Math.min(hi,((d>0?max:min)-v)/d);
        }
        if (hi>lo) spans=spans.flatMap(([a,z])=>[[a,Math.min(z,lo)],[Math.max(hi,a),z]].filter(([u,v])=>v-u>1e-6));
      }
      return spans.map(([a,z])=>({...line,x1:x1+a*dx,y1:y1+a*dy,x2:x1+z*dx,y2:y1+z*dy}));
    });
  }

  function finalize(sheetNumber, totalSheets, meta = {}) {
    maskDimensions();
    if (headerH > 0) {
      const c1 = frame.x + Math.round(frame.w * 0.25);
      const c2 = frame.x + Math.round(frame.w * 0.62);
      cell(`Заказ: ${titleBlockCfg.orderNumber}`, c1 - frame.x - 4, frame.x + 2, frame.y + 3, 2.6, { layer: 'TITLEBLOCK', kind: 'header', checked: false });
      cell(`Конструктор: ${titleBlockCfg.designer}`, c2 - c1 - 4, c1 + 2, frame.y + 3, 2.6, { layer: 'TITLEBLOCK', kind: 'header', checked: false });
      cell('ПРЕДВАРИТЕЛЬНЫЙ ЧЕРТЁЖ · НЕ УТВЕРЖДЁН В ПРОИЗВОДСТВО', frame.x + frame.w - c2 - 4, c2 + 2, frame.y + 3, 2.2, { layer: 'TITLEBLOCK', kind: 'header', checked: false });
    }
    const stampRows = [
      ['Должность', 'ФИО', 'Подп.', 'Дата'],
      ['Конструктор', titleBlockCfg.designer, '', titleBlockCfg.date],
      ['Дизайнер', '', '', ''],
      ['Заказчик', titleBlockCfg.customer, '', '']
    ];
    const colBounds = [
      [tb.x + 1.2, sCol1 - tb.x - 2],
      [sCol1 + 1.2, sCol2 - sCol1 - 2],
      [sCol2 + 1.2, sCol3 - sCol2 - 2],
      [sCol3 + 1.2, rightX - sCol3 - 2]
    ];
    for (let r = 0; r < 4; r++) {
      const ry = round2(tb.y + r * rowH + 2.6);
      for (let c = 0; c < 4; c++) {
        if (stampRows[r][c]) {
          cell(stampRows[r][c], colBounds[c][1], colBounds[c][0], ry, 2.0, { layer: 'TITLEBLOCK', kind: 'stamp', checked: false });
        }
      }
    }
    const rightCellW = tb.x + tb.w - rightX - 4;
    const midCellW = logoX - rightX - 4;
    const logoCellW = tb.x + tb.w - logoX - 4;
    const words=titleBlockCfg.productName.split(/\s+/);
    const lines=[''];
    for (const word of words) {
      const row=(lines.at(-1)+' '+word).trim();
      if (lines.length<3 && lines.at(-1) && estimateTextWidthMm(row,2.4)>rightCellW) lines.push(word);
      else lines[lines.length-1]=row;
    }
    lines.forEach((text,i)=>cell(text,rightCellW,rightX+2.2,tb.y+1.4+i*(midY-tb.y-2)/lines.length,
      Math.min(2.4,(midY-tb.y-2)/lines.length/1.35),{layer:'TITLEBLOCK',kind:'stamp',checked:false}));
    cell(title, midCellW, rightX + 2.2, midY + 4.0, 2.5, { layer: 'TITLEBLOCK', kind: 'stamp', checked: false });
    if (subtitle) {
      cell(subtitle, midCellW, rightX + 2.2, midY + 9.2, 2.1, { layer: 'TITLEBLOCK', kind: 'stamp', checked: false });
    }
    const scaleStr = meta.scale ? `М ${meta.scale}  ` : '';
    cell(`${scaleStr}Лист ${sheetNumber} из ${totalSheets}`, midCellW, rightX + 2.2, tb.y + tb.h - 5.2, 2.2, { layer: 'TITLEBLOCK', kind: 'stamp', checked: false });
    cell(titleBlockCfg.company, logoCellW, logoX + 2.0, midY + 5.2, 2.4, { layer: 'TITLEBLOCK', kind: 'stamp', checked: false });
    addLabel(`Формат ${paper.name}`, logoX + 2.0, tb.y + tb.h - 5.2, 2.1, { layer: 'TITLEBLOCK', kind: 'stamp', checked: false });

    return {
      sheetNumber,
      totalSheets,
      kind,
      title,
      subtitle: subtitle || '',
      paper: paper.name,
      paperMm: [paper.widthMm, paper.heightMm],
      frameMm: frame,
      titleBlockMm: tb,
      scale: meta.scale ?? null,
      scaleRatio: meta.scaleRatio ?? null,
      primitives,
      dimensions,
      labels,
      tables,
      sourceCoverage: meta.sourceCoverage ?? {}
    };
  }

  return {
    frame,
    tb,
    body,
    primitives,
    labels,
    dimensions,
    tables,
    forbidden,
    addLabel,
    addFreeLabel,
    addHorizontalChain,
    addVerticalChain,
    addTable,
    finalize
  };
}

function uniqueSorted(values, tol = 0.05) {
  const sorted = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  const out = [];
  for (const v of sorted) {
    if (!out.length || v - out[out.length - 1] > tol) out.push(round3(v));
  }
  return out;
}

// Measure from the project back wall or the actual rear of an individual module.
function panelDepthInterval(panel, maxZ, frontPlusZ, minZ = 0) {
  if (frontPlusZ) {
    return [round3(panel.worldMinMm[2] - minZ), round3(panel.worldMaxMm[2] - minZ)];
  }
  return [round3(maxZ - panel.worldMaxMm[2]), round3(maxZ - panel.worldMinMm[2])];
}

function drawWorktopWindows(builder,p,originX,originY,scale,maxZ,plusZ,minZ = 0) {
  if (p.panelId!=='countertop') return;
  for (const g of p.grooves.filter(slot=>slot.through)) {
    const [back,front]=panelDepthInterval(g,maxZ,plusZ,minZ);
    builder.primitives.rects.push({x:round2(originX+g.worldMinMm[0]*scale),
      y:round2(originY+back*scale),w:round2((g.worldMaxMm[0]-g.worldMinMm[0])*scale),
      h:round2((front-back)*scale),layer:'CONTOUR',cutoutSign:g.sign});
  }
}

// ---------- Sheet Builders ----------

function buildTitleSheet(recipe, bom, paper, titleBlockCfg) {
  const s = createSheetBuilder({
    kind: 'title',
    title: 'Титульный лист',
    subtitle: 'Альбом КД (предварительный)',
    paper,
    titleBlockCfg
  });
  const cx = round2(s.frame.x + s.frame.w / 2);
  s.addLabel(titleBlockCfg.company, cx, s.frame.y + 22, 8.5, { align: 'center', layer: 'TEXT', kind: 'title', checked: true });
  const rows = [
    `Заказ: ${titleBlockCfg.orderNumber}`,
    `Заказчик: ${titleBlockCfg.customer}`,
    `Изделие: ${titleBlockCfg.productName}`,
    `Габариты проекта (Ш × В × Г): ${fmtMm(recipe.projectBoundsMm.width)} × ${fmtMm(recipe.projectBoundsMm.height)} × ${fmtMm(recipe.projectBoundsMm.depth)} мм`,
    `Состав: модулей — ${bom.totals.assemblies}, панелей — ${bom.totals.panels} (уникальных профилей — ${bom.totals.uniqueProfiles}), фурнитуры — ${bom.totals.fittings}, отверстий — ${bom.totals.bores}`,
    `Площадь плит (чист.): ${bom.totals.totalBoardAreaM2.toFixed(2)} м²  ·  Кромка: ${bom.totals.totalBandLengthM.toFixed(2)} пог. м`,
    `Адрес монтажа: ${titleBlockCfg.address}`,
    `Примечание: ${titleBlockCfg.notes}`
  ];
  let y = s.frame.y + 46;
  for (const line of rows) {
    s.addLabel(line, s.frame.x + 18, y, 4.0, { layer: 'TEXT', kind: 'title-meta', checked: true });
    y += 12;
  }
  s.addLabel(
    'СТАТУС: ПРЕДВАРИТЕЛЬНЫЙ РАСЧЁТНЫЙ ЧЕРТЁЖ · engineeringApproved = false · Требуется проверка конструктора',
    s.frame.x + 18,
    s.tb.y - 14,
    3.1,
    { layer: 'TEXT', kind: 'status', checked: true }
  );
  return { builder: s, meta: { scale: null, scaleRatio: null, sourceCoverage: { kind: 'title' } } };
}

function buildSpecSheets(bom, paper, titleBlockCfg) {
  const sheets = [];
  const startX = 24;
  const maxW = paper.widthMm - 32;
  const colWidths = paper.name === 'A3'
    ? [15, 36, 56, 14, 34, 34, 24, 52, 54]
    : [12, 28, 42, 11, 28, 28, 18, 40, 44];
  const headers = ['Поз.', 'Обозначение', 'Наименование', 'Кол.', 'Готовая Д×Ш', 'Заготовка Д×Ш', 'Паз / Обр.', 'Кромка (L1,L2,W1,W2)', 'Материал'];

  // Paginate material-grouped panel rows cleanly so nothing hits the title block.
  const allRows = [];
  for (const grp of bom.uniquePanelProfiles) {
    const r = grp.representative;
    allRows.push({key:JSON.stringify([r.material,r.coreThicknessMm]),
      title:[r.materialBase,
        r.materialBase.includes(r.coreThicknessMm+' мм')?'':r.coreThicknessMm+' мм',
        r.materialBase.toLowerCase().includes(r.materialCode.toLowerCase())?'':r.materialCode
      ].filter(Boolean).join(' · '),row:[
      grp.positions.join(','),
      grp.designations.length === 1 ? r.designation : `${r.designation} (+${grp.qty - 1})`,
      r.name,
      String(grp.qty),
      `${fmtMm(r.finishedLengthMm)}×${fmtMm(r.finishedWidthMm)}×${fmtMm(r.finishedThicknessMm)}`,
      `${fmtMm(r.cutLengthMm)}×${fmtMm(r.cutWidthMm)}`,
      r.machiningNote,
      r.bandSummary,
      r.materialBase
    ]});
  }

  allRows.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  const maxRowsPage1 = paper.name === 'A3' ? 24 : 14;
  const maxRowsCont = paper.name === 'A3' ? 42 : 24;

  let cursor = 0;
  let pageIdx = 0;
  while (cursor < allRows.length || pageIdx === 0) {
    const isFirst = pageIdx === 0;
    const s = createSheetBuilder({
      kind: 'spec',
      title: isFirst ? 'Сводная спецификация и смета' : `Спецификация панелей (лист ${pageIdx + 1})`,
      subtitle: 'Панели, материалы, кромка, фурнитура',
      paper,
      titleBlockCfg
    });
    let curY = s.body.y + 1;
    let budget = isFirst ? maxRowsPage1 : maxRowsCont;
    let groups = 0;
    while (cursor < allRows.length && budget >= 1) {
      const first=allRows[cursor];
      const rows=[];
      while (budget>0 && cursor<allRows.length && allRows[cursor].key===first.key) {
        rows.push(allRows[cursor++].row);
        budget--;
      }
      const table=s.addTable({
        id:'spec-panels-'+(pageIdx+1)+'-'+(++groups),
        title:first.title, x:startX, y:curY, colWidths, headers, rows,
        rowH:4.6, headerH:5.4, fontMm:2.1
      });
      curY=round2(table.y+table.h+4);
      budget-=4;
    }

    if (isFirst) {
      // Material & edge band estimate on left, hardware table on right/below.
      const matRows = bom.materials.map(m => [
        catalogLabel(m.material,m.code),
        `${fmtMm(m.coreThicknessMm)} мм`,
        String(m.panelCount),
        `${m.cutAreaM2.toFixed(3)} м²`
      ]);
      const matBox = s.addTable({
        id: 'spec-materials',
        title: `Сводка плитных материалов (итого ${bom.totals.totalBoardAreaM2.toFixed(3)} м²)`,
        x: startX,
        y: curY,
        colWidths: paper.name === 'A3' ? [76, 22, 18, 28] : [58, 18, 14, 24],
        headers: ['Материал', 'Основа', 'Дет.', 'Площадь'],
        rows: matRows,
        rowH: 4.4,
        headerH: 5.0,
        fontMm: 2.1
      });

      const bandRows = bom.edgeBands.length
        ? bom.edgeBands.map(b => [catalogLabel(b.material,b.code), `${fmtMm(b.thicknessMm)}×${fmtMm(b.widthMm)} мм`, String(b.count), `${b.lengthM.toFixed(2)} м`])
        : [['Без кромления', '—', '0', '0.00 м']];
      s.addTable({
        id: 'spec-bands',
        title: `Сводка кромки (итого ${bom.totals.totalBandLengthM.toFixed(2)} пог. м)`,
        x: startX,
        y: round2(matBox.y + matBox.h + 4),
        colWidths: paper.name === 'A3' ? [76, 22, 18, 28] : [58, 18, 14, 24],
        headers: ['Кромка', 'Толщ.×шир.', 'Отрез.', 'Длина'],
        rows: bandRows,
        rowH: 4.4,
        headerH: 5.0,
        fontMm: 2.1
      });

      const hwX = round2(startX + (paper.name === 'A3' ? 150 : 118));
      const hwRows = bom.hardware.length
        ? bom.hardware.map((h, i) => [String(i + 1), h.article, h.name, String(h.qty), String(h.boreCount)])
        : [['—', '—', 'Каталожная фурнитура не задана', '0', '0']];
      const hwW = Math.max(120, Math.min(220, maxW - (hwX - startX)));
      const hwCols = [10, round2(hwW * 0.34), round2(hwW * 0.36), 14, 16];
      // Keep hardware table above the title block.
      const maxHwRows = Math.max(1, Math.floor((s.tb.y - curY - 12) / 4.4));
      s.addTable({
        id: 'spec-hardware',
        title: `Спецификация фурнитуры (всего: ${bom.totals.fittings} шт., отверстий: ${bom.totals.bores})`,
        x: hwX,
        y: curY,
        colWidths: hwCols,
        headers: ['№', 'Артикул / шаблон', 'Наименование', 'Кол.', 'Отв.'],
        rows: hwRows.slice(0, maxHwRows),
        rowH: 4.4,
        headerH: 5.0,
        fontMm: 2.0
      });
    }

    sheets.push({
      builder: s,
      meta: {
        scale: null,
        scaleRatio: null,
        sourceCoverage: {
          kind: 'spec',
          panelIdentities: bom.panels.map(p => p.identity),
          fittingCount: bom.totals.fittings,
          totalBoardAreaM2: bom.totals.totalBoardAreaM2
        }
      }
    });
    pageIdx++;
  }
  return sheets;
}

// A lift has no horizontal swing arc. Mark the horizontal hinge on the
// actual front elevation, including the local view of a return module.
function drawLiftSymbol(sheet, panel, left, right, top, bottom) {
  const mid = round2((left + right) / 2);
  for (const x1 of [left, right]) {
    sheet.primitives.lines.push({ doorId: panel.identity, x1, y1: bottom, x2: mid, y2: top,
      layer: 'KINEMATICS', style: 'dashed' });
  }
}

const hasPlanSweep = p => p.role === 'door' && p.hingeSide !== 'top' && p.openingAngleDeg !== null;

function buildOverviewSheet(recipe, bom, paper, titleBlockCfg, sectionCuts) {
  const s = createSheetBuilder({
    kind: 'overview',
    title: 'Общий вид (СБ)',
    subtitle: 'Вид спереди, вид сверху (план) и разрезы',
    paper,
    titleBlockCfg
  });
  const W = recipe.projectBoundsMm.width;
  const H = recipe.projectBoundsMm.height;
  const D = recipe.projectBoundsMm.depth;
  const frontPlusZ = recipe.frontFacing === '+Z';

  // Fit the whole sweep, including travel past the hinge for angles over 90°.
  const sweeps = bom.panels.filter(hasPlanSweep);
  let left = 0, right = W, depth = D + 250, back = 0;
  for (const p of sweeps) {
    if (p.quarterTurn) {
      // Wing B spans the page vertically. Reserve the semicircle on the
      // room side, including any travel beyond the hinge past 90 degrees.
      const [y1, y2] = panelDepthInterval(p, D, frontPlusZ);
      const radius = y2 - y1, positive = p.frontFacing === '+X';
      const cy = (p.hingeSide === 'left') === positive ? y2 : y1;
      back = Math.min(back, cy - radius);
      depth = Math.max(depth, cy + radius);
      if (positive) right = Math.max(right, p.worldMinMm[0] + radius);
      else left = Math.min(left, p.worldMaxMm[0] - radius);
      continue;
    }
    const radius = p.worldMaxMm[0] - p.worldMinMm[0];
    const radians = p.openingAngleDeg * Math.PI / 180;
    const rear = panelDepthInterval(p, D, frontPlusZ)[0];
    depth = Math.max(depth, rear + radius * Math.sin(Math.min(radians, Math.PI / 2)));
    if (p.hingeSide === 'left') left = Math.min(left, p.worldMinMm[0] + radius * Math.cos(radians));
    else right = Math.max(right, p.worldMaxMm[0] - radius * Math.cos(radians));
  }
  const drawAreaW = s.body.w - 48;
  const headroom=recipe.assemblies.some(a=>a.spec?.fillers||a.spec?.countertop||a.spec?.niche) ||
    bom.panels.some(p=>p.hingeSide==='top') ? 14 : 0;
  const drawAreaH = s.tb.y - s.body.y - (sweeps.length ? 42 : 38) - headroom;
  const scaleObj = pickStandardScale(right - left, H + depth - back, drawAreaW, drawAreaH);
  const sc = scaleObj.ratio;

  const frontW = round2(W * sc);
  const frontH = round2(H * sc);
  const planH = round2(D * sc);

  const originX = round2(s.body.x + 26 - left * sc);
  const frontTopY = round2(s.body.y + 16 + headroom);
  const frontBottomY = round2(frontTopY + frontH);
  const planTopY = round2(frontBottomY + 24 - back * sc);

  const viewBoxes = [
    { x: originX, y: frontTopY, w: frontW, h: frontH },
    { x: originX, y: planTopY, w: frontW, h: planH }
  ];

  // Draw panels in Front View (back panels first, then carcass, then doors/drawer facades on top).
  const ordered = bom.panels.slice().sort((a, b) => {
    const rank = p => p.role === 'back' ? 0 : isFacade(p) ? 2 : 1;
    return rank(a) - rank(b);
  });

  for (const p of ordered) {
    const x1 = round2(originX + p.worldMinMm[0] * sc);
    const x2 = round2(originX + p.worldMaxMm[0] * sc);
    const yTop = round2(frontBottomY - p.worldMaxMm[1] * sc);
    const yBot = round2(frontBottomY - p.worldMinMm[1] * sc);
    const isFront = isFacade(p);
    const isBack = p.role === 'back';
    s.primitives.rects.push({
      x: x1, y: yTop, w: round2(x2 - x1), h: round2(yBot - yTop),
      layer: isBack ? 'HIDDEN' : 'CONTOUR',
      fill: isFront ? 'facade' : isBack ? 'none' : 'panel'
    });
    // ESKD door opening triangle (apex pointing toward hinge side).
    if (p.role === 'door' && !p.quarterTurn) {
      if (p.hingeSide === 'top') {
        drawLiftSymbol(s, p, x1, x2, yTop, yBot);
        continue;
      }
      const hingeX = p.hingeSide === 'left' ? x1 : x2;
      const latchX = p.hingeSide === 'left' ? x2 : x1;
      const midY = round2((yTop + yBot) / 2);
      for (const y1 of [yTop, yBot]) {
        s.primitives.lines.push({ doorId: p.identity, x1: latchX, y1, x2: hingeX, y2: midY, layer: 'KINEMATICS', style: 'dashed' });
      }
    }
  }

  // Draw section cut lines (А-А, Б-Б, ...) on Front View.
  for (const cut of sectionCuts) {
    const sx = round2(originX + cut.cutXMm * sc);
    const y1 = round2(frontTopY - 4);
    const y2 = round2(frontBottomY + 4);
    s.primitives.lines.push({ x1: sx, y1, x2: sx, y2, layer: 'SECTION_LINE', style: 'dashdot' });
    // Section arrows pointing left.
    s.primitives.lines.push({ x1: sx, y1, x2: round2(sx + 4), y2: y1, layer: 'SECTION_LINE' });
    s.primitives.lines.push({ x1: sx, y1: y2, x2: round2(sx + 4), y2, layer: 'SECTION_LINE' });
    s.addFreeLabel(cut.letter, round2(sx + 5.5), y1, 3.0, {
      align: 'left', layer: 'SECTION_LINE', kind: 'section-tag', avoidBoxes: viewBoxes, stepDir: [0, -1]
    });
  }

  // Draw Top View (Plan): back wall at planTopY, front face at planTopY + planH.
  for (const p of ordered) {
    const x1 = round2(originX + p.worldMinMm[0] * sc);
    const x2 = round2(originX + p.worldMaxMm[0] * sc);
    const [dMin, dMax] = panelDepthInterval(p, D, frontPlusZ);
    const y1 = round2(planTopY + dMin * sc);
    const y2 = round2(planTopY + dMax * sc);
    s.primitives.rects.push({
      x: x1, y: y1, w: round2(x2 - x1), h: round2(y2 - y1),
      layer: p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR'
    });
    drawWorktopWindows(s,p,originX,planTopY,sc,D,frontPlusZ);
    // Same simplified rear-corner pivot as the opening clearance analysis.
    if (hasPlanSweep(p)) {
      const isLeft = p.hingeSide === 'left';
      if (p.quarterTurn) {
        const positive = p.frontFacing === '+X';
        const arc = { doorId:p.identity, layer:'KINEMATICS', cx:positive ? x1 : x2,
          cy:isLeft === positive ? y2 : y1, r:round2((dMax - dMin) * sc) };
        // Rotate the canonical sweep a quarter turn in page coordinates.
        // SVG and DXF share a non-wrapping [0,360] interval per primitive.
        const closed = isLeft === positive ? 270 : 90;
        const start = isLeft ? closed : closed - p.openingAngleDeg;
        const end = isLeft ? closed + p.openingAngleDeg : closed;
        if (start < 0) s.primitives.arcs.push({...arc,startDeg:start+360,endDeg:360});
        if (end > 360) s.primitives.arcs.push({...arc,startDeg:0,endDeg:end-360});
        s.primitives.arcs.push({...arc,startDeg:Math.max(0,start),endDeg:Math.min(360,end)});
        continue;
      }
      s.primitives.arcs.push({
        doorId: p.identity, cx: isLeft ? x1 : x2, cy: y1,
        r: round2((p.worldMaxMm[0] - p.worldMinMm[0]) * sc),
        startDeg: isLeft ? 0 : 180 - p.openingAngleDeg,
        endDeg: isLeft ? p.openingAngleDeg : 180,
        layer: 'KINEMATICS'
      });
    }
  }

  // Dimension chains on Front View & Top Plan.
  const asmXCoords = uniqueSorted([
    0, W,
    ...recipe.assemblies.filter(a => !a.quarterTurn).flatMap(a => [a.blockOriginMm[0], a.blockOriginMm[0] + a.spec.widthMm])
  ]);
  if (asmXCoords.length > 2) {
    s.addHorizontalChain({ coordsMm: asmXCoords, scaleRatio: sc, originX, refY: frontTopY, side: 'top', tier: 1, chainId: 'ov-bay-x', avoidBoxes: viewBoxes });
    s.addHorizontalChain({ coordsMm: [0, W], scaleRatio: sc, originX, refY: frontTopY, side: 'top', tier: 2, chainId: 'ov-total-x', avoidBoxes: viewBoxes });
  } else {
    s.addHorizontalChain({ coordsMm: [0, W], scaleRatio: sc, originX, refY: frontTopY, side: 'top', tier: 1, chainId: 'ov-total-x', avoidBoxes: viewBoxes });
  }

  const yCoords = uniqueSorted([
    0, H,
    ...recipe.assemblies.flatMap(a => a.spec?.plinth?.heightMm ? [a.spec.plinth.heightMm] : [])
  ]);
  if (yCoords.length > 2) {
    s.addVerticalChain({ coordsMm: yCoords, scaleRatio: sc, originYBottom: frontBottomY, refX: originX, side: 'left', tier: 1, chainId: 'ov-plinth-y', avoidBoxes: viewBoxes });
    s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: frontBottomY, refX: originX, side: 'left', tier: 2, chainId: 'ov-total-y', avoidBoxes: viewBoxes });
  } else {
    s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: frontBottomY, refX: originX, side: 'left', tier: 1, chainId: 'ov-total-y', avoidBoxes: viewBoxes });
  }
  s.addVerticalChain({ coordsMm: [0, D], scaleRatio: sc, originYBottom: round2(planTopY + planH), refX: originX, side: 'left', tier: 1, chainId: 'ov-depth', avoidBoxes: viewBoxes });

  // Legend / technical notes block on the right side (above title block).
  const legendX = round2(Math.max(originX + right * sc + 18, s.tb.x));
  if (legendX + 40 < s.frame.x + s.frame.w) {
    const legendRows = [
      ...recipe.assemblies.filter(a=>a.spec?.niche).flatMap(a=>{
        const n=a.spec.niche;
        return [['Ниша '+a.id,n.widthMm+'×'+n.depthMm+' мм'],
          ['Зазоры Л / П / З / Ф',[n.leftGapMm,n.rightGapMm,n.rearGapMm,n.frontGapMm].map(v=>v??0).join(' / ')+' мм']];
      }),
      ...bom.materials.slice(0, 6).map(m => [`Плита ${fmtMm(m.coreThicknessMm)} мм`, m.material]),
      ...bom.edgeBands.slice(0, 4).map(b => [`Кромка ${fmtMm(b.thicknessMm)}×${fmtMm(b.widthMm)} мм`, catalogLabel(b.material,b.code)]),
      ...bom.hardware.slice(0, 6).map(h => [`${h.qty} шт.`, `${h.name} (${h.article})`])
    ];
    const legW = round2(s.frame.x + s.frame.w - legendX - 3);
    if (legW >= 70 && legendRows.length) {
      s.addTable({
        id: 'ov-legend',
        title: 'Основные материалы и фурнитура',
        x: legendX,
        y: s.body.y + 4,
        colWidths: [round2(legW * 0.3), round2(legW * 0.7)],
        headers: ['Элемент', 'Материал / артикул'],
        rows: legendRows,
        rowH: 4.5,
        headerH: 5.0,
        fontMm: 2.0
      });
    }
  }

  return {
    builder: s,
    meta: {
      scale: scaleObj.label,
      scaleRatio: sc,
      sourceCoverage: {
        kind: 'overview',
        originX, frontBottomY, planTopY,
        assemblyIds: recipe.assemblies.map(a => a.id),
        sectionCuts: sectionCuts.map(c => c.letter)
      }
    }
  };
}

function deriveSectionCuts(recipe) {
  const cuts = [];
  let idx = 0;
  for (const asm of recipe.assemblies) {
    if (asm.quarterTurn) continue; // Cuts on the front elevation run across wing A.
    const x0 = asm.blockOriginMm[0];
    const w = asm.spec.widthMm;
    const secs = Array.isArray(asm.spec?.sections) && asm.spec.sections.length > 0 ? asm.spec.sections : null;
    if (secs) {
      let curX = x0 + asm.spec.panelThicknessMm;
      for (const sec of secs) {
        const secW = sec.openingWidthMm ?? sec.clearWidthMm ?? 0;
        const cutXMm = round3(curX + secW / 2);
        cuts.push({
          letter: SECTION_LETTERS[idx % SECTION_LETTERS.length],
          assemblyId: asm.id,
          sectionId: sec.id,
          label: `${asm.id} / ${sec.id}`,
          cutXMm,
          minXMm: curX,
          maxXMm: round3(curX + secW)
        });
        curX += secW + asm.spec.panelThicknessMm;
        idx++;
        if (cuts.length >= 4) break;
      }
    } else {
      cuts.push({
        letter: SECTION_LETTERS[idx % SECTION_LETTERS.length],
        assemblyId: asm.id,
        sectionId: null,
        label: asm.blockName || asm.id,
        cutXMm: round3(x0 + w / 2),
        minXMm: x0,
        maxXMm: round3(x0 + w)
      });
      idx++;
    }
    if (cuts.length >= 4) break;
  }
  return cuts;
}

function buildSectionsSheet(recipe, bom, paper, titleBlockCfg, sectionCuts) {
  const s = createSheetBuilder({
    kind: 'sections',
    title: 'Вертикальные разрезы',
    subtitle: sectionCuts.map(c => `${c.letter}-${c.letter}`).join(', '),
    paper,
    titleBlockCfg
  });
  const H = recipe.projectBoundsMm.height;
  const D = recipe.projectBoundsMm.depth;
  const frontPlusZ = recipe.frontFacing === '+Z';

  const n = sectionCuts.length;
  const usableW = s.body.w - 16;
  const slotW = round2(usableW / Math.max(1, n));
  const availW = Math.max(30, slotW - 32);
  const availH = s.tb.y - s.body.y - 34;
  const scaleObj = pickStandardScale(D, H, availW, availH);
  const sc = scaleObj.ratio;
  const secW = round2(D * sc);
  const secH = round2(H * sc);

  for (let i = 0; i < n; i++) {
    const cut = sectionCuts[i];
    const originX = round2(s.body.x + i * slotW + 20);
    const topY = round2(s.body.y + 14);
    const botY = round2(topY + secH);
    const secBox = [{ x: originX, y: topY, w: secW, h: secH }];

    s.addFreeLabel(`Разрез ${cut.letter}-${cut.letter}`, round2(originX + secW / 2), round2(topY - 6), 3.0, {
      align: 'center', layer: 'TEXT', kind: 'view-title', avoidBoxes: secBox, stepDir: [0, -1]
    });

    // Panels intersected by the vertical cut plane x = cut.cutXMm.
    const cutPanels = bom.panels.filter(
      p => p.worldMinMm[0] <= cut.cutXMm + EPS && p.worldMaxMm[0] >= cut.cutXMm - EPS
    );
    const yStops = [0, H];
    const dStops = [0, D];

    for (const p of cutPanels) {
      const [dMin, dMax] = panelDepthInterval(p, D, frontPlusZ);
      const x1 = round2(originX + dMin * sc);
      const x2 = round2(originX + dMax * sc);
      const y1 = round2(botY - p.worldMaxMm[1] * sc);
      const y2 = round2(botY - p.worldMinMm[1] * sc);
      s.primitives.rects.push({
        x: x1, y: y1, w: round2(x2 - x1), h: round2(y2 - y1),
        layer: 'CONTOUR',
        fill: 'section'
      });
      if (!isFacade(p) && p.role !== 'back') {
        yStops.push(p.worldMinMm[1], p.worldMaxMm[1]);
      }
      if (p.panelId === 'plinth' || p.panelId === 'back') {
        dStops.push(dMin, dMax);
      }
    }

    const uniqY = uniqueSorted(yStops, 0.5);
    const uniqD = uniqueSorted(dStops, 0.5);
    if (uniqY.length > 2 && uniqY.length <= 12) {
      s.addVerticalChain({ coordsMm: uniqY, scaleRatio: sc, originYBottom: botY, refX: round2(originX + secW), side: 'right', tier: 1, chainId: `sec-${cut.letter}-y`, avoidBoxes: secBox });
    } else {
      s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: botY, refX: round2(originX + secW), side: 'right', tier: 1, chainId: `sec-${cut.letter}-y`, avoidBoxes: secBox });
    }
    s.addHorizontalChain({ coordsMm: uniqD.length <= 5 ? uniqD : [0, D], scaleRatio: sc, originX, refY: botY, side: 'bottom', tier: 1, chainId: `sec-${cut.letter}-d`, avoidBoxes: secBox });
  }

  return {
    builder: s,
    meta: {
      scale: scaleObj.label,
      scaleRatio: sc,
      sourceCoverage: { kind: 'sections', cuts: sectionCuts.map(c => c.letter) }
    }
  };
}

function buildModuleSheet(recipe, asm, bom, paper, titleBlockCfg) {
  const s = createSheetBuilder({
    kind: 'module',
    title: `Сборочный чертёж: ${asm.blockName || asm.id}`,
    subtitle: `Модуль ${asm.id}`,
    paper,
    titleBlockCfg
  });
  let asmPanels = bom.panels.filter(p => p.assemblyId === asm.id);
  if (asm.quarterTurn) {
    // Restore the module's own front for its three views and callouts.
    const local = linearAssembly(asm);
    asmPanels = asmPanels.map((p,i) => {
      const {worldMinMm,worldMaxMm,grooves} = local.panels[i];
      return {...p,worldMinMm,worldMaxMm,grooves:grooves ?? []};
    });
  }
  const frontPlusZ = recipe.frontFacing === '+Z';
  if (!asmPanels.length) throw new Error('Empty drawing module: ' + asm.id);

  // Compute exact local bounding box of this assembly.
  const minX = Math.min(...asmPanels.map(p => p.worldMinMm[0]));
  const maxX = Math.max(...asmPanels.map(p => p.worldMaxMm[0]));
  const minY = Math.min(...asmPanels.map(p => p.worldMinMm[1]));
  const maxY = Math.max(...asmPanels.map(p => p.worldMaxMm[1]));
  const minZ = Math.min(...asmPanels.map(p => p.worldMinMm[2]));
  const maxZ = Math.max(...asmPanels.map(p => p.worldMaxMm[2]));
  const W = round3(maxX - minX);
  const H = round3(maxY - minY);
  const D = round3(maxZ - minZ);

  // Left half: Front + Side + Top views; Right top: Panel & Hardware tables; Right middle: Isometric with callouts.
  const orthoBoxW = round2(s.body.w * 0.48 - 22);
  const orthoBoxH = round2(s.tb.y - s.body.y - 36);
  const scaleObj = pickStandardScale(W + D + 150, H + D + 150, orthoBoxW, orthoBoxH);
  const sc = scaleObj.ratio;

  const fW = round2(W * sc);
  const fH = round2(H * sc);
  const sideW = round2(D * sc);
  const originX = round2(s.body.x + 22);
  const frontTopY = round2(s.body.y + 14);
  const frontBotY = round2(frontTopY + fH);
  const sideOriginX = round2(originX + fW + 14);
  const topViewY = round2(frontBotY + 18);

  const viewBoxes = [
    { x: originX, y: frontTopY, w: fW, h: fH },
    { x: sideOriginX, y: frontTopY, w: sideW, h: fH },
    { x: originX, y: topViewY, w: fW, h: sideW }
  ];

  for (const p of asmPanels) {
    const lx1 = round2(originX + (p.worldMinMm[0] - minX) * sc);
    const lx2 = round2(originX + (p.worldMaxMm[0] - minX) * sc);
    const ly1 = round2(frontBotY - (p.worldMaxMm[1] - minY) * sc);
    const ly2 = round2(frontBotY - (p.worldMinMm[1] - minY) * sc);
    const [dMin, dMax] = panelDepthInterval(p, maxZ, frontPlusZ, minZ);
    const sx1 = round2(sideOriginX + dMin * sc);
    const sx2 = round2(sideOriginX + dMax * sc);
    const ty1 = round2(topViewY + dMin * sc);
    const ty2 = round2(topViewY + dMax * sc);
    const layer = p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR';

    s.primitives.rects.push({ x: lx1, y: ly1, w: round2(lx2 - lx1), h: round2(ly2 - ly1), layer });
    if (p.role === 'door' && p.hingeSide === 'top') drawLiftSymbol(s, p, lx1, lx2, ly1, ly2);
    s.primitives.rects.push({ x: sx1, y: ly1, w: round2(sx2 - sx1), h: round2(ly2 - ly1), layer });
    drawWorktopWindows(s,p,originX-minX*sc,topViewY,sc,maxZ,frontPlusZ,minZ);
    s.primitives.rects.push({ x: lx1, y: ty1, w: round2(lx2 - lx1), h: round2(ty2 - ty1), layer });
  }

  s.addHorizontalChain({ coordsMm: [0, W], scaleRatio: sc, originX, refY: frontTopY, side: 'top', tier: 1, chainId: `mod-${asm.id}-w`, avoidBoxes: viewBoxes });
  s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: frontBotY, refX: originX, side: 'left', tier: 1, chainId: `mod-${asm.id}-h`, avoidBoxes: viewBoxes });
  s.addHorizontalChain({ coordsMm: [0, D], scaleRatio: sc, originX: sideOriginX, refY: frontTopY, side: 'top', tier: 1, chainId: `mod-${asm.id}-d`, avoidBoxes: viewBoxes });

  // Right top: Module Panel Specification table.
  const rightX = round2(s.body.x + s.body.w * 0.50);
  const rightW = round2(s.body.x + s.body.w - rightX - 1);
  const tblCols = [12, round2(rightW * 0.25), 11, round2(rightW * 0.24), round2(rightW * 0.14), round2(rightW - 23 - rightW * 0.63)];
  const modProfiles = new Map();
  for (const p of asmPanels) {
    const key = JSON.stringify([p.articlePosition,p.name,p.profileSignature]);
    const prev = modProfiles.get(key);
    if (prev) prev.qty++;
    else modProfiles.set(key, { p, qty: 1 });
  }
  const panelRows = [...modProfiles.values()].slice(0, 18).map(({ p, qty }) => [
    p.articlePosition,
    p.name,
    String(qty),
    `${fmtMm(p.finishedLengthMm)}×${fmtMm(p.finishedWidthMm)}`,
    p.machiningNote,
    p.bandSummary
  ]);
  const niche = asm.spec.niche;
  if (niche) {
    const gaps = [niche.leftGapMm, niche.rightGapMm, niche.rearGapMm, niche.frontGapMm];
    s.addLabel(`Ниша (Ш × Г) ${niche.widthMm} × ${niche.depthMm} мм`,
      rightX, s.body.y + 1, 2.4, { kind: 'niche' });
    s.addLabel(`Зазоры слева / справа / сзади / спереди  ${gaps.map(v => v ?? 0).join(' / ')} мм`,
      rightX, s.body.y + 5, 2.4, { kind: 'installation-gaps' });
  }
  const pTbl = s.addTable({
    id: `mod-${asm.id}-panels`,
    title: `Спецификация панелей (${asmPanels.length} шт.)`,
    x: rightX,
    y: s.body.y + (niche ? 10 : 2),
    colWidths: tblCols,
    headers: ['Поз.', 'Наименование', 'Кол.', 'Д×Ш', 'Паз', 'Кромка'],
    rows: panelRows,
    rowH: 4.2,
    headerH: 4.8,
    fontMm: 2.0
  });

  // Right bottom (above title block): Clean 3D Isometric wireframe with callout leaders!
  const isoTopY = round2(pTbl.y + pTbl.h + 6);
  const isoAvailH = round2(s.tb.y - isoTopY - 14);
  const isoAvailW = round2(rightW - 28);
  if (isoAvailH >= 40 && isoAvailW >= 50) {
    const cos30 = Math.cos(Math.PI / 6);
    const sin30 = 0.5;
    const proj = (x, y, d) => [
      (x - minX) * cos30 - d * cos30,
      -(y - minY) - (x - minX) * sin30 - d * sin30
    ];
    const corners = [];
    for (const x of [minX, maxX]) for (const y of [minY, maxY]) for (const d of [0, D]) corners.push(proj(x, y, d));
    const uMin = Math.min(...corners.map(c => c[0]));
    const uMax = Math.max(...corners.map(c => c[0]));
    const vMin = Math.min(...corners.map(c => c[1]));
    const vMax = Math.max(...corners.map(c => c[1]));
    const isoScale = Math.min(isoAvailW / Math.max(1, uMax - uMin), isoAvailH / Math.max(1, vMax - vMin));
    const isoOffX = round2(rightX + 14 + (isoAvailW - (uMax - uMin) * isoScale) / 2 - uMin * isoScale);
    const isoOffY = round2(isoTopY + 3 + (isoAvailH - (vMax - vMin) * isoScale) / 2 - vMin * isoScale);
    const toIso = (x, y, d) => {
      const [u, v] = proj(x, y, d);
      return [round2(isoOffX + u * isoScale), round2(isoOffY + v * isoScale)];
    };

    const isoBox = {
      x: round2(isoOffX + uMin * isoScale - 2),
      y: round2(isoOffY + vMin * isoScale - 2),
      w: round2((uMax - uMin) * isoScale + 4),
      h: round2((vMax - vMin) * isoScale + 4)
    };
    const isoEdges = [
      [0, 1], [1, 3], [3, 2], [2, 0],
      [4, 5], [5, 7], [7, 6], [6, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    for (const p of asmPanels) {
      const [dMin, dMax] = panelDepthInterval(p, maxZ, frontPlusZ, minZ);
      const pts = [
        toIso(p.worldMinMm[0], p.worldMinMm[1], dMin),
        toIso(p.worldMaxMm[0], p.worldMinMm[1], dMin),
        toIso(p.worldMinMm[0], p.worldMaxMm[1], dMin),
        toIso(p.worldMaxMm[0], p.worldMaxMm[1], dMin),
        toIso(p.worldMinMm[0], p.worldMinMm[1], dMax),
        toIso(p.worldMaxMm[0], p.worldMinMm[1], dMax),
        toIso(p.worldMinMm[0], p.worldMaxMm[1], dMax),
        toIso(p.worldMaxMm[0], p.worldMaxMm[1], dMax)
      ];
      for (const [a, b] of isoEdges) {
        s.primitives.lines.push({ x1: pts[a][0], y1: pts[a][1], x2: pts[b][0], y2: pts[b][1], layer: 'CONTOUR', style: 'thin' });
      }
    }

    // Place clean non-overlapping position callouts along left/right rails of the isometric view.
    const seenPos = new Set();
    let calloutIdx = 0;
    for (const p of asmPanels) {
      if (seenPos.has(p.articlePosition)) continue;
      seenPos.add(p.articlePosition);
      if (calloutIdx >= 10) break;
      const [dMin, dMax] = panelDepthInterval(p, maxZ, frontPlusZ, minZ);
      const [ax, ay] = toIso(
        (p.worldMinMm[0] + p.worldMaxMm[0]) / 2,
        (p.worldMinMm[1] + p.worldMaxMm[1]) / 2,
        (dMin + dMax) / 2
      );
      const goRight = ax >= isoBox.x + isoBox.w / 2;
      const railX = round2(goRight ? isoBox.x + isoBox.w + 6 : isoBox.x - 6);
      const lbl = s.addFreeLabel(p.articlePosition, railX, ay, 2.5, {
        align: 'center',
        layer: 'CALLOUT',
        kind: 'callout',
        avoidBoxes: [...viewBoxes, isoBox],
        stepDir: [0, 1],
        stepMm: 4.5
      });
      const lx = round2(lbl.x + lbl.w / 2);
      const ly = round2(lbl.y + lbl.h / 2);
      s.primitives.lines.push({ x1: ax, y1: ay, x2: lx, y2: ly, layer: 'CALLOUT', style: 'thin' });
      s.primitives.circles.push({ cx: ax, cy: ay, r: 0.7, layer: 'CALLOUT', fill: true });
      calloutIdx++;
    }
  }

  return {
    builder: s,
    meta: {
      scale: scaleObj.label,
      scaleRatio: sc,
      sourceCoverage: {
        kind: 'module',
        assemblyId: asm.id,
        originX, frontBotY, sideOriginX, topViewY,
        panelIdentities: asmPanels.map(p => p.identity)
      }
    }
  };
}

function buildCutSheet(cuts, sheet, index, paper, titleBlockCfg) {
  const {lengthMm:L,widthMm:W,kerfMm,trimMm}=cuts;
  const s=createSheetBuilder({kind:'cutting',paper,titleBlockCfg,
    title:'Раскрой '+(index+1)+' / '+cuts.sheetCount+' · '+baseMaterial(sheet.material),
    subtitle:L+'×'+W+'×'+sheet.thicknessMm+' мм · '+(sheet.grain==='none'?'без текстуры':'текстура вдоль X')});
  const used=sheet.parts.reduce((sum,p)=>sum+p.w*p.h,0);
  const fill=round2(used*100/(L*W));
  const table=s.addTable({id:'cut-summary',x:s.body.x,y:s.body.y,
    headers:['Лист X/Y','Материал','Деталей','Заполнение %','Обрезки %','Пропил / Опиловка'],
    colWidths:[22,s.body.w-146,22,32,26,44],
    rows:[[(index+1)+'/'+cuts.sheetCount,baseMaterial(sheet.material),String(sheet.parts.length),
      fmtMm(fill),fmtMm(round2(100-fill)),kerfMm+' / '+trimMm+' мм']]});
  const top=table.y+table.h+2;
  const available=s.tb.y-top;
  const scale=pickStandardScale(L,W,s.body.w-8,available-8), sc=scale.ratio;
  const x=round2(s.body.x+(s.body.w-L*sc)/2), y=round2(top+(available-W*sc)/2);
  s.primitives.rects.push({x,y,w:L*sc,h:W*sc,layer:'CONTOUR'});
  for (const p of sheet.parts) {
    const r={x:x+p.x*sc,y:y+p.y*sc,w:p.w*sc,h:p.h*sc,layer:'CUT_PART'};
    s.primitives.rects.push(r);
    const text=p.position+' · '+p.w+'×'+p.h;
    const label=estimateTextWidthMm(text,2.2)<r.w-3?text:String(p.position);
    if (r.h>5 && estimateTextWidthMm(label,2.2)<r.w-3)
      s.addLabel(label,r.x+1.5,r.y+r.h/2+0.7,2.2,{kind:'cut-part'});
  }
  return {builder:s,meta:{scale:scale.label,scaleRatio:sc,sourceCoverage:{kind:'cutting',index,x,y}}};
}

function buildViews(recipe,bom,paper,titleBlockCfg) {
  const s=createSheetBuilder({kind:'views',paper,titleBlockCfg,title:'Аксонометрия',subtitle:'Общие виды'});
  const {width:W,height:H,depth:D}=recipe.projectBoundsMm;
  const available=s.tb.y-s.body.y;
  const cell=s.body.w/3, u=Math.sqrt(3)/2;
  const scale=pickStandardScale((W+D)*u,H+(W+D)/2,cell-6,available-18);
  const sc=scale.ratio;
  for (const [i,name] of ['Спереди','Без фасадов','Сзади'].entries()) {
    const cx=s.body.x+(i+0.5)*cell, top=s.body.y+12+(available-16-(H+(W+D)/2)*sc)/2;
    s.addLabel(name,cx-estimateTextWidthMm(name,3)/2,s.body.y+6,3,{kind:'view'});
    const project=(x,y,d)=>{
      if (i===2) { x=W-x; d=D-d; }
      return [cx+(x+d-(W+D)/2)*u*sc,top+(H-y+(W-x+d)/2)*sc];
    };
    for (const p of bom.panels) {
      const facade=isFacade(p);
      if (facade && i===1) continue;
      const z=panelDepthInterval(p,D,recipe.frontFacing==='+Z');
      const pts=Array.from({length:8},(_,n)=>project((n&1?p.worldMaxMm:p.worldMinMm)[0],
        (n&2?p.worldMaxMm:p.worldMinMm)[1],z[n>>2]));
      for (let a=0;a<8;a++) for (const bit of [1,2,4]) if (!(a&bit)) {
        const [x1,y1]=pts[a], [x2,y2]=pts[a+bit];
        s.primitives.lines.push({x1,y1,x2,y2,layer:facade?'KINEMATICS':'CONTOUR'});
      }
    }
  }
  return {builder:s,meta:{scale:scale.label,scaleRatio:sc,sourceCoverage:{kind:'views'}}};
}

function orientPanel(p) {
  if (p.curve || p.finishedLengthMm>=p.finishedWidthMm*0.45) return p;
  const L=p.finishedLengthMm, b=p.bandSides;
  return {...p,finishedLengthMm:p.finishedWidthMm,finishedWidthMm:L,
    cutLengthMm:p.cutWidthMm,cutWidthMm:p.cutLengthMm,
    bandSides:{left:b.bottom,right:b.top,top:b.left,bottom:b.right},
    bandSummary:formatBandSummary({left:b.bottom,right:b.top,top:b.left,bottom:b.right}),
    bores:p.bores.map(h=>({...h,x:h.y,y:round3(L-h.x),dx:h.dy,dy:-h.dx})),
    grooves:p.grooves.map(g=>({...g,axis:1-g.axis,...(g.axis===0
      ?{startMm:L-g.endMm,endMm:L-g.startMm}:{centerMm:L-g.centerMm})})),
    mitreCuts:p.mitreCuts.map(m=>({...m,axis:1-m.axis,max:m.axis===0?!m.max:m.max}))};
}

function buildPanelDrillingSheet(profile, paper, titleBlockCfg) {
  const raw = profile.representative;
  const p = orientPanel(raw);
  const s = createSheetBuilder({
    kind: 'panel',
    title: `Деталировка: Поз. ${profile.positions.join(',')} — ${p.name}`,
    subtitle: (raw===p?'':'Поворот 90° по часовой · ') + `Кол-во: ${profile.qty} шт. · ${fmtMm(p.finishedLengthMm)}×${fmtMm(p.finishedWidthMm)}×${fmtMm(p.finishedThicknessMm)} мм`,
    paper,
    titleBlockCfg
  });

  const L = p.finishedLengthMm;
  const W = p.finishedWidthMm;

  // Left ~56% of sheet for panel view + generous margins for multi-tier X/Y dimension chains;
  // Right ~42% for Bore Table + Layer Stack Table (above title block).
  const leftAreaW = round2(s.body.w * 0.56);
  const drawAvailW = leftAreaW - 44;
  const drawAvailH = round2(s.body.h - 46);
  const scaleObj = pickStandardScale(L, W, drawAvailW, drawAvailH);
  const sc = scaleObj.ratio;

  const drawW = round2(L * sc);
  const drawH = round2(W * sc);
  const originX = round2(s.body.x + 26 + Math.max(0, (drawAvailW - drawW) / 2));
  const topY = round2(s.body.y + 20 + Math.max(0, (drawAvailH - drawH) / 2));
  const botY = round2(topY + drawH);
  const panelBox = { x: originX, y: topY, w: drawW, h: drawH };

  // Panel outer contour (including optional round corner fillet).
  if (p.curve?.kind === 'round') {
    const r = round2(p.curve.radiusMm * sc);
    // Fillet at top-right corner in local XY.
    s.primitives.lines.push({ x1: originX, y1: botY, x2: round2(originX + drawW), y2: botY, layer: 'CONTOUR' });
    s.primitives.lines.push({ x1: round2(originX + drawW), y1: botY, x2: round2(originX + drawW), y2: round2(topY + r), layer: 'CONTOUR' });
    s.primitives.arcs.push({ cx: round2(originX + drawW - r), cy: round2(topY + r), r, startDeg: 270, endDeg: 360, layer: 'CONTOUR' });
    s.primitives.lines.push({ x1: round2(originX + drawW - r), y1: topY, x2: originX, y2: topY, layer: 'CONTOUR' });
    s.primitives.lines.push({ x1: originX, y1: topY, x2: originX, y2: botY, layer: 'CONTOUR' });
  } else {
    s.primitives.rects.push({ x: originX, y: topY, w: drawW, h: drawH, layer: 'CONTOUR' });
  }

  // Edge banding visual double-line indicator along each banded edge.
  const bandInset = 1.4;
  if (p.bandSides.bottom) {
    s.primitives.lines.push({ x1: originX, y1: round2(botY - bandInset), x2: round2(originX + drawW), y2: round2(botY - bandInset), layer: 'GROOVE', style: 'dashed' });
  }
  if (p.bandSides.top) {
    s.primitives.lines.push({ x1: originX, y1: round2(topY + bandInset), x2: round2(originX + drawW), y2: round2(topY + bandInset), layer: 'GROOVE', style: 'dashed' });
  }
  if (p.bandSides.left) {
    s.primitives.lines.push({ x1: round2(originX + bandInset), y1: topY, x2: round2(originX + bandInset), y2: botY, layer: 'GROOVE', style: 'dashed' });
  }
  if (p.bandSides.right) {
    s.primitives.lines.push({ x1: round2(originX + drawW - bandInset), y1: topY, x2: round2(originX + drawW - bandInset), y2: botY, layer: 'GROOVE', style: 'dashed' });
  }

  // Grooves (AddCut rectangular slots).
  const grooveXCoords = [];
  const grooveYCoords = [];
  for (const g of p.grooves) {
    let gx1, gy1, gx2, gy2;
    if (g.axis === 0) {
      // Runs along local X, width across local Y centered at centerMm.
      gx1 = round2(originX + g.startMm * sc);
      gx2 = round2(originX + g.endMm * sc);
      gy1 = round2(botY - (g.centerMm + g.widthMm / 2) * sc);
      gy2 = round2(botY - (g.centerMm - g.widthMm / 2) * sc);
      if (!g.through) grooveYCoords.push(g.centerMm);
    } else {
      // Runs along local Y, width across local X centered at centerMm.
      gx1 = round2(originX + (g.centerMm - g.widthMm / 2) * sc);
      gx2 = round2(originX + (g.centerMm + g.widthMm / 2) * sc);
      gy1 = round2(botY - g.endMm * sc);
      gy2 = round2(botY - g.startMm * sc);
      if (!g.through) grooveXCoords.push(g.centerMm);
    }
    if (g.through) {
      const across=g.axis===0?grooveYCoords:grooveXCoords;
      const along=g.axis===0?grooveXCoords:grooveYCoords;
      across.push(g.centerMm-g.widthMm/2,g.centerMm+g.widthMm/2);
      along.push(g.startMm,g.endMm);
    }
    s.primitives.rects.push({
      ...(g.through?{cutoutSign:g.sign}:{}),
      x: gx1, y: gy1, w: round2(gx2 - gx1), h: round2(gy2 - gy1),
      layer: g.through?'CONTOUR':'GROOVE',
      fill: g.through?'none':'groove'
    });
  }

  // 45° Mitre cuts visual highlight.
  for (const mc of p.mitreCuts) {
    const bevelInset = Math.min(3.5, Math.max(1.6, p.finishedThicknessMm * sc * 0.4));
    if (mc.axis === 0) {
      const mx = mc.max ? round2(originX + drawW - bevelInset) : round2(originX + bevelInset);
      s.primitives.lines.push({ x1: mx, y1: topY, x2: mx, y2: botY, layer: 'SECTION_LINE', style: 'dashed' });
    } else {
      const my = mc.max ? round2(topY + bevelInset) : round2(botY - bevelInset);
      s.primitives.lines.push({ x1: originX, y1: my, x2: round2(originX + drawW), y2: my, layer: 'SECTION_LINE', style: 'dashed' });
    }
  }

  // Draw all bores (face, through, edge) with non-overlapping index numbers.
  const boreXCoords = [];
  const boreYCoords = [];
  const boreMarkers = [];
  for (const b of p.bores) {
    const bx = round2(originX + b.x * sc);
    const by = round2(botY - b.y * sc);
    boreXCoords.push(b.x);
    boreYCoords.push(b.y);
    const r = Math.max(0.9, round2((b.d / 2) * sc));

    if (b.isFace || b.isThrough) {
      const layer = b.isThrough ? 'BORE_THROUGH' : 'BORE_FACE';
      s.primitives.circles.push({ cx: bx, cy: by, r, layer });
      if (b.isThrough) {
        s.primitives.circles.push({ cx: bx, cy: by, r: round2(r * 0.55), layer });
      }
      const ch = round2(r + 1.0);
      s.primitives.lines.push({ x1: round2(bx - ch), y1: by, x2: round2(bx + ch), y2: by, layer, style: 'thin' });
      s.primitives.lines.push({ x1: bx, y1: round2(by - ch), x2: bx, y2: round2(by + ch), layer, style: 'thin' });
    } else {
      // Edge bore: draw dashed depth corridor entering from the edge.
      const ex = round2(originX + (b.x + b.dx * b.t) * sc);
      const ey = round2(botY - (b.y + b.dy * b.t) * sc);
      s.primitives.lines.push({ x1: bx, y1: by, x2: ex, y2: ey, layer: 'BORE_EDGE', style: 'dashed' });
      s.primitives.circles.push({ cx: bx, cy: by, r: 0.7, layer: 'BORE_EDGE', fill: true });
    }
    boreMarkers.push({ x: round2(bx - r), y: round2(by - r), w: round2(r * 2), h: round2(r * 2) });
  }

  // Right side: Bore Table + Layer Stack Table (must be placed BEFORE free labels so labels avoid tables).
  const rightX = round2(s.body.x + leftAreaW + 2);
  const rightW = round2(s.body.x + s.body.w - rightX - 1);
  let rightY = s.body.y + 1;

  // Compact panel summary info box.
  const infoRows = [
    ['Позиции / Обозн.', `${profile.positions.join(', ')}  (${p.designation})`],
    ['Материал основы', `${catalogLabel(p.material)} (${fmtMm(p.coreThicknessMm)} мм)`],
    ['Размер готовый / заготовка', `${fmtMm(L)}×${fmtMm(W)}×${fmtMm(p.finishedThicknessMm)} / ${fmtMm(p.cutLengthMm)}×${fmtMm(p.cutWidthMm)} мм`],
    ['Кромка (L1,L2,W1,W2)', p.bandSummary],
    ['Пазы / запилы / гибы', p.machiningNote]
  ];
  const infoBox = s.addTable({
    id: `panel-${profile.profileIndex}-info`,
    title: `Карта панели (изготовить: ${profile.qty} шт.)`,
    x: rightX,
    y: rightY,
    colWidths: [round2(rightW * 0.36), round2(rightW * 0.64)],
    headers: ['Параметр', 'Значение'],
    rows: infoRows,
    rowH: 4.3,
    headerH: 4.6,
    fontMm: 2.0
  });
  rightY = round2(infoBox.y + infoBox.h + 3);

  // Layer stack table (core + veneers, when present).
  if (p.plastics.length > 0) {
    const layerRows = [
      ...p.plastics.filter(pl => pl.side === 0).map(pl => ['Пласть 1 · '+pl.textureOrientation, catalogLabel(pl.material), `${fmtMm(pl.thicknessMm)} мм`]),
      ['Основа', catalogLabel(p.material), `${fmtMm(p.coreThicknessMm)} мм`],
      ...p.plastics.filter(pl => pl.side === 1).map(pl => ['Пласть 2 · '+pl.textureOrientation, catalogLabel(pl.material), `${fmtMm(pl.thicknessMm)} мм`])
    ];
    const layerBox = s.addTable({
      id: `panel-${profile.profileIndex}-layers`,
      title: 'Слои облицовки',
      x: rightX,
      y: rightY,
      colWidths: [round2(rightW * 0.22), round2(rightW * 0.58), round2(rightW * 0.20)],
      headers: ['Слой · код текстуры', 'Материал', 'Толщ.'],
      rows: layerRows,
      rowH: 4.1,
      headerH: 4.5,
      fontMm: 2.0
    });
    rightY = round2(layerBox.y + layerBox.h + 3);
  }

  // Bore table (№ | D | H | X | Y | Z | Тип), fitting cleanly above title block.
  const maxBoreTableH = round2(s.tb.y - rightY - 4);
  if (p.bores.length > 0) {
    const rowH = p.bores.length > 22 ? 3.5 : 4.1;
    const maxSingleColRows = Math.max(4, Math.floor((maxBoreTableH - 10) / rowH));
    const groups = Map.groupBy(p.bores,b=> 'Ø'+fmtMm(b.d)+'×'+fmtMm(b.t)+' '+b.kindLabel);
    const boreRows = [...groups].flatMap(([title,holes])=>[
      [holes.length+' отв. '+title],...holes.map(b => [
      String(b.index),
      fmtMm(b.d),
      b.isThrough ? 'скв.' : fmtMm(b.t),
      fmtMm(b.x),
      fmtMm(b.y),
      fmtMm(b.z),
      b.kindLabel
    ])]);

    if (boreRows.length <= maxSingleColRows) {
      const bCols = [10, 14, 15, round2((rightW - 65) / 2), round2((rightW - 65) / 2), 13, 13];
      s.addTable({
        id: `panel-${profile.profileIndex}-bores`,
        title: `Таблица отверстий (${p.bores.length} шт.)`,
        x: rightX,
        y: rightY,
        colWidths: bCols,
        headers: ['№', 'Ø', 'H', 'X', 'Y', 'Z', 'Тип'],
        rows: boreRows,
        rowH,
        headerH: 4.6,
        fontMm: 1.95
      });
    } else {
      // Split cleanly into two side-by-side compact columns so every bore fits above title block.
      const half = Math.ceil(boreRows.length / 2);
      const subW = round2((rightW - 2) / 2);
      const bCols = [7, 9, 10, round2((subW - 44) / 2), round2((subW - 44) / 2), 9, 9];
      s.addTable({
        id: `panel-${profile.profileIndex}-bores-1`,
        title: `Отверстия 1–${half} из ${p.bores.length}`,
        x: rightX,
        y: rightY,
        colWidths: bCols,
        headers: ['№', 'Ø', 'H', 'X', 'Y', 'Z', 'Тип'],
        rows: boreRows.slice(0, half),
        rowH: Math.min(3.6, round2((maxBoreTableH - 10) / Math.max(1, half))),
        headerH: 4.4,
        fontMm: 1.7
      });
      s.addTable({
        id: `panel-${profile.profileIndex}-bores-2`,
        title: `Отверстия ${half + 1}–${p.bores.length}`,
        x: round2(rightX + subW + 2),
        y: rightY,
        colWidths: bCols,
        headers: ['№', 'Ø', 'H', 'X', 'Y', 'Z', 'Тип'],
        rows: boreRows.slice(half),
        rowH: Math.min(3.6, round2((maxBoreTableH - 10) / Math.max(1, half))),
        headerH: 4.4,
        fontMm: 1.7
      });
    }
  } else {
    s.addTable({
      id: `panel-${profile.profileIndex}-bores`,
      title: 'Таблица отверстий',
      x: rightX,
      y: rightY,
      colWidths: [rightW],
      headers: ['Присадка'],
      rows: [['Отверстия отсутствуют (0 шт.)']],
      rowH: 4.6,
      headerH: 4.8,
      fontMm: 2.1
    });
  }

  // Place bore index numbers cleanly inside panel (inward from near edges so they never cross contour lines).
  const contourEdges = [
    { x: originX - 0.8, y: topY, w: 1.6, h: drawH },
    { x: round2(originX + drawW - 0.8), y: topY, w: 1.6, h: drawH },
    { x: originX, y: topY - 0.8, w: drawW, h: 1.6 },
    { x: originX, y: round2(botY - 0.8), w: drawW, h: 1.6 }
  ];
  for (const b of p.bores) {
    const bx = round2(originX + b.x * sc);
    const by = round2(botY - b.y * sc);
    const dirX = b.x > L * 0.65 ? -1 : 1;
    const dirY = b.y > W * 0.65 ? 1 : -1;
    s.addFreeLabel(String(b.index), round2(bx + dirX * 3.0), round2(by + dirY * 2.4), 2.0, {
      align: 'center',
      layer: 'TEXT',
      kind: 'bore-index',
      avoidBoxes: [...boreMarkers, ...contourEdges],
      stepDir: [dirX, dirY],
      stepMm: 2.8,
      maxSteps: 12
    });
  }

  // Tiered collision-free X and Y dimension chains (overall tier dynamically clears tier-1 staggered labels!).
  const avoidContours = [panelBox];
  const xChain = uniqueSorted([0, L, ...boreXCoords.filter(x => x > EPS && x < L - EPS)], 0.1);
  const gXChain = grooveXCoords.length ? uniqueSorted([0, L, ...grooveXCoords], 0.1) : null;
  if (xChain.length > 2 && xChain.length <= 14) {
    const t1Bottom = s.addHorizontalChain({ coordsMm: xChain, scaleRatio: sc, originX, refY: botY, side: 'bottom', tier: 1, chainId: `p-${profile.profileIndex}-bx`, avoidBoxes: avoidContours });
    const t2LineY = Math.min(round2(s.body.y + s.body.h - 4), round2(t1Bottom + 5.5));
    s.addHorizontalChain({ coordsMm: [0, L], scaleRatio: sc, originX, refY: botY, side: 'bottom', tier: 2, explicitLineY: t2LineY, chainId: `p-${profile.profileIndex}-L`, avoidBoxes: avoidContours });
  } else {
    s.addHorizontalChain({ coordsMm: [0, L], scaleRatio: sc, originX, refY: botY, side: 'bottom', tier: 1, chainId: `p-${profile.profileIndex}-L`, avoidBoxes: avoidContours });
  }
  if (gXChain && gXChain.length > 2) {
    s.addHorizontalChain({ coordsMm: gXChain, scaleRatio: sc, originX, refY: topY, side: 'top', tier: 1, chainId: `p-${profile.profileIndex}-gx`, avoidBoxes: avoidContours });
  }

  const yChain = uniqueSorted([0, W, ...boreYCoords.filter(y => y > EPS && y < W - EPS)], 0.1);
  const gYChain = grooveYCoords.length ? uniqueSorted([0, W, ...grooveYCoords], 0.1) : null;
  if (yChain.length > 2 && yChain.length <= 14) {
    const t1Left = s.addVerticalChain({ coordsMm: yChain, scaleRatio: sc, originYBottom: botY, refX: originX, side: 'left', tier: 1, chainId: `p-${profile.profileIndex}-by`, avoidBoxes: avoidContours });
    const t2LineX = Math.max(round2(s.body.x + 8), round2(t1Left - 3.5));
    s.addVerticalChain({ coordsMm: [0, W], scaleRatio: sc, originYBottom: botY, refX: originX, side: 'left', tier: 2, explicitLineX: t2LineX, chainId: `p-${profile.profileIndex}-W`, avoidBoxes: avoidContours });
  } else {
    s.addVerticalChain({ coordsMm: [0, W], scaleRatio: sc, originYBottom: botY, refX: originX, side: 'left', tier: 1, chainId: `p-${profile.profileIndex}-W`, avoidBoxes: avoidContours });
  }
  if (gYChain && gYChain.length > 2) {
    s.addVerticalChain({ coordsMm: gYChain, scaleRatio: sc, originYBottom: botY, refX: round2(originX + drawW), side: 'right', tier: 1, chainId: `p-${profile.profileIndex}-gy`, avoidBoxes: avoidContours });
  }

  // Base origin symbol at (0, 0) bottom-left corner of panel.
  s.primitives.circles.push({ cx: originX, cy: botY, r: 1.0, layer: 'DIMENSION' });

  return {
    builder: s,
    meta: {
      scale: scaleObj.label,
      scaleRatio: sc,
      sourceCoverage: {
        kind: 'panel',
        profileIndex: profile.profileIndex,
        qty: profile.qty,
        panelIdentities: profile.identities,
        positions: profile.positions,
        rotated: p!==raw,originX,botY,
        finishedSizeMm: [raw.finishedLengthMm, raw.finishedWidthMm, p.finishedThicknessMm],
        cutSizeMm: [raw.cutLengthMm, raw.cutWidthMm],
        boreCount: p.bores.length,
        bores: raw.bores.map(b => ({ index: b.index, x: b.x, y: b.y, z: b.z, d: b.d, t: b.t, kindLabel: b.kindLabel })),
        grooveCount: p.grooves.length,
        grooves: raw.grooves.map(g => ({ sign: g.sign || g.name, highFace:g.highFace, stopped:g.stopped,
          through:g.through,startMm:g.startMm,endMm:g.endMm, axis: g.axis, centerMm: g.centerMm, widthMm: g.widthMm, depthMm: g.depthMm })),
        mitreCutCount: p.mitreCuts.length,
        bandSummary: p.bandSummary
      }
    }
  };
}

export function buildMeasuredDrawingPack(recipe, options = {}) {
  const paperKey = options.paperFormat ?? 'A3';
  const paper = PAPER_FORMATS_MM[paperKey];
  if (!paper) {
    throw new RangeError(`Unsupported paperFormat "${paperKey}"; expected A3 or A4`);
  }
  const includePanelSheets = options.includePanelSheets !== false;
  const bom = computeDrawingBom(recipe, options.receipt ?? null, options.kinematics);
  const tbIn = options.titleBlock ?? {};
  const titleBlockCfg = {
    company: String(tbIn.company ?? 'КОНСТРУКТОРСКИЙ АЛЬБОМ').trim() || 'КОНСТРУКТОРСКИЙ АЛЬБОМ',
    orderNumber: String(tbIn.orderNumber ?? recipe.projectId ?? 'DRAFT').trim(),
    customer: String(tbIn.customer ?? '—').trim(),
    productName: String(tbIn.productName ?? recipe.source ?? 'Корпусное изделие').trim(),
    address: String(tbIn.address ?? '—').trim(),
    designer: String(tbIn.designer ?? 'Инженер-конструктор').trim(),
    notes: String(tbIn.notes ?? 'Предварительный расчётный выпуск; требуется проверка инженером').trim(),
    date: String(tbIn.date ?? new Date().toISOString().slice(0, 10)).trim()
  };

  const sectionCuts = deriveSectionCuts(recipe);
  const drafts = [
    buildTitleSheet(recipe, bom, paper, titleBlockCfg),
    ...buildSpecSheets(bom, paper, titleBlockCfg),
    buildViews(recipe,bom,paper,titleBlockCfg),
    buildOverviewSheet(recipe, bom, paper, titleBlockCfg, sectionCuts),
    buildSectionsSheet(recipe, bom, paper, titleBlockCfg, sectionCuts),
    ...recipe.assemblies.map(asm => buildModuleSheet(recipe, asm, bom, paper, titleBlockCfg))
  ];
  if (includePanelSheets) {
    for (const profile of bom.uniquePanelProfiles) {
      drafts.push(buildPanelDrillingSheet(profile, paper, titleBlockCfg));
    }
  }

  const cutting=options.shopProfile?.sheetSizeMm ? planSheetCuts(bom.panels,options.shopProfile) : null;
  if (cutting) cutting.sheets.forEach((sheet,i)=>drafts.push(buildCutSheet(cutting,sheet,i,paper,titleBlockCfg)));
  const totalSheets = drafts.length;
  const sheets = drafts.map((d, idx) => d.builder.finalize(idx + 1, totalSheets, d.meta));

  return {
    schemaVersion: DRAWINGS_SCHEMA_VERSION,
    projectId: recipe.projectId,
    paperFormat: paper.name,
    includePanelSheets,
    titleBlock: titleBlockCfg,
    bom,
    cutting,
    sheets,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
}
