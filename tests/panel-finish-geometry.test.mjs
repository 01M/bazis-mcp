import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveVeneeredThickness,
  verifyMitreBevelMesh,
  verifyMirroredBevelSeparation
} from '../scripts/panel-finish-geometry.mjs';
import { property } from '../fixtures/property.mjs';

// Construct exact 45-degree bevel face triangles plus intact interior corners in local
// coordinates shifted by -coreOffsetZMm (matching BAZIS panel-local Z when back veneer exists).
function bevelMesh({ w, h, t, cut, coreOffsetZMm = 0, uncutBackCornerMm = 0 }) {
  const { axis, max, high } = cut;
  const span = axis === 0 ? h : w;
  const edge = max ? (axis === 0 ? w : h) : 0;
  const inset = max ? edge - t : t;
  const backEdge = max ? 0 : (axis === 0 ? w : h);

  const mk = (s, along, z) => {
    const p = [0, 0, z - coreOffsetZMm];
    p[1 - axis] = s;
    p[axis] = along;
    return p;
  };

  const zAtEdge = high ? 0 : t;
  const zAtInset = high ? t : 0;
  const a0 = mk(0, edge, zAtEdge);
  const a1 = mk(span, edge, zAtEdge);
  const b0 = mk(0, inset, zAtInset);
  const b1 = mk(span, inset, zAtInset);
  const back0 = mk(0, backEdge, zAtEdge);
  const back1 = mk(span, backEdge, zAtInset);

  const tris = [
    a0, a1, b1,
    a0, b1, b0,
    a0, back0, back1
  ];

  if (uncutBackCornerMm > 0) {
    // Reproduces the BAZIS API 9 AddPlastic+AddCut residual back-veneer corner vertex
    // lying behind the 45-degree plane while leaving the projected bevel area unchanged.
    const zBad = high ? uncutBackCornerMm : t - uncutBackCornerMm;
    tris.push(a0, mk(0, edge, zBad), mk(span, edge, zBad));
  }
  return tris;
}

test('resolves micrometre-exact veneered thickness and flags non-standard core substrates', () => {
  const shopCores = [16, 18, 19, 22, 25];
  const standard = resolveVeneeredThickness({
    coreMm: 16,
    frontVeneerMm: 0.5,
    backVeneerMm: 0.5,
    allowedCoreThicknessesMm: shopCores
  });
  assert.deepEqual(standard, {
    coreMm: 16,
    frontVeneerMm: 0.5,
    backVeneerMm: 0.5,
    finishedMm: 17,
    coreOffsetZMm: 0.5,
    standardCore: true
  });

  const calibrated15 = resolveVeneeredThickness({
    coreMm: 15,
    frontVeneerMm: 0.5,
    backVeneerMm: 0.5,
    allowedCoreThicknessesMm: shopCores
  });
  assert.equal(calibrated15.finishedMm, 16);
  assert.equal(calibrated15.standardCore, false);

  const calibrated23 = resolveVeneeredThickness({
    coreMm: 23,
    frontVeneerMm: 0.5,
    backVeneerMm: 0.5,
    allowedCoreThicknessesMm: shopCores
  });
  assert.equal(calibrated23.finishedMm, 24);
  assert.equal(calibrated23.standardCore, false);

  assert.throws(() => resolveVeneeredThickness({ coreMm: 0, frontVeneerMm: 0.5 }));
  assert.throws(() => resolveVeneeredThickness({ coreMm: 16, frontVeneerMm: -0.5 }));
  assert.throws(() => resolveVeneeredThickness({ coreMm: 16, allowedCoreThicknessesMm: [] }));
});

test('catches an uncut back-veneer corner even when projected 45-degree bevel area matches', () => {
  const cut = { axis: 1, max: false, high: true };
  const intact = bevelMesh({ w: 800, h: 300, t: 16, cut, coreOffsetZMm: 0.5 });
  const ok = verifyMitreBevelMesh(intact, { sizeMm: [800, 300, 16], cuts: [cut], coreOffsetZMm: 0.5 });
  assert.equal(ok.ok, true);
  assert.equal(ok.checks[0].projectedAreaMm2, 800 * 16);

  const residual = bevelMesh({ w: 800, h: 300, t: 16, cut, coreOffsetZMm: 0.5, uncutBackCornerMm: 0.5 });
  const bad = verifyMitreBevelMesh(residual, { sizeMm: [800, 300, 16], cuts: [cut], coreOffsetZMm: 0.5 });
  assert.equal(bad.ok, false);
  assert.equal(bad.checks[0].projectedAreaMm2, 800 * 16);
  assert.ok(bad.issues.some(i => i.code === 'UNCUT_BEVEL_CORNER' && Math.abs(i.minDistMm - 15.5) < 1e-6));
});

test('detects incomplete bevel area and missing bevel endpoints', () => {
  const cut = { axis: 1, max: false, high: false };
  const partial = bevelMesh({ w: 500, h: 200, t: 16, cut }).slice(3); // drops first bevel triangle
  const res = verifyMitreBevelMesh(partial, { sizeMm: [500, 200, 16], cuts: [cut] });
  assert.equal(res.ok, false);
  assert.ok(res.issues.some(i => i.code === 'INCOMPLETE_BEVEL_AREA'));
  assert.ok(res.issues.some(i => i.code === 'MISSING_BEVEL_ENDPOINT'));
});

test('requires distinct frontFace and distinct ArtPos for opposite-bevel mirrored panels', () => {
  const ok = verifyMirroredBevelSeparation([
    {
      first: { id: 'trim-bottom', artPos: '29', frontFace: 0, bevelHigh: true },
      second: { id: 'trim-top', artPos: '33', frontFace: 1, bevelHigh: false }
    }
  ]);
  assert.equal(ok.ok, true);

  const collapsedPos = verifyMirroredBevelSeparation([
    {
      first: { id: 'trim-bottom', artPos: '29', frontFace: 0, bevelHigh: true },
      second: { id: 'trim-top', artPos: '29', frontFace: 1, bevelHigh: false }
    }
  ]);
  assert.equal(collapsedPos.ok, false);
  assert.ok(collapsedPos.issues.some(i => i.code === 'COLLAPSED_ART_POS'));

  const sameFace = verifyMirroredBevelSeparation([
    {
      first: { id: 'trim-bottom', artPos: '29', frontFace: 0, bevelHigh: true },
      second: { id: 'trim-top', artPos: '33', frontFace: 0, bevelHigh: false }
    }
  ]);
  assert.equal(sameFace.ok, false);
  assert.ok(sameFace.issues.some(i => i.code === 'IDENTICAL_FRONT_FACE'));

  assert.throws(() => verifyMirroredBevelSeparation([
    {
      first: { id: 'a', artPos: '1', frontFace: 0, bevelHigh: true },
      second: { id: 'b', artPos: '2', frontFace: 1, bevelHigh: true }
    }
  ]));
});

test('property: all four bevel sides and veneer offsets pass intact and fail on uncut corners', () => {
  property('mitre-bevel-mesh', 48, r => {
    const w = r.int(120, 2000);
    const h = r.int(120, 1000);
    const core = r.pick([16, 18, 19, 22]);
    const veneer = r.pick([0, 0.5, 0.6]);
    const thickness = resolveVeneeredThickness({ coreMm: core, frontVeneerMm: veneer, backVeneerMm: veneer });
    const cut = { axis: r.pick([0, 1]), max: r.pick([false, true]), high: r.pick([false, true]) };
    const clean = bevelMesh({ w, h, t: thickness.finishedMm, cut, coreOffsetZMm: thickness.coreOffsetZMm });
    const ok = verifyMitreBevelMesh(clean, {
      sizeMm: [w, h, thickness.finishedMm],
      cuts: [cut],
      coreOffsetZMm: thickness.coreOffsetZMm
    });
    assert.equal(ok.ok, true);

    const uncut = bevelMesh({
      w, h, t: thickness.finishedMm, cut,
      coreOffsetZMm: thickness.coreOffsetZMm,
      uncutBackCornerMm: veneer > 0 ? veneer : 0.2
    });
    const bad = verifyMitreBevelMesh(uncut, {
      sizeMm: [w, h, thickness.finishedMm],
      cuts: [cut],
      coreOffsetZMm: thickness.coreOffsetZMm
    });
    assert.equal(bad.ok, false);
    assert.ok(bad.issues.some(i => i.code === 'UNCUT_BEVEL_CORNER'));
  });
});
