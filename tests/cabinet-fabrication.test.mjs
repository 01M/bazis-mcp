import assert from 'node:assert/strict';
import { test } from 'node:test';
import { property } from '../fixtures/property.mjs';
import { cabinetFabrication, resolveCabinetDoors, CabinetGeometryError } from '../scripts/cabinet-fabrication.mjs';

const panel = (id, role, x, y, z) => ({
  id, role, originMm: { x: 2, y: 3, z: -26 }, sizeMm: { x, y, z }
});
const row = (part, faceLengthMm, faceDepthMm, thicknessMm, quantity = 1) =>
  ({ part, quantity, faceLengthMm, faceDepthMm, thicknessMm });

test('all five drawer box parts keep their face axes and full stock without edge deductions', () => {
  const box = [
    panel('door-side-left', 'drawer-side', 15, 140, 340),
    panel('door-side-right', 'drawer-side', 15, 140, 340),
    panel('door-front', 'drawer-front', 526, 115, 16),
    panel('door-back', 'drawer-back', 526, 115, 16),
    panel('door-bottom', 'drawer-bottom', 526, 12, 340)
  ];
  const expected = [
    row('door-side-left', 340, 140, 15), row('door-side-right', 340, 140, 15),
    row('door-front', 526, 115, 16), row('door-back', 526, 115, 16),
    row('door-bottom', 526, 340, 12)
  ];
  const draft = cabinetFabrication(box, 2);
  assert.deepEqual(draft.cutList, expected);
  assert.deepEqual(draft.coreCutList, expected);
  assert.deepEqual(draft.partCores, box.map(p => ({ panelId: p.id, sizeMm: p.sizeMm, originMm: p.originMm })));
  assert.deepEqual(draft.frontBands, []);
  assert.equal(draft.doorBands, undefined);
});

test('drawer facade alone receives four perimeter edges and an inset XY core', () => {
  const id = 'filler-facade';
  const draft = cabinetFabrication([panel(id, 'drawer-facade', 596, 220, 24)], 1);
  assert.deepEqual(draft.cutList, [row(id, 220, 596, 24)]);
  assert.deepEqual(draft.coreCutList, [row(id, 218, 594, 24)]);
  assert.deepEqual(draft.partCores, [{
    panelId: id, originMm: { x: 3, y: 4, z: -26 }, sizeMm: { x: 594, y: 218, z: 24 }
  }]);
  assert.deepEqual(draft.doorBands, ['left', 'right', 'bottom', 'top'].map((edge, i) => ({
    panelId: id, edge, thicknessMm: 1, widthMm: 24, lengthMm: i < 2 ? 220 : 596
  })));
  assert.deepEqual(draft.frontBands, []);
});

test('countertop front edge spans its own thickness and shortened core', () => {
  const panels = [panel('top', 'top', 568, 16, 560), panel('bottom', 'bottom', 568, 16, 560),
    panel('countertop', 'countertop', 650, 38, 600)];
  const draft = cabinetFabrication(panels, 0.5);
  assert.deepEqual(draft.frontBands.map(b => [b.widthMm, b.lengthMm]), [[16, 568], [16, 568], [38, 650]]);
  assert.deepEqual(draft.coreCutList, [row('countertop', 650, 599.5, 38), row('top-bottom', 568, 559.5, 16, 2)]);
  assert.deepEqual(draft.partCores[2].sizeMm, { x: 650, y: 38, z: 599.5 });
});

test('real identities cannot merge with each other or a legacy cut group', () => {
  const panels = [panel('top', 'top', 568, 16, 560), panel('bottom', 'bottom', 568, 16, 560),
    panel('top-bottom', 'drawer-bottom', 526, 12, 340)];
  const draft = cabinetFabrication(panels, 1);
  assert.deepEqual(draft.coreCutList, [
    row('top', 568, 559, 16), row('bottom', 568, 559, 16), row('top-bottom', 526, 340, 12)
  ]);
  assert.throws(() => cabinetFabrication([
    panel('door-left-front', 'door', 350, 600, 18), panel('door-left-front', 'drawer-front', 526, 115, 16)
  ], 1), CabinetGeometryError);
  property('cabinet-distinct-identities', 32, r => {
    const suffix = r.pick(['front', 'back', 'bottom', 'side-left', 'side-right', 'facade']);
    const id = 'door-' + r.pick(['left', 'right']) + '-' + suffix;
    const role = suffix.startsWith('side-') ? 'drawer-side' : 'drawer-' + suffix;
    const collision = [panel(id, 'door', 352, 740, 18), panel(id, role, 335, 165, 16)];
    assert.throws(() => cabinetFabrication(r.shuffle(collision), r.pick([0, 0.5, 1, 2])), /Duplicate physical/);
  });
});

test('shared partitions must retain positive stock after edging', () => {
  assert.throws(() => cabinetFabrication([panel('partition-1', 'partition', 16, 640, 1)], 1),
    /positive core on partition-1/);
  property('cabinet-partition-core', 24, r => {
    const band = r.pick([0.5, 1, 2]);
    const build = depth => cabinetFabrication([panel('partition-1', 'partition', 16, 640, depth)], band);
    assert.throws(() => build(band - r.int(0, 499) / 1000), /positive core/);
    assert.equal(build(band + 0.001).coreCutList[0].faceDepthMm, 0.001);
  });
});

test('implicit door dimensions resolve once for the geometry and overlay report', () => {
  const double = { mode: 'overlay-double', thicknessMm: 16 };
  const expected = { ...double, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 };
  assert.deepEqual(resolveCabinetDoors(double), expected);
  assert.deepEqual(resolveCabinetDoors('overlay-double16'), expected);
  assert.throws(() => resolveCabinetDoors({ mode: 'overlay-single-left', thicknessMm: 16, centerGapMm: 0 }),
    /Single door/);
  property('cabinet-door-gaps', 32, r => {
    assert.throws(()=>resolveCabinetDoors({...double,gapMm:0}),/physical door gap/);
    const gapMm = r.int(1, 20000) / 1000, perimeterGapMm = r.int(0, 20000) / 1000;
    assert.deepEqual(resolveCabinetDoors({ ...double, gapMm, perimeterGapMm, centerGapMm: 0 }),
      { ...double, gapMm, perimeterGapMm, centerGapMm: 0 });
  });
});
