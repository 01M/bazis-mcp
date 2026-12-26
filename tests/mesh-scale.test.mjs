import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { compositeHingeSite, fittingSite } from '../fixtures/measured-fittings.mjs';
import { meshPanelCollisions, prepareMesh } from '../scripts/mesh-collisions.mjs';
import { validateFittingIntent, verifyFittingEvidence } from '../scripts/measured-fittings.mjs';

const stock = { min: [0, 0, 0], max: [10, 10, 10] };
const bore = { entry: [5, 5, 0], axis: [0, 0, 1], d: 4, t: 5 };
const outside = [[-20, 2, 2], [-25, 4, 1], [-23, 7, 2]];
const crossing = [[-2, 5, 5], [12, 5, 5], [5, 12, 5]];

test('fitting inventory accepts 2048 unique sites and rejects overflow', () => {
  const sites = Array.from({length: 2048}, (_, i) => ({...fittingSite(), id: 'site-' + i}));
  assert.equal(validateFittingIntent(sites).length, 2048);
  assert.throws(() => validateFittingIntent([...sites, fittingSite()]), /invalid fitting list/);
  sites.at(-1).id = sites[0].id;
  assert.throws(() => validateFittingIntent(sites), /duplicate ID/);
});

test('distant meshes still validate every vertex and every panel argument', () => {
  for (const patch of [
    {min: [0, 0, NaN]}, {min: [0, 0, 10]}, {max: [10, Infinity, 10]}, {max: [10, 10]},
    {holes: null}, {holes: Array(1)}, {holes: [bore, {...bore, entry: [0, 1, Infinity]}]},
    {holes: [{...bore, axis: [0, 0, 0]}]}, {holes: [{...bore, d: 0}]}, {holes: [{...bore, t: NaN}]},
    {toleranceMm: 0.00101}, {toleranceMm: -1}, {toleranceMm: NaN}
  ]) {
    assert.throws(() => meshPanelCollisions(outside, {...stock, ...patch}));
  }
  const f = compositeHingeSite();
  const actual = {
    id: f.id, assembly: 'composite', frame: 'global', datumMode: f.datumMode, definitions: f.bores,
    members: f.requiredMemberPatterns.map(name => ({name, kind: 'assembly'})), carrierCount: 1
  };
  const holes = f.bores.map(b => ({...b, fittingId: f.id}));
  for (const last of [[-22, NaN, 0], [-22, 0, Infinity], [-22, 0], [-22, 0, 1, 1], undefined]) {
    const vertices = [...outside, outside[0], outside[1], last];
    assert.throws(() => meshPanelCollisions(vertices, stock), /finite coordinates/);
    // Only the two mating panels are present. No foreign pair can trigger lazy validation.
    const panels = f.panelIds.map(identity => ({identity, worldMinMm: stock.min, worldMaxMm: stock.max}));
    assert.throws(() => verifyFittingEvidence([f], [{panels}], [{...actual, vertices}], holes), /finite coordinates/);
  }
});

test('mesh broad phase preserves crossing triangles and panel limits', () => {
  const points = structuredClone([...outside, ...crossing, ...outside]);
  const hits = prepareMesh(points);
  assert.deepEqual(hits(stock), [1]);
  assert.deepEqual(meshPanelCollisions(crossing, stock), [0]);
  points[3][0] = 20;
  points[5][0] = 15;
  assert.deepEqual(hits(stock), [1]);
  assert.deepEqual(meshPanelCollisions(points, stock), []);
  const nearFace = [[1, 1, 0], [2, 1, 0], [1, 2, Math.fround(0.00005)]];
  assert.deepEqual(meshPanelCollisions(nearFace, stock), [0]);
  assert.deepEqual(meshPanelCollisions(nearFace, {...stock, toleranceMm: 1e-4}), []);
});

// Exhaustive six-plane clipping oracle, with no mesh or triangle rejection.
function exhaustive(vertices, {min, max, holes, toleranceMm: eps}) {
  const hits = [];
  for (let i = 0; i < vertices.length; i += 3) {
    let poly = vertices.slice(i, i + 3);
    for (let k = 0; k < 3; k++) {
      for (const side of [1, -1]) {
        const plane = (side > 0 ? min : max)[k];
        const clipped = [];
        for (let j = 0; j < poly.length; j++) {
          const p = poly.at(j - 1), q = poly[j];
          const a = side * (p[k] - plane), b = side * (q[k] - plane);
          if ((a < 0) !== (b < 0)) {
            clipped.push(p.map((x, d) => k === d ? plane : x + (q[d] - x) * a / (a - b)));
          }
          if (b >= 0) clipped.push(q);
        }
        poly = clipped;
      }
    }
    if (!poly.length || [min, max].some(face =>
      face.some((x, k) => poly.every(p => Math.abs(p[k] - x) <= eps)))) continue;
    if (!holes.some(({entry, axis, d, t}) => {
      const unit = axis.map(x => x / Math.hypot(...axis));
      return poly.every(p => {
        const v = p.map((x, k) => x - entry[k]);
        const depth = v[0] * unit[0] + v[1] * unit[1] + v[2] * unit[2];
        return depth >= -eps && depth <= t + eps &&
          Math.hypot(...v.map((x, k) => x - unit[k] * depth)) <= d / 2 + eps;
      });
    })) hits.push(i / 3);
  }
  return hits;
}

test('property: accelerated mesh hits equal exhaustive clipping with bores and float32 noise', () => {
  property('mesh-aabb-clipping', 128, r => {
    const shift = [r.int(-500, 500), r.int(-500, 500), r.int(-500, 500)];
    const perm = r.shuffle([0, 1, 2]);
    const map = p => perm.map((k, i) => p[k] + shift[i]);
    const holes = [bore, {...bore, entry: [2, 2, 0], axis: [1, 0, 2]}]
      .map(h => ({...h, entry: map(h.entry), axis: perm.map(k => h.axis[k])}));
    const box = {min: map(stock.min), max: map(stock.max), holes};
    const triangles = [
      ...outside, ...crossing, [5, 5, -2], [5, 6, 1], [7 + r.int(-3, 3) / 1e4, 5, 5],
      ...Array.from({length: 24}, () => [0, 1, 2].map(() => r.int(-200, 300) / 10))
    ];
    for (const float32 of [true, false]) {
      const vertices = triangles.map(v => float32 ? map(v).map(Math.fround) : map(v));
      const hits = prepareMesh(vertices);
      for (const toleranceMm of [0, 1e-4, 0.001]) {
        const panel = {...box, toleranceMm};
        assert.deepEqual(hits(panel), exhaustive(vertices, panel));
      }
    }
  });
});
