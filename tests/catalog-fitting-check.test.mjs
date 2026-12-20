import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCatalogFittingMesh, verifyCatalogFittingPlacement } from '../scripts/catalog-fitting-check.mjs';
import { property } from '../fixtures/property.mjs';

function segmentTriangles(origin, axisIndex, sign, along0, along1, radius, segments = 8) {
  const u = (axisIndex + 1) % 3;
  const w = (axisIndex + 2) % 3;
  const point = (along, angle) => {
    const p = origin.slice();
    p[axisIndex] += sign * along;
    p[u] += radius * Math.cos(angle);
    p[w] += radius * Math.sin(angle);
    return p;
  };
  const tris = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (2 * Math.PI * i) / segments;
    const a1 = (2 * Math.PI * (i + 1)) / segments;
    const p00 = point(along0, a0);
    const p01 = point(along0, a1);
    const p10 = point(along1, a0);
    const p11 = point(along1, a1);
    tris.push(p00, p01, p11, p00, p11, p10);
  }
  return tris;
}

function buildCollaredPin({
  at = [0, 2.5, 0],
  axisIndex = 0,
  sign = -1,
  shankDepth = 8,
  shankRadius = 2.5,
  collarThickness = 1,
  collarRadius = 3.5,
  projection = 9
} = {}) {
  const tris = [
    ...segmentTriangles(at, axisIndex, sign, 0, shankDepth, shankRadius),
    ...(collarThickness > 0 ? segmentTriangles(at, axisIndex, sign, -collarThickness, 0, collarRadius) : []),
    ...segmentTriangles(at, axisIndex, sign, -projection, -collarThickness, shankRadius)
  ];
  const axis = [0, 0, 0];
  axis[axisIndex] = sign;
  return { vertices: tris, nativeHole: { at, axis, d: shankRadius * 2, t: shankDepth + 1 } };
}

test('measures physical shank, projection and stepped collar relative to native hole datum', () => {
  const pin = buildCollaredPin();
  const metrics = analyzeCatalogFittingMesh(pin.vertices, pin.nativeHole);
  assert.ok(Math.abs(metrics.depthMm - 8) < 1e-6);
  assert.ok(Math.abs(metrics.projectionMm - 9) < 1e-6);
  assert.ok(Math.abs(metrics.shaftDiameterMm - 5) < 1e-6);
  assert.ok(Math.abs(metrics.collarDiameterMm - 7) < 1e-6);
  assert.ok(Math.abs(metrics.collarThicknessMm - 1) < 1e-6);

  const bolt = {
    vertices: [
      ...segmentTriangles([10, 20, 30], 2, -1, 0, 15, 3.9),
      ...segmentTriangles([10, 20, 30], 2, -1, -2, 0, 7)
    ],
    nativeHole: { at: [10, 20, 30], axis: [0, 0, -1], d: 8, t: 17 }
  };
  const boltMetrics = analyzeCatalogFittingMesh(bolt.vertices, bolt.nativeHole);
  assert.ok(Math.abs(boltMetrics.depthMm - 15) < 1e-6);
  assert.ok(Math.abs(boltMetrics.projectionMm - 2) < 1e-6);
  assert.ok(Math.abs(boltMetrics.collarDiameterMm - 14) < 1e-6);
  assert.ok(Math.abs(boltMetrics.collarThicknessMm - 2) < 1e-6);
});

test('rejects insufficient collar clearance on zero-gap shelf and accepts explicit gap', () => {
  const pin = buildCollaredPin({ collarThickness: 1, collarRadius: 3.5 });
  const zeroGap = verifyCatalogFittingPlacement({
    ...pin,
    expectedBore: { d: 5, t: 10 },
    collarClearanceMm: 0
  });
  assert.equal(zeroGap.ok, false);
  assert.ok(zeroGap.issues.some(i => i.code === 'COLLAR_CLEARANCE_INSUFFICIENT'));

  const exactTouch = verifyCatalogFittingPlacement({
    ...pin,
    expectedBore: { d: 5, t: 10 },
    collarClearanceMm: 1
  });
  assert.equal(exactTouch.ok, false);
  assert.ok(exactTouch.issues.some(i => i.code === 'COLLAR_CLEARANCE_INSUFFICIENT'));

  const withGap = verifyCatalogFittingPlacement({
    ...pin,
    expectedBore: { d: 5, t: 10 },
    collarClearanceMm: 1.25
  });
  assert.equal(withGap.ok, true);
  assert.deepEqual(withGap.issues, []);

  const collarless = buildCollaredPin({ collarThickness: 0 });
  const flush = verifyCatalogFittingPlacement({
    ...collarless,
    expectedBore: { d: 5, t: 10 },
    collarClearanceMm: 0
  });
  assert.equal(flush.ok, true);
});

test('rejects mesh intrusion into foreign panels while permitting declared bore clearance', () => {
  const pin = buildCollaredPin({ at: [17, 100, 50], axisIndex: 0, sign: -1 });
  const collidingShelf = { id: 'shelf-zero-gap', min: [17, 95, 20], max: [400, 112, 80], holes: [] };
  const bad = verifyCatalogFittingPlacement({
    ...pin,
    expectedBore: { d: 5, t: 10 },
    foreignPanels: [collidingShelf]
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.some(i => i.code === 'FOREIGN_PANEL_COLLISION' && i.panelId === 'shelf-zero-gap'));

  const clearShelf = { id: 'shelf-above', min: [18.25, 102.5, 20], max: [400, 119.5, 80], holes: [] };
  const ok = verifyCatalogFittingPlacement({
    ...pin,
    expectedBore: { d: 5, t: 10 },
    collarClearanceMm: 1.25,
    foreignPanels: [clearShelf]
  });
  assert.equal(ok.ok, true);
});

test('rejects oversized shaft, excessive shank depth and malformed inputs', () => {
  const pin = buildCollaredPin({ shankDepth: 11, shankRadius: 3 });
  const result = verifyCatalogFittingPlacement({ ...pin, expectedBore: { d: 5, t: 9 } });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some(i => i.code === 'SHAFT_DIAMETER_MISMATCH'));
  assert.ok(result.issues.some(i => i.code === 'SHANK_EXCEEDS_BORE_DEPTH'));

  assert.throws(() => analyzeCatalogFittingMesh([], pin.nativeHole));
  assert.throws(() => analyzeCatalogFittingMesh(pin.vertices, { ...pin.nativeHole, axis: [0, 0, 0] }));
  assert.throws(() => verifyCatalogFittingPlacement({ ...pin, expectedBore: { d: 5, t: 9 }, collarClearanceMm: -1 }));
});

test('property: rotated and translated catalog fittings preserve datum metrics and collar gate', () => {
  property('catalog-fitting-datum', 48, r => {
    const axisIndex = r.int(0, 2);
    const sign = r.pick([-1, 1]);
    const at = [r.int(-200, 200), r.int(-200, 200), r.int(-200, 200)];
    const shankDepth = r.int(6, 15);
    const shankRadius = r.pick([2, 2.5, 4]);
    const collarThickness = r.int(1, 3);
    const collarRadius = shankRadius + r.int(1, 3);
    const projection = collarThickness + r.int(2, 10);
    const fitting = buildCollaredPin({ at, axisIndex, sign, shankDepth, shankRadius, collarThickness, collarRadius, projection });

    const pass = verifyCatalogFittingPlacement({
      ...fitting,
      expectedBore: { d: shankRadius * 2, t: shankDepth + 1 },
      collarClearanceMm: collarThickness + 0.25
    });
    assert.equal(pass.ok, true);
    assert.ok(Math.abs(pass.metrics.depthMm - shankDepth) < 1e-6);
    assert.ok(Math.abs(pass.metrics.collarThicknessMm - collarThickness) < 1e-6);

    const fail = verifyCatalogFittingPlacement({
      ...fitting,
      expectedBore: { d: shankRadius * 2, t: shankDepth + 1 },
      collarClearanceMm: collarThickness - 0.1
    });
    assert.equal(fail.ok, false);
    assert.ok(fail.issues.some(i => i.code === 'COLLAR_CLEARANCE_INSUFFICIENT'));
  });
});
