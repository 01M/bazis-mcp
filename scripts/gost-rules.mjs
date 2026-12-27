// Deterministic offline compliance checks for Russian furniture standards
// (GOST 16371-2014, GOST 13025.1-85, ESKD GOST 2.302-68) plus explicit shop
// ProductionProfile rules. Pure zero-dependency JS for source-only mutation gates.
// Offline geometry/rule checks never certify physical lab testing or production release.

import { resolveVeneeredThickness } from './panel-finish-geometry.mjs';

const STANDARD_SCALES = new Set([
  '1:1',
  '1:2', '1:2.5', '1:4', '1:5', '1:10', '1:15', '1:20', '1:25',
  '1:40', '1:50', '1:75', '1:100', '1:200', '1:400', '1:500', '1:800', '1:1000',
  '2:1', '2.5:1', '4:1', '5:1', '10:1', '20:1', '40:1', '50:1', '100:1'
]);

function positive(n, label) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError('Expected positive finite ' + label);
  return n;
}

function nonNegative(n, label) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Expected non-negative finite ' + label);
  return n;
}

function toUm(n, allowZero = false) {
  if (!Number.isFinite(n) || (allowZero ? n < 0 : n <= 0) || n > 100000) {
    throw new RangeError('Expected finite mm dimension');
  }
  const u = Math.round(n * 1000);
  if ((!allowZero && !u) || Math.abs(n * 1000 - u) > 1e-6) {
    throw new RangeError('Expected at most three decimal places in mm');
  }
  return u;
}

// GOST 16371-2014, clause 5.2.1, Table 1: overall product dimension tolerances.
export function gost16371DimensionToleranceMm(nominalMm) {
  const value = toUm(nominalMm);
  if (value <= 2000000) return 4;
  if (value <= 3150000) return 5;
  if (value <= 5000000) return 8;
  if (value <= 8000000) return 12;
  return null;
}

export function checkOverallDimension({ id = 'overall', nominalMm, actualMm }) {
  const nominal = toUm(nominalMm);
  const actual = actualMm === undefined ? null : toUm(actualMm);
  const toleranceMm = gost16371DimensionToleranceMm(nominalMm);
  const clause = 'ГОСТ 16371-2014 п. 5.2.1, табл. 1';
  if (toleranceMm === null) {
    return {
      ok: false,
      toleranceMm: null,
      deviationMm: actual === null ? null : Math.abs(actual - nominal) / 1000,
      issue: {
        standard: 'ГОСТ 16371-2014',
        clause,
        code: 'DIMENSION_ABOVE_TABLE_RANGE',
        id,
        nominalMm: nominal / 1000,
        maxTableMm: 8000
      }
    };
  }
  if (actual === null) return { ok: true, toleranceMm, deviationMm: null, issue: null };
  const deviationMm = Math.abs(actual - nominal) / 1000;
  const ok = Math.abs(actual - nominal) <= toUm(toleranceMm);
  return {
    ok,
    toleranceMm,
    deviationMm,
    issue: ok ? null : {
      standard: 'ГОСТ 16371-2014',
      clause,
      code: 'DIMENSION_DEVIATION_EXCEEDED',
      id,
      nominalMm: nominal / 1000,
      actualMm: actual / 1000,
      deviationMm,
      toleranceMm
    }
  };
}

function validateGapBasis(kind, {basis, customSpecMaxMm}) {
  const preset = basis === 'standard-rf' && kind === 'free-seam' && customSpecMaxMm === 3;
  if (!preset && basis !== 'drawing' && basis !== 'shop-profile')
    throw new TypeError('Expected explicit gap limit basis for ' + kind);
  toUm(customSpecMaxMm);
}

// Keep raw transfer and bundled recipe admission as strict as the typed input.
export function validateDoorGapSpec(d, golaTop = false) {
  const edges = ['left','right','bottom','top'];
  const only = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).every(key => keys.includes(key));
  const limit = (kind, spec) => {
    if (!only(spec, ['basis','customSpecMaxMm']) || spec.customSpecMaxMm > 20)
      throw new TypeError('Invalid door gap specification');
    validateGapBasis(kind, spec);
  };
  if (d.centerSpec !== undefined) {
    if (d.mode !== 'overlay-double') throw new TypeError('Only a pair can have a centerSpec');
    limit('free-seam', d.centerSpec);
  }
  for (const map of [d.insetsMm, d.openingSpec]) {
    if (map !== undefined && (!only(map, edges) || (golaTop && map.top !== undefined)))
      throw new TypeError('Invalid door edge or reserved Gola opening');
  }
  for (const side of edges) {
    if (d.openingSpec?.[side] !== undefined) limit('door', d.openingSpec[side]);
    if (d.insetsMm?.[side] !== undefined && toUm(d.insetsMm[side], true) > 20000)
      throw new RangeError('Invalid door inset');
  }
  const h = d.halfOverlay;
  if (h !== undefined && (!only(h, ['series','minGapMm']) || h.series !== '110-C5-R1' ||
      d.thicknessMm !== 22 || d.mode === 'overlay-lift' ||
      (h.minGapMm !== undefined && (toUm(h.minGapMm) < 1600 || h.minGapMm > 20))))
    throw new RangeError('Unsupported half-overlay clearance or reduced physical minimum');
}

// Per-side rule for doors and inset drawers. For a free meeting seam the
// inherited door threshold is only a conservative comparison, never a 2F
// motion calculation. Retain the scalar legacy API for door/drawer arithmetic.
// All project inputs and all free seams require a basis for a custom limit.
export function checkOpeningGap(g) {
  return compareOpeningGap(g, g.kind === 'free-seam' || g.basis !== undefined);
}

function compareOpeningGap(g, requireBasis) {
  const {id = 'opening',kind,gapMm,customSpecMaxMm = null} = g;
  if (!['door','inset-drawer','free-seam'].includes(kind)) {
    throw new TypeError('Expected opening kind door, inset-drawer or free-seam');
  }
  if (requireBasis) {
    if (g.basis !== undefined || g.customSpecMaxMm !== undefined) validateGapBasis(g.kind, g);
  }
  if (!Number.isFinite(gapMm)) throw new RangeError('Expected finite gap');
  const standardLimitMm = kind === 'inset-drawer' ? 1.5 : 2;
  const limitMm = customSpecMaxMm === null ? standardLimitMm : positive(customSpecMaxMm, 'custom spec gap limit');
  const clause = 'ГОСТ 16371-2014 п. 5.2.2';

  if (gapMm < 0) {
    return {
      ok: false,
      standardLimitMm,
      appliedLimitMm: limitMm,
      customSpecApplied: customSpecMaxMm !== null,
      exceedsDefaultGost: false,
      issue: {
        standard: 'ГОСТ 16371-2014',
        clause,
        code: 'NEGATIVE_OPENING_GAP',
        id,
        kind,
        gapMm
      }
    };
  }

  const ok = toUm(gapMm, true) <= toUm(limitMm);
  return {
    ok,
    standardLimitMm,
    appliedLimitMm: limitMm,
    customSpecApplied: customSpecMaxMm !== null,
    exceedsDefaultGost: toUm(gapMm, true) > toUm(standardLimitMm),
    issue: ok ? null : {
      standard: 'ГОСТ 16371-2014',
      clause,
      code: 'OPENING_GAP_EXCEEDED',
      id,
      kind,
      gapMm,
      limitMm
    }
  };
}

// GOST 16371-2014, clause 5.2.3: permissible panel warpage in finished product.
export function checkWarpageLimit({ id = 'panel', category, lengthMm, widthMm, measuredMm = null }) {
  const limits = {
    door: [0.2, 1.2, 2.2],
    tabletop: [0.3, 1.5, 2.7],
    panel: [0.4, 2.0, 3.5]
  }[category];
  if (!limits) throw new TypeError('Expected warpage category door, tabletop or panel');
  const l = toUm(lengthMm);
  const w = toUm(widthMm);
  const clause = 'ГОСТ 16371-2014 п. 5.2.3';
  const shortSide = Math.min(l, w);
  const longSide = Math.max(l, w);

  if (shortSide <= 300000) {
    return { ok: true, regulated: false, limitMm: null, issue: null };
  }
  const limitMm = longSide <= 600000 ? limits[0] : shortSide <= 600000 ? limits[1] : limits[2];
  if (measuredMm === null) {
    return { ok: true, regulated: true, limitMm, issue: null };
  }
  const actual = nonNegative(measuredMm, 'measured warpage');
  const ok = toUm(actual, true) <= toUm(limitMm);
  return {
    ok,
    regulated: true,
    limitMm,
    issue: ok ? null : {
      standard: 'ГОСТ 16371-2014',
      clause,
      code: 'WARPAGE_LIMIT_EXCEEDED',
      id,
      category,
      measuredMm: actual,
      limitMm
    }
  };
}

// GOST 16371-2014, clause 5.2.8, Table 2: minimum glass shelf thickness by span.
export function checkGlassShelfThickness({
  id = 'glass-shelf',
  spanMm,
  thicknessMm,
  intermediateSupports = false
}) {
  const span = toUm(spanMm);
  const thickness = positive(thicknessMm, 'glass shelf thickness');
  if (typeof intermediateSupports !== 'boolean') {
    throw new TypeError('Expected boolean intermediateSupports');
  }
  const clause = 'ГОСТ 16371-2014 п. 5.2.8, табл. 2';
  if (span > 900000) {
    return {
      ok: false,
      minThicknessMm: null,
      issue: {
        standard: 'ГОСТ 16371-2014',
        clause,
        code: 'GLASS_SHELF_SPAN_ABOVE_TABLE',
        id,
        spanMm: span / 1000,
        maxTableSpanMm: 900
      }
    };
  }
  const minThicknessMm = span <= 500000 ? 4 : span <= 650000 ? 5 : (intermediateSupports ? 5 : 6);
  const ok = toUm(thickness) >= toUm(minThicknessMm);
  return {
    ok,
    minThicknessMm,
    issue: ok ? null : {
      standard: 'ГОСТ 16371-2014',
      clause,
      code: 'GLASS_SHELF_TOO_THIN',
      id,
      spanMm: span / 1000,
      thicknessMm: thickness,
      minThicknessMm
    }
  };
}

// GOST 16371-2014 / GOST 19882: freely supported shelf deflection limit (5.0 mm per 1 m).
// Evaluates an externally measured or calculated deflection; does not run FEM physics.
export function checkShelfDeflection({ id = 'shelf', spanMm, measuredDeflectionMm }) {
  const span = positive(spanMm, 'shelf span');
  const deflection = nonNegative(measuredDeflectionMm, 'measured shelf deflection');
  const maxDeflectionMm = toUm(span) * 5 / 1000000;
  const ok = toUm(deflection, true) * 1000 <= toUm(span) * 5;
  return {
    ok,
    maxDeflectionMm,
    issue: ok ? null : {
      standard: 'ГОСТ 16371-2014',
      clause: 'ГОСТ 16371-2014 / ГОСТ 19882 (<= 5 мм на 1 м длины)',
      code: 'SHELF_DEFLECTION_EXCEEDED',
      id,
      spanMm: span,
      measuredDeflectionMm: deflection,
      maxDeflectionMm
    }
  };
}

// GOST 13025.1-85: functional clear internal dimensions of domestic storage compartments.
export function checkStorageCompartment(spec) {
  return functionalDimensions(spec, false);
}

function functionalDimensions(spec, plannedKitchen) {
  if (!spec || typeof spec !== 'object' || typeof spec.type !== 'string') {
    throw new TypeError('Expected compartment specification with type');
  }
  const id = typeof spec.id === 'string' && spec.id ? spec.id : spec.type;
  const issues = [];
  const fail = (clause, code, field, actualMm, limitMm) => {
    issues.push({ standard: 'ГОСТ 13025.1-85', clause, code, id, field, actualMm, limitMm });
  };
  const reqMin = (clause, field, value, minMm) => {
    const actual = positive(value, field);
    if (toUm(actual) < toUm(minMm)) fail(clause, 'BELOW_FUNCTIONAL_MINIMUM', field, actual, minMm);
  };
  const optMin = (clause, field, value, minMm) => {
    if (value !== undefined) reqMin(clause, field, value, minMm);
  };
  const optMax = (clause, field, value, maxMm) => {
    if (value !== undefined) {
      const actual = positive(value, field);
      if (toUm(actual) > toUm(maxMm)) fail(clause, 'ABOVE_FUNCTIONAL_MAXIMUM', field, actual, maxMm);
    }
  };

  switch (spec.type) {
    case 'long-clothing':
    case 'short-clothing': {
      const clause = 'ГОСТ 13025.1-85 (отделения для одежды со штангой)';
      reqMin(clause, 'depthMm', spec.depthMm, 560);
      reqMin(clause, 'railToBottomMm', spec.railToBottomMm, spec.type === 'long-clothing' ? 1400 : 900);
      optMin(clause, 'railToTopShelfMm', spec.railToTopShelfMm, 50);
      if (!spec.hasPantograph) optMax(clause, 'railHeightFromFloorMm', spec.railHeightFromFloorMm, 1900);
      break;
    }
    case 'bed-linen':
    case 'other-linen': {
      const cloth = spec.type === 'bed-linen';
      const clause = 'ГОСТ 13025.1-85 табл. 1, п. 3.1';
      const [short, long] = cloth ? [400, 460] : [300, 400];
      const w = positive(spec.widthMm, 'widthMm');
      const d = positive(spec.depthMm, 'depthMm');
      if (Math.min(toUm(w), toUm(d)) < toUm(short) || Math.max(toUm(w), toUm(d)) < toUm(long)) {
        fail(clause, 'BELOW_FUNCTIONAL_MINIMUM', 'widthMm/depthMm', { widthMm: w, depthMm: d },
          cloth ? '400x460 or 460x400' : '300x400 or 400x300');
      }
      optMin(clause, 'shelfClearHeightMm', spec.shelfClearHeightMm, 170);
      break;
    }
    case 'books': {
      const clause = 'ГОСТ 13025.1-85 табл. 2 (книги)';
      reqMin(clause, 'depthMm', spec.depthMm, 140);
      optMax(clause, 'depthMm', spec.depthMm, 440);
      if (!spec.horizontalAlbums) reqMin(clause, 'shelfClearHeightMm', spec.shelfClearHeightMm, 180);
      optMax(clause, 'shelfClearHeightMm', spec.shelfClearHeightMm, 390);
      break;
    }
    case 'dishes-small':
    case 'dishes-medium':
    case 'dishes-large': {
      const clause = 'ГОСТ 13025.1-85 табл. 3 (посуда)';
      const table = {
        'dishes-small': [150, 150],
        'dishes-medium': [220, 200],
        'dishes-large': [280, 250]
      }[spec.type];
      reqMin(clause, 'depthMm', spec.depthMm, table[0]);
      reqMin(clause, 'shelfClearHeightMm', spec.shelfClearHeightMm, table[1]);
      optMax(clause, 'shelfClearHeightMm', spec.shelfClearHeightMm, 390);
      break;
    }
    case 'cutlery-drawer': {
      const clause = 'ГОСТ 13025.1-85 табл. 4 (ящик для столовых приборов)';
      reqMin(clause, 'lengthMm', spec.lengthMm, 260);
      reqMin(clause, 'heightMm', spec.heightMm, 50);
      break;
    }
    case 'table-linen-drawer': {
      const clause = 'ГОСТ 13025.1-85 табл. 4 (ящик для столового белья)';
      reqMin(clause, 'lengthMm', spec.lengthMm, 360);
      reqMin(clause, 'depthMm', spec.depthMm, 260);
      reqMin(clause, 'heightMm', spec.heightMm, 75);
      break;
    }
    case 'hat-compartment': {
      const clause = 'ГОСТ 13025.1-85 (головные уборы)';
      reqMin(clause, 'depthMm', spec.depthMm, 240);
      break;
    }
    case 'kitchen-base':
    case 'kitchen-wall': {
      const clause = 'ГОСТ 13025.1-85 пп. 9, 10, табл. 6';
      const base = spec.type === 'kitchen-base';
      function missing(field) {
        if (plannedKitchen && spec[field] === undefined) {
          fail(clause, 'KITCHEN_DIMENSION_UNVERIFIED', field, null, null);
          return true;
        }
        return false;
      }
      if (!missing('depthMm')) reqMin(clause, 'depthMm', spec.depthMm, base ? 460 : 270);
      if (base) {
        if (!missing('worktopHeightMm')) {
          optMin(clause, 'worktopHeightMm', spec.worktopHeightMm, 850);
          optMax(clause, 'worktopHeightMm', spec.worktopHeightMm, 900);
        }
        if (!missing('plinthHeightMm')) optMin(clause, 'plinthHeightMm', spec.plinthHeightMm, 80);
        if (!missing('plinthSetbackMm') && spec.plinthSetbackMm !== undefined && toUm(spec.plinthSetbackMm, true) < 50000) {
          fail(clause, 'BELOW_FUNCTIONAL_MINIMUM', 'plinthSetbackMm', spec.plinthSetbackMm, 50);
        }
        // A deviation for edging/upstands requires specific evidence (note 4).
        if (plannedKitchen && spec.worktopDepthMm !== undefined && toUm(spec.worktopDepthMm) !== 600000) {
          fail(clause, 'REVIEW_WORKTOP_DEPTH', 'worktopDepthMm', spec.worktopDepthMm, 600);
        }
      } else if (plannedKitchen && spec.upperShelfHeightMm !== undefined && toUm(spec.upperShelfHeightMm) > 1900000) {
        // Additional shelves for infrequently used items are an exception (note 5).
        fail(clause, 'REVIEW_HIGH_SHELF_USE', 'upperShelfHeightMm', spec.upperShelfHeightMm, 1900);
      }
      break;
    }
    default:
      throw new RangeError('Unsupported GOST 13025.1-85 compartment type: ' + spec.type);
  }

  return { ok: issues.length === 0, issues };
}

// ESKD GOST 2.302-68: standard engineering drawing scales (accepts '.' or ',' decimal).
export function isStandardDrawingScale(scale) {
  if (typeof scale !== 'string') return false;
  const normalized = scale.trim().replace(',', '.');
  return STANDARD_SCALES.has(normalized);
}

// Measured drafts supply a clipped pair in panel-local X/Y. Direct rules
// requests can supply the blank as lengthMm/widthMm. Never mix the pairs.
function blankSizeUm(p) {
  const clipped = p.cutLengthMm !== undefined || p.cutWidthMm !== undefined;
  const x = toUm(clipped ? p.cutLengthMm : p.lengthMm);
  const y = toUm(clipped ? p.cutWidthMm : p.widthMm);
  return [x, y];
}

// Check each blank against an empty sheet. Kerf separates adjacent blanks and
// does not consume stock at an already trimmed perimeter.
function checkSheetStock(panels, profile, issues, unverified) {
  const size = profile.sheetSizeMm;
  if (Array.isArray(size) ? size.length !== 2 :
      !size || typeof size !== 'object' || Object.keys(size).length !== 2 ||
      !Object.hasOwn(size, 'lengthMm') || !Object.hasOwn(size, 'widthMm')) {
    throw new TypeError('Expected sheetSizeMm as [length, width] or {lengthMm, widthMm}');
  }
  const stockUm = (mm, allowZero = false) => {
    const u = toUm(mm, allowZero);
    if (u > 10000000 || u / 1000 !== mm) throw new RangeError('Invalid cutting dimension');
    return u;
  };
  const [length, width] = Array.isArray(size) ? size : [size.lengthMm, size.widthMm];
  const trim = profile.trimMm === undefined ? 0 : stockUm(profile.trimMm, true);
  if (profile.kerfMm !== undefined) stockUm(profile.kerfMm, true);
  const usableX = stockUm(length) - 2 * trim;
  const usableY = stockUm(width) - 2 * trim;
  if (Math.min(usableX, usableY) <= 0) throw new RangeError('No usable sheet after trim');

  const validGrain = value => ['x', 'y', 'none'].includes(value);
  const overrides = profile.grainByMaterial;
  if (profile.grain !== undefined && !validGrain(profile.grain)) throw new TypeError('Invalid grain');
  if (overrides !== undefined && (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) ||
      Object.entries(overrides).some(([material, grain]) => !material.trim() || !validGrain(grain)))) {
    throw new TypeError('Invalid grainByMaterial');
  }

  for (const p of panels) {
    const [x, y] = blankSizeUm(p);
    if (p.textureOrientation !== undefined && ![0, 1, 2].includes(p.textureOrientation)) {
      throw new TypeError('Invalid textureOrientation');
    }
    const grain = overrides && typeof p.material === 'string' && Object.hasOwn(overrides, p.material)
      ? overrides[p.material] : profile.grain ?? ['y', 'x', 'none'][p.textureOrientation];
    if (grain === undefined && !unverified.includes('SHEET_GRAIN_NOT_CONFIGURED')) {
      unverified.push('SHEET_GRAIN_NOT_CONFIGURED');
    }
    const straight = grain !== 'y' && x <= usableX && y <= usableY;
    const rotated = grain !== 'x' && y <= usableX && x <= usableY;
    if (!straight && !rotated) {
      issues.push({
        scope: 'shop-profile', code: 'PANEL_EXCEEDS_RAW_SHEET', id: p.id,
        sizeMm: [x / 1000, y / 1000], sheetLimitMm: [usableX / 1000, usableY / 1000],
        sheetSizeMm: [length, width], trimMm: trim / 1000, grain: grain ?? null
      });
    }
  }
}

// Shop-specific ProductionProfile rules kept strictly separate from national GOST norms.
// Unsupplied rules stay unverified instead of silently passing with guessed defaults.
export function checkShopProductionProfile(project, shopProfile) {
  if (!project || typeof project !== 'object') throw new TypeError('Expected project payload');
  if (!shopProfile || typeof shopProfile !== 'object' || Array.isArray(shopProfile)) {
    throw new TypeError('Expected explicit shop ProductionProfile');
  }

  const issues = [];
  const checkedRules = [];
  const unverified = [];

  if (shopProfile.allowedCoreThicknessesMm !== undefined) {
    checkedRules.push('allowedCoreThicknessesMm');
    for (const p of project.panels ?? []) {
      const thickness = resolveVeneeredThickness({
        coreMm: p.coreMm,
        frontVeneerMm: p.frontVeneerMm ?? 0,
        backVeneerMm: p.backVeneerMm ?? 0,
        allowedCoreThicknessesMm: shopProfile.allowedCoreThicknessesMm
      });
      if (thickness.standardCore === false) {
        issues.push({
          scope: 'shop-profile',
          code: 'NON_STANDARD_CORE_THICKNESS',
          id: p.id,
          coreMm: thickness.coreMm,
          finishedMm: thickness.finishedMm,
          allowedCoreThicknessesMm: shopProfile.allowedCoreThicknessesMm
        });
      }
    }
  }

  if (shopProfile.sheetSizeMm !== undefined) {
    checkedRules.push('sheetSizeMm');
    checkSheetStock(project.panels ?? [], shopProfile, issues, unverified);
  }

  if ((shopProfile.maxSheetLengthMm === undefined) !== (shopProfile.maxSheetWidthMm === undefined)) {
    throw new TypeError('Supply both maxSheetLengthMm and maxSheetWidthMm');
  }
  if (shopProfile.maxSheetLengthMm !== undefined && shopProfile.maxSheetWidthMm !== undefined) {
    const length = toUm(shopProfile.maxSheetLengthMm);
    const width = toUm(shopProfile.maxSheetWidthMm);
    const maxLong = Math.max(length, width), maxShort = Math.min(length, width);
    checkedRules.push('sheetBoundsMm');
    for (const p of project.panels ?? []) {
      const [x, y] = blankSizeUm(p);
      if (Math.max(x, y) > maxLong || Math.min(x, y) > maxShort) {
        issues.push({
          scope: 'shop-profile',
          code: 'PANEL_EXCEEDS_RAW_SHEET',
          id: p.id,
          sizeMm: [x / 1000, y / 1000],
          sheetLimitMm: [maxLong / 1000, maxShort / 1000]
        });
      }
    }
  }

  if (shopProfile.minEdgeBandablePartMm !== undefined) {
    const minPart = positive(shopProfile.minEdgeBandablePartMm, 'minEdgeBandablePartMm');
    checkedRules.push('minEdgeBandablePartMm');
    for (const p of project.panels ?? []) {
      if (p.edgeBanded === undefined) {
        if (!unverified.includes('BANDING_NOT_SPECIFIED')) unverified.push('BANDING_NOT_SPECIFIED');
        continue;
      }
      if (typeof p.edgeBanded !== 'boolean') throw new TypeError('Expected boolean edgeBanded');
      if (!p.edgeBanded) continue;
      // The machine receives a cut blank, before any edge thickness is added.
      const minSide = Math.min(...blankSizeUm(p));
      if (minSide < toUm(minPart)) {
        issues.push({
          scope: 'shop-profile',
          code: 'PART_BELOW_EDGEBANDER_MIN',
          id: p.id,
          minSideMm: minSide / 1000,
          minEdgeBandablePartMm: minPart
        });
      }
    }
  }

  if (shopProfile.minRemovableShelfSideGapMm !== undefined) {
    const minGap = nonNegative(shopProfile.minRemovableShelfSideGapMm, 'minRemovableShelfSideGapMm');
    checkedRules.push('minRemovableShelfSideGapMm');
    for (const s of project.removableShelves ?? []) {
      const gap = nonNegative(s.sideGapMm, 'removable shelf sideGapMm');
      if (toUm(gap, true) < toUm(minGap, true)) {
        issues.push({
          scope: 'shop-profile',
          code: 'REMOVABLE_SHELF_GAP_TOO_SMALL',
          id: s.id,
          sideGapMm: gap,
          minRemovableShelfSideGapMm: minGap
        });
      }
    }
  }

  if (shopProfile.maxUnsupportedShelfSpanMm !== undefined) {
    const rules = shopProfile.maxUnsupportedShelfSpanMm;
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
      throw new TypeError('Expected thickness-to-span map for maxUnsupportedShelfSpanMm');
    }
    const limits = new Map();
    for (const [key, value] of Object.entries(rules)) {
      if (!/^\d+(?:\.\d{1,3}0*)?$/.test(key)) throw new TypeError('Invalid shelf thickness key');
      const thickness = toUm(Number(key)), limit = toUm(value);
      if (limits.has(thickness) && limits.get(thickness) !== limit) {
        throw new TypeError('Conflicting maxUnsupportedShelfSpanMm limits for ' + thickness / 1000 + ' mm');
      }
      limits.set(thickness, limit);
    }
    checkedRules.push('maxUnsupportedShelfSpanMm');
    for (const s of project.shelves ?? []) {
      const span = positive(s.spanMm, 'shelf spanMm');
      const limit = limits.get(toUm(s.coreMm));
      if (limit === undefined) {
        issues.push({
          scope: 'shop-profile',
          code: 'UNCONFIGURED_SHELF_THICKNESS_RULE',
          id: s.id,
          coreMm: s.coreMm
        });
      } else if (toUm(span) > limit) {
        issues.push({
          scope: 'shop-profile',
          code: 'UNSUPPORTED_SHELF_SPAN_EXCEEDED',
          id: s.id,
          coreMm: s.coreMm,
          spanMm: span,
          maxSpanMm: limit / 1000
        });
      }
    }
  }

  return { ok: issues.length === 0, checkedRules, issues, unverified };
}

// Unified offline evaluation entry point combining verified GOST standards and optional
// shop ProductionProfile rules. Never asserts physical lab approval or shop release.
export function evaluateProductionCompliance(project, shopProfile = null) {
  if (!project || typeof project !== 'object') throw new TypeError('Expected project object');
  const gostIssues = [];
  const gostWarnings = [];
  const openingGapChecks = [];
  const unverified = [];
  const standardsChecked = [];

  if (Array.isArray(project.overallDimensions) && project.overallDimensions.length) {
    const nominalOnly = project.overallDimensions.some(d => d.actualMm === undefined);
    if (nominalOnly) unverified.push('OVERALL_DIMENSIONS_NOT_MEASURED');
    standardsChecked.push(project.overallDimensions.every(d => d.actualMm === undefined)
      ? 'ГОСТ 16371-2014 п. 5.2.1 (диапазон номиналов)' : 'ГОСТ 16371-2014 п. 5.2.1');
    for (const d of project.overallDimensions) {
      const res = checkOverallDimension(d);
      if (res.issue) gostIssues.push(res.issue);
    }
  }
  if (Array.isArray(project.openingGaps) && project.openingGaps.length) {
    standardsChecked.push('ГОСТ 16371-2014 п. 5.2.2');
    for (const g of project.openingGaps) {
      const res = compareOpeningGap(g,true);
      const {issue, ...comparison} = res;
      const row = {id:g.id ?? 'opening',kind:g.kind,gapMm:g.gapMm,
        ...(g.kind === 'free-seam' ? {referenceOnly:true} : {}),
        ...(res.customSpecApplied ? {basis:g.basis} : {}), ...comparison};
      openingGapChecks.push(row);
      if (res.ok && res.exceedsDefaultGost)
        gostWarnings.push({...row,code:'DEFAULT_GOST_GAP_EXCEEDED',actualMm:g.gapMm,limitMm:res.standardLimitMm});
      if (issue) gostIssues.push(row.referenceOnly ? {...issue,referenceOnly:row.referenceOnly} : issue);
    }
  }
  if (Array.isArray(project.warpageChecks) && project.warpageChecks.length) {
    standardsChecked.push('ГОСТ 16371-2014 п. 5.2.3');
    for (const w of project.warpageChecks) {
      const res = checkWarpageLimit(w);
      if (res.regulated && w.measuredMm == null && !unverified.includes('WARPAGE_NOT_MEASURED')) {
        unverified.push('WARPAGE_NOT_MEASURED');
      }
      if (res.regulated && (toUm(w.lengthMm) === 600000 || toUm(w.widthMm) === 600000)) {
        gostWarnings.push({standard:'ГОСТ 16371-2014', clause:'п. 5.2.3', id:w.id ?? 'panel',
          code:'REVIEW_WARPAGE_BOUNDARY', actualMm:600, limitMm:res.limitMm});
      }
      if (res.issue) gostIssues.push(res.issue);
    }
  }
  if (Array.isArray(project.glassShelves) && project.glassShelves.length) {
    standardsChecked.push('ГОСТ 16371-2014 п. 5.2.8');
    for (const s of project.glassShelves) {
      const res = checkGlassShelfThickness(s);
      if (res.issue) gostIssues.push(res.issue);
    }
  }
  if (Array.isArray(project.shelfDeflections) && project.shelfDeflections.length) {
    standardsChecked.push('ГОСТ 16371-2014 / ГОСТ 19882');
    for (const s of project.shelfDeflections) {
      const res = checkShelfDeflection(s);
      if (res.issue) gostIssues.push(res.issue);
    }
  }
  if (Array.isArray(project.compartments) && project.compartments.length) {
    standardsChecked.push('ГОСТ 13025.1-85');
    for (const c of project.compartments) {
      const res = checkStorageCompartment(c);
      gostIssues.push(...res.issues);
    }
  }
  if (project.kitchenMeasurements?.length) {
    standardsChecked.push('ГОСТ 13025.1-85 табл. 6 (проект)');
    for (const unit of project.kitchenMeasurements) {
      gostWarnings.push(...functionalDimensions(unit, true).issues);
    }
  }
  if (Array.isArray(project.drawingScales) && project.drawingScales.length) {
    standardsChecked.push('ГОСТ 2.302-68');
    for (const entry of project.drawingScales) {
      const scale = typeof entry === 'string' ? entry : entry?.scale;
      const id = typeof entry === 'string' ? 'drawing' : (entry?.id ?? 'drawing');
      if (!isStandardDrawingScale(scale)) {
        gostIssues.push({
          standard: 'ГОСТ 2.302-68',
          clause: 'ГОСТ 2.302-68 (ряды масштабов)',
          code: 'NON_STANDARD_DRAWING_SCALE',
          id,
          scale
        });
      }
    }
  }

  let shopResult = { ok: true, checkedRules: [], issues: [] };
  if (shopProfile === null) {
    unverified.push('SHOP_PROFILE_NOT_CONFIGURED');
  } else {
    shopResult = checkShopProductionProfile(project, shopProfile);
    unverified.push(...shopResult.unverified);
  }
  if (!standardsChecked.length) unverified.push('NO_GOST_CHECKS_SUPPLIED');

  return {
    ok: gostIssues.length === 0 && shopResult.ok,
    standardsChecked,
    shopRulesChecked: shopResult.checkedRules,
    ...(openingGapChecks.length ? {openingGapChecks} : {}),
    gostIssues,
    gostWarnings,
    shopIssues: shopResult.issues,
    unverified,
    productionApproved: false,
    engineeringApproved: false
  };
}
