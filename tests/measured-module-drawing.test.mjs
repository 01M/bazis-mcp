import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { buildMeasuredDrawingPack } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from '../scripts/measured-drawings-verify.mjs';

// Source-only fixture. The overhanging worktop spans the entire installed depth.
// The inset side and the cutout exercise the local rear datum independently.
function builtIn(frontFacing = '+Z', frontGapMm = 5, rearGapMm = 5, depth = 610) {
  const niche = { widthMm: 1000, depthMm: depth + frontGapMm + rearGapMm,
    leftGapMm: 2, rightGapMm: 3, frontGapMm, rearGapMm };
  const z = frontFacing === '+Z' ? rearGapMm : frontGapMm;
  const sideZ = z + (frontFacing === '+Z' ? 15 : 35);
  const cutZ = z + (frontFacing === '+Z' ? depth - 460 : 110);
  const top = {
    identity: 'one/base/countertop', panelId: 'countertop', material: 'MDF38',
    coreThicknessMm: 38, finishedThicknessMm: 38, faceSizeMm: [995, depth, 38],
    worldMinMm: [2, 862, z], worldMaxMm: [997, 900, z + depth],
    panelOriginMm: [2, 862, z + depth], localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
    grooves: [{ sign: 'sink', axis: 0, through: true, startMm: 150, endMm: 550,
      widthMm: 350, depthMm: 38, centerMm: z + depth - cutZ - 175,
      worldMinMm: [152, 862, cutZ], worldMaxMm: [552, 900, cutZ + 350] }]
  };
  const side = {
    identity: 'one/base/side-left', panelId: 'side-left', material: 'MDF16',
    coreThicknessMm: 16, finishedThicknessMm: 16, faceSizeMm: [depth - 50, 862, 16],
    worldMinMm: [22, 0, sideZ], worldMaxMm: [38, 862, sideZ + depth - 50],
    panelOriginMm: [38, 0, sideZ], localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0]
  };
  return {
    projectId: 'synthetic', frontFacing,
    projectBoundsMm: { width: 1000, height: 900, depth: niche.depthMm },
    assemblies: [{ id: 'one/base', blockOriginMm: [0, 0, 0], panels: [top, side],
      spec: { widthMm: 955, heightMm: 862, depthMm: depth - 50, panelThicknessMm: 16, niche } }]
  };
}

const moduleSheet = pack => pack.sheets.find(s => s.kind === 'module');
const dimension = (sheet, axis) => sheet.dimensions.find(d => d.chainId.endsWith('-' + axis));

test('module sheet separates installed depth from niche and projects both rear datums', () => {
  for (const facing of ['+Z', '-Z']) {
    const recipe = builtIn(facing);
    const pack = buildMeasuredDrawingPack(recipe);
    const sheet = moduleSheet(pack);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe, pack).issues, []);
    assert.deepEqual(['w', 'h', 'd'].map(axis => dimension(sheet, axis).valueMm), [995, 900, 610]);
    assert.ok(sheet.labels.some(l => l.kind === 'dimension' && l.text === '610'));
    assert.ok(sheet.labels.some(l => l.kind === 'niche' && l.text.includes('1000 × 620')));
    assert.ok(sheet.labels.some(l => l.kind === 'installation-gaps' && l.text.includes('2 / 3 / 5 / 5')));
    const plan = sheet.primitives.rects.filter(r => r.layer === 'CONTOUR' && r.y >= sheet.sourceCoverage.topViewY);
    const top = plan.find(r => !r.cutoutSign && r.w > r.h);
    const side = plan.find(r => r.w < r.h);
    const window = plan.find(r => r.cutoutSign === 'sink');
    assert.ok(Math.abs((window.y - top.y) / sheet.scaleRatio - 150) < 0.001);
    assert.ok(Math.abs((side.y - top.y) / sheet.scaleRatio - 15) < 0.001);
  }
});

test('module verification rejects empty or displaced projections and false dimensions', () => {
  const recipe = builtIn();
  const pack = buildMeasuredDrawingPack(recipe);
  function reject(code, change) {
    const bad = structuredClone(pack);
    change(moduleSheet(bad));
    const result = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(result.ok, false);
    assert.ok(result.issues.some(i => i.code === code), JSON.stringify(result.issues));
  }
  reject('MODULE_PANEL_PROJECTION', s => { s.primitives.rects = []; });
  reject('MODULE_PANEL_PROJECTION', s => { s.primitives.rects.find(r => r.layer === 'CONTOUR').x++; });
  reject('MODULE_WINDOW_PROJECTION', s => { s.primitives.rects.find(r => r.cutoutSign).y++; });
  reject('MODULE_NICHE_MISMATCH', s => { s.labels.find(l => l.kind === 'niche').text = '1000 × 610'; });
  reject('MODULE_NICHE_MISMATCH', s => { s.labels = s.labels.filter(l => l.kind !== 'installation-gaps'); });
  reject('MODULE_DIMENSION_MISMATCH', s => { s.labels.find(l => l.text === '610').text = '620'; });
  for (const axis of ['w', 'h', 'd']) {
    reject('MODULE_DIMENSION_MISMATCH', s => {
      const d = dimension(s, axis);
      s.labels.find(l => l.kind === 'dimension' && l.text === d.text).text = String(d.valueMm + 10);
      d.valueMm += 10;
      d.endMm = d.valueMm;
      d.text = String(d.valueMm);
    });
  }
});

test('property: independent niche clearances never enter installed module dimensions', () => {
  property('module local projections', 32, ({ int, pick }) => {
    const depth = int(550, 690);
    const recipe = builtIn(pick(['+Z', '-Z']), int(1, 28), int(0, 18), depth);
    const pack = buildMeasuredDrawingPack(recipe, { paperFormat: pick(['A3', 'A4']) });
    const sheet = moduleSheet(pack);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe, pack).issues, []);
    assert.equal(dimension(sheet, 'd').valueMm, depth);
    const panels = sheet.primitives.rects.filter(r => r.layer === 'CONTOUR' && !r.cutoutSign);
    const r = pick(panels);
    r[pick(['x', 'y', 'w', 'h'])] += 0.1;
    assert.ok(verifyMeasuredDrawingPack(recipe, pack).issues.some(i => i.code === 'MODULE_PANEL_PROJECTION'));
  });
});
