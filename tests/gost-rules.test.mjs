import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gost16371DimensionToleranceMm,
  checkOverallDimension,
  checkOpeningGap,
  checkWarpageLimit,
  checkGlassShelfThickness,
  checkShelfDeflection,
  checkStorageCompartment,
  isStandardDrawingScale,
  checkShopProductionProfile,
  evaluateProductionCompliance
} from '../scripts/gost-rules.mjs';
import { property } from '../fixtures/property.mjs';

test('enforces GOST 16371-2014 Table 1 overall dimension tolerances and upper range limit', () => {
  assert.equal(gost16371DimensionToleranceMm(2000), 4);
  assert.equal(gost16371DimensionToleranceMm(2000.5), 5);
  assert.equal(gost16371DimensionToleranceMm(3150), 5);
  assert.equal(gost16371DimensionToleranceMm(3151), 8);
  assert.equal(gost16371DimensionToleranceMm(5000), 8);
  assert.equal(gost16371DimensionToleranceMm(5001), 12);
  assert.equal(gost16371DimensionToleranceMm(8000), 12);
  assert.equal(gost16371DimensionToleranceMm(8001), null);

  assert.equal(checkOverallDimension({ id: 'w', nominalMm: 2000, actualMm: 2004 }).ok, true);
  const bad = checkOverallDimension({ id: 'w', nominalMm: 2000, actualMm: 2004.1 });
  assert.equal(bad.ok, false);
  assert.equal(bad.issue.code, 'DIMENSION_DEVIATION_EXCEEDED');

  const outOfRange = checkOverallDimension({ id: 'wall', nominalMm: 8500, actualMm: 8500 });
  assert.equal(outOfRange.ok, false);
  assert.equal(outOfRange.issue.code, 'DIMENSION_ABOVE_TABLE_RANGE');
});

test('enforces GOST 16371-2014 clause 5.2.2 door and inset-drawer opening gap limits', () => {
  assert.equal(checkOpeningGap({ kind: 'door', gapMm: 2.0 }).ok, true);
  const wideDoor = checkOpeningGap({ id: 'd1', kind: 'door', gapMm: 2.1 });
  assert.equal(wideDoor.ok, false);
  assert.equal(wideDoor.issue.code, 'OPENING_GAP_EXCEEDED');

  assert.equal(checkOpeningGap({ kind: 'inset-drawer', gapMm: 1.5 }).ok, true);
  const wideDrawer = checkOpeningGap({ id: 'dr1', kind: 'inset-drawer', gapMm: 1.6 });
  assert.equal(wideDrawer.ok, false);
  assert.equal(wideDrawer.issue.code, 'OPENING_GAP_EXCEEDED');

  const customOk = checkOpeningGap({ kind: 'door', gapMm: 3.0, customSpecMaxMm: 3.0 });
  assert.equal(customOk.ok, true);
  assert.equal(customOk.customSpecApplied, true);
  assert.equal(customOk.exceedsDefaultGost, true);

  const negative = checkOpeningGap({ kind: 'door', gapMm: -0.5 });
  assert.equal(negative.ok, false);
  assert.equal(negative.issue.code, 'NEGATIVE_OPENING_GAP');
});

test('enforces GOST 16371-2014 warpage, glass shelf thickness and deflection rules', () => {
  assert.equal(checkWarpageLimit({ category: 'door', lengthMm: 500, widthMm: 300, measuredMm: 5 }).regulated, false);
  assert.equal(checkWarpageLimit({ category: 'door', lengthMm: 550, widthMm: 450, measuredMm: 0.2 }).ok, true);
  assert.equal(checkWarpageLimit({ category: 'door', lengthMm: 550, widthMm: 450, measuredMm: 0.3 }).ok, false);
  assert.equal(checkWarpageLimit({ category: 'door', lengthMm: 2000, widthMm: 450, measuredMm: 1.2 }).ok, true);
  assert.equal(checkWarpageLimit({ category: 'panel', lengthMm: 800, widthMm: 700, measuredMm: 3.6 }).ok, false);

  assert.equal(checkGlassShelfThickness({ spanMm: 500, thicknessMm: 4 }).ok, true);
  assert.equal(checkGlassShelfThickness({ spanMm: 501, thicknessMm: 4 }).ok, false);
  assert.equal(checkGlassShelfThickness({ spanMm: 650, thicknessMm: 5 }).ok, true);
  assert.equal(checkGlassShelfThickness({ spanMm: 800, thicknessMm: 5 }).ok, false);
  assert.equal(checkGlassShelfThickness({ spanMm: 800, thicknessMm: 5, intermediateSupports: true }).ok, true);
  assert.equal(checkGlassShelfThickness({ spanMm: 800, thicknessMm: 6 }).ok, true);
  assert.equal(checkGlassShelfThickness({ spanMm: 950, thicknessMm: 8 }).issue.code, 'GLASS_SHELF_SPAN_ABOVE_TABLE');

  assert.equal(checkShelfDeflection({ spanMm: 800, measuredDeflectionMm: 4.0 }).ok, true);
  assert.equal(checkShelfDeflection({ spanMm: 800, measuredDeflectionMm: 4.01 }).ok, false);
});

test('enforces GOST 13025.1-85 functional dimensions across clothing, linen, books, dishes, drawers and kitchens', () => {
  const wardrobeOk = checkStorageCompartment({
    type: 'long-clothing',
    depthMm: 560,
    railToBottomMm: 1400,
    railToTopShelfMm: 50,
    railHeightFromFloorMm: 1900
  });
  assert.equal(wardrobeOk.ok, true);

  const shallowWardrobe = checkStorageCompartment({
    type: 'long-clothing',
    depthMm: 559,
    railToBottomMm: 1400,
    railToTopShelfMm: 45,
    railHeightFromFloorMm: 1950
  });
  assert.equal(shallowWardrobe.ok, false);
  assert.deepEqual(shallowWardrobe.issues.map(i => i.field).sort(), ['depthMm', 'railHeightFromFloorMm', 'railToTopShelfMm']);

  assert.equal(checkStorageCompartment({
    type: 'short-clothing',
    depthMm: 560,
    railToBottomMm: 900,
    railHeightFromFloorMm: 2100,
    hasPantograph: true
  }).ok, true);

  assert.equal(checkStorageCompartment({ type: 'bed-linen', widthMm: 400, depthMm: 460, shelfClearHeightMm: 170 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'bed-linen', widthMm: 460, depthMm: 400, shelfClearHeightMm: 170 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'bed-linen', widthMm: 450, depthMm: 450 }).ok, false);

  assert.equal(checkStorageCompartment({ type: 'other-linen', widthMm: 400, depthMm: 300 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'books', depthMm: 250, shelfClearHeightMm: 300 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'books', depthMm: 250, shelfClearHeightMm: 150, horizontalAlbums: true }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'books', depthMm: 450, shelfClearHeightMm: 300 }).ok, false);

  assert.equal(checkStorageCompartment({ type: 'dishes-large', depthMm: 280, shelfClearHeightMm: 250 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'dishes-small', depthMm: 120, shelfClearHeightMm: 150 }).ok, false);
  assert.equal(checkStorageCompartment({ type: 'cutlery-drawer', lengthMm: 260, heightMm: 50 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'table-linen-drawer', lengthMm: 360, depthMm: 260, heightMm: 74 }).ok, false);
  assert.equal(checkStorageCompartment({ type: 'hat-compartment', depthMm: 240 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'kitchen-base', depthMm: 460, worktopHeightMm: 860, plinthSetbackMm: 50 }).ok, true);
  assert.equal(checkStorageCompartment({ type: 'kitchen-wall', depthMm: 269 }).ok, false);
  assert.throws(() => checkStorageCompartment({ type: 'unknown' }));
});

test('validates ESKD GOST 2.302-68 drawing scales and rejects non-standard ratios', () => {
  for (const good of ['1:1', '1:2', '1:2,5', '1:5', '1:10', '1:20', '1:25', '2:1', '2,5:1', '10:1']) {
    assert.equal(isStandardDrawingScale(good), true, good);
  }
  for (const bad of ['1:3', '1:8', '1:12', '3:1', '1:0', '', null, 25]) {
    assert.equal(isStandardDrawingScale(bad), false, String(bad));
  }
});

test('separates caller-supplied shop ProductionProfile checks from GOST norms and leaves missing profiles unverified', () => {
  const project = {
    overallDimensions: [{ id: 'W', nominalMm: 2400, actualMm: 2402 }],
    openingGaps: [{ id: 'door-1', kind: 'door', gapMm: 2.0 }],
    drawingScales: [{ id: 'sheet-1', scale: '1:25' }],
    panels: [
      { id: 'side-1', lengthMm: 2600, widthMm: 400, coreMm: 16, frontVeneerMm: 0.5, backVeneerMm: 0.5, edgeBanded: true },
      { id: 'trim-wide', lengthMm: 3100, widthMm: 300, coreMm: 15, frontVeneerMm: 0.5, backVeneerMm: 0.5, edgeBanded: true },
      { id: 'strip-small', lengthMm: 500, widthMm: 45, coreMm: 16, edgeBanded: true }
    ],
    removableShelves: [{ id: 'shelf-1', sideGapMm: 0 }],
    shelves: [{ id: 'open-shelf', coreMm: 16, spanMm: 950 }]
  };

  const withoutShop = evaluateProductionCompliance(project, null);
  assert.equal(withoutShop.ok, true);
  assert.equal(withoutShop.productionApproved, false);
  assert.equal(withoutShop.engineeringApproved, false);
  assert.ok(withoutShop.unverified.includes('SHOP_PROFILE_NOT_CONFIGURED'));

  const shopProfile = {
    allowedCoreThicknessesMm: [16, 18, 19, 22, 25],
    maxSheetLengthMm: 2800,
    maxSheetWidthMm: 2070,
    minEdgeBandablePartMm: 60,
    minRemovableShelfSideGapMm: 1.0,
    maxUnsupportedShelfSpanMm: { '16': 800, '22': 1000 }
  };
  const withShop = evaluateProductionCompliance(project, shopProfile);
  assert.equal(withShop.ok, false);
  assert.deepEqual(withShop.gostIssues, []);
  const codes = withShop.shopIssues.map(i => i.code);
  assert.ok(codes.includes('NON_STANDARD_CORE_THICKNESS'));
  assert.ok(codes.includes('PANEL_EXCEEDS_RAW_SHEET'));
  assert.ok(codes.includes('PART_BELOW_EDGEBANDER_MIN'));
  assert.ok(codes.includes('REMOVABLE_SHELF_GAP_TOO_SMALL'));
  assert.ok(codes.includes('UNSUPPORTED_SHELF_SPAN_EXCEEDED'));
  assert.equal(withShop.productionApproved, false);

  const missingThicknessRule = checkShopProductionProfile(
    { shelves: [{ id: 's1', coreMm: 19, spanMm: 600 }] },
    { maxUnsupportedShelfSpanMm: { '16': 800 } }
  );
  assert.equal(missingThicknessRule.ok, false);
  assert.equal(missingThicknessRule.issues[0].code, 'UNCONFIGURED_SHELF_THICKNESS_RULE');
});

test('property: seeded GOST 16371-2014 dimension, gap and shelf checks preserve exact boundaries', () => {
  property('gost-16371-boundaries', 48, r => {
    const nominal = r.int(100, 8000);
    const tol = gost16371DimensionToleranceMm(nominal);
    assert.ok(tol === 4 || tol === 5 || tol === 8 || tol === 12);
    assert.equal(checkOverallDimension({ nominalMm: nominal, actualMm: nominal + tol }).ok, true);
    assert.equal(checkOverallDimension({ nominalMm: nominal, actualMm: nominal + tol + 0.001 }).ok, false);

    const kind = r.pick(['door', 'inset-drawer']);
    const limit = kind === 'door' ? 2.0 : 1.5;
    assert.equal(checkOpeningGap({ kind, gapMm: limit }).ok, true);
    assert.equal(checkOpeningGap({ kind, gapMm: limit + 0.001 }).ok, false);

    const span = r.int(200, 1800);
    const maxDef = Math.round((span / 1000) * 5 * 1000) / 1000;
    assert.equal(checkShelfDeflection({ spanMm: span, measuredDeflectionMm: maxDef }).ok, true);
    assert.equal(checkShelfDeflection({ spanMm: span, measuredDeflectionMm: maxDef + 0.001 }).ok, false);
  });
});

test('property: seeded GOST 13025.1-85 storage compartments reject any sub-minimum clearance', () => {
  property('gost-13025-compartments', 48, r => {
    const extra = r.int(0, 200);
    assert.equal(checkStorageCompartment({
      type: 'long-clothing',
      depthMm: 560 + extra,
      railToBottomMm: 1400 + extra,
      railToTopShelfMm: 50 + r.int(0, 50),
      railHeightFromFloorMm: 1900 - r.int(0, 200)
    }).ok, true);
    assert.equal(checkStorageCompartment({
      type: 'long-clothing',
      depthMm: 560 - r.int(1, 50),
      railToBottomMm: 1400 + extra
    }).ok, false);

    const dishDepth = r.int(280, 450);
    const dishHeight = r.int(250, 390);
    assert.equal(checkStorageCompartment({ type: 'dishes-large', depthMm: dishDepth, shelfClearHeightMm: dishHeight }).ok, true);
    assert.equal(checkStorageCompartment({ type: 'dishes-large', depthMm: 279, shelfClearHeightMm: dishHeight }).ok, false);
  });
});
