import {computePanelCutSizeMm,resolvePanelBandSide} from './panel-finish-geometry.mjs';
export {computePanelCutSizeMm};
import {planSheetCuts,areaUm2,boardAreaM2,areaPercent} from './measured-cutting.mjs';
import {workshopSchedule,plannedHardware} from './drawing-workshop.mjs';
import {analyzeSiteFit} from './site-fit.mjs';
// Deterministic zero-dependency ESKD 2D drawing pack builder (GOST 2.302-68 scales,
// GOST 2.104 sheet frames/title blocks, A3/A4 assembly album, vertical sections,
// module sheets with isometric callouts, collision-free panel drilling/machining cards,
// and material/hardware BOM). Runs inside the source-only mutation sandbox.
// Never certifies engineering, blank sizes, attachment or production approval.

import { isStandardDrawingScale } from './gost-rules.mjs';
import { drawerSlots, panelSemantics, panelRoleLabel } from './measured-panel-semantics.mjs';
import { linearAssembly } from './measured-corner.mjs';
import {installedPanelBounds} from './room-envelope.mjs';
import { textWidthMm } from './measured-drawings-fonts.mjs';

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
  return String(round3(v)).replace('.', ',');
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

// Keep the full stock key on BOM and workshop records. Only the printed
// board caption omits the laboratory alias and a repeated paint marker.
function internalBoardCode(name,code) {
  return /^MDF\d+(?:[.,]\d+)?-LAB$/i.test(code) || /^эмаль$/i.test(code) && /эмаль$/i.test(name);
}

function boardCaption(name,code=materialCode(name)) {
  return catalogLabel(name,internalBoardCode(baseMaterial(name),code)?'':code);
}

function noun(n,one,few,many) {
  if(n%100>=11 && n%100<=14) return many;
  return n%10===1?one:n%10>=2 && n%10<=4?few:many;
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
  for (const band of panel.bands ?? []) {
    const side = resolvePanelBandSide(panel, blockOriginMm, band.edge);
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
    g.role, g.opId, g.sign, g.name, g.axis, g.centerMm, g.startMm, g.endMm, g.widthMm, g.depthMm, g.highFace, g.through, g.stopped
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
    enamel:item.paintedSides,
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

const isFacade = panel => ['door','drawer-facade','dishwasher-facade'].includes(panel.role);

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

// Keep the designation and identity verbatim. Only generated placeholder
// names need translation on the shop floor.
function panelCaption(panel,role,hinge) {
  if (panel.displayName !== undefined) return panel.displayName;
  if (panel.name && panel.name!==panel.panelId) return panel.name;
  return panelRoleLabel(panel.panelId,role,hinge);
}

function displayAssembly(asm,recipe) {
  const index=recipe.assemblies.findIndex(a=>a.id===asm.id);
  const mark='М'+String(index+1).padStart(2,'0');
  if (asm.displayName !== undefined) return mark+' · '+asm.displayName;
  if (asm.blockName && asm.blockName!=='Measured '+asm.id && asm.blockName!==asm.id)
    return mark+' · '+asm.blockName;
  const wing=recipe.corner ? (asm.quarterTurn?'крыло Б':'крыло А') : '';
  const tier={base:'низ',upper:'верх'}[asm.id.split('/').at(-1)];
  return [mark,wing,tier].filter(Boolean).join(' · ');
}

// These are local cross-references, not a renumbering of the native panels.
function drawingMark(p,asm,recipe) {
  if (p.designation && p.designation!==p.identity &&
      !(/^[A-Z][A-Z0-9_-]*\.\d+\./.test(p.designation) && p.designation.endsWith('.'+p.panelId)))
    return p.designation;
  return 'М'+String(recipe.assemblies.indexOf(asm)+1).padStart(2,'0')+'.'+
    String(asm.panels.indexOf(p)+1).padStart(2,'0');
}

function fittingName(f) {
  if (f.donor) return f.donor.name;
  if (f.name && f.name!==f.catalogId && f.name!==f.kind) return f.name;
  return ({runner:'Направляющие',hinge:'Петля',ejector:'Толкатель',shelfSupport:'Полкодержатель',
    connector:'Соединитель',dowel:'Шкант',pin:'Штифт'})[f.kind] || 'Фурнитура';
}

export function computeDrawingBom(recipe, receipt = null, kinematics = null) {
  if (!recipe || !Array.isArray(recipe.assemblies) || recipe.assemblies.length === 0) {
    throw new TypeError('Expected compiled measured-draft recipe with non-empty assemblies');
  }
  const receiptArtPos = extractReceiptArtPos(receipt);
  const painted=Map.groupBy(recipe.paintedEdges??[],p=>p.identity);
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
        ...(bores.length ? [bores.length+' отв.'] : []),
        ...(p.grooves?.some(g=>!g.through) ? ['Паз'] : []),
        ...(p.grooves?.some(g=>g.through) ? ['Вырез'] : []),
        ...(p.mitreCuts?.length ? ['Скос 45°'] : []),
        ...(p.curve ? [`${p.curve.kind === 'bend' ? 'Гиб' : 'Рад.'} R${fmtMm(p.curve.radiusMm)}`] : [])
      ];
      const paintedSides=painted.get(p.identity)?.flatMap(r=>r.edges).sort().join('');
      const rec = {
        identity: p.identity,
        assemblyId: asm.id,
        ...(asm.quarterTurn ? { quarterTurn: asm.quarterTurn, frontFacing: asm.frontFacing } : {}),
        assemblyName: displayAssembly(asm,recipe),
        mark: drawingMark(p,asm,recipe),
        panelId: p.panelId,
        role,
        ...(role === 'door' ? { hingeSide, openingAngleDeg: drawingAngle(p, hingeSide, asm, kinematics) } : {}),
        name: panelCaption(p,role,hingeSide),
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
        areaM2: boardAreaM2(areaUm2(cutLengthMm,cutWidthMm)),
        finishedAreaM2: boardAreaM2(areaUm2(p.faceSizeMm[0],p.faceSizeMm[1])),
        bandSides,
        ...(paintedSides?{enamel:true,paintedSides}:{}),
        bandSummary: paintedSides?(paintedSides==='BLRT'?'Все 4 торца, эмаль в цвет':'Эмаль на торцах'):formatBandSummary(bandSides),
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
    entry.panels.push(rec);
  }
  // Round the sum, never multiply the rounding error by the batch size.
  for(const m of materialMap.values()) {
    m.cutAreaM2=boardAreaM2(m.panels.reduce((s,p)=>s+areaUm2(p.cutLengthMm,p.cutWidthMm),0n));
    m.finishedAreaM2=boardAreaM2(m.panels.reduce((s,p)=>s+areaUm2(p.finishedLengthMm,p.finishedWidthMm),0n));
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
    if(f.meshPolicy==='drilling-only' && !f.donor) continue;
    const patterns = (f.requiredMemberPatterns ?? []).map(p =>
      typeof p === 'string' ? p : `${p.pattern}${p.count > 1 ? ' ×' + p.count : ''}`
    );
    const article = f.donor ? f.donor.objectCode+' / '+f.donor.materialCode : patterns.length ? patterns.join(' + ') :
      (f.catalogId && !/[a-z]/.test(f.catalogId) ? f.catalogId : 'Уточнить артикул');
    const name = fittingName(f);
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

  const hardware=[...hwMap.values(),...plannedHardware(recipe)];
  const totalBoardAreaM2 = boardAreaM2(panelRecords.reduce((s,r)=>s+areaUm2(r.cutLengthMm,r.cutWidthMm),0n));
  const totalBores = panelRecords.reduce((s, r) => s + r.bores.length, 0);
  const totalGrooves = panelRecords.reduce((s, r) => s + r.grooves.length, 0);

  return {
    panels: panelRecords,
    uniquePanelProfiles,
    materials: [...materialMap.values()],
    edgeBands: [...bandMap.values()],
    hardware,
    totals: {
      assemblies: recipe.assemblies.length,
      panels: panelRecords.length,
      uniqueProfiles: uniquePanelProfiles.length,
      totalBoardAreaM2,
      totalBandLengthMm,
      totalBandLengthM: Math.round(totalBandLengthMm) / 1000,
      fittings: hardware.reduce((sum,h)=>sum+h.qty,0),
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
    const c1 = frame.x + Math.round(frame.w * 0.18);
    const c2 = frame.x + Math.round(frame.w * 0.72);
    primitives.rects.push({x:frame.x,y:frame.y,w:c1-frame.x,h:headerH,layer:'FRAME',fill:'strip'});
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
    anchorPoint = null,
    leader = false,
    acceptBox = null,
    leaderFrom = null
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

    // Fan out from a machining mark only when the preferred ray is crowded.
    function* positions() {
      yield* candidates;
      if (leaderFrom) for (let radius=4;radius<=32;radius+=1.5) for (let i=0;i<24;i++) {
        const angle=i*Math.PI/12;
        yield [leaderFrom[0]+radius*Math.cos(angle),leaderFrom[1]+radius*Math.sin(angle)];
      }
    }
    const blockers = allBlockers();
    let chosen = null;
    for (const [cx, cy] of positions()) {
      const box = makeBox(cx, cy);
      if (!boxInside(box, bounds, 0.05)) continue;
      if (!blockers.some(b => boxesOverlap(box, b, 0.3))) {
        if (acceptBox && !acceptBox(box)) continue;
        chosen = { cx, cy, box };
        break;
      }
    }
    if (!chosen) {
      // A clamped bore index can obscure another hole or its leader.
      // Let the caller change placement priority without renumbering.
      if (kind==='bore-index') return null;
      // Fallback: clamp inside bounds and nudge outward.
      const clampedX = Math.max(bounds.x + w / 2 + 0.5, Math.min(bounds.x + bounds.w - w / 2 - 0.5, prefX));
      const clampedY = Math.max(bounds.y + h / 2 + 0.5, Math.min(bounds.y + bounds.h - h / 2 - 0.5, prefY));
      chosen = { cx: clampedX, cy: clampedY, box: makeBox(clampedX, clampedY) };
    }
    const displaced = Math.hypot(chosen.cx - prefX, chosen.cy - prefY) > 2.2;
    if ((displaced || leader) && anchorPoint) {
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
    // A card's plotted outline uses the rounded paper span before translation.
    const xs = coordsMm.map(c => round2(originX + (kind==='panel'?round2(c*scaleRatio):c*scaleRatio)));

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
      const prefY = round2(lineY + (tight ? dir * (3.6 + (i % 2) * 3.8) : -3.6));
      const lbl = addFreeLabel(text, midX, prefY, fontMm, {
        align: 'center',
        layer: 'DIMENSION',
        kind: 'dimension',
        avoidBoxes,
        stepDir: [0, dir],
        stepMm: 3.8,
        anchorPoint: [midX, lineY],
        leader: tight && Math.abs(prefY-lineY)>5 && ['overview','return','sections'].includes(kind)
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
    const ys = coordsMm.map(c => round2(originYBottom - (kind==='panel'?round2(c*scaleRatio):c*scaleRatio)));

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
      const prefX = round2(lineX + dir * (estW / 2 + (kind==='panel'?2.3:1.8)));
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
      const c1 = frame.x + Math.round(frame.w * 0.18);
      const c2 = frame.x + Math.round(frame.w * 0.72);
      const folio = String(sheetNumber).padStart(2,'0')+' / '+totalSheets;
      const code = {'rd-assembly':'СБОРКА','rd-body':'КОРПУС',spec:'ВЕДОМОСТЬ',views:'ВИДЫ',overview:'ОБЩИЙ ВИД',sections:'РАЗРЕЗЫ',return:'КРЫЛО Б',windows:'ВЫРЕЗЫ',
        equipment:'ОСНАЩЕНИЕ',profiles:'СЕЧЕНИЯ',machining:'ПАЗЫ',installation:'МОНТАЖ',module:'СБОРКА',
        panel:'ДЕТАЛЬ',drilling:'ПРИСАДКА',cutting:'РАСКРОЙ','cut-list':'ЗАГОТОВКИ'}[kind];
      cell(folio+'     '+code,c1-frame.x-5,frame.x+2.6,frame.y+2.7,3.4,{layer:'ACCENT',kind:'folio'});
      cell(title,c2-c1-7,c1+3,frame.y+2.2,4.0,{kind:'header'});
      const end = frame.x+frame.w;
      cell(titleBlockCfg.orderNumber,end-c2-49,c2+2.4,frame.y+3,2.8,{kind:'header'});
      addLabel('НЕ В ПРОИЗВОДСТВО',end-2.4,frame.y+3,2.7,{align:'right',layer:'CALLOUT',kind:'status'});
    }
    // Blank signature fields are intentional. The stamp cannot sign a release.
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
      const ry = round2(tb.y + r * rowH + (rowH-3.25)/2);
      for (let c = 0; c < 4; c++) {
        if (stampRows[r][c]) {
          cell(stampRows[r][c], colBounds[c][1], colBounds[c][0], ry, 2.45, { layer: 'TITLEBLOCK', kind: 'stamp' });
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
      Math.min(3.1,(midY-tb.y-2.1)/lines.length/1.35),{layer:'TITLEBLOCK',kind:'stamp'}));
    // The full title is above the drawing. Repeat a short reference in the
    // stamp so a shared card with many positions never shrinks to microtype.
    const stampTitle=({panel:title.split(' — ')[0].replace('Деталировка: ',''),
      drilling:title.split('   ·   ')[0],spec:'Спецификация',
      module:title.split('   /   ').at(-1),cutting:title.split('    ·    ')[0],
      return:'Крыло Б',installation:'Монтаж',sections:'Вертикальные разрезы'})[kind]??title;
    const stampNote=({panel:subtitle?.split(' · ').at(-1),overview:'Фасад и план',
      drilling:'Без отражения, мм'})[kind]??subtitle;
    cell(stampTitle, midCellW, rightX + 2.2, midY + 1.4, 2.7, { layer: 'TITLEBLOCK', kind: 'stamp' });
    if (stampNote) {
      cell(stampNote, midCellW, rightX + 2.2, midY + 6.4, 2.45, { layer: 'TITLEBLOCK', kind: 'stamp' });
    }
    const scaleStr = meta.scale ? `М ${meta.scale}  ` : '';
    cell(`${scaleStr}Лист ${sheetNumber} из ${totalSheets}`, midCellW, rightX + 2.2, tb.y + tb.h - 5.8, 2.65, { layer: 'TITLEBLOCK', kind: 'stamp' });
    const company=titleBlockCfg.company.split(' / ',2);
    if(company.join(' / ')!==titleBlockCfg.company) company.splice(0,2,titleBlockCfg.company);
    company.forEach((v,i)=>cell(v,logoCellW,logoX+2,midY+1.6+i*4.4,2.7,{layer:'TITLEBLOCK',kind:'stamp'}));
    if(titleBlockCfg.revision) cell('Ред. '+titleBlockCfg.revision,logoCellW,logoX+2,midY+9.8,2.4,
      {layer:'TITLEBLOCK',kind:'stamp'});
    addLabel(`Формат ${paper.name}`, logoX + 2.0, tb.y + tb.h - 5.2, 2.1, { layer: 'TITLEBLOCK', kind: 'stamp' });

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

function buildTitleSheet(recipe, bom, paper, titleBlockCfg, painted=[]) {
  const s = createSheetBuilder({
    kind: 'title',
    title: 'Титульный лист',
    subtitle: 'Альбом КД (предварительный)',
    paper,
    titleBlockCfg
  });
  const a3=paper.name==='A3', k=a3?1:0.74;
  const {x,y,w}=s.body, inset=x+7, split=x+w*0.435, end=x+w-7;
  const rule=(left,right,at,layer='REGISTER')=>s.primitives.lines.push({x1:left,y1:at,x2:right,y2:at,layer});
  const print=(text,left,top,size,kind='note',layer='TEXT',width=split-left-5)=>{
    const font=Math.max(2.5,Math.min(size*k,width*size/estimateTextWidthMm(text,size)));
    s.addLabel(text,left,top,font,{kind,layer});
  };
  print('КОНСТРУКТОРСКИЙ АЛЬБОМ',inset,y+6,4.4,'header','ACCENT');
  print(titleBlockCfg.company,split+5,y+6,4.4,'header','REGISTER',end-split-6);
  rule(inset,end,y+16*k,'ACCENT');
  print(titleBlockCfg.productName,inset,y+23*k,11.2,'title');
  print('Заказ '+titleBlockCfg.orderNumber+(titleBlockCfg.customer==='—'?'':'     /     '+titleBlockCfg.customer),inset,y+42*k,4.1);
  if(titleBlockCfg.address!=='—') print('Монтаж  '+titleBlockCfg.address,inset,y+50*k,3.7);
  const {width,height,depth}=recipe.projectBoundsMm;
  print('ШИРИНА    ×    ВЫСОТА    ×    ГЛУБИНА',inset,y+67*k,3.6,'header','ACCENT');
  print([width,height,depth].map(fmtMm).join('   ×   ')+'  мм',inset,y+75*k,7.4,'metric');
  rule(inset,split-5,y+94*k);
  const {totals:t}=bom;
  const paintOnly=painted.length>0 && !bom.edgeBands.length;
  const paintedMetres=painted.reduce((n,e)=>n+e.lengthMm,0)/1000;
  const metrics=[
    [noun(t.assemblies,'шкаф','шкафа','шкафов'),t.assemblies],
    [noun(t.panels,'деталь','детали','деталей'),t.panels],
    [noun(t.uniqueProfiles,'Вариант','Варианта','Вариантов')+' обработки',t.uniqueProfiles],
    [bom.hardware.some(h=>h.scope)?'Изделия по ведомости':noun(t.fittings,'место','места','мест')+' установки',t.fittings],
    [recipe.craft?.layout?'Отверстий по картам':'Расчётных отверстий',t.bores],
    paintOnly?['Эмаль '+fmtMm(paintedMetres)+' м · ПВХ нет',painted.length+' '+noun(painted.length,'торец','торца','торцов')]:
      ['Кромка, м',t.totalBandLengthM.toFixed(2)]];
  metrics.forEach(([label,value],i)=>{
    const left=inset+(i%3)*(split-inset-4)/3, top=y+(99+Math.floor(i/3)*22)*k;
    const width=(split-inset-4)/3-2;
    print(String(value),left,top,6.8,'metric','TEXT',width);
    print(label,left,top+10*k,3.6,'metric-caption','REGISTER',width);
  });
  const box={x:split+3,y:y+22*k,w:end-split-3,h:s.tb.y-y-39*k};
  const iso=drawingIso(s,bom.panels,box,recipe.projectBoundsMm,recipe.frontFacing==='+Z','cover');
  print('Аксонометрия    /    М '+iso.scale,split+5,s.tb.y-11*k,3.4,'view-title','REGISTER',end-split-8);
  const indexW=split-inset-5;
  s.addTable({id:'album-index',x:inset,y:y+145*k,colWidths:[indexW-31,31],
    headers:['Состав альбома','Листы'],rows:[],rowH:7.1*k,headerH:7.5*k,fontMm:a3?3.2:2.5});
  rule(inset,end,s.tb.y-2.5,'ACCENT');
  const baseline=s.frame.y+s.frame.h-8;
  print((recipe.verdict?.ok===false?'ЗАБЛОКИРОВАНО':'ДЛЯ ПРОВЕРКИ')+'    /    НЕ В ПРОИЗВОДСТВО',
    inset,s.tb.y+2,4.0,'status','CALLOUT');
  print(titleBlockCfg.notes,inset,s.tb.y+10*k,3.2,'note','TEXT',s.tb.x-inset-4);
  print('Печать 100 %   ·   контрольный отрезок 100 мм',inset,baseline-8,3.25,'note','REGISTER');
  rule(inset,inset+100,baseline,'ACCENT');
  for(let i=0;i<=10;i++){
    const h=i%5?1:2.5;
    s.primitives.lines.push({x1:inset+10*i,x2:inset+10*i,y1:baseline-h,y2:baseline+h,layer:'REGISTER'});
  }
  return { builder: s, meta: { scale: null, scaleRatio: null, sourceCoverage: { kind: 'title',iso } } };
}

function fillAlbumIndex(drafts) {
  const names={spec:'Спецификация','rd-assembly':'Сборка и ниша','rd-body':'Открытый корпус',views:'Аксонометрия',overview:'Фасады и план',
    sections:'Разрезы',installation:'Монтаж и пронос',module:'Сборочные чертежи',panel:'Детали и присадка',cutting:'Карты раскроя'};
  const index=drafts[0].builder.tables.find(t=>t.id==='album-index');
  if(drafts.some(d=>d.meta.sourceCoverage.kind==='equipment')) names.module='Сборка и оснащение';
  for(const [kind,label] of Object.entries(names)){
    const pages=drafts.flatMap((d,i)=>d.meta.sourceCoverage.kind===kind ||
      (kind==='overview' && ['return','windows'].includes(d.meta.sourceCoverage.kind)) ||
      (kind==='module' && d.meta.sourceCoverage.kind==='equipment') ||
      (kind==='panel' && ['drilling','profiles','machining'].includes(d.meta.sourceCoverage.kind)) ||
      (kind==='cutting' && d.meta.sourceCoverage.kind==='cut-list')?[i+1]:[]);
    if(pages.length) index.rows.push([label,pages.length===1?String(pages[0]):pages[0]+'–'+pages.at(-1)]);
  }
  index.h=round2(index.headerH+index.rows.length*index.rowH);
}

// Machining equivalence allows one card, never a shared installation name.
// Keep the relationship between the position, designation and caption intact.
function panelUsages(bom) {
  const panels=new Map(bom.panels.map(p=>[p.identity,p]));
  return new Map(bom.uniquePanelProfiles.map(profile=>{
    const uses=new Map();
    for (const id of profile.identities) {
      const p=panels.get(id);
      const fields=[p.articlePosition,p.mark,p.name];
      const key=JSON.stringify(fields);
      const entry=uses.get(key);
      if (entry) entry[3]=String(Number(entry[3])+1);
      else uses.set(key,[...fields,'1']);
    }
    return [profile.profileIndex,[...uses.values()]];
  }));
}

function buildSpecSheets(bom, paper, titleBlockCfg, usages, workshop) {
  const sheets = [];
  const wide=paper.name==='A3', startX=25, maxW=paper.widthMm-35;
  const colWidths = wide ? [31,53,54,15,45,39,47,74,27] : [21,37,37,10,33,27,31,48,18];
  const headers = ['Поз.', 'Обозначение', 'Деталь', 'Шт.', 'Габарит, мм', 'Основа, мм', 'Обработка', 'Кромка L1, L2, W1, W2', 'Лист'];

  // Paginate material-grouped panel rows cleanly so nothing hits the title block.
  const allRows = [];
  for (const grp of bom.uniquePanelProfiles) {
    const r = grp.representative;
    for(const use of usages.get(grp.profileIndex)) allRows.push({key:JSON.stringify([r.material,r.coreThicknessMm]),
      title:[r.materialBase,
        r.materialBase.includes(r.coreThicknessMm+' мм')?'':r.coreThicknessMm+' мм',
        internalBoardCode(r.materialBase,r.materialCode)?'':r.materialCode
      ].filter(Boolean).join(' · '),row:[
      ...use,
      `${fmtMm(r.finishedLengthMm)}×${fmtMm(r.finishedWidthMm)}×${fmtMm(r.finishedThicknessMm)}`,
      `${fmtMm(r.cutLengthMm)}×${fmtMm(r.cutWidthMm)}`,
      r.machiningNote,
      r.bandSummary,
      grp.profileIndex
    ]});
  }

  allRows.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  const blockHeight=paper.heightMm-5-paper.titleBlockH-25;
  const ledgers=workshop.finish.length || workshop.total || workshop.golaProfiles || workshop.applianceBays;
  const gap=ledgers?3:wide?5:4, rowH=wide?(ledgers?6.3:6.7):(ledgers?5.1:5.3);
  const headerH=wide?(ledgers?6.6:7.3):6, fontMm=wide?3.1:2.55;
  const headH=4.6+headerH;
  const leftW=wide?168:117, rightW=maxW-leftW-gap;
  const enamel=!bom.edgeBands.length && workshop.paintedEdges?.length;
  const inventory=[
    {id:'spec-materials',title:'Плитные материалы   /   '+bom.totals.totalBoardAreaM2.toFixed(3)+' м²',
      headers:['Материал','Основа','Дет.','Площадь'],colWidths:[leftW-68,23,16,29],
      rows:bom.materials.map(m=>[boardCaption(m.material,m.code),fmtMm(m.coreThicknessMm)+' мм',
        String(m.panelCount),m.cutAreaM2.toFixed(3)+' м²'])},
    enamel?{id:'spec-bands',title:'Окрашиваемые торцы   /   ПВХ нет',
      headers:['Отделка','Торцов','Длина'],colWidths:[leftW-62,23,39],
      rows:[['Эмаль',String(enamel),fmtMm(workshop.paintedEdges.reduce((sum,e)=>sum+e.lengthMm,0)/1000)+' м']]}:
    {id:'spec-bands',title:'Кромка   /   '+bom.totals.totalBandLengthM.toFixed(2)+' пог. м',
      headers:['Кромка','Толщ. × шир.','Отрез.','Длина'],colWidths:[leftW-69,26,18,25],
      rows:bom.edgeBands.length ? bom.edgeBands.map(b=>[catalogLabel(b.material,b.code),
        fmtMm(b.thicknessMm)+'×'+fmtMm(b.widthMm)+' мм',String(b.count),b.lengthM.toFixed(2)+' м'])
        : [['Без кромления','—','0','0.00 м']]},
    {id:'spec-hardware',title:'Фурнитура   /   '+bom.hardware.length+' поз.   ·   '+bom.totals.bores+' отв.',
      headers:['№','Артикул / шаблон','Наименование','Кол.','Отв.'],
      colWidths:[11,(rightW-41)*0.52,(rightW-41)*0.48,15,15],
      rows:bom.hardware.length ? bom.hardware.map((h,i)=>['Ф'+(i+1),h.article,h.name,String(h.qty),String(h.boreCount)])
        : [['—','—','Каталожная фурнитура не задана','0','0']]}
  ];
  function page(){
    const s=createSheetBuilder({kind:'spec',title:'Спецификация   /   Панели и комплектация',
      subtitle:'Размеры в миллиметрах',paper,titleBlockCfg});
    sheets.push({builder:s,meta:{scale:null,scaleRatio:null,sourceCoverage:{kind:'spec',
      panelIdentities:bom.panels.map(p=>p.identity),fittingCount:bom.totals.fittings,
      totalBoardAreaM2:bom.totals.totalBoardAreaM2}}});
    s.addLabel('ВЕДОМОСТЬ   /   '+bom.totals.panels+' дет.   ·   вариантов обработки '+bom.totals.uniqueProfiles,
      startX,s.tb.y+3,3.55,{kind:'header',layer:'ACCENT'});
    s.addLabel('Габарит с отделкой. Основа без кромок. М01.02 — модуль 01, деталь 02.',
      startX,s.tb.y+11,wide?3.2:2.55);
    s.addLabel('Припуски и закупочное количество требуют отдельной проверки.',
      startX,s.tb.y+18,wide?3.2:2.55);
    s.addLabel('Позиции и кромки сверять с картой детали в указанной системе осей.',
      startX,s.tb.y+25,wide?3.2:2.55);
    return s;
  }
  const height=t=>headH+t.rows.length*rowH;
  const wideRow=wide?6.4:5.6;
  const ledgerH=rows=>rows?gap+headH+wideRow*rows:0;
  const profiles=workshop.golaProfiles??[],bays=workshop.applianceBays??[],vents=workshop.ventilation??[];
  const summaryH=Math.max(height(inventory[0])+gap+height(inventory[1]),height(inventory[2]))
    +ledgerH(workshop.finish.reduce((n,r)=>n+Math.ceil(r.marks.length/6),0))
    +ledgerH(profiles.reduce((n,r)=>n+r.pieces.length,0))+ledgerH(bays.length)+ledgerH(vents.length)
    +ledgerH(workshop.total?workshop.sheets.length+1:0);
  let s=page(), y=20, n=0;
  const end=20+blockHeight;
  const groups=Array.from(Map.groupBy(allRows,a=>a.key).values());
  // Prefer intact material groups, balance the last two pages, and count
  // every title and header against the real available height.
  const totalH=groups.reduce((h,g)=>h+headH+g.length*rowH+gap,summaryH);
  // A split material group needs a second heading. Round the break up to
  // the next full row so the inventory does not spill onto a near-empty page.
  const splitBudget=(totalH+headH+gap+rowH)/2;
  let target=totalH>blockHeight && totalH<2*blockHeight && summaryH<blockHeight/2
    ? Math.min(end,20+splitBudget):end;
  for(const group of groups) {
    let at=0;
    while(at<group.length) {
      let limit=Math.floor((target-y-headH)/rowH);
      if(limit<1 || (at===0 && group.length>limit && group.length<=4 && y>20)) {
        s=page(); y=20; target=end;
        limit=Math.floor((end-y-headH)/rowH);
      }
      const rows=group.slice(at,at+limit).map(g=>g.row);
      const available=totalH<blockHeight ? (blockHeight-totalH)/allRows.length:0;
      const rh=Math.floor(100*Math.min(rowH*1.38,rowH+available))/100;
      const t=s.addTable({id:'spec-panels-'+(++n),title:group[0].title,x:startX,y,colWidths,headers,rows,
        rowH:rh,headerH,fontMm:Math.min(fontMm+0.35,rh*0.47)});
      at+=rows.length;
      y=round2(t.y+t.h+gap);
    }
  }
  if(y+Math.min(summaryH,blockHeight)>end+1e-7) {s=page(); y=20;}
  // The long axis of each column paginates independently; no truncated tail.
  const first=sheets.length-1;
  for (const [column,items] of [[0,inventory.slice(0,2)],[1,inventory.slice(2)]]) {
    let top=y, pageIndex=first;
    for (const item of items) {
      let at=0, part=1;
      do {
        if(top+headH+rowH>end) {pageIndex++;top=20;}
        const builder=sheets[pageIndex]?.builder??page();
        const limit=Math.floor(Math.round((end-top-headH)*100)/Math.round(rowH*100));
        const rows=item.rows.slice(at,at+limit);
        const t=builder.addTable({...item,id:item.id+(part>1?'-'+part:''),
          x:startX+(column?leftW+gap:0),y:top,rows,rowH,headerH,fontMm});
        at+=rows.length; part++;
        top=round2(t.y+t.h+gap);
      } while(at<item.rows.length);
    }
  }
  // Use the remaining width below BOTH inventory columns. Carry a fresh
  // heading onto each continuation, keeping the totals with a real sheet.
  let last=sheets.at(-1).builder;
  let top=Math.max(...last.tables.map(t=>t.y+t.h))+gap;
  function ledger(id,title,headers,widths,rows) {
    for(let pos=0,part=1;pos<rows.length;part++) {
      const need=Math.min(rows.length-pos,id==='stock'?2:1);
      if(top+headH+wideRow*need>end) {last=page();top=20;}
      let count=Math.floor((end-top-headH)/wideRow);
      if(id==='stock' && pos+count===rows.length-1) count--;
      const chunk=rows.slice(pos,pos+count);
      const box=last.addTable({id:'work-'+id+'-'+part,x:startX,y:top,title,headers,
        rows:chunk,colWidths:widths.map(v=>round2(v*maxW/262)),rowH:wideRow,headerH,fontMm:wide?3.2:2.8});
      pos+=chunk.length;
      top=box.y+box.h+gap;
    }
  }
  const {finish,total}=workshop;
  const size=(...values)=>values.map(fmtMm).join('×');
  if(profiles.length) ledger('gola','Gola   /   отрезки без припусков   ·   Y от низа модуля   ·   артикул уточнить',
    ['Модуль','Тип','В×Г×ст., мм','Длина, мм','Y низа','Захват','Выборка В×Г','Всего, м'],
    [59,15,39,29,27,26,38,29],profiles.flatMap(g=>g.pieces.map((p,i)=>[
      p.module,g.type,size(g.heightMm,g.depthMm,g.wallMm),fmtMm(p.lengthMm),fmtMm(p.bottomYmm),
      fmtMm(p.gripMm),size(p.notchHeightMm,p.notchDepthMm),i?'':String(g.lengthM).replace('.',',')
    ])));
  if(bays.length) ledger('bays','Проёмы техники   /   Y от низа модуля   ·   глубину и монтаж сверить с техкартой',
    ['Модуль','Назначение','Ш×В×Г, мм','Y низа','Опора','Фасад','Вырез цоколя, мм'],
    [55,40,46,22,26,26,47],bays.map(b=>[b.module,
      ({dishwasher:'ПММ',oven:'Духовой шкаф',microwave:'СВЧ',fridge:'Холодильник'})[b.kind],
      size(b.widthMm,b.heightMm,b.depthMm),fmtMm(b.bottomYmm),b.support??'Пол',b.facade??'—',
      b.plinthDropMm===undefined?'—':fmtMm(b.plinthDropMm)]));
  if(vents.length) ledger('vents','Вентиляция   /   свободное сечение до установки решёток',
    ['Модуль','Шахта, мм','Вход, мм','Вход, мм²','Шахта, мм²','Выход, мм²','Требуется, мм²'],
    [59,30,28,32,33,38,42],vents.map(v=>[v.module,...[v.shaftDepthMm,v.inletHeightMm,
      v.inletAreaMm2,v.shaftAreaMm2,v.outletAreaMm2,v.minVentAreaMm2].map(fmtMm)]));
  if (finish.length) ledger('finish','Пласти   /   по габариту без вычетов и припусков   ·   от основы   ·   оси заготовки',
    ['Материал покрытия','Пласть','Слой','Толщ., мм','Ось','Шт.','Площадь, м²','Обозначения'],
    [63,19,15,24,14,13,29,85],finish.flatMap(f=>{
      const rows=[];
      for(let i=0;i<f.marks.length;i+=6) rows.push([catalogLabel(f.material),f.face,String(f.order),
        fmtMm(f.thicknessMm),['Y','X','—'][f.textureOrientation],
        i?'прод.':String(f.marks.length),i?'':fmtArea(f.grossAreaM2),f.marks.slice(i,i+6).join(', ')]);
      return rows;
    }));
  function fmtArea(v){return v>0 && v<0.0001?'< 0,0001':v.toFixed(4).replace('.',',');}
  if(total) {
    const values=r=>[String(r.partCount),fmtArea(r.blankAreaM2),fmtArea(r.stockAreaM2),fmtMm(r.utilizationPct)];
    ledger('stock','Раскрой   /   КИМ по целым листам   ·   без зачёта остатков',
      ['Карта','Плита','Формат, мм','Дет.','Заготовки, м²','Плиты, м²','КИМ, %'],[18,80,47,16,38,35,28],
      [...workshop.sheets.map(r=>[String(r.sheet),catalogLabel(r.material),
        [r.lengthMm,r.widthMm,r.coreMm].map(fmtMm).join('×'),...values(r)]),
        ['Итого',total.sheetCount+' л.','—',...values(total)]]);
  }
  return sheets;
}

// Installation uses the same physical marks as the specification. Keep the
// as-measured surfaces distinct from the clearances and the scribe stock.
// Two orthogonal views of the route vertices, before rounding the cable
// corners. A leg parallel to the line of sight appears in the other view.
function wiringViews(page,workshop,table,coverage) {
  const x=table.x+table.w+6, w=page.body.x+page.body.w-x-2, h=(page.tb.y-21)/2;
  const boxes=workshop.ledDrivers.flatMap(d=>[
    [d.positionMm,d.sizeMm,'side'],[d.electricalProfileRef.socketMm,d.electricalProfileRef.plugSizeMm,'groove']]);
  const points=workshop.cables.flatMap(c=>c.routeMm).concat(
    boxes.flatMap(([a,b])=>[a,a.map((v,i)=>v+b[i])]));
  const bounds=k=>{
    const values=points.map(p=>p[k]);
    return [Math.min(...values),Math.max(...values)];
  };
  const [l,r]=bounds(0);
  coverage.views=[2,1].map((k,i)=>{
    const y=19+i*h,[b,t]=bounds(k);
    const scale=pickStandardScale(r-l,t-b,w-8,h-16),sc=scale.ratio;
    const x0=x+(w-(r+l)*sc)/2, y0=y+(h+6+(b+t)*sc)/2;
    const at=q=>[round3(x0+q[0]*sc),round3(y0-q[k]*sc)];
    page.addLabel('X вправо, '+(k===2?'Z':'Y')+' вверх   ·   М '+scale.label,x,y,2.95,
      {kind:'wire-view',layer:'ACCENT'});
    page.primitives.lines.push({x1:x,y1:y+5,x2:x+w,y2:y+5,layer:'TABLE'});
    for(const [a,size,fill] of boxes) {
      const [u,v]=at(a.map((n,j)=>j===k?n+size[k]:n));
      page.primitives.rects.push({view:k,x:u,y:v,w:round3(size[0]*sc),h:round3(size[k]*sc),
        layer:'REGISTER',fill});
    }
    for(const c of workshop.cables) for(let j=1;j<c.routeMm.length;j++) {
      const [x1,y1]=at(c.routeMm[j-1]),[x2,y2]=at(c.routeMm[j]);
      if(x1!==x2||y1!==y2) page.primitives.lines.push({view:k,x1,y1,x2,y2,layer:'MACHINING'});
    }
    return {k,x0,y0,scale:scale.label};
  });
  page.addLabel('Синий — БП, оранжевый — вилка.',x,page.tb.y-6,2.65,{kind:'wire-view'});
}

function buildInstallationSheets(workshop, bom, verdict, paper, titleBlockCfg) {
  const {roomEnvelope:room,deliveryAndErection:delivery}=workshop;
  const pages=[];
  if(!room && !delivery && !workshop.ledDrivers.length) return pages;
  const parts=new Map(bom.panels.map(p=>[p.identity,p.mark]));
  const modules=new Map(bom.panels.map(p=>[p.assemblyId,p.assemblyName]));
  const ref=id=>parts.get(id)??modules.get(id)??id;
  const wide=paper.name==='A3',rowH=wide?7:5.6,headerH=wide?7.4:6;
  const optional=v=>v===undefined?'—':fmtMm(v);
  const pair=(a,b)=>fmtMm(a)+' / '+fmtMm(b);
  const size=values=>values.map(fmtMm).join('×');
  let page,top,group,title,notes;
  function table(id,caption,headers,widths,rows) {
    for(let i=0,part=1;i<rows.length;part++) {
      const head=4.6+headerH;
      // Avoid splitting a short table or leaving a lone continuation row.
      if(!page || top+head+Math.min(3,rows.length-i)*rowH>page.tb.y-4) {
        page=createSheetBuilder({kind:'installation',title,subtitle:'Размеры в мм',paper,titleBlockCfg});
        pages.push({builder:page,meta:{sourceCoverage:{kind:'installation',group}}});
        notes.forEach((text,j)=>page.addLabel(text,25,page.tb.y+2+7.5*j,
          (wide?3.1:2.55)+(j?0:.55),{kind:'site-note',layer:j?'TEXT':'ACCENT'}));
        top=20;
      }
      let count=Math.floor((page.tb.y-4-top-head)/rowH);
      if(i+count===rows.length-1) count--;
      const chunk=rows.slice(i,i+count);
      const box=page.addTable({id:'site-'+id+'-'+part,x:25,y:top,title:caption,headers,
        colWidths:widths.map(w=>round2(w*(paper.widthMm-35)/262)),rows:chunk,
        rowH,headerH,fontMm:wide?3.3:2.75});
      if(id==='wire') wiringViews(page,workshop,box,pages.at(-1).meta.sourceCoverage);
      top=round2(box.y+box.h+(wide?5:3));
      i+=chunk.length;
    }
  }
  if(room) {
    group='room';
    const trim=room.scribes.length>0;
    title=trim?'Обмер помещения и подрезка доборов':'Обмер помещения';
    const s=room.survey;
    const obstacles=new Set(s.zones.map(z=>'zone/'+z.id));
    const walls=new Map([['wall/left','Левая стена'],['wall/right','Правая стена'],['wall/sections','Недостаточно сечений']]);
    const motion=(verdict.issues??[]).filter(e=>e.code==='door-vs-ceiling' || e.code==='rail-vs-obstacle' ||
      ['drawer-vs-obstacle','door-vs-obstacle'].includes(e.code) && (obstacles.has(e.ids[1]) || walls.has(e.ids[1])));
    notes=[room.issues.length || motion.length?'СТОП   /   Есть конфликты на объекте':trim?'Проверить на объекте перед подрезкой':'Проверить на объекте перед монтажом',
      'Единый ноль. Y вверх. Координаты зон по осям проекта.',
      'Положительный уход расширяет нишу. Сечение на задней стене.',
      (trim?'Подрезать у стены. ':'')+'Глубину считать от задней стены.'];
    table('survey','Ограничения   /   отметки пола и потолка с учётом допуска',
      ['Допуск ±','Пол, макс.','Перепад пола','Потолок, мин.','Перепад потолка','Глубина','Угол Л / П, °','Уход Л / П'],
      [24,28,31,32,35,22,40,50],[[...[s.toleranceMm,room.floorYMm,room.floorDeltaMm,
        room.ceilingYMm,room.ceilingDeltaMm,room.depthMm].map(fmtMm),
        pair(s.leftAngleDeg,s.rightAngleDeg),pair(room.leftDriftMm,room.rightDriftMm)]]);
    if (s.measurementStage) {
      table('datum','Чистовой просвет   /   от пола до потолка',
        ['Этап замера','Отметки пола','Подъём пола','Просвет'],[70,70,62,60],[
          [s.measurementStage==='rough'?'Черновой':'Чистовой',s.floorDatum==='rough'?'Черновые':'Чистовые',
            fmtMm(s.floorBuildUpMm??0),fmtMm(room.clearHeightMm)]]);
      table('swing','Просвет на всём пути открывания   /   с допуском, ковром и провисанием',
        ['Фасад','Пол, макс.','Ковёр','Провисание','Просвет','Минимум'],[52,47,38,47,39,39],
        room.openingClearances.map(c=>[ref(c.id),...[c.floorYMm,s.openingPath.rugMm,s.openingPath.sagMm,
          c.availableMm,c.minimumMm].map(fmtMm)]));
    }
    table('walls','Ниша   /   контрольные сечения',
      ['Высота Y','Левая стена X','Правая стена X','Ширина в свету'],[52,70,70,70],
      s.sections.map(p=>[fmtMm(p.yMm)+(p.interpolated?' (интерполяция)':''),...[p.leftMm,p.leftMm+p.widthMm,p.widthMm].map(fmtMm)]));
    const kinds={sill:'Подоконник',radiator:'Радиатор',riser:'Стояк',pipe:'Труба',socket:'Розетка',
      service:'Доступ',rail:'Планка',other:'Препятствие'};
    table('zones','Препятствия и сервисный доступ   /   границы с допуском и выступом вилки',
      ['Зона','Назначение','X от / до','Y от / до','Z от / до','Вилка'],[58,36,45,45,45,33],
      room.zones.map(z=>{
        const input=s.zones.find(a=>a.id===z.id);
        return [z.id,kinds[z.kind],...[0,1,2].map(i=>pair(z.minMm[i],z.maxMm[i])),
          input.plugAxis?input.plugAxis+' '+fmtMm(input.plugProjectionMm):'—'];
      }));
    table('clearance','Просвет над модулем   /   для навешивания и снятия',
      ['Модуль','Ограничение','Просвет, мин.','Теневой шов','На съём'],[55,83,46,42,36],
      room.clearances.map(c=>[ref(c.id),c.limitId==='ceiling'?'Потолок':
        obstacles.has(c.limitId)?'Зона '+c.limitId.slice(5):walls.get(c.limitId)??ref(c.limitId),
        fmtMm(c.availableMm),optional(c.shadowGap),optional(c.liftOffClearanceMm)]));
    table('scribe','Карта подрезки доборов   /   лицо и тыл   ·   запас от '+fmtMm(s.scribeReserveMm)+' мм   ·   * интерполяция',
      ['Добор','Стена','Y','Ширина','Глубина лиц. / тыл','Оставить лиц. / тыл','Снять лиц. / тыл'],
      [40,23,23,24,48,54,50],room.scribes.flatMap(f=>f.points.map(p=>[
        ref(f.id),f.side==='left'?'Левая':'Правая',fmtMm(p.yMm)+(s.sections.some(v=>v.yMm===p.yMm&&!v.interpolated)?'':' *'),fmtMm(f.stockMm),
        pair(f.frontDepthMm,f.rearDepthMm),pair(p.keepMm,p.rearKeepMm),pair(p.trimMm,p.rearTrimMm)])));
    const causes={ROOM_SECTION_COVERAGE:'Недостаточно сечений',ROOM_FLOOR:'Пол',ROOM_CEILING:'Потолок',
      FINISHED_SURVEY_REQUIRED:'Нужен чистовой замер',OPENING_PATH_UNVERIFIED:'Промерьте пол по пути створки',
      OPENING_FLOOR_CLEARANCE:'Просвет над полом менее 8 мм',
      ROOM_WALL:'Стена',COUNTERTOP_WALL_CONFLICT:'Столешница у стены',CORNER_ANGLE:'Угол стыка',
      ROOM_ZONE:'Зона препятствия или доступа',SCRIBE_RETURN_UNMEASURED:'Домерьте стену крыла Б',
      SCRIBE_STOCK_SHORT:'Не хватает ширины добора',SCRIBE_NO_WIDTH:'Нет места для добора',
      MISSING_LIFT_OFF_CLEARANCE:'Уточните зазор съёма',SHADOW_GAP:'Теневой шов',LIFT_OFF_CLEARANCE:'Зазор съёма'};
    table('stop','Блокирующие расхождения   /   монтаж и подрезка запрещены',
      ['Объект','Причина','Зона'],[86,108,68],
      [...room.issues.map(e=>[ref(e.id),causes[e.code]??e.code,e.zoneId??'—']),
        ...motion.map(e=>[ref(e.ids[0]),e.code==='rail-vs-obstacle'?'Штанга / пантограф':
          e.code==='drawer-vs-obstacle'?'Выдвижение ящика':'Открывание фасада',
          e.code==='door-vs-ceiling'?'Потолок':walls.get(e.ids[1])??e.ids[1].replace(/^zone\//,'')])]);
  }
  if(delivery) {
    page=null;
    group='delivery';
    title='Пронос и подъём корпусов';
    const d=delivery, {doors,turns,elevator:e}=d.survey;
    const verdict={'lift-ok':'Можно поднять','assemble-upright-required':'Сборка стоя',
      'split-or-replan-required':'Разделить или перепланировать'};
    const failed=d.parts.filter(p=>!p.route.ok);
    notes=[verdict[d.verdict],'Деталей проверено '+d.parts.length+'   ·   не проходят '+failed.length,
      'Без упаковки. Габарит при проносе дан поперёк, вверх, вдоль.',
      'Диагонали без запаса. Сверить маршрут и место для поворота.'];
    const gate=(name,g)=>[name,...[g.widthMm,g.heightMm,g.depthMm,g.entryWidthMm,g.exitWidthMm].map(optional)];
    table('route','Маршрут   /   запас по каждой оси '+fmtMm(d.clearanceMm)+' мм',
      ['Участок','Ширина','Высота','Глубина','Вход','Выход'],[72,38,38,38,38,38],[
        ...doors.map((g,i)=>gate('Проём '+(i+1),g)),
        ...(turns??[]).map((g,i)=>gate('Поворот '+(i+1),g)),
        ...(e?[gate('Дверь лифта',e.door),gate('Кабина лифта',e)]:[]),
        gate('Зона сборки, минимум',{heightMm:d.clearHeightMm})]);
    // A decimal peak may round slightly above a whole micron, even
    // before multiplying by 1000. Use exact squares for the last digit.
    const diagonal=(value,ok,h,span)=>{
      const um=n=>Math.round(n*1000);
      const shown=um(value);
      const up=shown**2<um(h)**2+um(span)**2;
      return fmtMm((shown+Number(up))/1000)+(ok?' да':' нет');
    };
    const obstruction=b=>({'elevator-door':'Дверь лифта',elevator:'Кабина',orientation:'Ориентация'})[b]??
      b.replace('turn-','Поворот ').replace('door-','Проём ');
    table('lift','Подъём с пола   /   диагонали по глубине и ширине   ·   запас учтён в решении',
      ['Модуль','Ш×В×Г','Пронос','По глубине','По ширине','Решение на объекте'],
      [42,41,48,34,34,63],d.modules.map(m=>[ref(m.id),size(m.sizeMm),
        m.route.ok?size(m.route.orientation):m.verdict==='split-or-replan-required'?'Нет':'По деталям',
        diagonal(m.depthDiagonalMm,m.depthLiftOk,m.sizeMm[1],m.sizeMm[2]),
        diagonal(m.widthDiagonalMm,m.widthLiftOk,m.sizeMm[1],m.sizeMm[0]),verdict[m.verdict]]));
    table('blocked','Не проходят целиком   /   проверить разборку или сменить маршрут',
      ['Модуль или деталь','Габарит Ш×В×Г','Препятствие'],[72,70,120],
      [...d.modules,...failed].flatMap(p=>p.route.blockers.map(b=>[ref(p.id),size(p.sizeMm),obstruction(b)])));
  }
  if(workshop.ledDrivers.length) {
    group='led';
    page=null;
    title='Подсветка   /   профили, питание и кабельные вводы';
    notes=['Расчётные позиции. Оснащение не подтверждено.',
      'Координаты X / Y / Z в системе проекта, мм.','Проверить монтаж и обслуживание БП.'];
    const {ledProfiles,ledStrips,ledDrivers,cables}=workshop;
    const point=q=>q.map(fmtMm).join(' / ');
    const cut=(c,suffix='')=>{
      const op=workshop.machining.find(m=>m.opId===c.opId+suffix &&
        bom.panels.some(p=>p.identity===m.identity&&p.assemblyId===c.assemblyId));
      return op?op.mark+' · '+op.code:'—';
    };
    table('led','Профили и ленты   /   длины без припусков',
      ['Деталь · паз','Канал','Профиль','Лента','Длина','Вт/м','БП'],
      [42,40,44,46,27,22,41],ledProfiles.map((c,i)=>[cut(c),c.opId,c.profileRef,ledStrips[i].stripRef.article,
        fmtMm(c.lengthMm),fmtMm(ledStrips[i].stripRef.wattsPerM),c.driverId]));
    table('power','Блоки питания   /   расчётная и паспортная мощность',
      ['Модуль','БП','Артикул','Положение','Габарит','В','Вт / ном., Вт'],
      [38,33,35,48,41,21,46],ledDrivers.map(d=>[ref(d.assemblyId),d.id,d.article,point(d.positionMm),
        size(d.sizeMm),fmtMm(d.electricalProfileRef.voltageV),pair(d.loadW,d.ratedW)]));
    table('service','Доступ и вентиляция   /   зазоры и подключение',
      ['Модуль','БП','Обслуживание','Вентиляция','Розетка','Вилка'],
      [42,32,46,46,52,44],ledDrivers.map(d=>[ref(d.assemblyId),d.id,size(d.serviceClearanceMm),
        size(d.ventilationRef.clearanceMm),point(d.electricalProfileRef.socketMm),size(d.electricalProfileRef.plugSizeMm)]));
    table('cable','Кабель   /   выход по исходной оси паза до поворота карты',
      ['Канал','Выход','Ввод','Деталь · ввод','Ø','Разъём','R мин.','Длина'],
      [38,27,39,39,20,41,26,32],cables.map(c=>[c.opId,c.exit==='start'?'Начало':'Конец',
        c.entryRef.article??'Снаружи',cut(c,'-entry'),fmtMm(c.cableDiameterMm),size(c.connectorSizeMm),
        fmtMm(c.minBendRadiusMm),fmtMm(c.lengthMm)]));
    page=null;
    table('wire','Трасса от профиля к БП   /   вершины до скругления поворотов',
      ['Модуль','Канал','Узел','X','Y','Z','БП'],[30,26,20,21,21,21,20],
      cables.flatMap(c=>c.routeMm.map((p,i)=>[ref(c.assemblyId),c.opId,String(i+1),...p.map(fmtMm),c.driverId])));
  }
  return pages;
}

// A signed depth projection, always looking along the rail. Its local "out"
// direction points to the right on paper, including on either return wing.
function railSheet(rail,bom,paper,titleBlockCfg) {
  const {motion:m,productRef:p,hangingEnvelope:h,axisMm:axis,frontFacing:f}=rail;
  const compact=paper.name==='A4', parts=bom.panels.filter(q=>q.assemblyId===rail.assemblyId);
  const part=id=>parts.find(q=>q.panelId===id);
  const title=(m?'Пантограф':'Штанга')+'   /   '+parts[0].assemblyName+'   ·   '+rail.id;
  const s=createSheetBuilder({kind:'equipment',title,subtitle:'Расчётная огибающая',paper,titleBlockCfg});
  const k=f.at(-1)==='Z'?2:0, sign=f[0]==='+'?1:-1, out=q=>sign*q[k];
  const rear=Math.max(out(part('back').worldMinMm),out(part('back').worldMaxMm));
  const low=rail.lowerYmm, high=rail.upperYmm, end=m?.loweredAxisMm??axis;
  const radius=m?.armLengthMm??0, reach=Math.max(h.depthMm,p.profileDepthMm)/2;
  const minX=Math.min(rear,out(axis)-reach);
  const maxX=Math.max(rear+rail.depthMm,out(axis)+radius+reach);
  const bottom=Math.min(low,end[1]+p.profileHeightMm/2-h.heightMm,end[1]-(rail.motionProfileRef?.handleLengthMm??0));
  const split=compact?135:184, fieldH=s.tb.y-36;
  const scale=pickStandardScale(maxX-minX,high-bottom,split-33,fieldH);
  const sc=scale.ratio;
  const x0=(split+22-(maxX+minX)*sc)/2, y0=30+(fieldH+(high+bottom)*sc)/2;
  const at=(d,y)=>[round3(x0+d*sc),round3(y0-y*sc)];
  const box=(kind,d,y,w,t,layer,fill)=> {
    const [x,v]=at(d,y);
    s.primitives.rects.push({rail:kind,x,y:v,w:round3(w*sc),h:round3(t*sc),layer,fill});
  };
  s.addLabel('Вид сбоку   /   фасад справа   ·   '+f,24,19,3.3,{kind:'rail-note',layer:'ACCENT'});
  s.addLabel('Оснащение не подтверждено',24,s.tb.y+2,3.2,{kind:'rail-note',layer:'CALLOUT'});
  s.addLabel('Рамка — просвет. Одежда висит вертикально.',24,s.tb.y+10,2.8,{kind:'rail-note'});
  if(m) s.addLabel('Штриховая дуга — ход оси при открытых дверях.',24,s.tb.y+17,2.8,{kind:'rail-note'});
  box('opening',rear,high,rail.depthMm,high-low,'HIDDEN','blank');
  const pivot=m&&at(out(m.pivotMm),m.pivotMm[1]);
  for(const [i,q] of (m?[axis,end]:[axis]).entries()) {
    const d=out(q),top=q[1]+p.profileHeightMm/2;
    box('clothing-'+i,d-h.depthMm/2,top,h.depthMm,h.heightMm,i?'KINEMATICS':'REGISTER',i?'none':'facade');
    box('rail-'+i,d-p.profileDepthMm/2,top,p.profileDepthMm,p.profileHeightMm,'CONTOUR','side');
    if(m) {
      const [x,y]=at(d,q[1]);
      s.primitives.lines.push({rail:'arm-'+i,x1:pivot[0],y1:pivot[1],x2:x,y2:y,layer:'ACCENT'});
      s.primitives.lines.push({rail:'handle-'+i,x1:x,y1:y,x2:x,
        y2:at(d,q[1]-rail.motionProfileRef.handleLengthMm)[1],layer:'MACHINING'});
    }
  }
  if(m) {
    const [cx,cy]=pivot;
    s.primitives.circles.push({cx,cy,r:1,layer:'ACCENT',fill:true});
    const arc=(startDeg,endDeg)=>s.primitives.arcs.push({cx,cy,r:round3(radius*sc),startDeg,endDeg,layer:'KINEMATICS'});
    arc(270,Math.min(360,270+m.sweepDeg));
    if(m.sweepDeg>90) arc(0,m.sweepDeg-90);
  }
  const list=q=>q.map(fmtMm).join(' / ');
  const rows=[
    ['Одежда',rail.use==='long-clothing'?'Длинная':'Короткая'],
    ['Изделие / опоры Л и П',[p.article,...rail.supportRefs.map(v=>v.article)].join(' / ')],
    ['Низ / верх проёма',[rail.lowerPanelId,rail.upperPanelId].map(id=>part(id).mark).join(' / ')],
    ['Ширина / полезная глубина',list([rail.openingWidthMm,rail.depthMm])],
    ['Длина реза',fmtMm(rail.cutLengthMm)],
    ['Профиль В × Г',[p.profileHeightMm,p.profileDepthMm].map(fmtMm).join('×')],
    ['Ось X / Y / Z',list(axis)],
    ['Верх Y / от пола',list([rail.railTopYmm,rail.railHeightFromFloorMm])],
    ['От верха до низа / до полки',list([rail.railToBottomMm,rail.railToTopShelfMm])],
    ['Отступ оси от переднего торца',fmtMm(rail.frontInsetMm)],
    ['Одежда Ш × В × Г',[h.widthMm,h.heightMm,h.depthMm].map(fmtMm).join('×')],
    ['Нагрузка / мин. / макс., кг',list([rail.designLoadKg,p.minLoadKg,p.maxLoadKg])]];
  if(m) rows.push(['Шарнир X / Y / Z',list(m.pivotMm)],['Рычаг / поворот, °',list([radius,m.sweepDeg])],
    ['Опущенная ось X / Y / Z',list(end)],['Рукоятка, длина',fmtMm(rail.motionProfileRef.handleLengthMm)]);
  const width=s.body.x+s.body.w-split-1;
  s.addTable({id:'rail',x:split,y:20,headers:['Параметр','Размер в мм / обозначение'],
    title:'Координаты проекта   /   высота Y от общего нуля',rows,colWidths:[width*.47,width*.53],
    rowH:compact?7.9:11.5,headerH:compact?8:12,fontMm:compact?2.9:3.5});
  return {builder:s,meta:{scale:scale.label,scaleRatio:sc,
    sourceCoverage:{kind:'equipment',identity:rail.identity,x0,y0}}};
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

function elevationOrder(panels) {
  // Draw panels in Front View (back panels first, then carcass, then doors/drawer facades on top).
  return panels.slice().sort((a, b) => {
    const rank = p => p.role === 'back' ? 0 : isFacade(p) ? 2 : 1;
    return rank(a) - rank(b);
  });
}

// X is the left side in elevation, Z the leading carcass edge in section.
// No made-up stock panel or fitting represents a service void or an appliance.
function kitchenView(s,asm,sc,base,{x,z,view,station}) {
  const {widthMm:w,heightMm:h,depthMm:d,panelThicknessMm:t,gola:g,applianceStack:stack,dishwasher:dw}=asm.spec;
  const tag={assemblyId:asm.id,projection:view};
  const at=(k,y)=>[round3(z-k*sc),round3(base-y*sc)];
  const rect=(kind,left,bottom,width,height,style='dashed',fill='none')=>{
    const r={...tag,kitchen:kind,x:round3(left),y:round3(base-(bottom+height)*sc),
      w:round3(width*sc),h:round3(height*sc),style,fill,layer:'REGISTER'};
    s.primitives.rects.push(r);
    return r;
  };
  for(const [i,p] of [g?.top,...g?.middle??[]].entries()) if(p) {
    const {heightMm:H,depthMm:D,wallMm:T}=p;
    const kind=i?'C'+i:'L',upper=i?p.centerYmm+H/2:h;
    const grip=i?p.frontGapMm:p.frontDropMm;
    if(x!==undefined) rect(kind,x,i?p.centerYmm-grip/2:h-grip,w,grip,'thin','side');
    if(z!==undefined) {
      const path=[[0,0],[D,0],[D,H],...(i?[[0,H],[0,H-T],[D-T,H-T]]:[[D-T,H]]),[D-T,T],[0,T]];
      s.primitives.polygons.push({...tag,kitchen:kind,layer:'REGISTER',fill:'side',style:'thin',
        points:path.map(([a,b])=>at(a,upper-b))});
    }
  }
  if(stack && (station===undefined || station>t && station<w-t)) {
    const {inletHeightMm:inlet,shaftDepthMm:shaft}=stack;
    const plinth=asm.spec.plinth.heightMm;
    if(x!==undefined) rect('inlet',x+t*sc,plinth-inlet,w-2*t,inlet,'thin','strip');
    if(z!==undefined) rect('shaft',z-d*sc,0,shaft,h+(asm.spec.countertop?.thicknessMm??0),'dashed','strip');
  }
  const bays=stack?.bays??(dw?[{kind:'dishwasher',heightMm:h,widthMm:w,depthMm:d}]:[]);
  let level=dw?0:(asm.spec.plinth?.heightMm??0)+t;
  for(const [i,p] of bays.entries()) {
    if(p.kind!=='open' && (dw || station===undefined || station>t && station<w-t)) {
      const kind=p.kind+'-'+i;
      if(x!==undefined) {
        const r=rect(kind,x+(dw?0:t*sc),level,p.widthMm,p.heightMm);
        const name={dishwasher:'ПММ',fridge:'Холод.',microwave:'СВЧ',oven:'Духовка'}[p.kind];
        if(view==='module' && r.h>6 && r.w>estimateTextWidthMm(name,2.7)+3)
          s.addLabel(name,r.x+r.w/2,r.y+r.h/2-1.8,2.7,{align:'center',kind:'appliance'});
      }
      if(z!==undefined) rect(kind,z-p.depthMm*sc,level,p.depthMm,p.heightMm);
    }
    level+=p.heightMm+(asm.spec.shelfThicknessMm??t);
  }
}

// Show rails under the continuous surface even when its solid plan fill
// would otherwise mask them. No extra position or material is issued.
function railPlans(s,panels) {
  for(const p of panels) if(p.role.startsWith('rail-')) {
    const {x,y,w,h}=s.primitives.rects.find(r=>r.view==='plan'&&r.identity===p.identity);
    s.primitives.rects.push({kitchen:'rail',identity:p.identity,projection:'plan',x,y,w,h,
      layer:'REGISTER',style:'dashed'});
  }
}

function plinthNotch(s,p,stock,originX,bottom,sc) {
  const notches=p.grooves.filter(g=>g.through&&g.sign?.startsWith('DW-')).map(g=>({
    x:round2(originX+g.worldMinMm[0]*sc),y:round2(bottom-g.worldMaxMm[1]*sc),
    w:round2((g.worldMaxMm[0]-g.worldMinMm[0])*sc),h:round2((g.worldMaxMm[1]-g.worldMinMm[1])*sc),
    kitchen:'plinth-drop',identity:p.identity,layer:'REGISTER',fill:'window'}));
  if(notches.length) {
    interruptPerimeter(stock,notches);
    s.primitives.rects.push(...notches);
  }
}

// Keep the ends of the cutting plane in a dedicated strip, clear of both
// the first dimension and its extension lines, including at bay divisions.
function drawElevation(s,recipe,ordered,sectionCuts,sc,originX,frontTopY,frontBottomY,viewBoxes) {
  const {width:W,height:H}=recipe.projectBoundsMm;
  const frontW=round2(W*sc);
  for (const p of ordered) {
    const x1 = round2(originX + p.worldMinMm[0] * sc);
    const x2 = round2(originX + p.worldMaxMm[0] * sc);
    const yTop = round2(frontBottomY - p.worldMaxMm[1] * sc);
    const yBot = round2(frontBottomY - p.worldMinMm[1] * sc);
    const isFront = isFacade(p);
    const isBack = p.role === 'back';
    s.primitives.rects.push({
      x: x1, y: yTop, w: round2(x2 - x1), h: round2(yBot - yTop),
      view:'elevation',identity:p.identity,
      layer: isBack ? 'HIDDEN' : 'CONTOUR',
      fill: isFront ? 'facade' : isBack ? 'none' : 'panel'
    });
    if(!p.quarterTurn && p.panelId==='plinth') plinthNotch(s,p,s.primitives.rects.at(-1),originX,frontBottomY,sc);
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

  for(const a of recipe.assemblies) if(!a.quarterTurn)
    kitchenView(s,a,sc,frontBottomY-a.blockOriginMm[1]*sc,
      {x:originX+a.blockOriginMm[0]*sc,view:'elevation'});
  // Draw section cut lines (А-А, Б-Б, ...) on Front View.
  for (const cut of sectionCuts) {
    const sx = round2(originX + cut.cutXMm * sc);
    const y1 = round2(frontTopY - 3.5);
    const y2 = round2(frontBottomY + 3.5);
    for (const y of [y1,y2]) {
      s.primitives.lines.push({cut:cut.letter,x1:sx,x2:sx,y1:y-2.5,y2:y+2.5,layer:'SECTION_LINE',style:'terminal'});
      // Back is left and the fronts are right in section. Look towards +X.
      for (const dy of [-0.85,0,0.85]) s.primitives.lines.push({x1:sx,y1:y,x2:round2(sx-(dy?2.5:4)),
        y2:round2(y+dy),layer:'CALLOUT',arrow:cut.letter});
    }
    s.addFreeLabel(cut.letter,round2(sx+1.5),y1,3.4,{
      align:'left',layer:'SECTION_LINE',kind:'section-tag',avoidBoxes:viewBoxes,stepDir:[0,-1]
    });
    s.addFreeLabel(cut.letter, round2(sx + 1.5), y2+2.2, 3.4, {
      align:'left',layer:'SECTION_LINE',kind:'section-tag',avoidBoxes:viewBoxes,stepDir:[0,1]
    });
  }
  const elevation=s.primitives.rects.filter(r=>r.view==='elevation');
  const visible=[];
  for (const [i,r] of elevation.entries()) {
    const x=round3(r.x+r.w*0.78),y=round3(r.y+r.h/2);
    if (elevation.some((v,j)=>j>i && x>=v.x && x<=v.x+v.w && y>=v.y && y<=v.y+v.h)) continue;
    visible.push({p:ordered[i],x,y});
  }
  const callouts=positionRail(s,visible.reverse(),'elevation',originX+frontW+9,frontTopY-2,frontBottomY+3,1);
  // Dimension chains on Front View & Top Plan.
  const asmXCoords = uniqueSorted([
    0, W,
    ...recipe.assemblies.filter(a => !a.quarterTurn).flatMap(a => [a.blockOriginMm[0], a.blockOriginMm[0] + a.spec.widthMm])
  ]);
  if (asmXCoords.length > 2) {
    s.addHorizontalChain({ coordsMm: asmXCoords, scaleRatio: sc, originX, refY: frontTopY - 4, side: 'top', tier: 1, chainId: 'ov-bay-x', avoidBoxes: viewBoxes });
    const tight=asmXCoords.some((x,i)=>i && (x-asmXCoords[i-1])*sc<estimateTextWidthMm(fmtMm(x-asmXCoords[i-1]),2.6)+1.8);
    s.addHorizontalChain({ coordsMm: [0, W], scaleRatio: sc, originX, refY: frontTopY - 4, side: 'top', tier: 2,
      explicitLineY:tight && frontTopY-s.body.y>28?frontTopY-22.5:null, chainId: 'ov-total-x', avoidBoxes: viewBoxes });
  } else {
    s.addHorizontalChain({ coordsMm: [0, W], scaleRatio: sc, originX, refY: frontTopY - 4, side: 'top', tier: 1, chainId: 'ov-total-x', avoidBoxes: viewBoxes });
  }

  const yCoords = uniqueSorted([
    0, H,
    ...recipe.assemblies.flatMap(a=>[a.blockOriginMm[1],a.spec.countertop && !a.panels.some(p=>p.panelId==='countertop')? a.blockOriginMm[1]+a.spec.heightMm+a.spec.countertop.thicknessMm:
      Math.max(...a.panels.map(p=>p.worldMaxMm[1]))]),
    ...recipe.assemblies.flatMap(a => a.spec?.plinth?.heightMm ? [a.spec.plinth.heightMm] : [])
  ]);
  if (yCoords.length > 2) {
    s.addVerticalChain({ coordsMm: yCoords, scaleRatio: sc, originYBottom: frontBottomY, refX: originX, side: 'left', tier: 1, chainId: 'ov-plinth-y', avoidBoxes: viewBoxes });
    s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: frontBottomY, refX: originX, side: 'left', tier: 2, chainId: 'ov-total-y', avoidBoxes: viewBoxes });
  } else {
    s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: frontBottomY, refX: originX, side: 'left', tier: 1, chainId: 'ov-total-y', avoidBoxes: viewBoxes });
  }
  return callouts;
}

function buildOverviewSheets(recipe, bom, paper, titleBlockCfg, sectionCuts) {
  const s = createSheetBuilder({
    kind: 'overview',
    title: recipe.corner ? 'Крыло А   /   план   ·   Б '+(recipe.corner.turn==='left'?'слева':'справа') : 'Общий вид (СБ)',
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
  // These arcs depict rigid animation. A historical door without an
  // explicit axis retains its rear-edge symbol.
  const facePivots=new Set(recipe.assemblies.flatMap(a=>(a.animatedBlocks??[]).filter(b=>
    b.animation?.axisStartMm && Math.abs(b.animation.doorAngleDeg)>90).map(b=>b.id)));
  let left = 0, right = W, depth = D, back = 0;
  for (const p of sweeps) {
    const face=facePivots.has(p.identity);
    if (p.quarterTurn) {
      // Wing B spans the page vertically. Reserve the semicircle on the
      // room side, including any travel beyond the hinge past 90 degrees.
      const [y1, y2] = panelDepthInterval(p, D, frontPlusZ);
      const radius = y2 - y1, positive = p.frontFacing === '+X';
      const cy = (p.hingeSide === 'left') === positive ? y2 : y1;
      const travel=radius*Math.cos(p.openingAngleDeg*Math.PI/180);
      if ((p.hingeSide==='left')===positive) depth=Math.max(depth,cy-travel);
      else back=Math.min(back,cy+travel);
      if (positive) right = Math.max(right, (face?p.worldMaxMm:p.worldMinMm)[0] + radius);
      else left = Math.min(left, (face?p.worldMinMm:p.worldMaxMm)[0] - radius);
      continue;
    }
    const radius = p.worldMaxMm[0] - p.worldMinMm[0];
    const radians = p.openingAngleDeg * Math.PI / 180;
    const pivotDepth = panelDepthInterval(p, D, frontPlusZ)[face?1:0];
    depth = Math.max(depth, pivotDepth + radius * Math.sin(Math.min(radians, Math.PI / 2)));
    if (p.hingeSide === 'left') left = Math.min(left, p.worldMinMm[0] + radius * Math.cos(radians));
    else right = Math.max(right, p.worldMaxMm[0] - radius * Math.cos(radians));
  }
  const drawAreaW = s.body.w - 134;
  const drawAreaH = s.tb.y - s.body.y - 57;
  const scaleObj = pickStandardScale(right - left, H + depth - back, drawAreaW, drawAreaH);
  const sc = scaleObj.ratio;

  const frontW = round2(W * sc);
  const frontH = round2(H * sc);
  const planH = round2(D * sc);

  const originX = round2(s.body.x + 30 - left * sc + Math.max(0,(s.tb.x-s.body.x-49-(right-left)*sc)/2));
  const frontTopY = round2(s.body.y + 25 + Math.max(0,(drawAreaH - (H + depth - back)*sc)/2));
  const frontBottomY = round2(frontTopY + frontH);
  const planTopY = round2(frontBottomY + 22 - back * sc);

  const viewBoxes = [
    { x: originX, y: frontTopY, w: frontW, h: frontH },
    { x: originX, y: planTopY, w: frontW, h: planH }
  ];
  const ordered=elevationOrder(bom.panels);
  const callouts=drawElevation(s,recipe,ordered,sectionCuts,sc,originX,frontTopY,frontBottomY,viewBoxes);

  // Draw Top View (Plan): back wall at planTopY, front face at planTopY + planH.
  for (const p of ordered) {
    const x1 = round2(originX + p.worldMinMm[0] * sc);
    const x2 = round2(originX + p.worldMaxMm[0] * sc);
    const [dMin, dMax] = panelDepthInterval(p, D, frontPlusZ);
    const y1 = round2(planTopY + dMin * sc);
    const y2 = round2(planTopY + dMax * sc);
    s.primitives.rects.push({
      x: x1, y: y1, w: round2(x2 - x1), h: round2(y2 - y1),
      view:'plan',identity:p.identity,style:'thin',
      layer: p.panelId === 'back' ? 'HIDDEN' : 'CONTOUR'
    });
    if (hasPlanSweep(p)) {
      const isLeft = p.hingeSide === 'left';
      const face=facePivots.has(p.identity);
      if (p.quarterTurn) {
        const positive = p.frontFacing === '+X';
        const arc = { doorId:p.identity, layer:'KINEMATICS', cx:positive !== face ? x1 : x2,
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
        doorId: p.identity, cx: isLeft ? x1 : x2, cy: face ? y2 : y1,
        r: round2((p.worldMaxMm[0] - p.worldMinMm[0]) * sc),
        startDeg: isLeft ? 0 : 180 - p.openingAngleDeg,
        endDeg: isLeft ? p.openingAngleDeg : 180,
        layer: 'KINEMATICS'
      });
    }
  }

  const tops=new Set(ordered.filter(p=>p.panelId==='countertop').map(p=>p.identity));
  // Keep the base work surfaces legible beneath a stack of upper tiers.
  const topProjection=r=>r.view==='plan' && tops.has(r.identity);
  for (const r of s.primitives.rects) if (topProjection(r)) r.fill='top';
  s.primitives.rects.sort((a,b)=>Number(topProjection(a))-Number(topProjection(b)));
  for (const p of ordered) drawWorktopWindows(s,p,originX,planTopY,sc,D,frontPlusZ);
  for (const r of s.primitives.rects) if (r.cutoutSign) r.fill='window';
  railPlans(s,ordered);
  s.addLabel('План',originX-4,planTopY-11,3.5,{align:'right',kind:'view-title'});
  const avoidBoxes=viewBoxes;
  const arm=(b,i,end)=>Math.max(...ordered.filter(p=>Boolean(p.quarterTurn)===b && p.role!=='corner-support')
    .map(p=>end?p.worldMaxMm[i]:round3((b?W:D)-p.worldMinMm[i])));
  if (recipe.corner) {
    const aDepth=arm(false,2,frontPlusZ), east=recipe.corner.turn==='left', bDepth=arm(true,0,east);
    s.addVerticalChain({coordsMm:[0,aDepth],scaleRatio:sc,originYBottom:round2(planTopY+aDepth*sc),
      refX:originX,side:'left',chainId:'ov-a-depth',avoidBoxes});
    s.addHorizontalChain({coordsMm:east?[0,bDepth]:[round3(W-bDepth),W],scaleRatio:sc,
      originX,refY:planTopY,side:'top',chainId:'ov-b-depth',avoidBoxes});
  }
  s.addVerticalChain({coordsMm:[0,D],scaleRatio:sc,originYBottom:round2(planTopY+planH),
    refX:originX,side:'left',tier:recipe.corner?2:1,chainId:'ov-depth',avoidBoxes});
  s.addHorizontalChain({coordsMm:[0,W],scaleRatio:sc,originX,refY:round2(planTopY+depth*sc),side:'bottom',
    chainId:'ov-plan-x',avoidBoxes});
  const windowSheets=planWindows(s,ordered,paper,titleBlockCfg,D,frontPlusZ);
  const tips=recipe.assemblies.length===1 && !recipe.corner && paper.name==='A3' &&
    !s.tables.some(t=>t.id==='plan-windows') ? magneticBases(recipe) : [];
  if(tips.length && tips.length<=2) {
    const rows=tips.map(({door,b})=>{
      const cx=round3(originX+b.at[0]*sc),cy=round3(frontBottomY-b.at[1]*sc);
      s.primitives.circles.push({view:'press',identity:door.identity,cx,cy,r:.35,fill:true,layer:'MACHINING'});
      for(const dx of [-1.35,1.35]) s.primitives.lines.push({view:'press',identity:door.identity,
        x1:cx,y1:cy,x2:cx+dx,y2:cy-3.5,layer:'MACHINING'});
      return [bom.panels.find(p=>p.identity===door.identity).articlePosition,
        ...b.at.slice(0,2).map(fmtMm),'Ø'+fmtMm(b.d)+' × '+fmtMm(b.t)];
    });
    s.addTable({id:'press-axes',title:'TIP-ON   /   точки нажатия на фасадах, мм от левого нижнего угла корпуса',
      headers:['Поз. фасада','X слева','Y снизу','Сверление в торце дна'],colWidths:[33,43,43,78],
      rows,x:s.body.x,y:s.tb.y+1,rowH:6.7,headerH:6,fontMm:3});
  }

  // Legend / technical notes block on the right side (above title block).
  let iso;
  const legendX = round2(Math.max(originX + right * sc + 18, s.tb.x));
  if (legendX + 40 < s.frame.x + s.frame.w) {
    const legendRows = [
      ...recipe.assemblies.filter(a=>a.spec?.niche).flatMap(a=>{
        const n=a.spec.niche;
        return [['Ниша '+displayAssembly(a,recipe).split(' · ')[0],n.widthMm+'×'+n.depthMm+' мм'],
          ['Зазоры Л / П / З / Ф',[n.leftGapMm,n.rightGapMm,n.rearGapMm,n.frontGapMm].map(v=>v??0).join(' / ')+' мм']];
      }),
      ...bom.materials.slice(0, 6).map(m => [`Плита ${fmtMm(m.coreThicknessMm)} мм`, m.material]),
      ...bom.edgeBands.slice(0, 4).map(b => [`Кромка ${fmtMm(b.thicknessMm)}×${fmtMm(b.widthMm)} мм`, catalogLabel(b.material,b.code)]),
      ...bom.hardware.slice(0, 6).map(h => [h.name, h.article+'   ·   '+h.qty+' шт.'])
    ];
    const legW = round2(s.frame.x + s.frame.w - legendX - 3);
    if (legW >= 70 && legendRows.length) {
      const legend=s.addTable({
        id: 'ov-legend',
        title: 'Основные материалы и фурнитура',
        x: legendX,
        y: s.body.y + 4,
        colWidths: [round2(legW * 0.3), round2(legW * 0.7)],
        headers: ['Элемент', 'Материал / артикул'],
        rows: legendRows,
        rowH: paper.name==='A3'?5.9:4.8,
        headerH: 6,
        fontMm: paper.name==='A3'?2.65:2.25
      });
      const y=legend.y+legend.h+6;
      const rows=recipe.assemblies.map(a=>{
        const views=moduleViews(recipe,a,linearAssembly(a).panels,bom);
        const extent=i=>fmtMm(Math.max(...views.map(p=>p.worldMaxMm[i]))-Math.min(...views.map(p=>p.worldMinMm[i])));
        return [displayAssembly(a,recipe),extent(0),extent(1),extent(2),String(a.panels.length)];
      });
      const room=s.tb.y-y-12;
      if (room>=rows.length*5.6 && legW>86) {
        const table=s.addTable({id:'ov-modules',title:'Установочные габариты модулей, мм',
          x:legendX,y,colWidths:[legW-65,16,16,16,17],headers:['Модуль','Ш','В','Г','Дет.'],
          rows,rowH:5.6,headerH:6,fontMm:2.5});
        const top=table.y+table.h+12;
        if (s.tb.y-top>=39) {
          iso=drawingIso(s,bom.panels,{x:legendX,y:top,w:legW,h:s.tb.y-top-3},recipe.projectBoundsMm,frontPlusZ,'overview');
          s.addLabel('Ориентация   /   М '+iso.scale,legendX,top-8,3.2,{kind:'view-title'});
        }
      }
    }
  }

  return [{
    builder: s,
    meta: {
      scale: scaleObj.label,
      scaleRatio: sc,
      sourceCoverage: {
        kind: 'overview',
        originX, frontBottomY, planTopY,callouts,iso,
        assemblyIds: recipe.assemblies.map(a => a.id),
        sectionCuts: sectionCuts.map(c => c.letter)
      }
    }
  }, ...windowSheets, ...(recipe.corner?[buildReturnSheet(recipe,bom,paper,titleBlockCfg)]:[])];
}

// The installed plan has a single paper datum for both walls, independent of
// either panel's face axes. Width runs right, depth runs down from the back.
function planWindows(s,ordered,paper,titleBlockCfg,D,plus) {
  const rows=[], pages=[];
  for (const p of ordered) if (p.panelId==='countertop') {
    for (const g of p.grooves.filter(g=>g.through)) {
      const [back,front]=panelDepthInterval(g,D,plus);
      const n=String(rows.length+1);
      rows.push([n,p.articlePosition,fmtMm(g.worldMinMm[0]),fmtMm(back),
        fmtMm(g.worldMaxMm[0]-g.worldMinMm[0]),fmtMm(front-back)]);
    }
  }
  for (const [i,r] of s.primitives.rects.filter(r=>r.cutoutSign).entries()) {
    if (r.h>=5 && r.w>=estimateTextWidthMm(String(i+1),2.8)+1)
      s.addLabel(String(i+1),r.x+r.w/2,r.y+r.h/2-1.89,2.8,{kind:'window',align:'center',layer:'ACCENT'});
  }
  const title='Вырезы столешниц, мм   /   от левого верхнего угла плана';
  const headers=['№','Поз.','Слева','Сверху','Ширина','Глубина'];
  for (let i=0;i<rows.length;) {
    const b=i?createSheetBuilder({kind:'windows',title,paper,titleBlockCfg}):s;
    const w=i?s.body.w:s.tb.x-s.body.x-3;
    const rowH=i?6.5:5.2, capacity=Math.floor(((i?s.tb.y-s.body.y:s.tb.h)-12)/rowH);
    b.addTable({id:'plan-windows',title,x:b.body.x,y:i?b.body.y:s.tb.y+1,headers,
      colWidths:[0.11,0.13,0.19,0.19,0.19,0.19].map(v=>w*v),rows:rows.slice(i,i+capacity),
      rowH,headerH:5.6,fontMm:i?3.2:2.65});
    if(i) pages.push({builder:b,meta:{sourceCoverage:{kind:'windows'}}});
    i+=capacity;
  }
  return pages;
}

// The mounting datum can differ from the actual bore axis. Use the latter
// when available. A proposed ejector is only an axis, never a catalogue mesh.
function ejectorAxes(recipe) {
  const sites=(recipe.fittings??[]).filter(f=>f.kind==='ejector').map(f=>({
    identity:f.panelIds?.[1],point:f.bores?.find(b=>b.panelId===f.panelIds?.[0])?.at??f.position}));
  for(const d of recipe.doorHardware??[]) if(d.ejector && !sites.some(s=>s.identity===d.identity))
    sites.push({identity:d.identity,point:d.ejector.centerMm});
  return sites.filter(s=>Array.isArray(s.point) && s.point.length===3 && s.point.every(Number.isFinite));
}

function usefulStations(panels,axes,left,right,centre) {
  const inside=(p,x)=>x>left && x<right && p.worldMinMm[0]<x && p.worldMaxMm[0]>x;
  const targets=role=>panels.filter(p=>panelSemantics(p).role===role &&
    p.worldMinMm[0]<right && p.worldMaxMm[0]>left);
  const leaves=targets('door'), shelves=targets('shelf');
  const candidates=axes.filter(a=>leaves.some(p=>p.identity===a.identity && inside(p,a.point[0])))
    .map(a=>a.point[0]);
  const spans=leaves.length?leaves:shelves;
  if(spans.some(p=>inside(p,centre))) candidates.push(centre);
  for(const p of spans) {
    const lo=Math.max(left,p.worldMinMm[0]),hi=Math.min(right,p.worldMaxMm[0]);
    candidates.push(round3((lo+hi)/2));
  }
  // Keep the current centre when it actually intersects a leaf and no
  // ejector was selected. Avoid the seam even for a repeated stack.
  const meaningful=x=>!spans.length || spans.some(p=>inside(p,x));
  const fallback=[centre,round3(left+(right-left)*0.83),round3(left+(right-left)*0.17)];
  return [...new Set([...candidates,...fallback].filter(meaningful))];
}

function deriveSectionCuts(recipe) {
  const cuts = [];
  let idx = 0;
  for (const asm of recipe.assemblies) {
    if (asm.quarterTurn) continue; // Cuts on the front elevation run across wing A.
    const x0 = asm.blockOriginMm[0];
    const w = asm.spec.widthMm;
    const secs = Array.isArray(asm.spec?.sections) && asm.spec.sections.length > 0 ? asm.spec.sections : null;
    if (secs && Number.isFinite(asm.spec.panelThicknessMm) && secs.every(sec=>(sec.openingWidthMm??sec.clearWidthMm)>0)) {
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
  const kept=[], seen=new Set();
  const panelsAll=recipe.assemblies.flatMap(a=>a.panels);
  for (const c of cuts) {
    const panels=recipe.assemblies.find(a=>a.id===c.assemblyId).panels;
    if (!panels.some(p=>p.worldMinMm[0]<=c.cutXMm && c.cutXMm<=p.worldMaxMm[0]) && panels.length)
      c.cutXMm=round3((panels[0].worldMinMm[0]+panels[0].worldMaxMm[0])/2);
    // Stacked tiers often give identical sections. Prefer a second plane
    // outside the sink before repeating an identical stack of material.
    for (const x of usefulStations(panels,ejectorAxes(recipe),c.minXMm,c.maxXMm,c.cutXMm)) {
      const stack=panelsAll.filter(p=>p.worldMinMm[0]<=x && x<=p.worldMaxMm[0]);
      const key=JSON.stringify(stack.map(p=>[p.identity,...(p.grooves??[]).filter(g=>g.through && g.worldMinMm[0]<x && x<g.worldMaxMm[0]).map(g=>g.sign)]));
      if (!stack.length || seen.has(key) || kept.some(k=>Math.abs(k.cutXMm-x)<0.05)) continue;
      seen.add(key);
      kept.push({...c,cutXMm:x,letter:SECTION_LETTERS[kept.length]});
      break;
    }
  }
  return kept;
}

// A vertical cut fixes X and subdivides by Y. A horizontal cut fixes Y
// and subdivides by X. Subtract the union of open Z intervals per strip.
function sectionRuns(p,station,D,plus,fixed=0) {
  const [start,end]=panelDepthInterval(p,D,plus);
  const across=1-fixed;
  const holes=p.grooves.filter(g=>g.through && g.worldMinMm[fixed]<station && station<g.worldMaxMm[fixed]);
  const levels=[...new Set([p.worldMinMm[across],p.worldMaxMm[across],
    ...holes.flatMap(g=>[g.worldMinMm[across],g.worldMaxMm[across]])])].sort((a,b)=>a-b);
  const runs=[];
  for(let i=1;i<levels.length;i++) {
    const bottom=levels[i-1],top=levels[i];
    const slots=holes.filter(g=>g.worldMinMm[across]<top && g.worldMaxMm[across]>bottom)
      .map(g=>panelDepthInterval(g,D,plus)).sort((a,b)=>a[0]-b[0]);
    let cursor=start;
    for(const [lo,hi] of slots) {
      if(lo>cursor) runs.push([cursor,lo,bottom,top]);
      cursor=Math.max(cursor,hi);
    }
    if(cursor<end) runs.push([cursor,end,bottom,top]);
  }
  return runs;
}

function hatchSection(s,r,reverse) {
  const pitch=3.2;
  // x+y = constant in the local (optionally mirrored) paper rectangle.
  const n=Math.max(1,Math.ceil((r.w+r.h)/pitch));
  for (let i=0;i<n;i++) {
    const c=(i+0.5)*(r.w+r.h)/n, a=Math.max(0,c-r.h), b=Math.min(r.w,c);
    const at=x=>round3(r.x+(reverse?r.w-x:x));
    s.primitives.lines.push({x1:at(a),y1:round3(r.y+c-a),x2:at(b),y2:round3(r.y+c-b),
      layer:'HATCH',identity:r.identity,cut:r.cut});
  }
}

// Retain the full wall, including the distance to the joint, when unfolding
// the return. Its datum is the left end seen facing the installed fronts.
function buildReturnSheet(recipe,bom,paper,titleBlockCfg) {
  const {width,height,depth}=recipe.projectBoundsMm;
  const records=new Map(bom.panels.map(p=>[p.identity,p]));
  const assemblies=recipe.assemblies.filter(a=>a.quarterTurn).map(a=>
    linearAssembly(a,[a.quarterTurn<0?width:0,0,a.quarterTurn>0?depth:0]));
  const panels=assemblies.flatMap(a=>a.panels.map(p=>({...records.get(p.identity),
    quarterTurn:0,worldMinMm:p.worldMinMm,worldMaxMm:p.worldMaxMm,grooves:p.grooves??[]})));
  const opening=panels.filter(p=>p.panelId==='countertop').flatMap(p=>p.grooves).find(g=>g.through);
  const anchor=assemblies.find(a=>a.spec.applianceStack)??assemblies.find(a=>a.id===recipe.corner.B?.anchorId)??assemblies[0];
  const centre=opening?(opening.worldMinMm[0]+opening.worldMaxMm[0])/2:anchor.blockOriginMm[0]+anchor.spec.widthMm/2;
  const unfolded={assemblies,frontFacing:recipe.frontFacing,projectBoundsMm:{width:depth,height,depth:width}};
  const left=anchor.blockOriginMm[0];
  const station=opening?round3(centre):usefulStations(anchor.panels,[],left,left+anchor.spec.widthMm,round3(centre))[0];
  return buildSectionsSheet(unfolded,{panels},paper,titleBlockCfg,[{letter:'Д',cutXMm:station}],true);
}

// Section through a horizontal magnetic ejector. The adhesive strike has
// the 18 × 13 × 1 footprint checked in measured-fittings. Keep the body of
// the mechanism out of this drilling drawing, including any unproven radii.
function magneticBases(recipe) {
  const [a]=recipe.assemblies;
  if(recipe.assemblies.length!==1 || a.quarterTurn) return [];
  const plus=recipe.frontFacing==='+Z';
  const sites=[];
  for(const f of recipe.fittings??[]) {
    if(f.kind!=='ejector' || f.mechanism!=='magnetic' ||
        !['956A1002','955.1008'].every(k=>f.requiredMemberPatterns?.includes(k))) continue;
    const base=a.panels.find(p=>p.identity===f.panelIds?.[0] && p.panelId==='bottom');
    const door=a.panels.find(p=>p.identity===f.panelIds?.[1] && p.role==='door');
    const b=f.bores?.find(h=>h.panelId===base?.identity && h.axis[2]===(plus?-1:1));
    if(!base || !door || !b || b.d!==10 || b.t!==76) continue;
    if(a.blockOriginMm[0]!==0 || base.worldMinMm[1]!==0 ||
        b.at[2]!== (plus?base.worldMaxMm:base.worldMinMm)[2]) continue;
    sites.push({base,door,b});
  }
  return sites;
}

function tipSection(s,recipe,compact) {
  for(const {base,door,b} of magneticBases(recipe)) {
    const plus=recipe.frontFacing==='+Z';
    const gap=round3(plus?door.worldMinMm[2]-base.worldMaxMm[2]:base.worldMinMm[2]-door.worldMaxMm[2]);
    const Y=round3(b.at[1]-base.worldMinMm[1]), lip=round3(door.worldMinMm[1]-base.worldMinMm[1]);
    const thick=round3(base.worldMaxMm[1]-base.worldMinMm[1]), face=round3(door.worldMaxMm[2]-door.worldMinMm[2]);
    if(!(gap>=1 && gap<=6 && thick>=Y+5 && thick<=20 && Y>=5 && Y<=10 && face<=26 && Math.abs(lip)<=4)) continue;
    const x=compact?27:276, bottom=compact?239:79;
    const label=(text,u,v,size=3.2,layer='REGISTER')=>s.addLabel(text,u,v,size,{kind:'tip-section',layer});
    const line=(name,x1,y1,x2,y2,style='thin',layer='REGISTER')=>
      s.primitives.lines.push({view:'tip-section',name,x1,y1,x2,y2,layer,style});
    function section(k,mouth,datum) {
      const cy=datum-k*Y, inner=mouth+k*gap, left=k===1?mouth-b.t-6:mouth-38;
      const end=k===1?mouth-b.t:left;
      const points=[[left,datum],[mouth,datum],[mouth,cy+k*b.d/2],[end,cy+k*b.d/2],
        [end,cy-k*b.d/2],[mouth,cy-k*b.d/2],[mouth,datum-k*thick],[left,datum-k*thick]];
      for(let i=1;i<points.length;i++) if(k===1 || i!==4)
        line('stock-'+k,...points[i-1],...points[i],'tick');
      const top=datum-(k===1?23:88);
      s.primitives.rects.push({view:'tip-section',name:'door-'+k,layer:'REGISTER',fill:'facade',
        x:inner,y:top,w:k===1?face:31,h:datum-k*lip-top,innerStrokeMm:.2},
        {view:'tip-section',name:'strike-'+k,layer:'MACHINING',fill:'groove',
          x:inner-k,y:cy-k*6.5,w:k,h:13*k,innerStrokeMm:.25});
      line('axis-'+k,left-1,cy,inner+4,cy,'dashdot','MACHINING');
      if(k===1) {
        const y=datum+5;
        s.primitives.lines.push({view:'tip-section',name:'depth',x1:end,y1:y,x2:mouth,y2:y,layer:'DIMENSION'});
        for(const u of [end,mouth]) {
          line('dimension',u,datum+1,u,y+1.5,'thin','DIMENSION');
          line('tick',u-.9,y+.9,u+.9,y-.9,'tick','DIMENSION');
        }
        label(fmtMm(b.t),end+36,datum+.6,3,'DIMENSION');
      } else {
        const plate=cy+k*6.5, edge=datum-k*lip;
        line('lip',inner+21,edge,inner+21,datum+10);
        line('lip',inner+21,datum+10,inner+34,datum+10);
        line('plate',inner-2.5,plate,inner-2.5,datum+20,'thin','MACHINING');
        line('plate',inner-2.5,datum+20,inner+34,datum+20,'thin','MACHINING');
        line('zero',mouth,datum,inner+34,datum,'dashed');
        label('Дно',left+2,datum-6,3.3);
        label('Фасад',inner+8,top+6,3.3);
        label('Низ корпуса',inner+36,datum-2,3.2);
      }
    }
    const X=fmtMm(b.at[0]);
    label('TIP-ON    /    Ø'+fmtMm(b.d)+' × '+fmtMm(b.t)+'    ·    М 1:1    ·    X = '+X,x,bottom-32,3.8,'ACCENT');
    section(1,x+82,bottom);
    const u=compact?149:x, v=compact?209:90;
    label('Ось Y = '+fmtMm(Y)+'    ·    снизу '+fmtMm(Y-b.d/2)+' мм',u,v);
    label('Зазор '+fmtMm(gap)+' мм    ·    955.1008',u,v+7);
    label('Дно – фасад   '+fmtMm(lip)+' мм',compact?u:366,compact?v+16:208);
    label('Фасад – пластина   '+fmtMm(round3(Y-6.5-lip))+' мм',compact?u:366,compact?v+23:218,3.2,'MACHINING');
    if(!compact) {
      label('Нижние кромки    /    М 5:1',x,108,3.8,'ACCENT');
      section(5,x+38,200);
      label('Отсчёт от низа корпуса до фасада, затем до пластины.',x,230);
      label('Проверить радиус кромки и посадку на образце.',x,237,3.2,'MACHINING');
    } else label('Проверить радиус кромки.',u,v+30,3.2,'MACHINING');
    break;
  }
}

function buildSectionsSheet(recipe,bom,paper,titleBlockCfg,sectionCuts,withElevation=false) {
  const kind=withElevation?'return':'sections';
  const s=createSheetBuilder({kind,title:withElevation?'Крыло Б   /   развёртка и разрез':'Вертикальные разрезы',
    subtitle:sectionCuts.map(c=>c.letter+'–'+c.letter).join('   /   '),paper,titleBlockCfg});
  const {height:H,depth:D}=recipe.projectBoundsMm;
  const plus=recipe.frontFacing==='+Z';
  const plans=sectionCuts.map(c=>{
    const panels=bom.panels.filter(p=>p.worldMinMm[0]<=c.cutXMm && c.cutXMm<=p.worldMaxMm[0]);
    const depths=panels.map(p=>panelDepthInterval(p,D,plus));
    for(const a of recipe.assemblies) if(a.spec.applianceStack && !a.quarterTurn &&
        c.cutXMm>a.blockOriginMm[0] && c.cutXMm<a.blockOriginMm[0]+a.spec.widthMm) {
      const rear=plus?a.blockOriginMm[2]:D-a.blockOriginMm[2]-a.spec.depthMm;
      depths.push([rear,rear+a.spec.depthMm]);
    }
    const back=Math.min(...depths.map(pair=>pair[0]));
    const depth=round3(Math.max(...depths.map(pair=>pair[1]))-back);
    return {panels,back,depth};
  });
  const slot=s.body.w/Math.max(sectionCuts.length,1), wall=recipe.projectBoundsMm.width;
  const usableH=s.tb.y-s.body.y-32;
  const scale=withElevation?pickStandardScale(wall+plans[0].depth,H,slot-94,usableH):
    pickStandardScale(Math.max(1,...plans.map(v=>v.depth)),H,Math.max(10,slot-40),usableH);
  const sc=scale.ratio, layouts=[], levels=[];
  const coverage={kind,cuts:sectionCuts.map(c=>c.letter),layouts};
  if (withElevation) {
    const w=round2(wall*sc), h=round2(H*sc);
    const x=round2(s.body.x+32+(slot-94-w-plans[0].depth*sc)/3);
    const y=round2(s.body.y+24+(usableH-h)/2), bottom=round2(y+h);
    const callouts=drawElevation(s,recipe,elevationOrder(bom.panels),sectionCuts,sc,x,y,bottom,[{x,y,w,h}]);
    Object.assign(coverage,{originX:x,frontBottomY:bottom,sectionCuts:coverage.cuts,callouts});
    s.addLabel('База X = 0 на левом краю развёртки. Вид со стороны фасадов.',s.body.x+1,s.tb.y+23,2.8,{kind:'datum'});
  }
  for (const [i,cut] of sectionCuts.entries()) {
    const {panels,depth,back}=plans[i];
    const letter=cut.letter;
    const w=round2(depth*sc), h=round2(H*sc);
    const cx=round2(withElevation?s.body.x+slot-22-w/2-(slot-94-w-wall*sc)/3:s.body.x+(i+0.5)*slot);
    const x=round2(cx-w/2), y=round2(s.body.y+15+(usableH-h)/2), bottom=round2(y+h);
    layouts.push({letter,cutXMm:cut.cutXMm,originX:x,botY:bottom});
    const avoidBoxes=[{x,y,w,h}];
    s.addLabel('Разрез '+letter+'–'+letter,cx,s.body.y+1,3.9,{align:'center',kind:'view-title'});
    s.addLabel('X = '+fmtMm(cut.cutXMm)+' мм',cx,s.body.y+7.5,2.8,{align:'center',kind:'section-station'});
    const stops=[0,H], depths=[0,depth], anchors=[];
    for (const [k,p] of panels.entries()) {
      const runs=sectionRuns(p,cut.cutXMm,D,plus);
      for (const [j,[lo,hi,lower,upper]] of runs.entries()) {
        const r={x:round2(x+(lo-back)*sc),y:round2(bottom-upper*sc),
          w:round2((hi-lo)*sc),h:round2((upper-lower)*sc),
          layer:'CONTOUR',identity:p.identity,cut:letter,fill:'section'};
        s.primitives.rects.push(r);
        hatchSection(s,r,p.role==='back'||isFacade(p));
        // A drawer facade and its inner front can have the same centre.
        const fraction=p.role==='drawer-facade'?0.22:p.role==='drawer-front'?0.68:0.5;
        if (!j) anchors.push({p,x:round3(r.x+0.28*r.w),y:round3(r.y+r.h*fraction)});
        if (runs.length>1 || p.panelId==='plinth') depths.push(round3(lo-back),round3(hi-back));
        if (!isFacade(p) && p.role!=='back') stops.push(lower,upper);
      }
      if (!isFacade(p) && p.role!=='back') stops.push(...[p.worldMinMm[1],p.worldMaxMm[1]]);
    }
    const visible=anchors.filter(a=>s.primitives.rects.findLast(r=>r.cut===letter &&
      a.x>=r.x && a.x<=r.x+r.w && a.y>=r.y && a.y<=r.y+r.h)?.identity===a.p.identity);
    for(const a of recipe.assemblies) if(!a.quarterTurn) {
      const [left,y0,z0]=a.blockOriginMm,station=cut.cutXMm-left;
      if(station>0 && station<a.spec.widthMm) {
        const front=(plus?z0+a.spec.depthMm:D-z0)-back;
        kitchenView(s,a,sc,bottom-y0*sc,{view:letter,station,z:x+front*sc});
        if(a.spec.applianceStack) {
          const v=a.spec.applianceStack;
          depths.push(round3(front-a.spec.depthMm+v.shaftDepthMm));
          if(withElevation && !s.labels.some(l=>l.kind==='vent'))
            s.addLabel('Вентиляция   /   шахта '+fmtMm(v.shaftDepthMm)+' мм   ·   вход в цоколе '+fmtMm(v.inletHeightMm)+' мм',
              s.body.x+1,s.tb.y+16.5,2.8,{kind:'vent',layer:'ACCENT'});
        }
      }
    }
    layouts[i].callouts=positionRail(s,visible,letter,x-10,y-1,bottom+1,-1);
    // Keep stock thicknesses as exact datum levels when two ticks would
    // merge. The chain retains clear module heights and opening limits.
    const ys=uniqueSorted(stops), ds=uniqueSorted(depths);
    levels.push([letter,ys.map(fmtMm).join(' · '),ds.map(fmtMm).join(' · ')]);
    const sparse=(points,spacing,priority=[])=>{
      const out=[points[0],points.at(-1)];
      for (const v of [...priority,...points]) if(points.includes(v) && out.every(z=>Math.abs(z-v)*sc>=spacing)) out.push(v);
      return out.sort((a,b)=>a-b);
    };
    const boundaries=recipe.assemblies.flatMap(a=>[a.blockOriginMm[1],Math.max(...a.panels.map(p=>p.worldMaxMm[1]))]);
    const boards=panels.filter(p=>['bottom','top'].includes(p.panelId)||p.role==='shelf')
      .sort((a,b)=>a.worldMinMm[1]-b.worldMinMm[1]);
    const spans=boards.slice(1).map((p,i)=>[boards[i].worldMaxMm[1],p.worldMinMm[1]]);
    const clear=!withElevation && paper.name==='A3' && sectionCuts.length===1 && recipe.assemblies.length===1 &&
      boards.length>2 && boards[0].panelId==='bottom' && boards.at(-1).panelId==='top' &&
      spans.every(([a,b])=>(b-a)*sc>=9);
    if(clear) for(const [i,pair] of spans.entries())
      s.addVerticalChain({coordsMm:pair,scaleRatio:sc,originYBottom:bottom,
        refX:round2(x+w),side:'right',chainId:'section-opening-'+i,avoidBoxes});
    s.addVerticalChain({coordsMm:clear?[ys[0],ys.at(-1)]:sparse(ys,5,boundaries),scaleRatio:sc,originYBottom:bottom,
      tier:clear?2:1,
      refX:round2(x+w),side:'right',chainId:'sec-'+letter+'-y',avoidBoxes});
    s.addHorizontalChain({coordsMm:sparse(ds,2.5),scaleRatio:sc,originX:x,
      refY:bottom,side:'bottom',chainId:'sec-'+letter+'-d',avoidBoxes});
  }
  if(!withElevation && paper.name==='A3' && sectionCuts.length===1 && plans[0].depth*sc<=60)
    tipSection(s,recipe,false);
  const room=s.tb.x-s.body.x-3;
  s.addTable({id:'section-levels',x:s.body.x,y:s.tb.y+1,title:'Разрезы   /   отметки границ корпуса и вырезов, мм',
    headers:['Разрез','Высота от низа','Глубина от тыла'],colWidths:[13,room*0.62,room*0.38-13],
    rows:levels,rowH:5.3,headerH:5.6,fontMm:paper.name==='A3'?2.9:2.55});
  return {builder:s,meta:{scale:scale.label,scaleRatio:sc,sourceCoverage:coverage}};
}

// Orthographic views end at each cabinet boundary. Shared stock still has
// one full-size machining card, one BOM position and one physical owner.
function moduleViews(recipe,asm,parts,bom) {
  const shared=recipe.assemblies.flatMap(a=>a.panels).filter(p=>p.sharedAssemblyIds?.includes(asm.id));
  if(!shared.length) return parts;
  const x=linearAssembly(asm).blockOriginMm[0],w=asm.spec.widthMm;
  const views=parts.filter(p=>!shared.some(b=>b.identity===p.identity));
  for(const board of shared) {
    const p=linearAssembly({...asm,panels:[board]}).panels[0];
    const top=p.panelId==='countertop';
    const [left,right]=[x-(top?asm.spec.countertop.leftMm??0:0),x+w+(top?asm.spec.countertop.rightMm??0:0)];
    const drop=top?0:asm.spec.dishwasher?.plinthDropMm??0;
    views.push({...bom.panels.find(item=>item.identity===board.identity),shared:true,
      worldMinMm:[left,...p.worldMinMm.slice(1)],worldMaxMm:[right,p.worldMaxMm[1]-drop,p.worldMaxMm[2]],
      grooves:top?(p.grooves??[]).filter(g=>g.worldMinMm[0]>=left&&g.worldMaxMm[0]<=right):[]});
  }
  return views;
}

function buildModuleSheet(recipe, asm, bom, paper, titleBlockCfg) {
  const s = createSheetBuilder({
    kind: 'module',
    title: `Сборочный чертёж   /   ${displayAssembly(asm,recipe)}`,
    subtitle: 'Монтажные размеры в мм',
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

  const local=linearAssembly(asm);
  const ortho=moduleViews(recipe,asm,asmPanels,bom);
  const minX = Math.min(...ortho.map(p => p.worldMinMm[0]));
  const maxX = Math.max(...ortho.map(p => p.worldMaxMm[0]));
  const minY = Math.min(...ortho.map(p => p.worldMinMm[1]));
  const maxY = Math.max(...ortho.map(p => p.worldMaxMm[1]));
  const minZ = Math.min(...ortho.map(p => p.worldMinMm[2]));
  const maxZ = Math.max(...ortho.map(p => p.worldMaxMm[2]));
  const W = round3(maxX - minX);
  const H = round3(maxY - minY);
  const D = round3(maxZ - minZ);

  // Left half: Front + Side + Top views; Right top: Panel & Hardware tables; Right middle: Isometric with callouts.
  const orthoBoxW = round2(s.body.w * 0.50 - 39);
  const orthoBoxH = round2(s.tb.y - s.body.y - 38);
  const scaleObj = pickStandardScale(W + D, H + D, orthoBoxW, orthoBoxH);
  const sc = scaleObj.ratio;

  const fW = round2(W * sc);
  const fH = round2(H * sc);
  const sideW = round2(D * sc);
  const originX = round2(s.body.x + 20 + (orthoBoxW - fW - sideW) / 2);
  const frontTopY = round2(s.body.y + 16 + (orthoBoxH - fH - sideW) / 2);
  const frontBotY = round2(frontTopY + fH);
  const sideOriginX = round2(originX + fW + 14);
  const topViewY = round2(frontBotY + 18);

  const viewBoxes = [
    { x: originX, y: frontTopY, w: fW, h: fH },
    { x: sideOriginX, y: frontTopY, w: sideW, h: fH },
    { x: originX, y: topViewY, w: fW, h: sideW }
  ];

  for (const p of ortho) {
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

    s.primitives.rects.push({ view:'front', identity:p.identity, fill:isFacade(p)?'facade':'none', x: lx1, y: ly1, w: round2(lx2 - lx1), h: round2(ly2 - ly1), layer });
    if (p.role === 'door' && p.hingeSide === 'top') drawLiftSymbol(s, p, lx1, lx2, ly1, ly2);
    if (p.role === 'door' && p.hingeSide !== 'top') {
      const left=p.hingeSide==='left';
      for (const y1 of [ly1,ly2]) s.primitives.lines.push({doorId:p.identity,layer:'KINEMATICS',style:'dashed',
        x1:left?lx2:lx1,y1,x2:left?lx1:lx2,y2:round2((ly1+ly2)/2)});
    }
    s.primitives.rects.push({ view:'side', identity:p.identity, x: sx1, y: ly1, w: round2(sx2 - sx1), h: round2(ly2 - ly1), layer });

    s.primitives.rects.push({ view:'plan', identity:p.identity, x: lx1, y: ty1, w: round2(lx2 - lx1), h: round2(ty2 - ty1), layer });
  }

  const map=new Map(ortho.map(p=>[p.identity,p]));
  // Hide shelves behind the side and draw countertop openings last.
  for (const r of s.primitives.rects) {
    if (!r.identity) continue;
    if (r.view==='side') {
      r.style='thin';
      const part=map.get(r.identity);
      if(part?.role==='shelf' && ortho.some(q=>q.role==='side' &&
        q.worldMaxMm[0]<=part.worldMinMm[0] && [1,2].every(i=>
          q.worldMinMm[i]<=part.worldMinMm[i] && q.worldMaxMm[i]>=part.worldMaxMm[i])))
        Object.assign(r,{layer:'HIDDEN',style:'dashed'});
    }
    if (r.view==='plan' && map.get(r.identity).panelId==='countertop') r.fill='top';
  }
  s.primitives.rects.sort((a,b)=>Number(!!a.fill && a.fill!=='none')-Number(!!b.fill && b.fill!=='none'));
  for (const p of ortho) drawWorktopWindows(s,p,originX-minX*sc,topViewY,sc,maxZ,frontPlusZ,minZ);
  for (const r of s.primitives.rects) if (r.cutoutSign) r.fill='window';
  railPlans(s,ortho);
  for(const p of ortho) if(p.panelId==='plinth')
    plinthNotch(s,p,s.primitives.rects.find(r=>r.identity===p.identity&&r.view==='front'),
      originX-minX*sc,frontBotY+minY*sc,sc);
  const common=ortho.filter(p=>p.shared);
  if(common.length) s.addLabel('Общие детали, поз. '+common.map(p=>p.articlePosition).join(', ')+
    '   /   виды в пределах модуля',s.body.x+1,s.tb.y-5.5,2.55,{kind:'shared-stock'});
  const [x0,y0,z0]=local.blockOriginMm;
  kitchenView(s,local,sc,frontBotY+(minY-y0)*sc,{view:'module',x:originX+(x0-minX)*sc,
    z:sideOriginX+(frontPlusZ?z0+asm.spec.depthMm-minZ:maxZ-z0)*sc});
  s.addLabel('План',originX,topViewY-7,3,{kind:'view-title'});
  s.addLabel('Вид слева',sideOriginX+sideW/2,frontBotY+4,3,{kind:'view-title',align:'center'});
  s.addHorizontalChain({ coordsMm: [0, W], scaleRatio: sc, originX, refY: frontTopY, side: 'top', tier: 1, chainId: `mod-${asm.id}-w`, avoidBoxes: viewBoxes });
  s.addVerticalChain({ coordsMm: [0, H], scaleRatio: sc, originYBottom: frontBotY, refX: originX, side: 'left', tier: 1, chainId: `mod-${asm.id}-h`, avoidBoxes: viewBoxes });
  s.addHorizontalChain({ coordsMm: [0, D], scaleRatio: sc, originX: sideOriginX, refY: frontTopY, side: 'top', tier: 1, chainId: `mod-${asm.id}-d`, avoidBoxes: viewBoxes });

  // Right top: Module Panel Specification table.
  const rightX = round2(s.body.x + s.body.w * 0.50);
  const rightW = round2(s.body.x + s.body.w - rightX - 1);
  const tblCols = [11, round2(rightW * 0.24), 9, round2(rightW * 0.18), round2(rightW * 0.21), round2(rightW - 20 - rightW * 0.63)];
  const modProfiles = new Map();
  for (const p of asmPanels) {
    const key = JSON.stringify([p.articlePosition,p.name,p.profileSignature]);
    const prev = modProfiles.get(key);
    if (prev) prev.qty++;
    else modProfiles.set(key, { p, qty: 1 });
  }
  const limit = paper.name==='A4' ? 11 : 19;
  const panelRows = [...modProfiles.values()].slice(0, limit).map(({ p, qty }) => [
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
  const airNotes=installationNotes(recipe,asm);
  airNotes.forEach((text,i)=>s.addLabel(text,rightX,s.body.y+(niche?10:1)+i*4.5,2.4,{kind:'front-datum'}));
  const pTbl = s.addTable({
    id: `mod-${asm.id}-panels`,
    title: `Панели • ${asmPanels.length} шт.` + (modProfiles.size>limit?'   /   Полный перечень в спецификации':''),
    x: rightX,
    y: s.body.y + (niche ? 10 : 2)+(airNotes.length?airNotes.length*4.5+2:0),
    colWidths: tblCols,
    headers: ['Поз.', 'Наименование', 'Кол.', 'Д×Ш', 'Обработка', 'Кромка'],
    rows: panelRows,
    rowH: paper.name==='A4'?4.9:5.5,
    headerH: 5.8,
    fontMm: paper.name==='A4'?2.35:2.65
  });

  const top=pTbl.y+pTbl.h+10;
  const box={x:rightX,y:top,w:rightW,h:s.tb.y-top-3};
  const lo=[0,1,2].map(i=>Math.min(...asmPanels.map(p=>p.worldMinMm[i])));
  const [width,height,depth]=lo.map((v,i)=>round3(Math.max(...asmPanels.map(p=>p.worldMaxMm[i]))-v));
  const iso=drawingIso(s,asmPanels,{...box,x:box.x+14,w:box.w-28},
    {width,height,depth,minX:lo[0],minY:lo[1],minZ:lo[2]},frontPlusZ,'module');
  iso.callouts=isoPositions(s,asmPanels,'module',box);
  s.addLabel('Аксонометрия   /   М '+iso.scale,rightX,top-7.4,3.1,{kind:'view-title'});
  // Each opening is tied to a physical position. Keep absent legacy
  // angle data explicit. Never infer an angle from the hinge designation.
  const doors=asmPanels.filter(p=>p.role==='door');
  if(!doors.length && asm.spec.gola) {
    const g=asm.spec.gola;
    const channels=[g.top?'L   /   отступ '+fmtMm(g.top.frontDropMm)+' мм':'',
      g.middle?'C   /   зазоры '+g.middle.map(p=>fmtMm(p.frontGapMm)).join(', ')+' мм':''].filter(Boolean);
    s.addLabel('Gola   ·   '+channels.join('   ·   '),s.body.x+1,s.tb.y+3,2.8,{kind:'gola'});
    s.addLabel('Длину и сечение сверить со спецификацией. Выборки см. на картах.',
      s.body.x+1,s.tb.y+10,2.6,{kind:'gola'});
  }
  if(asm.spec.applianceStack) {
    const {inletHeightMm,shaftDepthMm}=asm.spec.applianceStack;
    s.addLabel('Вентиляция   /   шахта '+fmtMm(shaftDepthMm)+' мм   ·   вход в цоколе '+fmtMm(inletHeightMm)+' мм',
      s.body.x+1,s.tb.y+3,2.8,{kind:'vent',layer:'ACCENT'});
    s.addLabel('Пунктиром показан габарит ниши. Размеры и сечения см. в спецификации.',
      s.body.x+1,s.tb.y+10,2.6,{kind:'vent'});
  }
  if(asm.spec.dishwasher) {
    const {widthMm,heightMm,depthMm,dishwasher:d}=asm.spec;
    s.addLabel('ПММ   /   проём '+[widthMm,heightMm,depthMm].map(fmtMm).join('×')+' мм',
      s.body.x+1,s.tb.y+3,2.8,{kind:'dishwasher',layer:'ACCENT'});
    s.addLabel('Понижение цоколя '+fmtMm(d.plinthDropMm)+' мм   ·   ось от пола '+fmtMm(d.pivotHeightMm)+' мм',
      s.body.x+1,s.tb.y+10,2.6,{kind:'dishwasher'});
    s.addLabel('Ось от передней плоскости корпуса вглубь '+fmtMm(d.pivotInsetMm)+' мм',
      s.body.x+1,s.tb.y+17,2.6,{kind:'dishwasher'});
  }
  if (doors.length) {
    const rows=doors.map(p=>[p.articlePosition,({left:'Слева',right:'Справа',top:'Сверху'})[p.hingeSide],
      p.openingAngleDeg===null?'Нет данных':String(p.openingAngleDeg).replace('.',',')+'°']);
    const n=Math.ceil(rows.length/4), col=(s.tb.x-s.body.x-4)/n;
    for (let i=0;i<n;i++) {
      const width=Math.min(94,col-1);
      s.addTable({id:'opening-'+i,title:'Открывание фасадов',x:s.body.x+i*col,y:s.tb.y+1,
        colWidths:[width*0.21,width*0.40,width*0.39],headers:['Поз.','Петля','Угол'],rows:rows.slice(4*i,4*i+4),
        rowH:paper.name==='A3'?6:5,headerH:5.6,fontMm:paper.name==='A3'?2.7:2.4});
    }
  }

  return {
    builder: s,
    meta: {
      scale: scaleObj.label,
      scaleRatio: sc,
      sourceCoverage: {
        kind: 'module',
        assemblyId: asm.id, iso,
        originX, frontBotY, sideOriginX, topViewY,
        panelIdentities: asmPanels.map(p => p.identity)
      }
    }
  };
}

function buildCutSheets(cuts,sheet,index,paper,titleBlockCfg) {
  const {lengthMm:L,widthMm:W,kerfMm,trimMm}=cuts;
  const wide=paper.name==='A3', rowH=wide?6.5:5.5, headerH=wide?7:6;
  const fontMm=wide?2.95:2.55;
  const subtitle=L+'×'+W+'×'+sheet.thicknessMm+' мм';
  const id=(index+1)+' / '+cuts.sheetCount;
  const title='Раскрой   '+id+'    ·    '+catalogLabel(sheet.material)+'    /    '+subtitle;
  const s=createSheetBuilder({kind:'cutting',paper,titleBlockCfg,title,subtitle});
  const stock=areaUm2(L,W), used=sheet.parts.reduce((sum,p)=>sum+areaUm2(p.w,p.h),0n);
  const table=s.addTable({id:'cut-summary',x:s.body.x,y:s.body.y,
    headers:['Лист','Материал','Деталей','КИМ, %','Остаток %','Пропил / Опиловка'],
    colWidths:[22,s.body.w-146,22,32,26,44],rowH,headerH,fontMm,
    rows:[[id,baseMaterial(sheet.material),String(sheet.parts.length),
      fmtMm(areaPercent(used,stock)),fmtMm(areaPercent(stock-used,stock)),kerfMm+' / '+trimMm+' мм']]});
  const top=table.y+table.h+3, available=s.tb.y-top-2;
  const listWidth=wide?99:86, fieldW=s.body.w-listWidth-6;
  const scale=pickStandardScale(L,W,fieldW-3,available-3), sc=scale.ratio;
  const x=round2(s.body.x+(fieldW-L*sc)/2), y=round2(top+(available-W*sc)/2);
  s.primitives.rects.push({x,y,w:L*sc,h:W*sc,layer:'CONTOUR',fill:'blank'});
  if(trimMm) s.primitives.rects.push({x:x+trimMm*sc,y:y+trimMm*sc,
    w:(L-2*trimMm)*sc,h:(W-2*trimMm)*sc,layer:'HIDDEN',style:'dashed'});
  const rows=[];
  for (const [j,p] of sheet.parts.entries()) {
    const r={x:x+p.x*sc,y:y+p.y*sc,w:p.w*sc,h:p.h*sc,layer:'CUT_PART',
      fill:p.rotate?'turned':'panel',identity:p.identity};
    s.primitives.rects.push(r);
    const no=String(j+1);
    const label=r.w>30?'№ '+no+'   /   поз. '+p.position:no;
    const font=wide?3.35:2.9;
    const room=r.w-2;
    if (r.h>=font*1.5 && room>=1.8) {
      const text=estimateTextWidthMm(label,font)<=room?label:no;
      const size=Math.min(font,room*font/estimateTextWidthMm(text,font));
      if(size>=1.9) s.addLabel(text,r.x+r.w/2,r.y+(r.h-size*1.35)/2,size,
        {id:'blank-'+no,kind:'cut-part',align:'center'});
    }
    rows.push([no,String(p.position),p.w+'×'+p.h,p.x+' / '+p.y,p.rotate?'90°':'0°']);
  }
  const grain=sheet.grain!=='none';
  const left=s.body.x+2, base=s.tb.y+5;
  s.addLabel(grain?'ТЕКСТУРА ЛИСТА   /   X':'БЕЗ НАПРАВЛЕНИЯ ТЕКСТУРЫ',left,base,3.4,{layer:'ACCENT',kind:'header'});
  if(grain) {
    const x1=left+54, x2=left+92, y1=base+2.5;
    for(const [a,b] of [[x1,y1],[x2-4,y1-1.5],[x2-4,y1+1.5]])
      s.primitives.lines.push({x1:a,y1:b,x2,y2:y1,layer:'GRAIN'});
  }
  s.addLabel('Начало X / Y в левом верхнем углу листа. X вправо, Y вниз.',left,base+8,wide?3.2:2.75);
  s.addLabel('Поворот указан относительно локальных осей заготовки.',left,base+15,wide?3.2:2.75);
  s.addLabel('Остаток включает пропил и опиловку. Размеры в мм.',left,base+22,wide?3.2:2.75);
  const drafts=[{builder:s,meta:{scale:scale.label,scaleRatio:sc,sourceCoverage:{kind:'cutting',index,x,y}}}];
  const capacity=Math.floor((available-4.6-headerH)/rowH);
  for(let i=0;i<rows.length;i+=capacity) {
    const b=i?createSheetBuilder({kind:'cut-list',paper,titleBlockCfg,title,subtitle}):s;
    const w=i?s.body.w:listWidth;
    b.addTable({id:'cut-register',x:i?s.body.x:s.body.x+fieldW+6,y:top,title:'Заготовки   /   карта '+id,
      headers:['№','Поз.','X × Y','Отступ X / Y','Угол'],colWidths:[0.1,0.15,0.29,0.32,0.14].map(v=>v*w),
      rows:rows.slice(i,i+capacity),rowH,headerH,fontMm});
    if(i) drafts.push({builder:b,meta:{sourceCoverage:{kind:'cut-list',index}}});
  }
  return drafts;
}

// A corner's unused diagonal and removed doors do not consume paper.
// Bound actual projected solid vertices before selecting a standard scale.
function isoProjection(panels,bounds,frontPlusZ,id) {
  const {width:W,height:H,depth:D, minX=0,minY=0,minZ=0} = bounds;
  const u = Math.sqrt(3)/2, rear=id==='rear';
  const mirror = id !== 'module' && panels.some(p=>p.frontFacing==='-X');
  const axis = (a,b,size,invert) => invert ? [size-b,size-a] : [a,b];
  const extents = p => [
    axis(p.worldMinMm[0]-minX,p.worldMaxMm[0]-minX,W,mirror!==rear),
    [p.worldMinMm[1]-minY,p.worldMaxMm[1]-minY],
    axis(p.worldMinMm[2]-minZ,p.worldMaxMm[2]-minZ,D,frontPlusZ===rear)
  ];
  const project = (v,n) => {
    const x=v[0][n&1], y=v[1][(n>>1)&1], z=v[2][n>>2];
    return [(mirror?-1:1)*(x-z+(D-W)/2)*u,(x+z)/2-y];
  };
  const queue = panels.map(p=>({p,v:extents(p)}));
  let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity;
  for (const {v} of queue) for (let n=0;n<8;n++) {
    const [x,y]=project(v,n);
    x0=Math.min(x0,x); x1=Math.max(x1,x);
    y0=Math.min(y0,y); y1=Math.max(y1,y);
  }
  if (!queue.length) [x0,x1,y0,y1]=[0,(W+D)*u,-H,(W+D)/2];
  return {queue,extents,project,width:x1-x0,height:y1-y0,midX:(x1+x0)/2,midY:(y1+y0)/2};
}

function drawingIso(s, panels, box, bounds, frontPlusZ, id, projection = null) {
  const {queue,extents,project,width,height,midX,midY}=projection??isoProjection(panels,bounds,frontPlusZ,id);
  const {label:scale,ratio:sc}=pickStandardScale(width,height,box.w,box.h);
  const cx=round3(box.x+box.w/2-midX*sc), cy=round3(box.y+box.h/2-midY*sc);
  const point=(v,n)=>{
    const [x,y]=project(v,n);
    return [round3(cx+x*sc),round3(cy+y*sc)];
  };
  const behind = (a,b) => a.v.some(([lo,hi],i)=>hi<=b.v[i][0]) &&
    !a.v.some(([lo],i)=>lo>=b.v[i][1]);
  const seen = new Set();
  function paint(item) {
    if (seen.has(item)) return;
    seen.add(item);
    for (const other of queue) if (!seen.has(other) && behind(other,item)) paint(other);
    const {p,v}=item;
    const face = (name,indices,fill,coords=v,sign) => {
      s.primitives.polygons.push({layer:'AXON',view:id,identity:p.identity,face:name,fill,
        points:indices.map(n=>point(coords,n)),...(sign?{cutoutSign:sign}:{})});
    };
    face('x',[1,3,7,5],isFacade(p) && p.quarterTurn && id!=='module'?'facade':'side');
    face('z',[4,5,7,6],isFacade(p)?'facade':'panel');
    face('y',[2,3,7,6],'top');
    if (p.panelId==='countertop') for (const g of p.grooves.filter(g=>g.through))
      face('opening',[2,3,7,6],'window',extents(g),g.sign);
  }
  queue.forEach(paint);
  return {id,cx,cy,scale,sc};
}

// A leader terminates at the shelf under the position number. Every point
// is in paper mm. Keep labels on ordered rails outside the projected part.
function positionRail(s, choices, view, x, top, bottom, direction) {
  if (['open','front','module','elevation'].includes(view)) {
    const separated=[];
    for (const item of choices) {
      if (separated.every(a=>Math.abs(a.y-item.y)>6)) separated.push(item);
      if (separated.length===(view==='open'?3:6)) break;
    }
    choices=separated;
  }
  const pitch=7.2, count=Math.min(choices.length,Math.floor((bottom-top)/pitch));
  const sorted=choices.slice(0,count).sort((a,b)=>a.y-b.y);
  let previous=top-pitch;
  const slots=sorted.map((anchor,i)=>{
    const lift=view==='body' && anchor.p.role==='bottom'?8:0;
    previous=round2(Math.max(previous+pitch,Math.min(bottom-(count-i)*pitch,anchor.y-pitch/2-lift)));
    return previous;
  });
  // An intersecting pair always has a shorter uncrossed assignment.
  // Keep the shelves fixed. Swap complete position/anchor pairs only.
  const elbow=round2(x-direction*5.5);
  const distance=(i,j)=>Math.hypot(sorted[i].x-elbow,sorted[i].y-round2(slots[j]+5.1));
  for (let changed=true;changed;) {
    changed=false;
    for (let i=0;i<count;i++) for(let j=i+1;j<count;j++) {
      if (distance(i,j)+distance(j,i)+1e-8>=distance(i,i)+distance(j,j)) continue;
      [sorted[i],sorted[j]]=[sorted[j],sorted[i]];
      changed=true;
    }
  }
  for (const [i,anchor] of sorted.entries()) {
    const {p}=anchor, y=slots[i];
    const text=String(p.articlePosition);
    const font=Math.min(3.3,3.3*10/estimateTextWidthMm(text,3.3));
    const label=s.addLabel(text,x,y,font,{align:'center',layer:'CALLOUT',kind:'callout'});
    const tag={layer:'CALLOUT',view,identity:p.identity,labelId:label.id};
    const lineY=round2(y+5.1);
    s.primitives.lines.push({...tag,x1:anchor.x,y1:anchor.y,x2:elbow,y2:lineY,style:'thin'},
      {...tag,x1:elbow,y1:lineY,x2:round2(x+direction*5.5),y2:lineY});
    s.primitives.circles.push({...tag,cx:anchor.x,cy:anchor.y,r:0.57,fill:true});
  }
  return count;
}

function isoPositions(s,panels,view,box) {
  const faces=s.primitives.polygons.filter(f=>f.view===view);
  const choices=[[],[]], seen=new Set();
  const byId=new Map(panels.map(p=>[p.identity,p]));
  function covers(points,x,y) {
    const signs=points.map(([a,b],i)=>{
      const [c,d]=points[(i+1)%4];
      return (c-a)*(y-b)-(d-b)*(x-a);
    });
    return signs.every(v=>v>=0) || signs.every(v=>v<=0);
  }
  const area=({points:[[x,y],[a,b],,[c,d]]})=>Math.abs((a-x)*(d-y)-(c-x)*(b-y));
  for (const {i} of faces.map((f,i)=>({i,size:area(f)})).sort((a,b)=>b.size-a.size)) {
    const f=faces[i], p=byId.get(f.identity);
    if (f.cutoutSign || seen.has(p.articlePosition)) continue;
    const [[a,b],[c,d],,[e,g]]=f.points;
    if (area(f)<0.01) continue;
    for (const [u,v] of [[0.5,0.5],[0.25,0.65],[0.7,0.35],[0.1,0.85],[0.85,0.1]]) {
      const x=round3(a+u*(c-a)+v*(e-a)),y=round3(b+u*(d-b)+v*(g-b));
      if (faces.some((other,j)=>j>i && covers(other.points,x,y))) continue;
      choices[Number(x>=box.x+box.w/2)].push({p,x,y});
      seen.add(p.articlePosition);
      break;
    }
  }
  return positionRail(s,choices[0],view,box.x+6,box.y,box.y+box.h,-1)+
    positionRail(s,choices[1],view,box.x+box.w-6,box.y,box.y+box.h,1);
}

function buildViews(recipe,bom,paper,titleBlockCfg) {
  const s=createSheetBuilder({kind:'views',paper,titleBlockCfg,title:'Аксонометрия',subtitle:'Общие виды'});
  const {x,y,w}=s.body, h=s.tb.y-y-2, plus=recipe.frontFacing==='+Z';
  const views=[], gap=3;
  const layouts=['front','open','rear'].map(id=>{
    const panels=id==='open'?bom.panels.filter(p=>!isFacade(p)):bom.panels;
    const projection=isoProjection(panels,recipe.projectBoundsMm,plus,id);
    return {id,panels,projection,pad:id==='rear'?2:12};
  });
  const ratio=(i,width,height)=>{
    const {projection:p,pad}=layouts[i];
    return pickStandardScale(p.width,p.height,width-2*pad,height-11).ratio;
  };
  // Compare a full-height triptych with stacked secondary views. Preserve
  // the main scale and maximise the smaller of the two auxiliary views.
  const primary=ratio(0,w*0.57,h), minW=Math.max(55,layouts[0].projection.width*primary+24);
  const rest=w-minW-gap, right=x+minW+gap, half=(h-gap)/2;
  const boxes=[{x,y,w:minW,h},{x:right,y,w:rest,h:half},{x:right,y:y+half+gap,w:rest,h:half}];
  const score=(a,b)=>Math.min(a,b)*5+a+b;
  let best=score(ratio(1,rest,half),ratio(2,rest,half));
  for (let open=55;open<=rest-gap-48;open++) {
    const rear=rest-gap-open, candidate=score(ratio(1,open,h),ratio(2,rear,h));
    if (candidate<=best) continue;
    best=candidate;
    boxes[1]={x:right,y,w:open,h};
    boxes[2]={x:right+open+gap,y,w:rear,h};
  }
  for (const [i,{id,panels,projection,pad}] of layouts.entries()) {
    const b=boxes[i], name=['01    В сборе','02    Без фасадов','03    Сзади'][i];
    const box={x:b.x,y:b.y+11,w:b.w,h:b.h-11};
    if (!panels.length) s.addLabel('Только фасады',box.x+box.w/2,box.y+box.h/2,3,
      {align:'center',kind:'no-frame'});
    const iso=drawingIso(s,panels,{...box,x:box.x+pad,w:box.w-2*pad},recipe.projectBoundsMm,plus,id,projection);
    if (id!=='rear') iso.callouts=isoPositions(s,panels,id,box);
    views.push(iso);
    s.addLabel(name,b.x+1,b.y+0.4,3.6,{kind:'view-title'});
    s.addLabel('М '+iso.scale,b.x+b.w-1,b.y+1,2.9,{align:'right',kind:'view-scale'});
    s.primitives.lines.push({x1:b.x,y1:b.y+7,x2:b.x+b.w,y2:b.y+7,layer:'TABLE'});
  }
  return {builder:s,meta:{scale:views[0].scale,scaleRatio:views[0].sc,sourceCoverage:{kind:'views',views}}};
}

function orientPanel(p) {
  if (p.curve || p.finishedLengthMm>=p.finishedWidthMm*0.45) return p;
  const L=p.finishedLengthMm, b=p.bandSides;
  return {...p,finishedLengthMm:p.finishedWidthMm,finishedWidthMm:L,
    cutLengthMm:p.cutWidthMm,cutWidthMm:p.cutLengthMm,
    bandSides:{left:b.bottom,right:b.top,top:b.left,bottom:b.right},
    bandSummary:p.enamel?p.bandSummary:formatBandSummary({left:b.bottom,right:b.top,top:b.left,bottom:b.right}),
    bores:p.bores.map(h=>({...h,x:h.y,y:round3(L-h.x),dx:h.dy,dy:-h.dx})),
    grooves:p.grooves.map(g=>({...g,axis:1-g.axis,...(g.axis===0
      ?{startMm:L-g.endMm,endMm:L-g.startMm}:{centerMm:L-g.centerMm})})),
    mitreCuts:p.mitreCuts.map(m=>({...m,axis:1-m.axis,max:m.axis===0?!m.max:m.max}))};
}

// Keep drilling and machining coordinates at the precision of the recipe.
// A face name alone is ambiguous after a mirrored assembly or a card rotation.
const cardEntry = b => Math.abs(b.dz)>0.5 ? (b.dz>0?'Z−':'Z+') :
  Math.abs(b.dx)>0.5 ? (b.dx>0?'W1':'W2') : (b.dy>0?'L1':'L2');

function drillSchedule(sheet, profile, p, x, y, w, paper, titleBlockCfg, caption) {
  const id = 'panel-'+profile.profileIndex+'-bores';
  const compact = paper.name==='A4';
  const rowH = compact?4.5:5.9, fontMm = compact?2.55:2.85;
  const headers = ['№','Ø','Глуб.','X от 0','Y от 0','Z','Вход'];
  // Recipe bore coordinates retain the core's local frame for readback. Only
  // the printed Z dimension starts at the finished negative face.
  const backMm=p.plastics.reduce((sum,l)=>sum+(l.side===1?l.thicknessMm:0),0);
  const groups = Map.groupBy(p.bores,b =>
    'Ø'+fmtMm(b.d)+' × '+(b.isThrough?'скв.':fmtMm(b.t))+'   /   '+cardEntry(b));
  const rows = [...groups].flatMap(([key,holes])=>[
    [holes.length+' отв. '+key],...holes.map(b => [
      String(b.index), fmtMm(b.d), b.isThrough?'скв.':fmtMm(b.t),
      fmtMm(b.x), fmtMm(b.y), fmtMm(b.z+backMm), cardEntry(b)
    ])
  ]);
  if (!rows.length) rows.push(['Без присадки']);
  const pages=[];
  function column(builder,left,top,width,part) {
    const capacity=Math.floor((builder.tb.y-top-14)/rowH);
    if (capacity<2) throw Error('Insufficient drilling schedule space');
    // Never strand a group heading at the foot of a column.
    const n=rows[capacity-1]?.length===1 ? capacity-1 : capacity;
    const chunk=rows.splice(0,n);
    const title='Присадка от 0,0   /   '+p.bores.length+' отв.'+(part?'   ·   продолжение '+part:'')+
      (rows.length?'   ·   далее':'');
    builder.addTable({id:part?id+'-'+part:id,title,x:left,y:top,
      colWidths:[.09,.10,.15,.19,.19,.13,.15].map(f=>round2(f*width)),
      headers, rows:chunk, rowH, headerH:rowH+0.7, fontMm});
  }
  column(sheet,x,y,w,0);
  let part=1;
  while (rows.length) {
    const title='Присадка   /   Поз. '+profile.positions.join(', ')+'   ·   '+caption;
    const builder=createSheetBuilder({kind:'drilling',paper,titleBlockCfg,title,subtitle:'Размеры в мм  ·  без зеркального пересчёта'});
    builder.addLabel('По виду карты   /   0,0 слева внизу   ·   X вправо, Y вверх   ·   Z+ видимая пласть, Z− обратная (Z = 0)',
      builder.body.x+1,builder.body.y+2,compact?2.8:3.2,{kind:'drilling-datum'});
    const half=round2((builder.body.w-6)/2);
    for (let i=0; i<2 && rows.length; i++)
      column(builder,builder.body.x+1+i*(half+4),builder.body.y+10,half,part++);
    pages.push({builder,meta:{sourceCoverage:{kind:'drilling',profileIndex:profile.profileIndex,part:pages.length+1}}});
  }
  return pages;
}

// A true-size operation section uses only the neighbourhood of the cut.
// No guessed tool point or cutter radius. High Z is at the top on the page.
function addMachiningSection(s,p,table) {
  const t=p.finishedThicknessMm, y=round2(table.y+table.h+15);
  const slots=p.grooves.filter(g=>!g.through);
  // Multi-cut sections have dedicated sheets, including every local web.
  if(slots.length>1 || slots[0]?.role==='led') return;
  const m=p.mitreCuts[0], [slot]=slots;
  const face=p.bores.filter(b=>b.isFace&&!b.isThrough&&b.t<t).sort((a,b)=>b.d-a.d)[0];
  const width=m?t:slot?.widthMm??face?.d;
  const depth=m?t:slot?.depthMm??face?.t;
  if (!(width>0 && depth>0 && width+40<table.w && depth<=t && y+t+12<s.tb.y)) return;
  const high=m?m.high:slot?slot.highFace:face.dz<0;
  const code=m?'З'+(p.grooves.length+1):slot?'П1':'Ø'+fmtMm(width);
  const profileLeft=round2(table.x+(table.w-(width+(m?28:36)))/2);
  const x=profileLeft+(m?.max?28:0);
  const sign=m?.max?-1:1, a=m?(m.max?x+width:x):x;
  const point=(u,v)=>[round3(a+sign*u),round3(y+(high?v:t-v))];
  const path=m?[[0,t],[t,0],[t+28,0],[t+28,t]] :
    [[0,t],[0,0],[18,0],[18,depth],[18+width,depth],[18+width,0],[36+width,0],[36+width,t]];
  const pts=path.map(p=>point(...p));
  pts.forEach(([x1,y1],i)=>{
    const [x2,y2]=pts[(i+1)%pts.length];
    s.primitives.lines.push({x1,y1,x2,y2,layer:'MACHINING',detail:code});
  });
  // Clip a common 45° hatch field to the actual profile. Separate hatch
  // origins for the two shoulders would imply a joint in the remaining stock.
  const length=width+(m?28:36);
  const count=Math.ceil((length+(m?0:t))/3.2);
  for (let i=0;i<count;i++) {
    const c=(m?t:0)+(i+.5)*(length+(m?0:t))/count;
    const lo=Math.max(0,c-t),hi=Math.min(c,length);
    const spans=m || c-depth>=18+width?[[lo,hi]]:
      [[lo,Math.min(hi,Math.max(18,c-depth))],[Math.max(lo,18+width),hi]];
    for (const [a,b] of spans) if (b-a>.001) {
      const [x1,y1]=point(a,c-a),[x2,y2]=point(b,c-b);
      s.primitives.lines.push({x1,y1,x2,y2,layer:'HATCH',cut:code});
    }
  }
  const label=(text,y,kind)=>s.addLabel(text,table.x+table.w/2,y,2.9,{kind,align:'center'});
  label('Профиль операции   /   '+code+'   ·   М 1:1   ·   Z+ сверху',y-8,'profile-heading');
  label((m?'Запил 45°':(slot?'Паз ':'Сверление Ø')+fmtMm(width)+' × '+fmtMm(depth)+
    '    ·    остаток '+fmtMm(t-depth))+'    ·    Z'+(high?'+':'−'),y+t+3,'profile-note');
}

// Print the individual cutter profiles first, then the stock actually left
// between opposing cutters. For a crossing, the section strip is clipped to
// the intersection only. Keep X and Y in the axes of the detail card.
function grooveSections(profile,workshop,paper,titleBlockCfg) {
  const raw=profile.representative, p=orientPanel(raw), slots=p.grooves.filter(g=>!g.through);
  if(slots.length<2 && slots[0]?.role!=='led') return [];
  const t=p.coreThicknessMm;
  const operations=workshop.machining.filter(o=>o.identity===p.identity&&o.face!=='through');
  const rows=[];
  const pair=(a,b)=>fmtMm(a)+' … '+fmtMm(b);
  const add=(code,article,xy,width,low,high,web)=>{
    rows.push({code,width,low,high,web,cells:[code,article,...xy.map(r=>pair(...r)),
      high?fmtMm(high):'—',low?fmtMm(low):'—',fmtMm(web)]});
  };
  slots.forEach((g,i)=>{
    const {code,role,opId}=operations[i], cross=[g.centerMm-g.widthMm/2,g.centerMm+g.widthMm/2];
    const span=[g.startMm,g.endMm];
    add(code,role==='led'?'LED · '+opId:'Задник',g.axis?[cross,span]:[span,cross],
      g.widthMm,g.highFace?0:g.depthMm,g.highFace?g.depthMm:0,t-g.depthMm);
  });
  for(const op of operations) if(op.face==='high') for(const cross of op.opposing) {
    const other=operations.find(o=>o.opId===cross.opId);
    const [x,y]=cross.overlapMm;
    const box=p===raw?[x,y]:[y,[raw.finishedLengthMm-x[1],raw.finishedLengthMm-x[0]]];
    const widths=box.map(([a,b])=>b-a);
    add(op.code+' / '+other.code,'Встречные · по '+(widths[0]<=widths[1]?'X':'Y'),
      box,Math.min(...widths),other.depthMm,op.depthMm,cross.webMm);
  }
  const pages=[], compact=paper.name==='A4', cap=compact?5:7;
  while(rows.length) {
    const part=pages.length+1, group=rows.splice(0,cap);
    const title='Сечения пазов   /   Поз. '+profile.positions.join(', ')+'   ·   '+part;
    const s=createSheetBuilder({kind:'profiles',title,paper,titleBlockCfg,subtitle:'Оси карты детали, мм'});
    const {x,y,w}=s.body, left=x+(compact?60:83), rowH=compact?26:29, top=y+19;
    const scale=pickStandardScale(Math.max(...group.map(r=>r.width)),t,left-x-10,rowH-4);
    s.addLabel('Сверху Z+   /   цветом показана выборка   ·   T = '+fmtMm(t)+' мм',
      x+1,y+1,3.1,{kind:'profile-datum',layer:'ACCENT'});
    s.addLabel('Для одиночного паза остаток дан без встречных выборок. В строках пар показана только общая зона.',
      x+1,y+6,compact?2.4:2.85,{kind:'profile-datum'});
    s.addTable({id:'groove-sections',x:left,y:top-8,rowH,headerH:8,
      colWidths:[.12,.22,.18,.18,.09,.09,.12].map(f=>round2(f*(x+w-left-1))),
      headers:['Паз','Назначение','X по карте','Y по карте','С Z+','С Z−','Остаток'],rows:group.map(r=>r.cells),
      fontMm:compact?2.7:3.2});
    group.forEach(({code,width,low,high,web},i)=>{
      const sc=scale.ratio, u=(x+left-width*sc)/2, v=top+(i+.5)*rowH-t*sc/2;
      function strip(d,h,cut) {
        if(h>0) s.primitives.rects.push({x:round3(u),y:round3(v+d*sc),w:round3(width*sc),h:round3(h*sc),
          section:code,layer:cut?'GROOVE':'CONTOUR',fill:cut?'groove':'side'});
      }
      strip(0,high,true);
      strip(high,web,false);
      strip(t-low,low,true);
      const guide=top+(i+1)*rowH;
      s.primitives.lines.push({x1:x+1,y1:guide,x2:left,y2:guide,layer:'TABLE'});
    });
    pages.push({builder:s,meta:{scale:scale.label,scaleRatio:scale.ratio,
      sourceCoverage:{kind:'profiles',profileIndex:profile.profileIndex,part}}});
  }
  return pages;
}

// Collision tests for a candidate leader segment in physical paper millimetres.
// Reject a line cutting the text box even if none of its endpoints is inside.
function hitsBox({x1,y1,x2,y2},b,pad=.3) {
  const cx=b.x+b.w/2,cy=b.y+b.h/2,w=b.w/2+pad,h=b.h/2+pad;
  const dx=x2-x1,dy=y2-y1;
  return Math.abs(cx-(x1+x2)/2)<=w+Math.abs(dx)/2 &&
    Math.abs(cy-(y1+y2)/2)<=h+Math.abs(dy)/2 &&
    Math.abs(dx*(cy-y1)-dy*(cx-x1))<=w*Math.abs(dy)+h*Math.abs(dx);
}

function blockedLeader(ray,other) {
  const dx=ray.x2-ray.x1,dy=ray.y2-ray.y1;
  const u=other.x2-other.x1,v=other.y2-other.y1;
  const a=other.x1-ray.x1,b=other.y1-ray.y1;
  const d=dx*v-dy*u;
  if (d===0) return a*dy===b*dx &&
    hitsBox(ray,{x:Math.min(other.x1,other.x2),y:Math.min(other.y1,other.y2),w:Math.abs(u),h:Math.abs(v)},0);
  const t=(a*v-b*u)/d,r=(a*dy-b*dx)/d;
  return t>=0 && t<=1 && r>=0 && r<=1 && (t>0 || r>0);
}

// Preserve the signed AddCut bounds for coordinate tables. Plot only material
// edges: where a cut exits the face there is no line closing the notch.
function interruptPerimeter(stock,openings) {
  const edges=r=>[r.x,round2(r.x+r.w),r.y,round2(r.y+r.h)];
  const outer=edges(stock);
  stock.segments=[];
  for(const cut of openings) cut.segments=[];
  for(let i=0;i<4;i++) {
    const j=i<2?2:0, at=outer[i];
    const line=(u,v,n)=>i<2?[n,u,n,v]:[u,n,v,n];
    const spans=[];
    for(const cut of openings) {
      const b=edges(cut);
      if(Math.abs(b[i]-at)<.012) spans.push([b[j],b[j+1]]);
      else cut.segments.push(line(b[j],b[j+1],b[i]));
    }
    let start=outer[j];
    for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])) {
      if(lo>start+.012) stock.segments.push(line(start,lo,at));
      start=hi;
    }
    if(outer[j+1]>start+.012) stock.segments.push(line(start,outer[j+1],at));
  }
}

// Show the two set-ups independently. The coordinate table always refers
// to the numbered projection, including when the board is turned over.
function drillingViews(s,p,mode,box,sc,scale) {
  const mark=(text,x,y,size=3.2,layer='TEXT')=>s.addLabel(text,x,y,size,{kind:'drill-side',layer});
  const mirror='Z−   /   0 справа внизу, X влево, Y вверх';
  const direct='Z+   /   0 слева внизу, X вправо, Y вверх';
  function face(x,y,holes,title) {
    const back=holes[0].dz>0;
    const view=back?'reverse-entry':'direct-entry';
    const {w,h}=box;
    s.primitives.rects.push({x,y,w,h,view,layer:'CUT_PART',fill:'top'});
    const tx=mode==='door'?x-6:26;
    mark(title+'   /   М '+scale,tx,y-11,3.45,'CUT_PART');
    mark(back?mirror:direct,tx,y+h+6,3.05,'CUT_PART');
    const origin=back?x+w:x;
    const line=(x1,y1,x2,y2,layer)=>s.primitives.lines.push({
      x1:round2(x1),y1:round2(y1),x2:round2(x2),y2:round2(y2),layer,view});
    const sign=back?-1:1;
    line(origin,y+h+3,origin+sign*12,y+h+3,'CUT_PART');
    for(const wing of [-1,1]) line(origin+sign*12,y+h+3,origin+sign*10,y+h+3+wing*.8,'CUT_PART');
    for(const b of holes) {
      const cx=round2(origin+sign*b.x*sc),cy=round2(y+h-b.y*sc),r=round3(b.d*sc/2);
      const layer=b.isThrough?'MACHINING':'CUT_PART';
      s.primitives.circles.push({cx,cy,r,view,layer:'CUT_PART'});
      if(b.isThrough) s.primitives.circles.push({cx,cy,r:round3(r+.75),view,layer:'BAND'});
      const span=r+.75;
      line(cx-span,cy,cx+span,cy,layer);
      line(cx,cy-span,cx,cy+span,layer);
    }
  }
  if(mode==='side') {
    const through=p.bores.filter(b=>b.isThrough),blind=p.bores.filter(b=>!b.isThrough);
    face(box.x,48,through,'Снаружи   /   Ø8 сквозные   ·   '+through.length+' шт.');
    face(box.x,190,blind,'Изнутри   /   глухие   ·   '+blind.length+' шт.');
    mark('Двойное кольцо — сквозной проход Ø8. Потай отдельно не задан.',26,98,3.05,'MACHINING');
    mark('Общая карта   /   номера и координаты по виду Z+',26,106,3.3,'CUT_PART');
  } else if(mode==='door') {
    face(round2(box.x+box.w+44),box.y,p.bores,'Изнутри   /   сверлить здесь');
    mark('Снаружи   /   только отсчёт',box.x-9,box.y-27,3.45,'MACHINING');
    mark('Перевернуть вокруг вертикальной оси. Не менять верх и низ.',26,233,3.2,'CUT_PART');
  } else if(mode==='shelf') {
    face(box.x,190,p.bores,'Снизу   /   сверлить гнёзда');
    mark('Координаты по виду сверху. Сверление с обратной стороны.',26,105,3.15,'CUT_PART');
  }
}

// Section through the centres of an open housing and the transverse pin.
// The void actually breaks out of the edge. Never draw a second shoulder
// outside the shelf or invent an embedded body absent from the mesh.
function flipperSection(s,p,site,side) {
  const [pin,cup]=site.bores,axis=pin.axis[0]?0:2;
  const edge=pin.axis[axis]<0?p.worldMinMm[axis]:p.worldMaxMm[axis];
  const gap=round3(Math.abs(pin.at[axis]-edge));
  const carrier=round3(Math.abs(cup.at[axis]-pin.at[axis]));
  const fromEdge=round3(Math.abs(cup.at[axis]-edge));
  const wall=side.worldMaxMm[axis]-side.worldMinMm[axis];
  const k=2.5, base=92,inner=78,start=inner+k*gap,centre=inner+k*carrier;
  const left=inner-wall*k,top=base-p.finishedThicknessMm*k,far=centre+cup.d*k/2;
  const floor=base-cup.t*k,mid=base-(pin.at[1]-cup.at[1])*k;
  const shoulder=inner-pin.t*k,a=mid-pin.d*k/2,b=mid+pin.d*k/2;
  const view='flipper-section';
  const line=(x1,y1,x2,y2,layer='CUT_PART',style='thin')=>s.primitives.lines.push({
    x1:round3(x1),y1:round3(y1),x2:round3(x2),y2:round3(y2),view,layer,style});
  // Opposing 45-degree fields. Pair intersections in scan order so that
  // neither the pin bore nor the open cavity receives any hatching.
  function polygon(points,fill,lean) {
    s.primitives.polygons.push({points:points.map(pt=>pt.map(round3)),layer:'CUT_PART',fill,view});
    const intercept=points.map(([x,y])=>x+lean*y);
    const lo=Math.min(...intercept),range=Math.max(...intercept)-lo,n=Math.ceil(range/3.2);
    for(let i=0;i<n;i++) {
      const c=lo+(i+.5)*range/n,ends=[];
      for(const [j,[x]] of points.entries()) {
        const next=(j+1)%points.length,u=intercept[j],v=intercept[next];
        if((u<c)!==(v<c)) ends.push(x+(points[next][0]-x)*(c-u)/(v-u));
      }
      ends.sort((a,b)=>a-b);
      for(let j=0;j<ends.length;j+=2) {
        const a=ends[j],b=ends[j+1];
        if(b-a>.001) line(a,lean*(c-a),b,lean*(c-b),'HATCH');
      }
    }
  }
  const label=(text,x,y,layer='TEXT',size=3.15)=>s.addLabel(text,x,y,size,{kind:view,layer});
  polygon([[left,top-3],[inner,top-3],[inner,a],[shoulder,a],[shoulder,b],
    [inner,b],[inner,base+6],[left,base+6]],'section',1);
  polygon([[start,top],[130,top],[130,base],[far,base],[far,floor],[start,floor]],'facade',-1);
  line(centre,31,centre,base+3,'CUT_PART','dashed');
  line(left-2,mid,far+4,mid,'CUT_PART','dashed');
  for(const [x,y,long] of [[inner,33,carrier],[start,41,fromEdge]]) {
    line(x,y,x,top-1);
    line(x,y,centre,y);
    for(const u of [x,centre]) line(u-1,y+1,u+1,y-1);
    label(fmtMm(long),x+2,y-5,'CUT_PART',3);
  }
  line(inner,base-2,inner,100);
  line(start,base+1,start,100);
  line(inner,97,start,97,'MACHINING');
  line(start,97,108,97,'MACHINING');
  label('Зазор '+fmtMm(gap),110,94.7,'MACHINING');
  label('FLIPPER   /   разрез по оси',140,30,'CUT_PART',3.65);
  label('М 2,5:1   ·   присадка, мм',140,37);
  label('Стойка   Ø'+fmtMm(pin.d)+' × '+fmtMm(pin.t),140,49);
  label('Полка   Ø'+fmtMm(cup.d)+' × '+fmtMm(cup.t)+' снизу',140,56);
  label('Остаток '+fmtMm(p.finishedThicknessMm-cup.t)+' мм',140,63,'CUT_PART');
  label('От стойки   '+fmtMm(carrier),140,74);
  label('От торца полки   '+fmtMm(fromEdge),140,81);
  label('Посадку проверить на образце',140,91,'MACHINING');
}

function buildPanelDrillingSheet(profile, paper, titleBlockCfg, shop, uses, recipe) {
  const raw = profile.representative;
  const p = orientPanel(raw);
  const shared=uses.length>1;
  const names=[...new Set(uses.map(row=>row[2]))];
  const caption=names.length<=2?names.join(' / '):'Общая карта обработки';
  const s = createSheetBuilder({
    kind: 'panel',
    title: `Деталировка: Поз. ${profile.positions.join(',')} — ${caption}`,
    subtitle: (raw===p?'':'Поворот 90° по часовой · ') + `Кол-во: ${profile.qty} шт. · ${fmtMm(p.finishedLengthMm)}×${fmtMm(p.finishedWidthMm)}×${fmtMm(p.finishedThicknessMm)} мм`,
    paper,
    titleBlockCfg
  });

  const L = p.finishedLengthMm;
  const W = p.finishedWidthMm;

  // Reserve the bottom strip for datum and machining notes beside the stamp.
  // Spend spare width on the projection only when it buys a larger real scale.
  const compact = paper.name === 'A4';
  const viewH = s.tb.y - s.body.y - 50;
  const scaleObj = pickStandardScale(L,W,s.body.w-(compact?149:177),viewH);
  const sc = scaleObj.ratio;
  const drawW = round2(L * sc), drawH = round2(W * sc);
  const leftAreaW = round2(Math.max(s.body.w*0.555,drawW+40));
  const plain=!compact && !p.curve && !p.grooves.length && !p.mitreCuts.length &&
    p.bores.length>0 && p.bores.every(b=>b.isFace);
  const through=p.bores.filter(b=>b.isThrough),blind=p.bores.filter(b=>!b.isThrough);
  const sideView=plain && p.role==='side' && drawH<=32 && through.length && blind.length &&
    through.every(b=>b.d===8 && b.dz===through[0].dz && b.fittingKind==='connector') &&
    blind.every(b=>b.dz===-through[0].dz);
  const rearView=plain && p.role==='door' && drawW<=70 && drawH<=145 &&
    p.bores.every(b=>b.dz===1 && b.fittingKind==='hinge');
  const clip=plain && raw===p && p.role==='shelf' && drawH<=32 && p.finishedThicknessMm<=18 &&
    p.bores.every(b=>b.dz===1 && b.fittingKind==='shelfSupport') &&
    recipe.fittings.find(f=>f.diagnosticStud==='2574 50' && f.panelIds[1]===p.identity);
  const mode=sideView?'side':rearView?'door':clip?'shelf':null;
  const originX = round2(s.body.x + 16 + (leftAreaW - 40 - drawW) / 2 - (rearView?(drawW+44)/2:0));
  const topY = round2(s.body.y + 29 + (viewH - drawH) / 2);
  const botY = round2(topY + drawH), right = round2(originX+drawW);
  const panelBox = { x: originX, y: topY, w: drawW, h: drawH };
  const stroke = (x1,y1,x2,y2,layer,opts={}) => s.primitives.lines.push({
    x1:round2(x1),y1:round2(y1),x2:round2(x2),y2:round2(y2),layer,...opts
  });
  const stockGrain=shop?.grainByMaterial?.[p.material] ?? shop?.grain ?? ['y','x','none'][p.textureOrientation];
  const grain=raw!==p && ['x','y'].includes(stockGrain) ? (stockGrain==='x'?'y':'x') : stockGrain;
  const face='Вид со стороны Z+   /   '+(raw===p?'оси детали':'поворот 90° по часовой')+'   /   М '+scaleObj.label;
  s.addLabel(face,s.body.x+2,s.body.y+2,compact?3:3.6,{kind:'view-title'});
  const datumY=s.tb.y+2;
  stroke(s.frame.x,s.tb.y,s.tb.x,s.tb.y,'TITLEBLOCK');
  const grainText=grain==='none'?'без направления':grain?grain.toUpperCase():'не задана';
  s.addLabel('БАЗА   /   0,0    ·    X вправо, Y вверх    ·    Текстура основы   '+grainText,
    s.body.x+1,datumY,compact?2.55:3.2,{kind:'card-datum',layer:'GRAIN'});
  s.addLabel('От габарита готовой детали. Z+ видимая пласть, Z− обратная (Z = 0).',
    s.body.x+1,datumY+(compact?5:7),compact?2.5:2.85,{kind:'card-reference'});
  s.forbidden.push({x:s.frame.x,y:s.tb.y-1,w:s.tb.x-s.frame.x,h:s.tb.h+1});
  const indicators=[];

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
    s.primitives.rects.push({ x: originX, y: topY, w: drawW, h: drawH, layer: 'CONTOUR', fill:'facade' });
  }

  // Map codes to the actual paper edge, also on a clockwise card.
  const edgeLine=(axis,max,d)=>axis===0 ?
    [max?right-d:originX+d,topY,max?right-d:originX+d,botY] :
    [originX,max?topY+d:botY-d,right,max?topY+d:botY-d];
  const edgeCode=(axis,max)=>(axis===0?'W':'L')+(max?'2':'1');
  const bandRows=[];
  for (const [axis,max,side] of [[1,false,'bottom'],[1,true,'top'],[0,false,'left'],[0,true,'right']]) {
    const band=p.bandSides[side];
    if (!band) continue;
    const code=edgeCode(axis,max);
    const line=edgeLine(axis,max,1.4);
    stroke(...line,'GROOVE',{style:'dashed'});
    indicators.push({code,text:code+' · '+fmtMm(band.thicknessMm),line,layer:'BAND'});
    bandRows.push([code,catalogLabel(band.material),fmtMm(band.thicknessMm)+' × '+fmtMm(band.widthMm),
      band.clipPanel?'да':'нет']);
  }
  const machining=[];
  const obstacles=[];

  // Grooves (AddCut rectangular slots).
  let blindCount=0;
  const dense=p.grooves.filter(g=>!g.through).length>5;
  for (const g of p.grooves) {
    let gx1, gy1, gx2, gy2;
    if (g.axis === 0) {
      // Runs along local X, width across local Y centered at centerMm.
      gx1 = round2(originX + g.startMm * sc);
      gx2 = round2(originX + g.endMm * sc);
      gy1 = round2(botY - (g.centerMm + g.widthMm / 2) * sc);
      gy2 = round2(botY - (g.centerMm - g.widthMm / 2) * sc);
    } else {
      // Runs along local Y, width across local X centered at centerMm.
      gx1 = round2(originX + (g.centerMm - g.widthMm / 2) * sc);
      gx2 = round2(originX + (g.centerMm + g.widthMm / 2) * sc);
      gy1 = round2(botY - g.endMm * sc);
      gy2 = round2(botY - g.startMm * sc);
    }
    const box={x:gx1,y:gy1,w:round2(gx2-gx1),h:round2(gy2-gy1)};
    const code=g.through?'В'+(machining.length+1):'П'+(++blindCount);
    s.primitives.rects.push({...box,...(g.through?{cutoutSign:g.sign}:{detail:code,style:g.highFace?'solid':'dashed'}),
      layer:g.through?'CONTOUR':'GROOVE',fill:g.through?'panel':'groove'});
    obstacles.push(box);
    if (g.through) {
      // Break diagonal void marks in the middle for the opening label.
      const text=code+'  СКВ.';
      const r=Math.min(0.38,Math.max(0.12,0.49-0.6*estimateTextWidthMm(text,2.6)/box.w));
      for (const [a,b] of [[gx1,gy1],[gx1,gy2],[gx2,gy1],[gx2,gy2]]) {
        if (r>0) stroke(a,b,a+(a===gx1?1:-1)*r*box.w,b+(b===gy1?1:-1)*r*box.h,
          'MACHINING',{window:code,style:'thin'});
      }
      indicators.push({code,text,line:[gx1,gy1,gx2,gy2],layer:'MACHINING',window:box});
    } else indicators.push({code,high:g.highFace,text:dense?code:code+' · '+(g.axis?'X ':'Y ')+fmtMm(g.centerMm),line:g.axis ?
        [(gx1+gx2)/2,gy1,(gx1+gx2)/2,gy2] : [gx1,(gy1+gy2)/2,gx2,(gy1+gy2)/2],
        layer:'MACHINING'});
    const cut=g.role==='cable-entry'?'Ввод скв.':g.sign?.startsWith('GOLA-')?'Gola '+g.sign[5]:
      g.sign?.startsWith('DW-')?'Цоколь ПММ':'Вырез скв.';
    machining.push([code,g.through?cut:((g.role==='led'?'LED Z':'Паз Z')+(g.highFace?'+':'−')),
      (g.axis?'Y':'X')+'   '+fmtMm(g.startMm)+' … '+fmtMm(g.endMm),
      (g.axis?'X':'Y')+'   '+fmtMm(g.centerMm),fmtMm(g.widthMm),
      g.through?'скв.':fmtMm(g.depthMm)]);
  }

  const notches=s.primitives.rects.filter(r=>/^(GOLA-|DW-)/.test(r.cutoutSign));
  if(notches.length) interruptPerimeter(s.primitives.rects.find(r=>r.layer==='CONTOUR'),notches);

  // In plan a 45° cut runs in by exactly one finished thickness.
  for (const mc of p.mitreCuts) {
    const line=edgeLine(mc.axis,mc.max,p.finishedThicknessMm*sc);
    const code='З'+(machining.length+1);
    stroke(...line,'MACHINING',{bevel:code,style:mc.high?'solid':'dashed'});
    indicators.push({code,text:code+' · 45°',line,layer:'MACHINING'});
    machining.push([code,'Запил 45°',edgeCode(mc.axis,mc.max)+'    Z'+(mc.high?'+':'−'),
      '—',fmtMm(p.finishedThicknessMm),'—']);
  }

  // Draw all bores (face, through, edge) with non-overlapping index numbers.
  const boreMarkers = [];
  for (const b of p.bores) {
    const bx = round2(originX + b.x * sc);
    const by = round2(botY - b.y * sc);
    const r = round3(b.d * sc / 2);

    if (b.isFace || b.isThrough) {
      const layer = b.isThrough ? 'BORE_THROUGH' : 'BORE_FACE';
      s.primitives.circles.push({ cx: bx, cy: by, r, layer });
      if (b.isThrough) {
        // The witness ring is a symbol on the annotation layer, never a second bore.
        s.primitives.circles.push({ cx: bx, cy: by, r: round3(r+0.75), layer:'MACHINING', through:b.index });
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
    const margin=b.isThrough?r+.75:b.isFace?r:.7;
    boreMarkers.push({ x: bx-margin, y: by-margin, w: margin*2, h: margin*2 });
  }

  const rightX = s.body.x + leftAreaW + 2;
  const rightW = round2(s.body.x + s.body.w - rightX - 2);
  let rightY = s.body.y + 2;
  const id = 'panel-'+profile.profileIndex+'-';
  const fit = (compact?4.6:6.6);
  const overflow=[];
  const schedule = (suffix,title,headers,rows,widths) => {
    // Keep room for drilling even when a side has many independent channels.
    // A continuation preserves the rotated card axes and every operation.
    if(['machining','webs'].includes(suffix) &&
        rightY+4.6+fit*(rows.length+1)+.6+(compact?3:5)+14+2*fit>=s.tb.y) {
      const count=compact?20:25;
      for(let i=0;i<rows.length;i+=count) {
        const part=overflow.length+1;
        const builder=createSheetBuilder({kind:'machining',paper,titleBlockCfg,
          title:'Обработка   /   Поз. '+profile.positions.join(', ')+'   ·   '+part,subtitle:'Оси карты детали, мм'});
        builder.addTable({id:id+suffix,title,headers,rows:rows.slice(i,i+count),
          x:s.body.x+1,y:s.body.y+3,colWidths:widths.map(f=>round2(f*(s.body.w-2))),
          rowH:compact?6:8,headerH:compact?6:8,fontMm:compact?2.9:3.5});
        overflow.push({builder,meta:{sourceCoverage:{kind:'machining',profileIndex:profile.profileIndex,part}}});
      }
      return;
    }
    const box=s.addTable({id:id+suffix,title,headers,rows,x:rightX,y:rightY,
      colWidths:widths.map(v=>round2(v*rightW)),rowH:fit,headerH:fit+0.6,fontMm:compact?2.35:2.85});
    rightY=round2(box.y+box.h+(compact?3:5));
  };
  schedule('info','Деталь   /   '+profile.qty+' шт.',['Параметр','Значение'],[
    ['Поз. / обозначение',profile.positions.join(', ')+'  ('+(shared?'см. спецификацию':p.mark)+')'],
    ['Основа',boardCaption(p.material)+' ('+fmtMm(p.coreThicknessMm)+' мм)'],
    ['Габарит / основа',[L,W,p.finishedThicknessMm].map(fmtMm).join('×')+' / '+
      [p.cutLengthMm,p.cutWidthMm].map(fmtMm).join('×')+' мм'],
    ['Торцы',p.bandSummary],
    ['Обработка',p.machiningNote]
  ],[.30,.70]);
  if (p.plastics.length) {
    const layers=side=>p.plastics.filter(pl=>pl.side===side).map((pl,i)=>
      [(side?'Z−':'Z+')+' · '+(i+1)+' · '+(raw===p?['Y','X','—']:['X','Y','—'])[pl.textureOrientation],
        catalogLabel(pl.material),fmtMm(pl.thicknessMm)]);
    schedule('layers','От основы   /   пласть · слой · текстура на виде',['Пласть · № · ось','Материал','Толщ., мм'],[
      ...layers(0),['Основа',boardCaption(p.material),fmtMm(p.coreThicknessMm)],...layers(1)
    ],[.23,.58,.19]);
  }
  if (bandRows.length) schedule('bands',notches.length?'Кромка до выборок   /   защиту срезов уточнить':'Облицовка торцов',['Торец','Материал','Толщ. × шир.','Вычет'],
    bandRows,[.12,.50,.23,.15]);

  if (machining.length) {
    const widths=[.08,.18,.26,.18,.14,.16], headers=['№','Операция','Ход по оси','Центр','Шир.','Глуб.'];
    if (machining.length<=(compact?2:3)) {
      s.addTable({id:id+'machining',x:s.body.x+1,y:datumY+(compact?10:14),rows:machining,headers,
        colWidths:widths.map(v=>round2(v*(s.tb.x-s.body.x-4))),
        rowH:compact?5.5:5.9, headerH:compact?5.5:6.2,fontMm:compact?2.4:2.75});
    } else schedule('machining','Фрезерование   /   мм',headers,machining,widths);
  } else {
    s.addLabel('L1   нижний торец       L2   верхний       W1   левый       W2   правый',
      s.body.x+1,datumY+(compact?11:16),compact?2.6:3.1,{kind:'card-key',layer:'BAND'});
    s.addLabel('Заготовка расчётная. До раскроя проверить припуски и кромление.',
      s.body.x+1,datumY+(compact?19:25),compact?2.4:2.85,{kind:'card-key'});
  }
  const windows=p.grooves.filter(g=>g.through);
  if (windows.length) {
    const margins=windows.map(g=>{
      const from=g.centerMm-g.widthMm/2,to=g.centerMm+g.widthMm/2;
      const [x1,x2,y1,y2]=g.axis===0?[g.startMm,g.endMm,from,to]:[from,to,g.startMm,g.endMm];
      return ['В'+(p.grooves.indexOf(g)+1),...[x1,L-x2,y1,W-y2].map(fmtMm)];
    });
    schedule('webs',notches.length?'Выборки от 0,0   /   X = до W1, Y = до L1, мм':'Перемычки от выреза до торцов, мм',['№','До W1','До W2','До L1','До L2'],
      margins,[.12,.22,.22,.22,.22]);
  }
  // Never steal the last two drilling rows, or print a partial cross-reference.
  if(shared && rightY+4.6+fit*(uses.length+1)+0.6+(compact?3:5)+14+2*fit<s.tb.y)
    schedule('uses','Применяемость',['Поз.','Обозначение','Деталь','Шт.'],uses,[.12,.38,.4,.10]);
  const continuations=drillSchedule(s,profile,p,rightX,rightY,rightW,paper,titleBlockCfg,caption);
  continuations.push(...overflow);
  if(!clip) addMachiningSection(s,p,s.tables.at(-1));
  // Two external sizes, one common origin. Repeating intermediate dimensions
  // as centre-to-centre chains would close the chain and merge ticks at 1:10.
  // The numbered schedule is the coordinate dimensioning (GOST 2.307 §5.52).
  s.addHorizontalChain({coordsMm:[0,L],scaleRatio:sc,originX,refY:topY,side:'top',
    explicitLineY:topY-10,chainId:'p-'+profile.profileIndex+'-L',avoidBoxes:[panelBox]});
  s.addVerticalChain({coordsMm:[0,W],scaleRatio:sc,originYBottom:botY,refX:right,side:'right',
    explicitLineX:right+10,chainId:'p-'+profile.profileIndex+'-W',avoidBoxes:[panelBox]});
  s.primitives.circles.push({cx:originX,cy:botY,r:1,layer:'DIMENSION'});
  const dx=originX-8,dy=botY+8;
  s.addLabel('0,0',dx,dy-1.9,2.8,{kind:'origin',layer:'ACCENT',align:'center'});
  for (const axis of ['X','Y']) {
    const arrow=(a,b,c,d)=>stroke(...(axis==='X'?[dx+a,dy+b,dx+c,dy+d]:[dx+b,dy-a,dx+d,dy-c]),
      'ACCENT',{axis});
    arrow(4,0,19,0);
    for (const side of [-1,1]) arrow(19,0,16,side*1.1);
    s.addLabel(axis,dx+(axis==='X'?22:0),dy-(axis==='Y'?22:0)-1.9,2.8,
      {kind:'datum-axis',layer:'ACCENT',align:'center'});
  }
  const borders=[
    {x:originX-.8,y:topY,w:1.6,h:drawH},{x:right-.8,y:topY,w:1.6,h:drawH},
    {x:originX,y:topY-.8,w:drawW,h:1.6},{x:originX,y:botY-.8,w:drawW,h:1.6}
  ];
  const zones=[...obstacles,...boreMarkers,...borders];
  const bounds={x:s.body.x,y:s.body.y+9,w:leftAreaW,h:s.tb.y-s.body.y-10};
  const link=(label,ax,ay)=>{
    // Terminate on the nearest point of the label box. Do not overprint its glyphs.
    const bx=Math.max(label.x,Math.min(label.x+label.w,ax));
    const by=Math.max(label.y,Math.min(label.y+label.h,ay));
    if (Math.hypot(ax-bx,ay-by)>.05) return {x1:ax,y1:ay,x2:round2(bx),y2:round2(by)};
  };
  const place=(text,ax,ay,cx,cy,font,layer,ref,window)=>{
    const lines=s.primitives.lines;
    const paths=lines.filter(l=>l.ref!==undefined || l.axis || l.grain || l.layer==='DIMENSION');
    const label=s.addFreeLabel(text,cx,cy,font,{
      kind:layer==='CALLOUT'?'bore-index':'machining-tag',layer,bounds,
      avoidBoxes:zones.filter(b=>b!==window),maxSteps:0,leaderFrom:[ax,ay],
      acceptBox:box=>{
        if(window && boxesOverlap(box,window,.3) && !boxInside(box,window,-.3)) return false;
        if (lines.some(l=>hitsBox(l,box))) return false;
        const ray=link(box,ax,ay);
        if (!ray) return !!window;
        if (s.labels.some(l=>hitsBox(ray,l)) || paths.some(l=>blockedLeader(ray,l))) return false;
        return !s.primitives.circles.some(c=>{
          const r=c.r+.1;
          return Math.hypot(c.cx-ax,c.cy-ay)>r &&
            hitsBox(ray,{x:c.cx-r,y:c.cy-r,w:r*2,h:r*2},0);
        });
      }
    });
    if(!label) return false;
    label.ref=ref;
    const ray=link(label,ax,ay);
    if (ray) lines.push({...ray,layer,ref,style:'thin'});
    return true;
  };

  for (const {code,text,line:[x1,y1,x2,y2],layer,window,high} of indicators) {
    const station=window?.w ? .50 : dense&&code[0]==='П'&&y1===y2 ? .96875 :
      (code[0]==='З'||high) ? .625 : .375;
    const ax=round2(x1+(x2-x1)*station),ay=round2(y1+(y2-y1)*station);
    const dx=x1===x2?(ax>originX+drawW/2?-1:1):0;
    const dy=y1===y2?(ay>topY+drawH/2?-1:1):0;
    const font=compact?2.45:2.85;
    if(dense&&code[0]==='П'&&x1===x2)
      place(text,ax,ay,ax,Number(code.slice(1))%2?topY-4.5:botY+4.5,font,layer,code,window);
    else place(text,ax,ay,ax+dx*(estimateTextWidthMm(text,font)/2+3),ay+dy*5,font,layer,code,window);
  }
  // Put a bidirectional grain arrow in solid material. Small or deeply cut
  // pieces have a reserved fallback in the view heading, outside the profile.
  if (grain==='x'||grain==='y') {
    const dx=grain==='x'?1:0,dy=1-dx;
    let centre;
    for (const span of [14,9,5]) {
      for (const i of [5,3,7,2,8,1,9]) for (const j of [5,3,7,2,8,1,9]) {
        const cx=round2(originX+i*drawW/10),cy=round2(topY+j*drawH/10);
        const w=dx?span:2,h=dy?span:2;
        const box={x:cx-w,y:cy-h,w:2*w,h:2*h};
        if (!centre && boxInside(box,panelBox) &&
            ![...zones,...s.labels].some(b=>boxesOverlap(box,b,2))) centre={cx,cy,span,box};
      }
      if (centre) break;
    }
    const {cx,cy,span,box}=centre??{cx:rightX-12,cy:s.body.y+6,span:4};
    if (box) zones.push(box);
    stroke(cx-span*dx,cy-span*dy,cx+span*dx,cy+span*dy,'GRAIN',{grain:true});
    for (const end of [-1,1]) for (const wing of [-1,1])
      stroke(cx+span*dx*end,cy+span*dy*end,cx+(span-3)*dx*end+1.2*dy*wing,
        cy+(span-3)*dy*end+1.2*dx*wing,'GRAIN',{grain:true});
  }
  const placeBore=b=>{
    const bx=round2(originX+b.x*sc),by=round2(botY-b.y*sc);
    const dirX=b.x>L*.65?-1:1,dirY=b.y>W*.65?1:-1;
    const offset=Math.max(4,b.d*sc/2+2);
    return place(String(b.index),bx,by,bx+dirX*offset,by+dirY*offset,compact?2.65:2.9,'CALLOUT',b.index);
  };
  // Later bores in a tight row can be fenced in by two earlier leaders.
  // Retry only the numbering layer with the trapped bore first. Keep
  // every obstruction, the schedule order and the physical centres fixed.
  const order=p.bores.slice(), labelStart=s.labels.length, lineStart=s.primitives.lines.length;
  for(let attempt=0;;attempt++) {
    const stuck=order.findIndex(b=>!placeBore(b));
    if(stuck===-1) break;
    if(stuck===0 || attempt>=Math.min(16,order.length))
      throw Error('No clear leader on card '+profile.profileIndex+' for bore '+order[stuck].index);
    s.labels.length=labelStart;
    s.primitives.lines.length=lineStart;
    order.unshift(...order.splice(stuck,1));
  }
  if(mode) drillingViews(s,p,mode,panelBox,sc,scaleObj.label);
  if(clip) flipperSection(s,p,clip,recipe.assemblies.flatMap(a=>a.panels).find(a=>a.identity===clip.panelIds[0]));

  return {
    continuations,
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
        grooves: raw.grooves.map(g => ({ role:g.role,opId:g.opId,sign: g.sign || g.name, highFace:g.highFace, stopped:g.stopped,
          through:g.through,startMm:g.startMm,endMm:g.endMm, axis: g.axis, centerMm: g.centerMm, widthMm: g.widthMm, depthMm: g.depthMm })),
        mitreCutCount: p.mitreCuts.length,
        bandSummary: p.bandSummary
      }
    }
  };
}

// A3 summaries share the same inventory and scale engine as detailed cards.
// Split oversized cells into physical rows. The blank first column continues
// the previous record, even when it falls on the next sheet.
function compactTables(first,continuation,items,x) {
  const pages=[first],rowH=7,headerH=8,fontMm=3.1;
  let y=22;
  for(const [key,title,headers,colWidths,records] of items) {
    const rows=[];
    for(const values of records) {
      const wrapped=values.map((text,j)=>{
        const lines=[''];
        for(const c of String(text)) {
          if(textWidthMm(lines.at(-1)+c,fontMm,j===0)>colWidths[j]-3.2) lines.push('');
          lines[lines.length-1]+=c;
        }
        return lines;
      });
      if(wrapped[0].length>1) throw Error('Oversize position number');
      for(let i=0;i<Math.max(...wrapped.map(c=>c.length));i++) rows.push(wrapped.map(c=>c[i]??''));
    }
    for(let i=0,part=1;i<rows.length;part++) {
      const space=()=>Math.floor((246-y-4.6-headerH)/rowH);
      if(space()<Math.min(3,rows.length-i)) {
        pages.push(continuation(pages.length+1));
        y=22;
      }
      const chunk=rows.slice(i,i+space());
      const box=pages.at(-1).builder.addTable({id:'rd-'+key+'-'+part,x,y,title,
        headers,colWidths,rows:chunk,rowH,headerH,fontMm});
      i+=chunk.length;
      y=round2(y+box.h+6);
    }
  }
  return pages;
}

function compactStock(bom,workshop,paper,titleBlockCfg,recipe) {
  function page(part) {
    const title='Панели и покупные изделия'+(part>1?'   /   продолжение '+part:'');
    const builder=createSheetBuilder({kind:'spec',title,subtitle:'Комплектация',paper,titleBlockCfg});
    builder.addLabel('Расчётные позиции   /   проверить артикул и состав до закупки',25,255,3.8,{kind:'view-title',layer:'ACCENT'});
    builder.addLabel('Комплекты не дублировать. Сверить саморезы, крепление спинки, навеску, клей и покрытие.',25,266,3.2);
    builder.addLabel('Размеры в мм по осям детали X × Y × толщина. Номинал основы без припуска. Раскрой не утверждён.',
      25,276,3.2,{kind:'stock-note'});
    return {builder,meta:{sourceCoverage:{kind:'spec',part}}};
  }
  const panels=bom.materials.flatMap(m=>m.panels.map(p=>{
    const edges=workshop.paintedEdges?.filter(r=>r.identity===p.identity)??[];
    const coat=edges.length?(edges.length===4?'Все 4 торца, эмаль в цвет':'Эмаль · '+edges.map(e=>e.edge).join(''))+' · '+
      fmtMm(edges.reduce((s,e)=>s+e.lengthMm,0))+' мм':'';
    return [p.articlePosition,p.name,boardCaption(p.material),fmtMm(p.coreThicknessMm),
      [p.finishedLengthMm,p.finishedWidthMm,p.finishedThicknessMm].map(fmtMm).join('×'),
      [p.cutLengthMm,p.cutWidthMm].map(fmtMm).join('×'),['Y','X','—'][p.textureOrientation]??'?',
      [coat,p.bands.length?p.enamel?formatBandSummary(p.bandSides):p.bandSummary:''].filter(Boolean).join(' / ')||'—'];
  }));
  const edges=bom.edgeBands.map((b,i)=>[String(i+1),catalogLabel(b.material,b.code),
    fmtMm(b.thicknessMm)+'×'+fmtMm(b.widthMm),String(b.count),fmtMm(b.lengthMm)]);
  const stock=bom.hardware.map((h,i)=>{
    const kit=recipe.fittings?.some(f=>h.fittingIds.includes(f.fittingId||f.id) && f.requiredMemberPatterns?.length>1);
    return ['Ф'+(i+1),h.name,h.article,String(h.qty),
      h.scope?(h.kind==='accessory'?'Сопутствующие':'Расчёт'):'По привязке',kit?'компл.':'шт.'];
  });
  return compactTables(page(1),page,[
    ['panels','01    Панели по материалам   /   одна строка на деталь',
      ['Поз.','Деталь','Материал','Основа','Готовая деталь','Номинал основы','Ось','Торцы и отделка'],
      [18,60,74,24,54,44,15,96],panels],
    ['bands','02    Кромочная лента   /   без окрашиваемых торцов',
      ['№','Материал','Толщина × ширина','Отрезков','Длина, мм'],[18,190,75,44,58],edges],
    ['hardware','Покупные изделия   /   сверление в закупку не входит',
      ['Поз.','Наименование','Артикул или состав комплекта','Кол-во','Основание','Ед.'],[18,97,151,30,65,24],
      stock.length?stock:[['—','Не заданы','—','0','—','—']]]
  ],25);
}

// The four depths have independent endpoints. Compare them on one Z ruler
// with the project depth, without extending the plan through its dimensions.
function compactReveals(s,depths,depth) {
  const sides=['left','right','top','bottom'];
  const lengths=sides.map(side=>depths[side]);
  const longest=Math.max(depth,...lengths.filter(Number.isFinite));
  const {label,ratio}=pickStandardScale(1,longest,1,48);
  if(longest*ratio<=48) {
    const tag={kind:'reveal',align:'center',layer:'ACCENT'};
    s.addLabel('Z    М '+label,169,178,3,tag);
    for(const [i,length] of lengths.entries()) {
      if(length===undefined) continue;
      const axis=160+i*6;
      s.addLabel('ЛПВН'[i],axis,185,3,tag);
      s.primitives.rects.push({view:'reveal',side:sides[i],x:axis-1.6,y:192,w:3.2,
        h:length*ratio,layer:'BORE_FACE',fill:'facade'});
    }
    for(const d of [0,depth]) s.primitives.lines.push({view:'reveal',layer:'HIDDEN',
      x1:156,x2:182,y1:192+d*ratio,y2:192+d*ratio});
  }
  return ['Откосы от тыла    Л / П / В / Н    ·    мм',
    lengths.map(v=>v===undefined?'—':fmtMm(v)).join(' / ')];
}

function conflictMark(sheet,identity,cx,cy) {
  for(const sign of [-1,1]) sheet.primitives.lines.push({view:'conflict',identity,layer:'CALLOUT',
    style:'tick',x1:cx-2,x2:cx+2,y1:cy-sign*2,y2:cy+sign*2});
}

// Cells partition the hatch, not the board. On the X boundaries keep
// only actual end faces and the sides of an opening that meet this strip.
function horizontalOutline(p,Y,D,plus,left,right,lo,hi,x,y,sc) {
  const holes=p.grooves.filter(g=>g.through && g.worldMinMm[1]<Y && Y<g.worldMaxMm[1]);
  if(!holes.length) return;
  const u=t=>round3(x+sc*t),v=t=>round3(y+sc*t);
  const edges=[lo,hi].map(t=>[u(left),v(t),u(right),v(t)]);
  for(const end of [left,right]) {
    const side=(a,b)=>edges.push([u(end),v(a),u(end),v(b)]);
    if(end===p.worldMinMm[0] || end===p.worldMaxMm[0]) side(lo,hi);
    else for(const g of holes) {
      if(end!==(end===left?g.worldMaxMm:g.worldMinMm)[0]) continue;
      const [a,b]=panelDepthInterval(g,D,plus);
      if(a<hi && b>lo) side(Math.max(a,lo),Math.min(b,hi));
    }
  }
  return edges;
}

function compactAssembly(recipe,bom,paper,titleBlockCfg,sectionCuts,siteFit) {
  const kind='rd-assembly';
  const s=createSheetBuilder({kind,title:'Сборка и ниша',subtitle:'Размеры в мм',paper,titleBlockCfg});
  const plus=recipe.frontFacing==='+Z', {width:W,height:H,depth:D}=recipe.projectBoundsMm;
  const {label:scale,ratio:sc}=pickStandardScale(Math.max(W,2.2*D),H,110,132);
  const x=99-W*sc/2, bottom=105+H*sc/2, top=bottom-H*sc, plan=214-D*sc/2;
  const side=190-D*sc/2, cut=256-D*sc/2, horizontal=240-W*sc/2;
  // Detailed section cuts collapse identical stacks. Preserve a real
  // actuator station even if another tier was kept for the same stack.
  const target=ejectorAxes(recipe).find(a=>bom.panels.some(p=>p.identity===a.identity &&
    p.role==='door' && p.worldMinMm[0]<a.point[0] && a.point[0]<p.worldMaxMm[0]));
  const X=target?.point[0]??sectionCuts[0].cutXMm;
  const Y=round3(H*0.45);
  const n=recipe.assemblies[0].spec.niche;
  if(n) s.primitives.rects.push({view:'niche',layer:'HIDDEN',x,y:top,w:W*sc,h:H*sc,style:'dashed'});
  const title=(text,cx,y)=>s.addLabel(text,cx,y,3.6,{align:'center',kind:'view-title',layer:'ACCENT'});
  title('01    Фасад',99,21);
  title('02    Слева    /    лицо справа',190,21);
  title('А–А    X = '+fmtMm(X),256,21);
  title('03    План',99,178);
  title('Б–Б    Y = '+fmtMm(Y),240,178);
  const iso=drawingIso(s,bom.panels,{x:292,y:33,w:116,h:138},recipe.projectBoundsMm,plus,'front');
  title('04    Изометрия    /    М '+iso.scale,350,21);
  const rect=(view,p,l,t,w,h,section=false)=>{
    const r={view,identity:p.identity,x:round3(l),y:round3(t),w:round3(w),h:round3(h),
      layer:'CONTOUR',style:'thin',fill:section?'section':isFacade(p)?'facade':'panel'};
    s.primitives.rects.push(r);
    if(section && (p.role==='back'||isFacade(p))) hatchSection(s,r,true);
    else {
      if(section) hatchSection(s,r,false);
    }
    return r;
  };
  for(const p of elevationOrder(bom.panels)) {
    const [a,b]=p.worldMinMm,[A,B]=p.worldMaxMm;
    const [z,Z]=panelDepthInterval(p,D,plus);
    rect('front',p,x+a*sc,bottom-B*sc,(A-a)*sc,(B-b)*sc);
    if(p.role==='door') {
      const left=p.hingeSide==='left';
      if(p.hingeSide==='top') drawLiftSymbol(s,p,x+a*sc,x+A*sc,bottom-B*sc,bottom-b*sc);
      else for(const y of [b,B]) s.primitives.lines.push({doorId:p.identity,layer:'KINEMATICS',style:'dashed',
        x1:x+(left?A:a)*sc,y1:bottom-y*sc,x2:x+(left?a:A)*sc,y2:bottom-(b+B)*sc/2});
    }
    const lateral=rect('side',p,side+z*sc,bottom-B*sc,(Z-z)*sc,(B-b)*sc);
    if(p.role==='shelf' && bom.panels.some(q=>q.role==='side' && q.worldMaxMm[0]<=a &&
      q.worldMinMm[1]<=b && q.worldMaxMm[1]>=B && q.worldMinMm[2]<=p.worldMinMm[2] &&
      q.worldMaxMm[2]>=p.worldMaxMm[2])) {
      Object.assign(lateral,{layer:'HIDDEN',style:'dashed',fill:'none'});
    }
    rect('plan',p,x+a*sc,plan+z*sc,(A-a)*sc,(Z-z)*sc);
    if(a<X && X<A) for(const [lo,hi,low,high] of sectionRuns(p,X,D,plus))
      rect('vertical',p,cut+lo*sc,bottom-high*sc,(hi-lo)*sc,(high-low)*sc,true);
    if(b<Y && Y<B) for(const [lo,hi,left,right] of sectionRuns(p,Y,D,plus,1)) {
      const cell=rect('horizontal',p,horizontal+left*sc,plan+lo*sc,(right-left)*sc,(hi-lo)*sc,true);
      const edges=horizontalOutline(p,Y,D,plus,left,right,lo,hi,horizontal,plan,sc);
      if(edges) cell.segments=edges;
    }
  }
  for(const q of recipe.verdict?.issues??[]) {
    if(q.atMm && bom.panels.some(p=>p.identity===q.id && isFacade(p)))
      conflictMark(s,q.id,x+q.atMm[0]*sc,bottom-q.atMm[1]*sc);
  }
  const station=x+X*sc, level=bottom-Y*sc;
  // The view from the left looks towards +X, the plan downwards.
  // Keep only the short terminal strokes outside the closed elevation.
  const arrow=(cut,x,y,dx,dy)=>{
    const stroke=(u,v)=>s.primitives.lines.push({layer:'ACCENT',view:'cut-arrow',cut,
      x1:x,y1:y,x2:x-u*dx+v*dy,y2:y-u*dy-v*dx});
    stroke(7,0); stroke(2.4,1); stroke(2.4,-1);
  };
  for(const sign of [-1,1]) {
    const a=sign<0?top:bottom,b=sign<0?x:x+W*sc;
    s.primitives.lines.push({layer:'SECTION_LINE',cut:'А',x1:station,x2:station,y1:a+sign*1.5,y2:a+sign*6.5},
      {layer:'SECTION_LINE',cut:'Б',y1:level,y2:level,x1:b+sign*1.5,x2:b+sign*6.5});
    arrow('А',station,a+sign*4,1,0);
    arrow('Б',b+sign*4,level,0,1);
    s.addLabel('А',station+4,a+sign*4-2,3,{align:'center',kind:'section-tag'});
    s.addLabel('Б',b+sign*4,level+2,3,{align:'center',kind:'section-tag'});
  }
  s.addVerticalChain({coordsMm:[0,H],scaleRatio:sc,originYBottom:bottom,refX:x,explicitLineX:x-14,chainId:'rd-height'});
  s.addHorizontalChain({coordsMm:[0,W],scaleRatio:sc,originX:x,refY:plan+D*sc,side:'bottom',chainId:'rd-width'});
  s.addHorizontalChain({coordsMm:[0,D],scaleRatio:sc,originX:side,refY:bottom,side:'bottom',chainId:'rd-depth'});
  if(target) {
    const [,y,z]=target.point,cx=cut+(plus?z:D-z)*sc,cy=bottom-y*sc;
    s.primitives.circles.push({layer:'CALLOUT',view:'vertical',identity:target.identity,cx,cy,r:1.75});
    s.primitives.lines.push({layer:'CALLOUT',x1:cx-2,y1:cy,x2:cx+2,y2:cy});
    s.primitives.lines.push({layer:'CALLOUT',view:'ejector',x1:cx,y1:cy,x2:290,y2:176},
      {layer:'CALLOUT',view:'ejector',x1:290,y1:176,x2:338,y2:176});
    s.addLabel('Ось толкателя    Y = '+fmtMm(y),292,171.5,2.9,{kind:'ejector',layer:'CALLOUT'});
  }
  const dim=vals=>vals.map(v=>Number.isFinite(v)?fmtMm(v):'—');
  const lines=n?['Ниша    Ш × В × Г    '+dim([n.widthMm,n.heightMm,n.depthMm]).join(' × '),
    'Запас Л / П / В / Н    '+dim([n.leftGapMm,n.rightGapMm,n.topGapMm,n.bottomGapMm]).join(' / ')]:
    [siteFit?'Ниша    /    см. обмер в ведомости':'Ниша не задана'];
  // The cut traverses all tiers. The indicated actuator belongs to one
  // particular leaf, even when both tiers share the same X limits.
  const leaf=bom.panels.find(p=>p.role==='door' && p.worldMinMm[0]<X && X<p.worldMaxMm[0] &&
    (!target || p.identity===target.identity));
  const asm=recipe.assemblies.find(a=>a.id===leaf?.assemblyId)??recipe.assemblies[0];
  const doors=bom.panels.filter(p=>p.assemblyId===asm.id && p.role==='door').sort((a,b)=>a.worldMinMm[0]-b.worldMinMm[0]);
  if(doors.length===2 && asm.spec.doors?.mode==='overlay-double') {
    const [l,r]=doors,[ox,oy]=asm.blockOriginMm;
    const {widthMm:w,heightMm:h}=asm.spec;
    lines.push('Фасады слева / справа    поз. '+l.articlePosition+' / '+r.articlePosition,
      'Шов между створками    '+fmtMm(r.worldMinMm[0]-l.worldMaxMm[0]),
      'Створки Ш × В    '+dim([l.worldMaxMm[0]-l.worldMinMm[0],r.worldMaxMm[0]-r.worldMinMm[0]]).join(' / ')+
        ' × '+fmtMm(l.worldMaxMm[1]-l.worldMinMm[1]),
      'Отступ Л / П / В / Н    '+dim([l.worldMinMm[0]-ox,ox+w-r.worldMaxMm[0],oy+h-l.worldMaxMm[1],l.worldMinMm[1]-oy]).join(' / '));
  }
  if(leaf) {
    const base=asm.panels.find(p=>p.panelId==='bottom');
    const air=base && (plus?leaf.worldMinMm[2]-base.worldMaxMm[2]:base.worldMinMm[2]-leaf.worldMaxMm[2]);
    lines.push('А–А    Зазор за фасадом по Z    '+dim([air])[0]);
    if(base) {
      const [rear,face]=panelDepthInterval(base,D,plus);
      const [inner,outer]=panelDepthInterval(leaf,D,plus);
      const back=asm.panels.find(p=>p.role==='back' && panelDepthInterval(p,D,plus)[1]===rear);
      const begin=back?panelDepthInterval(back,D,plus)[0]:rear;
      const depth=[...(back?[rear-begin]:[]),face-rear,inner-face,outer-inner];
      lines.push('Глубина    '+dim(depth).join(' + ')+' = '+fmtMm(outer-begin));
    }
  }
  const stock=bom.panels.filter(p=>p.assemblyId===asm.id && ['bottom','shelf','top'].includes(p.role) &&
    p.worldMinMm[0]<X && X<p.worldMaxMm[0]).sort((a,b)=>a.worldMinMm[1]-b.worldMinMm[1]);
  const clear=stock.slice(1).map((p,i)=>[stock[i].worldMaxMm[1],p.worldMinMm[1]]);
  if(clear.length && clear.every(([lo,hi])=>hi>lo)) {
    const values=clear.map(([lo,hi])=>fmtMm(hi-lo));
    if(values.join(' / ').length<=31) lines.push('Просветы снизу    '+values.join(' / '));
    for(const [i,[lo,hi]] of clear.entries()) if((hi-lo)*sc>=9) {
      const start=bottom-lo*sc,end=bottom-hi*sc;
      const edge=cut+panelDepthInterval(stock[i],D,plus)[0]*sc;
      const cx=cut-6;
      const line=(x1,y1,x2,y2)=>s.primitives.lines.push({layer:'REGISTER',view:'clear-height',x1,y1,x2,y2});
      line(cx,start,cx,end);
      for(const [y,sign] of [[start,-1],[end,1]]) {
        line(edge-1,y,cx-1.5,y);
        for(const wing of [-1,1]) line(cx,y,cx+wing*.7,y+sign*2);
      }
      s.addLabel(values[i],cx-2,(start+end)/2-1.9,2.8,{align:'right',kind:'clear-height'});
    }
  }
  if(asm.spec.doors?.mode==='overlay-double') {
    const shelf=stock.find(p=>p.role==='shelf'),sides=asm.panels.filter(p=>p.role==='side')
      .sort((a,b)=>a.worldMinMm[0]-b.worldMinMm[0]);
    if(shelf && sides.length===2) {
      const [l,r]=[sides[0].worldMaxMm[0],sides[1].worldMinMm[0]];
      const [a,b]=[shelf.worldMinMm[0],shelf.worldMaxMm[0]];
      lines.push('Проём и полка поз. '+shelf.articlePosition+'    '+fmtMm(r-l)+' = '+dim([a-l,b-a,r-b]).join(' + '));
    }
  }
  for (const a of recipe.assemblies) lines.push(...installationNotes(recipe,a,true));
  const controls=recipe.roomEnvelope?.survey.sections.filter(p=>p.interpolated)??[];
  if(controls.length) lines.push('Интерполированных сечений    '+controls.length);
  const depths=recipe.roomEnvelope?.survey.revealDepthMm;
  const checks=recipe.hingeClearances??[];
  const extra=depths?compactReveals(s,depths,D):[];
  if(checks.length) {
    const limiting=checks.length>2;
    const selected=limiting?[checks.reduce((a,b)=>
      (a.clearanceMm??Infinity)<=(b.clearanceMm??Infinity)?a:b)]:checks;
    const unknown=checks.filter(q=>q.clearanceMm==null).length;
    extra.push('F факт / минимум / запас    ·    расчёт, проверить');
    for(const q of selected) {
      const door=bom.panels.find(p=>p.identity===q.doorId),pos=door.articlePosition;
      const peers=bom.panels.filter(p=>p.role==='door' && p.articlePosition===pos);
      const hand={left:'Л',right:'П',top:'В'}[door.hingeSide];
      const twins=peers.filter(p=>p.hingeSide===door.hingeSide);
      const suffix=peers.length>1?' ('+hand+(twins.length>1?twins.indexOf(door)+1:'')+')':'';
      extra.push((limiting?'Худший запас    ':'')+'Поз. '+pos+suffix+'    '+
        dim([q.gapMm,q.minGapMm,q.clearanceMm]).join(' / ')+(q.clearanceMm<0?'    Дефицит':''));
    }
    if(limiting) extra.push('Всего створок    '+checks.length+'    Без оценки    '+unknown);
  }
  const pitch=Math.min(9,61/Math.max(1,lines.length+extra.length-1));
  [...lines,...extra].forEach((v,i)=>s.addLabel(v,302,183+i*pitch,3.2,
    i<lines.length?{kind:'niche'}:{kind:'clearance',layer:v.includes('Дефицит')?'CALLOUT':'ACCENT'}));
  s.addLabel('Проверить опору, крепление и ход при навешивании',25,255,3.8,{kind:'view-title',layer:'ACCENT'});
  s.addLabel('X и Y от левого нижнего угла проекта. Глубина от тыла изделия к фасаду.',25,267,3.2);
  if(target) s.addLabel('Положение толкателя показано условно по оси. Уточнить посадку и ход.',25,277,3.2);
  return {builder:s,meta:{scale,scaleRatio:sc,sourceCoverage:{kind,iso,X,Y,x,bottom,side,plan,cut,horizontal}}};
}

// Consolidate only complete grids of bore entries. Equal heights alone
// do not imply equal depth sets on the two sides of a cabinet.
function bodyAxes(recipe,bom,panels,s,x,bot,sc,x0,y0,z0,d) {
  const ids=new Set(panels.map(p=>p.identity));
  const marks=new Set(), rows=[];
  for(const [i,h] of bom.hardware.entries()) {
    const position='Ф'+(i+1);
    const bores=(recipe.fittings??[]).filter(f=>h.fittingIds.includes(f.fittingId||f.id))
      .flatMap(f=>f.bores??[]).filter(b=>ids.has(b.panelId));
    const points=bores.map(({at:[a,b,z],d:dia,t})=>{
      const X=round3(a-x0),Y=round3(b-y0),Z=round3(recipe.frontFacing==='+Z' ? z-z0 : z0+d-z);
      const key=X+','+Y;
      if(!marks.has(key)) {
        marks.add(key);
        s.primitives.circles.push({view:'working-axis',layer:'BORE_FACE',cx:x+X*sc,cy:bot-Y*sc,r:.55,fill:true});
      }
      return [position,fmtMm(dia)+'×'+fmtMm(t),X,Y,Z];
    });
    let groups=points;
    for(const axis of [4,3,2]) {
      const grouped=Map.groupBy(groups,r=>JSON.stringify(r.with(axis,null)));
      groups=[...grouped.values()].map(list=>list[0].with(axis,
        list.map(r=>r[axis]).sort((a,b)=>a-b).map(fmtMm).join(' / ')));
    }
    rows.push(...groups);
  }
  return rows;
}

function compactBody(recipe,bom,paper,titleBlockCfg) {
  const kind='rd-body', panels=bom.panels.filter(p=>!isFacade(p));
  const make=(part)=>{
    const title='Открытый корпус'+(part>1?'   /   продолжение '+part:'');
    const builder=createSheetBuilder({kind,title,subtitle:'Без фасадов',paper,titleBlockCfg});
    return {builder,meta:{sourceCoverage:{kind,part}}};
  };
  const page=make(1),s=page.builder;
  const [x0,y0,z0]=[0,1,2].map(i=>Math.min(...panels.map(p=>p.worldMinMm[i])));
  const [w,h,d]=[x0,y0,z0].map((v,i)=>round3(Math.max(...panels.map(p=>p.worldMaxMm[i]))-v));
  const hasTip=magneticBases(recipe).length>0;
  const {label:scale,ratio:sc}=pickStandardScale(w,h,122,hasTip?150:177);
  const x=136-w*sc/2,bot=Math.min(129+h*sc/2,hasTip?191:Infinity);
  const choices=[[],[]];
  s.addLabel('Корпус    /    '+[w,h,d].map(fmtMm).join(' × ')+' мм',26,22,4,{kind:'view-title',layer:'ACCENT'});
  for(const p of elevationOrder(panels)) {
    const [a,b]=p.worldMinMm,[A,B]=p.worldMaxMm;
    s.primitives.rects.push({view:'body',identity:p.identity,layer:'CONTOUR',fill:p.role==='back'?'blank':'panel',
      x:x+(a-x0)*sc,y:bot-(B-y0)*sc,w:(A-a)*sc,h:(B-b)*sc});
  }
  for(const [i,p] of panels.entries()) {
    const r=s.primitives.rects.find(v=>v.identity===p.identity);
    const right=r.w>=0.75*w*sc?i%2:Number(r.x+r.w/2>136);
    for(const f of [.5,.3,.7,.15,.85]) {
      const u=r.x+r.w*(r.w>20?(right?.77:.23):.5),v=r.y+f*r.h;
      if(s.primitives.rects.findLast(t=>t.view==='body' && u>=t.x && u<=t.x+t.w && v>=t.y && v<=t.y+t.h)!==r) continue;
      const anchor={p,x:u,y:v};
      choices[right].push(anchor);
      break;
    }
  }
  const railBottom=hasTip?197:224;
  const count=positionRail(s,choices[0],'body',61,36,railBottom,-1)+positionRail(s,choices[1],'body',211,36,railBottom,1);
  s.addHorizontalChain({coordsMm:[0,w],scaleRatio:sc,originX:x,refY:bot,side:'bottom',explicitLineY:bot+10,chainId:'rd-body-width'});
  s.addVerticalChain({coordsMm:[0,h],scaleRatio:sc,originYBottom:bot,refX:x,explicitLineX:45,chainId:'rd-body-height'});
  s.addLabel('Привязки от левого нижнего угла корпуса',25,255,3.8,{kind:'view-title',layer:'ACCENT'});
  const byId=new Map(bom.panels.map(p=>[p.identity,p]));
  const supportSites=Map.groupBy((recipe.craft?.layout?.sites??[]).filter(f=>
    f.kind==='shelfSupport' || f.kind==='reserve'),f=>f.panelIds[1]);
  const rows=(recipe.craft?.layout?.rows??[]).map(row=>{
    const shelf=byId.get(row.identity), carriers=row.carrierIds.map(id=>byId.get(id));
    const y=level=>fmtMm(level-y0);
    const sign=row.below && row.above?'±':row.below?'−':'+';
    const reach=Math.min(9,(shelf.worldMaxMm[0]-shelf.worldMinMm[0])*sc/5);
    for(const [i,p] of carriers.entries()) for(const level of row.levelsMm) {
      const px=x+((i?p.worldMinMm:p.worldMaxMm)[0]-x0)*sc, py=bot-(level-y0)*sc;
      s.primitives.lines.push({view:'shelf-level',identity:shelf.identity,carrier:p.identity,
        layer:'BORE_FACE',style:level===row.yMm?'tick':'dashed',
        x1:px,x2:px+(i?-reach:reach),y1:py,y2:py});
    }
    const depths=new Set();
    for(const site of supportSites.get(row.identity)??[]) for(const b of site.bores) {
      if(!row.carrierIds.includes(b.panelId)) continue;
      depths.add(round3(recipe.frontFacing==='+Z'?b.at[2]-z0:z0+d-b.at[2]));
    }
    return [shelf.articlePosition,carriers.map(p=>p.articlePosition).join(' / '),y(row.yMm),
      sign+fmtMm(row.pitchMm),row.levelsMm.map(y).join(' / '),[...depths].sort((a,b)=>a-b).map(fmtMm).join(' / ')];
  });
  const conflicts=(recipe.verdict?.issues??[]).filter(q=>byId.has(q.id) && q.atMm).map(q=>{
    const [a,b,z]=q.atMm,cx=x+(a-x0)*sc,cy=bot-(b-y0)*sc;
    if(!isFacade(byId.get(q.id))) conflictMark(s,q.id,cx,cy);
    const reason=({
      MACHINING_INTERSECTION:'Пересечение',MACHINING_WEB_BELOW_MIN:'Тонкая перемычка',
      MACHINING_BREAKTHROUGH:'Сквозное сверление',SHELF_ROW_OCCUPIED:'Уровень занят',
      EJECTOR_FLANGE_OVERHANG:'Выступ фланца',SHELF_ROW_EDGE:'Ряд у края',
      VISIBLE_CONFIRMAT:'Видимый конфирмат',HINGE_RESERVE_CLEARANCE:'Петля и запасной ряд',
      HINGE_SHELF_CLEARANCE:'Петля и полка',HINGE_PLATE_CLEARANCE:'Помеха планке',
      WORKSHOP_BORE_OUTSIDE:'Выход сверления',BORE_WALL_BELOW_MIN:'Тонкая стенка',
      BORE_BREAKTHROUGH:'Пробой стенки'
    })[q.code]??q.code;
    const bore=q.code==='BORE_WALL_BELOW_MIN' || q.code==='BORE_BREAKTHROUGH';
    const article=bore && (recipe.craft?.layout?.sites??[]).find(f=>f.id===q.site)?.article;
    const wall=bore?[q.remainingMm,q.minWallMm]:[q.webMm,q.minWebMm];
    return [byId.get(q.id).articlePosition,article?reason+' · '+article:reason,
      [a-x0,b-y0,recipe.frontFacing==='+Z'?z-z0:z0+d-z].map(fmtMm).join(' / '),
      wall.map(v=>Number.isFinite(v)?fmtMm(v):'—').join(' / ')];
  });
  if(conflicts.length) s.addLabel('Крестом отмечены конфликты. Сверление запрещено.',25,262,3.2,
    {kind:'conflict',layer:'CALLOUT'});
  if(rows.length) s.addLabel('Пунктиром показаны запасные ряды. Дополнительных полок в ведомости нет.',
    25,269,3.2,{kind:'reserve',layer:'BORE_FACE'});
  else s.addLabel('X и Y в таблице задают границы каждой детали и уровни стыков.',25,269,3.2);
  s.addLabel('Комплектация корпуса входит в общую ведомость. Повторно не суммировать.',25,277,3.2);
  Object.assign(page.meta,{scale,scaleRatio:sc,sourceCoverage:{kind,part:1,x,bot,count}});
  const parts=panels.map(p=>[p.articlePosition,p.name,...[0,1].map((j)=>
    [p.worldMinMm[j],p.worldMaxMm[j]].map(t=>fmtMm(t-[x0,y0][j])).join(' – '))]);
  const axes=bodyAxes(recipe,bom,panels,s,x,bot,sc,x0,y0,z0,d);
  if(hasTip) tipSection(s,recipe,true);
  const active=new Set(axes.map(r=>r[0]));
  const stock=bom.hardware.flatMap((f,i)=>!active.has('Ф'+(i+1)) && ['hinge','ejector'].includes(f.kind)||f.scope==='door'?[]:
    [['Ф'+(i+1),f.name,f.article,String(f.qty)]]);
  return compactTables(page,make,[
    ['body','Положение деталей   /   границы от базы, мм',['Поз.','Деталь','X от – до','Y от – до'],[17,73,48,48],parts],
    ['reserve','Оси присадки   /   Y от низа, Z от тыла корпуса, мм',
      ['Полка','Опоры Л / П','Ось Y','Шаг','Все отметки Y','Оси Z'],[18,28,21,16,66,37],rows],
    ['conflicts','Конфликты   /   Z от тыла корпуса, мм',
      ['Поз.','Причина','X / Y / Z','Стенка / мин.'],[17,67,68,34],conflicts],
    ['local','Установки с креплением на корпусе   /   см. ведомость',['Поз.','Изделие','Артикул или состав','Кол-во'],
      [17,56,89,24],stock.length?stock:[['—','Не задана','—','0']]],
    ['axes','Точки входа в корпус   /   X слева, Y снизу, Z от тыла, мм',
      ['Поз.','Ø × глуб.','X','Y','Z'],[15,25,37,82,27],axes]
  ],224);
}


function installationNotes(recipe,asm,compact=false) {
  const prefix=compact?'М'+String(recipe.assemblies.indexOf(asm)+1).padStart(2,'0')+'    ':'';
  return [...new Set((recipe.frontDatums??[]).filter(r=>r.assemblyId===asm.id).map(r=>
    prefix+'Монтаж Г '+fmtMm(r.installedDepthMm)+' · зазор '+fmtMm(r.workingGapMm)+
    (r.workingGapMm===r.modelGapMm?'':' · условно в модели '+fmtMm(r.modelGapMm))+' мм'))];
}

function addSiteSurvey(drafts,compact,fit) {
  const {geometry:g,width:w,height:h,handling:m}=fit;
  const {builder:s,meta}=drafts.findLast(d=>d.meta.sourceCoverage.kind===(compact?'spec':'sections'));
  if(compact ? s.tables.some(t=>t.y+t.h>184) :
    meta.sourceCoverage.cuts.length!==1 || meta.scaleRatio*g.installedDepthMm>60)
    throw Error('No clear area for the site survey on this sheet');
  const mm=v=>Number.isFinite(v)?fmtMm(Math.round(v*100)/100):'—';
  const pair=(a,b)=>mm(a)+' × '+mm(b);
  const closure=fit.planes.find(p=>p.id==='entry')?.closureMm;
  const shelf=fit.shelves[0];
  const groups=[
    ['01    Обмер   /   контроль ниши', 'Минимумы Ш × В    '+pair(w.availableMm,h.availableMm),
      'Корпус    '+pair(g.widthMm,g.heightMm)+'    /    глубина '+mm(g.bodyDepthMm),
      'Остаток Ш × В    '+pair(w.nominalSpareMm,h.nominalSpareMm),
      'На сторону по центру    '+mm(w.centeredPerSideMm),
      'Без монтажных зазоров и головок'],
    ['02    Занос   /   без дверей', 'Поворот в плане от    '+mm(m.turnWidthMm),
      'Подъём с наклоном от    '+mm(m.turnHeightMm),
      'Сверить диагонали, расхождение    '+mm(closure),
      'Подъём на навеску, запас    '+mm(h.liftReserveMm),
      'Проверить прямую подачу и крепление'],
    ['03    Доступ   /   фасады', 'Глубина с дверями    '+mm(g.installedDepthMm),
      'Просвет над камнем    '+mm(h.stoneClearanceMm),
      'Первая полка, ширина    '+mm(shelf?.widthMm),
      'Запас при прямом съёме    '+mm(shelf?.straightReserveMm),
      fit.status==='blocked'?'Монтаж заблокирован   /   уточнить обмер':'Монтаж требует проверки']
  ];
  groups.forEach((rows,i)=>{
    const x=compact?25+i*130:26,y=compact?189:34+i*64;
    s.primitives.lines.push({view:'site-fit',layer:'ACCENT',x1:x,y1:y,x2:x+119,y2:y});
    rows.forEach((text,j)=>{
      const label=s.addLabel(text,x,y+3+j*8.5,j?3.4:4,{id:'site-'+i+'-'+j,kind:'site-fit',
        layer:!j?'ACCENT':j===5&&i===2?'CALLOUT':'TEXT'});
      if(label.w>119) throw Error('Site survey row exceeds the available width');
    });
  });
}

export function buildMeasuredDrawingPack(recipe, options = {}) {
  const paperKey = options.paperFormat ?? 'A3';
  const paper = PAPER_FORMATS_MM[paperKey];
  if (!paper) {
    throw new RangeError(`Unsupported paperFormat "${paperKey}"; expected A3 or A4`);
  }
  const layout=options.layout??'detailed', compact=layout==='compact-rd';
  if(!['detailed','compact-rd'].includes(layout)) throw Error('Unsupported drawing layout');
  if(compact && (paperKey!=='A3' || recipe.corner)) throw Error('compact-rd requires A3 and a straight installation');
  const includePanelSheets = !compact && options.includePanelSheets !== false;
  if(options.siteSurvey!=null && (paperKey!=='A3'||recipe.corner)) throw Error('Site survey requires straight A3');
  const fit=options.siteSurvey==null?null:analyzeSiteFit(recipe,options.siteSurvey);
  const bom = computeDrawingBom(recipe, options.receipt ?? null, options.kinematics);
  const tbIn = options.titleBlock ?? {};
  const titleBlockCfg = {
    ...(compact||tbIn.revision?{revision:String(tbIn.revision??'01').trim()||'01'}:{}),
    company: String(tbIn.company ?? 'Для проверки').trim() || 'Для проверки',
    orderNumber: String(tbIn.orderNumber ?? recipe.projectId?.replace(/^measured-/, '') ?? 'Эскиз').trim(),
    customer: String(tbIn.customer ?? '—').trim(),
    productName: String(tbIn.productName ?? recipe.source ?? 'Корпусное изделие').trim(),
    address: String(tbIn.address ?? '—').trim(),
    designer: String(tbIn.designer ?? '—').trim(),
    notes: String(tbIn.notes ?? 'Предварительный расчётный выпуск; требуется проверка инженером').trim(),
    date: String(tbIn.date ?? '—').trim()
  };

  const usages=panelUsages(bom);
  const cutting=planSheetCuts(bom.panels,options.shopProfile);
  const workshop=workshopSchedule(bom,cutting,recipe);
  // Bores and stock were projected in the native frame. Show installation
  // geometry in the views without translating any local machining datum.
  if (recipe.frontDatums) {
    const records=new Map(bom.panels.map(p=>[p.identity,p]));
    recipe={...recipe,assemblies:recipe.assemblies.map(a=>({...a,panels:a.panels.map(p=>{
      if (p.role!=='door') return p;
      const {minMm:worldMinMm,maxMm:worldMaxMm}=installedPanelBounds(a,p,recipe.frontFacing);
      const geometry={worldMinMm,worldMaxMm};
      Object.assign(records.get(p.identity),geometry);
      return {...p,...geometry};
    })}))};
  }
  const sectionCuts = deriveSectionCuts(recipe);
  const cover=buildTitleSheet(recipe, bom, paper, titleBlockCfg, workshop.paintedEdges);
  if(compact) {
    cover.builder.addLabel('Ревизия    '+titleBlockCfg.revision,29,193,4.2,{kind:'revision',layer:'ACCENT'});
    cover.builder.addLabel('Обзорный выпуск   /   ведомость, сборка и открытый корпус',29,209,3.3,{kind:'appendix'});
    cover.builder.addLabel('Карты присадки и раскроя в этот выпуск не входят.',29,219,3.3,{kind:'appendix'});
    const layout=recipe.craft?.layout;
    if(layout) {
      const count=layout.sites.reduce((n,site)=>n+site.bores.length,0);
      cover.builder.addLabel('Расчётных отверстий вне карт    '+count+
        (layout.catalogCalibrationRequired?'    ·    Нужна калибровка':'    ·    Проверить привязку'),
        29,239,3.3,{kind:'planned-bores',layer:'CALLOUT'});
    }
  }
  const drafts = compact ? [cover,...compactStock(bom,workshop,paper,titleBlockCfg,recipe),
    compactAssembly(recipe,bom,paper,titleBlockCfg,sectionCuts,fit),...compactBody(recipe,bom,paper,titleBlockCfg)] : [
    cover,
    ...buildSpecSheets(bom, paper, titleBlockCfg, usages, workshop),
    buildViews(recipe,bom,paper,titleBlockCfg),
    ...buildOverviewSheets(recipe, bom, paper, titleBlockCfg, sectionCuts),
    buildSectionsSheet(recipe, bom, paper, titleBlockCfg, sectionCuts),
    ...buildInstallationSheets(workshop, bom, recipe.verdict, paper, titleBlockCfg),
    ...recipe.assemblies.map(asm => buildModuleSheet(recipe, asm, bom, paper, titleBlockCfg)),
    ...(recipe.wardrobeRails??[]).map(r=>railSheet(r,bom,paper,titleBlockCfg))
  ];
  if(fit) addSiteSurvey(drafts,compact,fit);
  if (includePanelSheets) {
    for (const profile of bom.uniquePanelProfiles) {
      const card=buildPanelDrillingSheet(profile,paper,titleBlockCfg,options.shopProfile,usages.get(profile.profileIndex),recipe);
    drafts.push(card,...card.continuations,...grooveSections(profile,workshop,paper,titleBlockCfg));
    }
  }

  if (cutting && !compact) cutting.sheets.forEach((sheet,i)=>drafts.push(...buildCutSheets(cutting,sheet,i,paper,titleBlockCfg)));
  // Continuation sheets shift later references. Resolve only after pagination.
  const pages=new Map();
  drafts.forEach(({meta:{sourceCoverage:c}},i)=>{
    if(c.kind==='panel') pages.set(c.profileIndex,String(i+1));
  });
  for(const {builder} of drafts) for(const table of builder.tables) {
    if(table.id.startsWith('spec-panels-')) for(const row of table.rows)
      row[8]=pages.get(row[8])??'—';
  }
  fillAlbumIndex(drafts);
  // Keep the outside of the printed contour on the stock boundary. A
  // centred stroke on either side of a narrow reveal would fill the gap.
  for(const {builder,meta} of drafts) {
    if(!['overview','sections','return','module','rd-assembly','rd-body'].includes(meta.sourceCoverage.kind)) continue;
    for(const r of builder.primitives.rects) if(r.identity && r.layer==='CONTOUR' && !r.segments && (r.view||r.cut))
      r.innerStrokeMm=round3(Math.min(r.style==='thin'?.24:.35,Math.min(r.w,r.h)*.4));
  }
  const totalSheets = drafts.length;
  const sheets = drafts.map((d, idx) => d.builder.finalize(idx + 1, totalSheets, d.meta));

  return {
    schemaVersion: DRAWINGS_SCHEMA_VERSION,
    ...(compact?{layout}:{}),
    ...(fit?{siteFit:fit}:{}),
    projectId: recipe.projectId,
    paperFormat: paper.name,
    includePanelSheets,
    titleBlock: titleBlockCfg,
    bom,
    workshop,
    cutting,
    sheets,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
}
