import test from 'node:test';
import assert from 'node:assert/strict';
import {screenDrawerOverlay} from '../scripts/drawer-overlay.mjs';

const part = (id, min, max) => ({id, bounds: {min, max}});
const fixture = () => ({
  fixed: [part('left', [0, 5, -23], [200, 400, -3]),
    part('base', [0, 0, 0], [600, 20, 400])],
  moving: [part('box', [230, 30, 8], [580, 280, 308])],
  adjacentId: 'left', overlayId: 'front', rightX: 600, topY: 310, cabinetFrontZ: 0,
  revealMm: 4, thicknessMm: 20, gapMm: 5, pullMm: 300, pushMm: 5
});

test('proposes aligned bottom and equal reveals, separates contact from interference', () => {
  const input = fixture();
  assert.deepEqual(screenDrawerOverlay(input), {
    overlay: part('front', [204, 5, -25], [596, 306, -5]),
    shiftMm: -13, faceStepMm: 2, penetrations: [], pushContacts: [['front', 'base']],
    pairsChecked: 4, productionApproved: false
  });
  assert.deepEqual(input, fixture());
  input.fixed.push(part('stop', [240, 40, -150], [250, 50, -140]));
  assert.deepEqual(screenDrawerOverlay(input).penetrations, [['front', 'stop'], ['box', 'stop']]);
});

test('rejects invalid dimensions, frames and ambiguous identities', () => {
  for (const patch of [{rightX: 208}, {topY: 8}, {gapMm: null}, {revealMm: -1},
    {overlayId: 'box'}, {adjacentId: 'box'}, {moving: []}, {pushMm: Infinity},
    {moving: [part('new', [0, NaN, 0], [1, 1, 1])]}]) {
    assert.throws(() => screenDrawerOverlay({...fixture(), ...patch}));
  }
});

test('seeded push threshold is invariant under Z translation and body setback', () => {
  let seed = 317;
  const next = () => (seed = (1664525 * seed + 1013904223) >>> 0) % 500;
  for (let i = 0; i < 80; i++) {
    const input = fixture(), z = next() - 250, setback = next();
    input.cabinetFrontZ = z;
    input.gapMm = 1 + next() % 10;
    for (const row of [...input.fixed, ...input.moving]) {
      for (const v of Object.values(row.bounds)) v[2] += z + (row.id === 'box' ? setback : 0);
    }
    for (const delta of [-0.125, 0, 0.125]) {
      const out = screenDrawerOverlay({...input, pushMm: input.gapMm + delta});
      assert.equal(out.shiftMm, -input.gapMm - 8 - setback);
      assert.deepEqual(out.penetrations, delta > 0 ? [['front', 'base']] : []);
      assert.deepEqual(out.pushContacts, delta === 0 ? [['front', 'base']] : []);
    }
  }
});
