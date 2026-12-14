import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { cabinetProbeLayout, edgeCalibrationLayout } from '../scripts/cabinet-probe-layout.mjs';
import { planCabinet } from '../dist/cabinet-plan.js';

test('native probe layout uses the existing planner and maps all eight corners', () => {
  const l = cabinetProbeLayout();
  assert.equal(l.stage, 'nominal-geometry-only');
  assert.deepEqual(l.plan, planCabinet(l.spec));
  assert.equal(l.placements.length, 6);
  assert.equal(l.plan.fabricationDraft.frontBands.length, 6);
  assert.equal(l.plan.fabricationDraft.dowelJoints.length, 8);
  for (const p of l.placements) {
    const part = l.plan.panels.find(part => part.id === p.panelId);
    assert.ok(part);
    assert.equal(p.faceSizeMm[2], l.spec.panelThicknessMm);
    const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    assert.deepEqual(cross(p.localX, p.localY).map(n => n || 0), p.localZ);
    const point = (u, v, w) => p.ownerOriginMm.map((x, i) =>
      x + l.blockOriginMm[i] + u*p.localX[i] + v*p.localY[i] + w*p.localZ[i]);
    const [a,b,c] = p.faceSizeMm;
    const corners = [0,a].flatMap(x => [0,b].flatMap(y => [0,c].map(z => point(x,y,z))));
    const expectedMin = Object.values(part.originMm).map((x,i) => x + l.blockOriginMm[i]);
    const expectedMax = expectedMin.map((x,i) => x + Object.values(part.sizeMm)[i]);
    assert.deepEqual([0,1,2].map(i => Math.min(...corners.map(p => p[i]))), expectedMin);
    assert.deepEqual([0,1,2].map(i => Math.max(...corners.map(p => p[i]))), expectedMax);
    assert.deepEqual(p.worldMinMm, expectedMin);
    assert.deepEqual(p.worldMaxMm, expectedMax);
    assert.equal(p.frontPlaneZ, part.originMm.z);
    const contour = [point(0,0,0),point(a,0,0),point(a,b,0),point(0,b,0)];
    assert.equal(contour.filter((v,i) =>
      v[2] === p.frontPlaneZ && contour[(i+1)%4][2] === p.frontPlaneZ).length, 1);
  }
});

test('unprepared native probe stops before touching any native APIs or files', () => {
  const script = readFileSync(new URL('../bridge/probes/09-cabinet-layout.js', import.meta.url), 'utf8');
  assert.throws(() => runInNewContext(script, { require: () => ({}) }), /Prepare an authorized probe/);
});

test('edge calibration isolates two identical planner-derived side panels with opposite clip flags', () => {
  const l = edgeCalibrationLayout();
  assert.equal(l.stage, 'edge-calibration');
  assert.equal(l.placements.length, 2);
  const [a,b] = l.placements;
  assert.deepEqual(a.faceSizeMm, [560,720,16]);
  assert.deepEqual(a.faceSizeMm, b.faceSizeMm);
  assert.deepEqual(a.band, { thicknessMm:1, widthMm:16, lengthMm:720, clipPanel:true });
  assert.deepEqual(b.band, {...a.band, clipPanel:false});
  assert.ok(a.worldMaxMm[0] < b.worldMinMm[0]);
  assert.equal(a.frontPlaneZ, b.frontPlaneZ);
  assert.deepEqual(l.plan, cabinetProbeLayout().plan);
});
