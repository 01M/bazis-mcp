import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validResult } from '../dist/response-contract.js';

const item = { uid: '3', parentUid: null, depth: 0, kind: 'panel', name: 'Test', isList: false };
const vector = { x: 0, y: 0, z: 0 };
const detailed = {
  ...item, designation: '', articlePosition: '', position: vector,
  size: { x: 600, y: 400, z: 16 }, boundsMin: vector,
  boundsMax: { x: 600, y: 400, z: 16 }, isAssemblyUnit: false,
  panel: { material: 'MDF', thickness: 16, bent: false, textureOrientation: 1,
    contourElements: 4, edgeTreatments: 0, cuts: 0, plastics: 0 }
};
test('response contract validates object identity and detailed panel geometry', () => {
  assert.equal(validResult('object', { uid: '3' }, detailed), true);
  assert.equal(validResult('object', { uid: '4' }, detailed), false);
  for (const broken of [
    { ...detailed, size: { ...vector, z: -16 } },
    { ...detailed, position: { ...vector, x: NaN } },
    { ...detailed, boundsMax: { ...vector, x: -1 } },
    { ...detailed, panel: { ...detailed.panel, thickness: 0 } },
    { ...detailed, panel: { ...detailed.panel, cuts: -1 } },
    { ...detailed, panel: undefined },
    { ...detailed, parentUid: '3', depth: 1 },
    { ...detailed, unexpected: true }
  ]) assert.equal(validResult('object', { uid: '3' }, broken), false);
});
test('response contract validates pagination and unique UIDs within a page', () => {
  const page = { offset: 0, total: 2, nextOffset: 1, items: [item] };
  assert.equal(validResult('tree', { limit: 1 }, page), true);
  assert.equal(validResult('tree', { offset: 2 }, { offset: 2, total: 2, nextOffset: null, items: [] }), true);
  for (const broken of [
    { ...page, nextOffset: null },
    { ...page, offset: 1 },
    { ...page, total: 0 },
    { ...page, items: [] }
  ]) assert.equal(validResult('tree', { limit: 1 }, broken), false);
  assert.equal(validResult('tree', {}, { ...page, nextOffset: null, items: [item, item] }), false);
  assert.equal(validResult('panels', { limit: 1 }, page), false);
  assert.equal(validResult('panels', { limit: 1 }, { ...page, items: [detailed] }), true);
  assert.equal(validResult('panels', { limit: 1 }, { ...page, items: [{ ...detailed, kind: 'other' }] }), false);
});
test('response contract rejects unexpected operation results', () => {
  assert.equal(validResult('model', {}, { filename: 'x.b3d', rootObjects: 4 }), true);
  assert.equal(validResult('model', {}, { filename: 'x.b3d', rootObjects: -1 }), false);
  assert.equal(validResult('ping', {}, { ready: false }), false);
  assert.equal(validResult('toString', {}, {}), false);
});
