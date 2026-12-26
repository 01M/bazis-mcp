import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { planMeasured } from '../scripts/measured-design.mjs';
import { compileMeasuredDraftRecipe } from '../scripts/measured-draft-plan.mjs';
import { analyzeOpeningKinematics } from '../scripts/opening-kinematics.mjs';

const project = {
  source: 'synthetic door', width: 574, height: 800, depth: 400,
  runs: [{ id: 'left', width: 574, levels: [{ id: 'low', height: 800, cabinet: {
    panelThicknessMm: 16, shelfCount: 1, depthMm: 374,
    back: { mode: 'inset', thicknessMm: 10 },
    doors: { mode: 'overlay-single-right', thicknessMm: 24, gapMm: 2, perimeterGapMm: 2 }
  } }] }]
};
const id = 'left/low/door-right';
const plan = kinematics => planMeasured({ ...project, kinematics });

test('measured input rejects unsupported steps before recipe compilation', () => {
  assert.throws(() => plan({ stepDeg: 16 }), /stepDeg/);
  assert.throws(() => plan({ travelStepMm: 51 }), /travelStepMm/);
  assert.throws(() => plan({ stepDeg: Number.MIN_VALUE }), /stepDeg/);
  assert.throws(() => plan({ travelStepMm: Number.MIN_VALUE }), /travelStepMm/);
  for (const [stepDeg, travelStepMm] of [[0.001, 0.001], [15, 50]]) {
    const input = plan({ doorMaxAngleDeg: 1, stepDeg, travelStepMm });
    assert.equal(compileMeasuredDraftRecipe(input).kinematics.ok, true);
  }
});

test('property: planning and analysis agree on opening step bounds', () => {
  property('measured-opening-steps', 32, r => {
    const [key, max] = r.pick([['stepDeg',15], ['travelStepMm',50]]);
    const value = r.pick([r.int(1, 999) / 1e6, r.int(1, max * 1000) / 1000, max + r.int(1, 500) / 1000]);
    const kinematics = { [key]: value };
    if (value >= 0.001 && value <= max) {
      assert.equal(plan(kinematics).kinematics[key], value);
      assert.equal(analyzeOpeningKinematics(kinematics).ok, true);
    } else {
      assert.throws(() => plan(kinematics), new RegExp(key));
      assert.throws(() => analyzeOpeningKinematics(kinematics), new RegExp(key));
    }
  });
});

test('measured limiter keys must name a derived or explicitly added door', () => {
  assert.throws(() => plan({ doorLimiters: JSON.parse('{"__proto__":86}') }), /doorLimiters/);
  const typo = plan({ doorLimiters: { 'left/low/door-left': 86 } });
  assert.throws(() => compileMeasuredDraftRecipe(typo), /unknown door/);
  const extra = { id: 'extra', minMm: [0, 900, 0], maxMm: [400, 1600, 24], hingeSide: 'right' };
  const wall = { id: 'wall', minMm: [426, 900, -800], maxMm: [427, 1600, 800] };
  const options = { extraDoors: [extra], obstacles: [wall] };
  const run = kinematics => compileMeasuredDraftRecipe(plan({}), { kinematics }).kinematics;
  assert.equal(run(options).ok, false);
  assert.equal(run({ ...options, doorLimiters: { extra: 86 } }).ok, true);
  assert.throws(() => run({ ...options, doorLimiters: { extra: 86 },
    extraDoors: [{ ...extra, limiterAngleDeg: 90 }] }), /conflicting/);
});

test('property: measured limiter preserves a fractional endpoint and rejects stale identities', () => {
  property('measured-door-identity', 10, r => {
    const angle = r.int(10001, 1099999) / 10000;
    const input = plan({ doorLimiters: { [id]: angle } });
    const result = compileMeasuredDraftRecipe(input);
    const panel = result.recipe.assemblies[0].panels.find(p => p.identity === id);
    assert.equal(panel.openingAngleDeg, angle);
    const stale = plan({ doorLimiters: { [id + r.int(0, 999)]: angle } });
    assert.throws(() => compileMeasuredDraftRecipe(stale), /unknown door/);
  });
});
