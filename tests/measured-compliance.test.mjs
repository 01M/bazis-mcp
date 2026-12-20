import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMeasuredCompliance } from '../scripts/measured-compliance.mjs';
import { property } from '../fixtures/property.mjs';

function syntheticMeasuredPlan({
  width = 2400,
  height = 2400,
  depth = 400,
  shelfSpan = 900,
  coreMm = 16,
  sideHeight = 2400
} = {}) {
  return {
    source: 'synthetic measured plan',
    width,
    height,
    depth,
    transfer: [
      {
        id: 'run-a/main',
        layout: {
          blockOriginMm: [0, 0, 20],
          placements: [
            { panelId: 'side-left', faceSizeMm: [380, sideHeight, coreMm] },
            { panelId: 'side-right', faceSizeMm: [380, sideHeight, coreMm] },
            { panelId: 'bottom', faceSizeMm: [shelfSpan, 380, coreMm] },
            { panelId: 'top', faceSizeMm: [shelfSpan, 380, coreMm] },
            { panelId: 'shelf-1', faceSizeMm: [shelfSpan, 360, coreMm] }
          ]
        }
      }
    ]
  };
}

test('checks overall measured dimensions against GOST 16371-2014 and flags unconfigured shop profile', () => {
  const okPlan = evaluateMeasuredCompliance(syntheticMeasuredPlan());
  assert.equal(okPlan.ok, true);
  assert.equal(okPlan.derivedPanels, 5);
  assert.equal(okPlan.derivedShelves, 1);
  assert.equal(okPlan.productionApproved, false);
  assert.equal(okPlan.engineeringApproved, false);
  assert.ok(okPlan.unverified.includes('SHOP_PROFILE_NOT_CONFIGURED'));

  const wide = evaluateMeasuredCompliance(syntheticMeasuredPlan({ width: 8500 }));
  assert.equal(wide.ok, false);
  assert.ok(wide.gostIssues.some(i => i.code === 'DIMENSION_ABOVE_TABLE_RANGE' && i.id === 'overall-width'));
});

test('extracts measured panels and shelves for caller-supplied shop ProductionProfile checks', () => {
  const shopProfile = {
    allowedCoreThicknessesMm: [16, 18, 19, 22, 25],
    maxSheetLengthMm: 2800,
    maxSheetWidthMm: 2070,
    maxUnsupportedShelfSpanMm: { '16': 800, '22': 1000 }
  };

  const overSpan = evaluateMeasuredCompliance(syntheticMeasuredPlan({ shelfSpan: 900, coreMm: 16 }), { shopProfile });
  assert.equal(overSpan.ok, false);
  assert.ok(overSpan.shopIssues.some(i => i.code === 'UNSUPPORTED_SHELF_SPAN_EXCEEDED' && i.id === 'run-a/main/shelf-1'));

  const nonStandardCore = evaluateMeasuredCompliance(
    syntheticMeasuredPlan({ shelfSpan: 700, coreMm: 15, sideHeight: 2900 }),
    { shopProfile: { ...shopProfile, maxUnsupportedShelfSpanMm: { '15': 800, '16': 800 } } }
  );
  assert.equal(nonStandardCore.ok, false);
  assert.ok(nonStandardCore.shopIssues.some(i => i.code === 'NON_STANDARD_CORE_THICKNESS'));
  assert.ok(nonStandardCore.shopIssues.some(i => i.code === 'PANEL_EXCEEDS_RAW_SHEET'));

  const compliant = evaluateMeasuredCompliance(syntheticMeasuredPlan({ shelfSpan: 750, coreMm: 16 }), { shopProfile });
  assert.equal(compliant.ok, true);
  assert.deepEqual(compliant.gostIssues, []);
  assert.deepEqual(compliant.shopIssues, []);
});

test('property: seeded measured plans preserve derived panel and shelf compliance boundaries', () => {
  property('measured-compliance-projection', 48, r => {
    const span = r.int(300, 1200);
    const maxSpan = r.int(400, 1000);
    const height = r.int(600, 2600);
    const shopProfile = {
      allowedCoreThicknessesMm: [16, 18],
      maxSheetLengthMm: 2800,
      maxSheetWidthMm: 2070,
      maxUnsupportedShelfSpanMm: { '16': maxSpan }
    };
    const res = evaluateMeasuredCompliance(syntheticMeasuredPlan({
      width: Math.max(span + 32, 600),
      height,
      sideHeight: height,
      shelfSpan: span,
      coreMm: 16
    }), { shopProfile });
    assert.equal(res.derivedPanels, 5);
    assert.equal(res.derivedShelves, 1);
    assert.equal(res.ok, span <= maxSpan);
    assert.equal(res.productionApproved, false);
  });
});

test('rejects malformed measured plans and incomplete placement records', () => {
  assert.throws(() => evaluateMeasuredCompliance(null));
  assert.throws(() => evaluateMeasuredCompliance({ width: 0, height: 800, depth: 400, transfer: [] }));
  assert.throws(() => evaluateMeasuredCompliance({
    width: 800, height: 800, depth: 400,
    transfer: [{ id: 'a/b', layout: { placements: [{ panelId: 'shelf-1', faceSizeMm: [500, 300] }] } }]
  }));
});
