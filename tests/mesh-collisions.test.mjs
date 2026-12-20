import test from 'node:test';
import assert from 'node:assert/strict';
import { meshPanelCollisions } from '../scripts/mesh-collisions.mjs';
import { property } from '../fixtures/property.mjs';

const panel = { min: [0, 0, 0], max: [10, 10, 10] };
const bore = { entry: [5, 5, 0], axis: [0, 0, 1], d: 4, t: 5 };
const triangle = [[5, 5, -2], [6, 5, 3], [5, 6, 3]];

test('clips triangles crossing panel stock before evaluating cylindrical bores', () => {
  const crossing = [[-5, 5, 2], [15, 5, 2], [5, 15, 2]];
  const touching = [[0, 2, 1], [0, 2, 7], [0, 8, 2]];
  const outside = [[9, 12, 1], [12, 9, 1], [12, 12, 2]];
  assert.deepEqual(meshPanelCollisions([...touching, ...crossing, ...outside], panel), [1]);
  assert.deepEqual(meshPanelCollisions(triangle, { ...panel, holes: [bore] }), []);
});

test('requires every clipped polygon vertex to fit inside one single bore', () => {
  const holes = [
    { entry: [2, 5, 0], axis: [0, 0, 1], d: 4, t: 5 },
    { entry: [8, 5, 0], axis: [0, 0, 1], d: 4, t: 5 }
  ];
  const spanning = [[2, 5, 1], [8, 5, 1], [2, 6, 1]];
  assert.deepEqual(meshPanelCollisions(spanning, { ...panel, holes }), [0]);
  const insideFirst = [[2, 5, 1], [3, 5, 1], [2, 6, 1]];
  assert.deepEqual(meshPanelCollisions(insideFirst, { ...panel, holes }), []);
});

test('property: translated and permuted panel meshes preserve bore clearance and solid penetration', () => {
  property('mesh-collisions-invariance', 48, r => {
    const shift = [r.int(-500, 500), r.int(-500, 500), r.int(-500, 500)];
    const perm = r.shuffle([0, 1, 2]);
    const mapPoint = p => [p[perm[0]] + shift[0], p[perm[1]] + shift[1], p[perm[2]] + shift[2]];
    const mapAxis = a => [a[perm[0]], a[perm[1]], a[perm[2]]];
    const box = { min: mapPoint(panel.min), max: mapPoint(panel.max) };
    const mappedHole = { entry: mapPoint(bore.entry), axis: mapAxis(bore.axis), d: bore.d, t: bore.t };
    const mappedTri = triangle.map(mapPoint);
    assert.deepEqual(meshPanelCollisions(mappedTri, { ...box, holes: [mappedHole] }), []);
    assert.deepEqual(meshPanelCollisions(mappedTri, box), [0]);
    const reversedHole = { ...mappedHole, axis: mappedHole.axis.map(x => -x) };
    assert.deepEqual(meshPanelCollisions(mappedTri, { ...box, holes: [reversedHole] }), [0]);
  });
});

test('rejects non-finite, malformed and zero-length bore geometry', () => {
  for (const bad of [[], [[0, 0, 0]], [[NaN, 0, 0], ...triangle.slice(1)]]) {
    assert.throws(() => meshPanelCollisions(bad, panel));
  }
  assert.throws(() => meshPanelCollisions(triangle, { ...panel, holes: [{ ...bore, axis: [0, 0, 0] }] }));
  assert.throws(() => meshPanelCollisions(triangle, { ...panel, holes: [{ ...bore, d: 0 }] }));
});
