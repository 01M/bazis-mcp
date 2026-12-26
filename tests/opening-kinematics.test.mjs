import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import {
  analyzeOpeningKinematics,
  resolveDoorAngleDeg,
  doorPolygonXZ,
  drawerPolygonXZ,
  polygonsOverlapStrictly
} from '../scripts/opening-kinematics.mjs';

test('simultaneous door swing vs adjacent pulling drawer detects 110-degree clash and clears with 86-degree limiter', () => {
  // Left cabinet door (24 mm thick) hinged on its right side next to a drawer separated by a 26 mm divider/gap.
  // Door thickness protrudes up to 24 mm at 90 deg (clearing 26 mm), while swinging past 90 deg clashes with drawer pull.
  const door = {
    id: 'left/door-right',
    minMm: [0, 0, 0],
    maxMm: [400, 700, 24],
    hingeSide: 'right',
    maxAngleDeg: 110
  };
  const drawer = {
    id: 'center/drawer-left',
    minMm: [426, 100, 0],
    maxMm: [850, 350, 24],
    travelMm: 350
  };

  const clash110 = analyzeOpeningKinematics({ doors: [door], drawers: [drawer], stepDeg: 2, travelStepMm: 2 });
  assert.equal(clash110.ok, false);
  assert.equal(clash110.simplifiedPivotModel, true);
  assert.equal(clash110.nativeKinematicsVerified, false);
  assert.equal(clash110.simultaneousConflicts.length, 1);
  const c = clash110.simultaneousConflicts[0];
  assert.equal(c.kind, 'door-vs-drawer');
  assert.ok(c.firstConflictAngleDeg >= 90 && c.firstConflictAngleDeg <= 110);
  assert.ok(c.maxSafeDoorLimiterDeg >= 86 && c.maxSafeDoorLimiterDeg <= 92,
    `Expected safe limiter near 86-92 deg, got ${c.maxSafeDoorLimiterDeg}`);

  // Applying an 86-degree hinge limiter clears the full 350 mm drawer pull.
  const limited = analyzeOpeningKinematics({
    doors: [{ ...door, limiterAngleDeg: 86 }],
    drawers: [drawer],
    stepDeg: 1,
    travelStepMm: 2
  });
  assert.equal(limited.ok, true);
  assert.equal(limited.conflicts.length, 0);

  // Tight 4 mm gap next to a 24 mm thick door catches early door-corner thickness swing clash (< 20 deg).
  const tightDrawer = { ...drawer, id: 'center/tight-drawer', minMm: [404, 100, 0] };
  const tightCheck = analyzeOpeningKinematics({ doors: [door], drawers: [tightDrawer], stepDeg: 2, travelStepMm: 5 });
  assert.equal(tightCheck.ok, false);
  assert.ok(tightCheck.simultaneousConflicts[0].firstConflictAngleDeg < 20);

  // Drawer on a completely different vertical tier (Y=[750, 950]) never collides with lower door.
  const upperDrawer = { ...drawer, id: 'center/upper-drawer', minMm: [404, 750, 0], maxMm: [850, 950, 24] };
  assert.equal(analyzeOpeningKinematics({ doors: [door], drawers: [upperDrawer] }).ok, true);
});

test('simultaneous adjacent doors and static wall obstacles are detected and resolved by angle limiters', () => {
  const leftDoor = {
    id: 'left/door-right',
    minMm: [0, 0, 0],
    maxMm: [450, 800, 24],
    hingeSide: 'right',
    maxAngleDeg: 110
  };
  const rightDoor = {
    id: 'right/door-left',
    minMm: [502, 0, 0],
    maxMm: [952, 800, 24],
    hingeSide: 'left',
    maxAngleDeg: 110
  };
  const bothOpen = analyzeOpeningKinematics({ doors: [leftDoor, rightDoor], stepDeg: 2 });
  assert.equal(bothOpen.ok, false);
  assert.equal(bothOpen.simultaneousConflicts.length, 1);
  assert.equal(bothOpen.simultaneousConflicts[0].kind, 'door-vs-door');
  const safeLim = bothOpen.simultaneousConflicts[0].maxSafeSymmetricLimiterDeg;
  assert.ok(safeLim >= 86 && safeLim < 98, `Expected safe symmetric limiter 86..97, got ${safeLim}`);

  const safeBoth = analyzeOpeningKinematics({
    doors: [
      { ...leftDoor, limiterAngleDeg: safeLim },
      { ...rightDoor, limiterAngleDeg: safeLim }
    ],
    stepDeg: 2
  });
  assert.equal(safeBoth.ok, true);

  // Static protruding return wall on left blocks left-hinged door beyond ~90 deg.
  const wall = { id: 'wall-left', minMm: [-100, 0, -400], maxMm: [-10, 2400, 400] };
  const wallDoor = { id: 'a/door-left', minMm: [2, 0, 0], maxMm: [400, 800, 24], hingeSide: 'left', maxAngleDeg: 110 };
  const wallCheck = analyzeOpeningKinematics({ doors: [wallDoor], obstacles: [wall], stepDeg: 2 });
  assert.equal(wallCheck.ok, false);
  assert.equal(wallCheck.independentConflicts[0].kind, 'door-vs-obstacle');
});

test('property: opening kinematics is invariant under world translation and left/right mirror symmetry', () => {
  property('opening-kinematics-invariance', 48, r => {
    const dx = r.int(-1500, 1500);
    const dy = r.int(0, 1200);
    const dz = r.int(-300, 300);
    const w = r.int(300, 550);
    const t = r.pick([16, 18, 24]);
    const gap = r.int(2, 12);
    const shift = v => [v[0] + dx, v[1] + dy, v[2] + dz];

    const doorR = { id: 'd', minMm: shift([0, 0, 0]), maxMm: shift([w, 700, t]), hingeSide: 'right', maxAngleDeg: 110 };
    const drwR = { id: 'dr', minMm: shift([w + gap, 50, 0]), maxMm: shift([w + gap + 400, 300, t]), travelMm: 350 };
    const resR = analyzeOpeningKinematics({ doors: [doorR], drawers: [drwR], stepDeg: 2, travelStepMm: 5 });

    // Mirror across X = 0: left-hinged door to the right of the drawer with identical gap.
    const doorL = { id: 'd', minMm: shift([400 + gap, 0, 0]), maxMm: shift([400 + gap + w, 700, t]), hingeSide: 'left', maxAngleDeg: 110 };
    const drwL = { id: 'dr', minMm: shift([0, 50, 0]), maxMm: shift([400, 300, t]), travelMm: 350 };
    const resL = analyzeOpeningKinematics({ doors: [doorL], drawers: [drwL], stepDeg: 2, travelStepMm: 5 });

    assert.equal(resR.ok, false);
    assert.equal(resL.ok, false);
    assert.equal(resR.simultaneousConflicts[0].maxSafeDoorLimiterDeg, resL.simultaneousConflicts[0].maxSafeDoorLimiterDeg);
    assert.equal(resR.simultaneousConflicts[0].firstConflictAngleDeg, resL.simultaneousConflicts[0].firstConflictAngleDeg);

    // SAT closed check: zero-angle door never overlaps adjacent drawer separated by positive gap.
    assert.equal(polygonsOverlapStrictly(doorPolygonXZ(doorR, 0), drawerPolygonXZ(drwR, 0)), false);
  });
});

const door = { id: 'a', minMm: [0, 0, 0], maxMm: [400, 700, 24], hingeSide: 'right' };
const drawer = { id: 'd', minMm: [426, 100, 0], maxMm: [850, 350, 24], travelMm: 350 };

test('opening steps use finite inclusive bounds even without moving parts', () => {
  for (const [key, max] of [['stepDeg', 15], ['travelStepMm', 50]]) {
    for (const bad of [NaN, Infinity, 0, Number.MIN_VALUE, 0.000999, max + 0.001]) {
      assert.throws(() => analyzeOpeningKinematics({ [key]: bad }), new RegExp(key));
    }
    for (const value of [0.001, max]) assert.equal(analyzeOpeningKinematics({ [key]: value }).ok, true);
  }
});

test('sample and pair budgets are cumulative before building any grid', () => {
  // Both disjoint doors fit separately. Together even their regular grids exceed 50,000 samples.
  const upper = { ...door, id: 'b', minMm: [0, 710, 0], maxMm: [400, 1410, 24] };
  assert.throws(() => analyzeOpeningKinematics({
    doors: [door, upper].map(d => ({...d, maxAngleDeg: 26})), stepDeg: 0.001
  }), /sample budget/);
  // The unrounded endpoint and whole-degree limiter probes count, including zero.
  assert.throws(() => analyzeOpeningKinematics({
    doors: [{ ...door, maxAngleDeg: 49.95 }], stepDeg: 0.001
  }), /sample budget/);
  assert.throws(() => analyzeOpeningKinematics({
    doors: [door], drawers: [{ ...drawer, travelMm: 49.9 }], travelStepMm: 0.001
  }), /sample budget/);
  assert.throws(() => analyzeOpeningKinematics({ doors: Array(448) }), /pair budget/);
  assert.throws(() => analyzeOpeningKinematics({ doors: Array(100), drawers: Array(951) }), /pair budget/);
  assert.throws(() => analyzeOpeningKinematics({ drawers: Array(1000), obstacles: Array(101) }), /pair budget/);
  assert.throws(() => analyzeOpeningKinematics({ obstacles: Array(50001) }), /sample budget/);
});

test('SAT budget includes limiter probes and the sum of overlapping pairs', () => {
  const doors = [door, { ...door, id: 'b' }];
  // Both regular grids alone cost < 5 million SAT calls. The limiter search pushes each over.
  assert.throws(() => analyzeOpeningKinematics({ doors, stepDeg: 0.06 }), /SAT comparison budget/);
  assert.throws(() => analyzeOpeningKinematics({
    doors: [door], drawers: [{ ...drawer, travelMm: 320 }], travelStepMm: 0.01
  }), /SAT comparison budget/);
  // 276 pairs times 18,482 comparisons, despite all clashing at zero.
  const row = Array.from({ length: 24 }, (_, i) => ({ ...door, id: String(i) }));
  assert.throws(() => analyzeOpeningKinematics({ doors: row }), /SAT comparison budget/);
  const tiers = row.map((d, i) => ({ ...d, minMm: [0, i, 0], maxMm: [400, i + 1, 24] }));
  assert.equal(analyzeOpeningKinematics({ doors: tiers }).ok, true);
  // Exactly five million potential drawer-vs-obstacle comparisons are admitted.
  const obstacles = Array.from({ length: 500 }, (_, i) => ({ ...drawer, id: 'wall' + i }));
  const options = { drawers: [{ ...drawer, travelMm: 99.99 }], travelStepMm: 0.01, obstacles };
  assert.equal(analyzeOpeningKinematics(options).independentConflicts.length, 500);
  obstacles.push({ ...drawer, id: 'wall500' });
  assert.throws(() => analyzeOpeningKinematics(options), /SAT comparison budget/);
});

test('property: aggregate reservations include every drawer and obstacle', () => {
  property('opening-aggregate-budgets', 16, r => {
    const n = r.int(2, 20);
    const travelMm = Math.ceil(50000 / n) / 1000;
    const drawers = Array.from({ length: n }, (_, i) => ({ ...drawer, id: 'd' + i, travelMm }));
    assert.throws(() => analyzeOpeningKinematics({ drawers, travelStepMm: 0.001 }), /sample budget/);
    const walls = r.int(110, 150);
    const obstacles = Array.from({ length: walls }, (_, i) => ({ ...drawer, id: 'o' + i }));
    // The sample reservation fits, while the combined obstacle sweeps exceed the SAT limit.
    const step = n * walls * 100 / 5000000;
    const movers = drawers.map(d => ({ ...d, travelMm: 100.1 }));
    assert.throws(() => analyzeOpeningKinematics({ drawers: movers, travelStepMm: step, obstacles }),
      /SAT comparison budget/);
  });
});

test('only a real door may have one consistent limiter', () => {
  const analyze = (doorLimiters, d = door) => analyzeOpeningKinematics({ doors: [d], drawers: [drawer], doorLimiters });
  assert.throws(() => analyze({ d: 86 }), /unknown door/);
  assert.throws(() => analyze({ a: 86, typo: 86 }), /unknown door/);
  assert.throws(() => analyze({ a: 86 }, { ...door, limiterAngleDeg: 89 }), /conflicting/);
  for (const angle of [null, undefined, '86', NaN, 0, 0.999, 111]) {
    assert.throws(() => analyze({ a: angle }), /invalid limiterAngleDeg/);
  }
  assert.equal(resolveDoorAngleDeg(door), 110);
  assert.equal(resolveDoorAngleDeg({ ...door, maxAngleDeg: 180 }), 180);
  assert.equal(resolveDoorAngleDeg(door, { a: 1 }), 1);
  for (const maxAngleDeg of [null, NaN, 0.999, 180.001]) {
    assert.throws(() => analyze({}, { ...door, maxAngleDeg }), /invalid maxAngleDeg/);
  }
  assert.equal(analyze({ a: 86 }).ok, true);
  assert.equal(analyze({ a: 86 }, { ...door, limiterAngleDeg: 86 }).ok, true);
  assert.equal(analyze({}).ok, false);
});

test('a fractional drawer clash cannot be skipped by an integer limiter', () => {
  const stop = { ...drawer, minMm: [-163, 0, -302], maxMm: [136.765, 400, -278.112] };
  const options = { doors: [door], drawers: [stop] };
  assert.equal(analyzeOpeningKinematics({ ...options, stepDeg: 1 }).ok, true);
  const [clash] = analyzeOpeningKinematics({ ...options, stepDeg: 0.5 }).simultaneousConflicts;
  assert.equal(clash.firstConflictAngleDeg, 45.5);
  assert.equal(clash.maxSafeDoorLimiterDeg, 45);
});

test('property: a proposed drawer limiter never passes a sampled collision', () => {
  property('opening-transient-clash', 16, r => {
    const angle = r.int(20, 75) + r.pick([0.25, 0.5, 0.75]);
    const [x, z] = doorPolygonXZ(door, angle)[0];
    const stop = { ...drawer, minMm: [x - 300, 0, z - 24], maxMm: [x + 0.01, 400, z + 0.01] };
    const options = { doors: [door], drawers: [stop], stepDeg: 0.25, travelStepMm: 25 };
    const [clash] = analyzeOpeningKinematics(options).simultaneousConflicts;
    const limit = clash.maxSafeDoorLimiterDeg;
    assert.ok(limit < clash.firstConflictAngleDeg);
    assert.equal(analyzeOpeningKinematics({ ...options, doorLimiters: { a: limit } }).ok, true);
  });
});

test('property: sampled swing and pull retain exact fractional endpoints', () => {
  property('opening-endpoints', 24, r => {
    const angle = 11 + r.int(1, 29999) / 10000;
    const travel = 36 + r.int(1, 99999) / 10000;
    const wall = { id: 'wall', minMm: [404, 0, -800], maxMm: [405, 700, 800] };
    const stop = { id: 'stop', minMm: [426, 100, -90], maxMm: [850, 350, -35] };
    const result = analyzeOpeningKinematics({
      doors: [door], doorLimiters: { a: angle }, stepDeg: 15,
      drawers: [{ ...drawer, travelMm: travel }], travelStepMm: 50, obstacles: [wall, stop]
    });
    assert.equal(result.independentConflicts[0].firstConflictAngleDeg, angle);
    assert.equal(result.independentConflicts[1].firstConflictPullMm, travel);
  });
});

test('safe symmetric limit includes old grid points against newly admitted angles', () => {
  // At integer cap 63 only (62.5, 0) collides. Neither exact endpoint is involved.
  const a = { ...door, maxMm: [16, 20, 3.1], pivotOffsetMm: [5, 26] };
  const b = { ...door, id: 'b', minMm: [37, 0, -6], maxMm: [85, 20, -2.9], pivotOffsetMm: [-5, 12] };
  for (const doors of [[a, b], [b, a]]) {
    const [clash] = analyzeOpeningKinematics({ doors, stepDeg: 12.5 }).simultaneousConflicts;
    assert.equal(clash.maxSafeSymmetricLimiterDeg, 62);
  }
});

test('safe symmetric limit includes both off-grid integer endpoints', () => {
  // The first unsafe cap is 50. Its only collision is at (50, 50).
  const a = { ...door, maxMm: [61, 20, 10] };
  const b = { ...door, id: 'b', minMm: [46, 0, -28], maxMm: [61, 20, -24], hingeSide: 'left' };
  const [clash] = analyzeOpeningKinematics({ doors: [a, b], stepDeg: 14.4 }).simultaneousConflicts;
  assert.equal(clash.maxSafeSymmetricLimiterDeg, 49);
});

test('property: safe symmetric limit agrees with full independent integer sweeps', () => {
  property('opening-limiter-sweep', 20, r => {
    const stepDeg = r.pick([5, 7.5, 10.25, 13.5, 15]);
    const gap = r.int(12, 70);
    const a = { ...door, maxAngleDeg: r.int(94, 110) + 0.125 };
    const b = { ...door, id: 'b', minMm: [400 + gap, 0, 0], maxMm: [780 + gap, 500, r.int(16, 28)],
      hingeSide: 'left', maxAngleDeg: r.int(94, 110) + 0.625 };
    const [clash] = analyzeOpeningKinematics({ doors: [a, b], stepDeg }).simultaneousConflicts;
    assert.ok(clash);
    // Rebuild every shorter grid independently, including that integer endpoint.
    let safe = 0;
    for (let lim = 0; lim <= Math.min(a.maxAngleDeg, b.maxAngleDeg); lim++) {
      const angles = [];
      for (let angle = 0; angle < lim; angle += stepDeg) angles.push(angle);
      angles.push(lim);
      const left = angles.map(angle => doorPolygonXZ(a, angle));
      const right = angles.map(angle => doorPolygonXZ(b, angle));
      if (left.some(p => right.some(q => polygonsOverlapStrictly(p, q)))) break;
      safe = lim;
    }
    assert.equal(clash.maxSafeSymmetricLimiterDeg, safe);
  });
});
