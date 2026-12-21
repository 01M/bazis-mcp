import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import {
  analyzeOpeningKinematics,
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
