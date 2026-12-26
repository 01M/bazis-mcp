import test from 'node:test';
import assert from 'node:assert/strict';
import {checkProductionRules} from '../dist/production-rules.js';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

test('production rules accept the cutting profile and report the oversize panel by ID', async () => {
  const project = {panels: [{
    id: 'cabinet/side', material: 'oak', lengthMm: 398, widthMm: 800, coreMm: 16, textureOrientation: 0
  }]};
  for (const sheetSizeMm of [[820, 418], {lengthMm: 820, widthMm: 418}]) {
    const shopProfile = {sheetSizeMm, trimMm: 10, kerfMm: 4, grain: 'x', grainByMaterial: {oak: 'y'}};
    assert.equal((await checkProductionRules({project, shopProfile})).ok, true);
    const tooSmall = await checkProductionRules({project, shopProfile: {...shopProfile, trimMm: 10.001}});
    assert.equal(tooSmall.ok, false);
    assert.deepEqual(tooSmall.shopIssues.map(i => i.id), ['cabinet/side']);
    assert.equal(tooSmall.shopIssues[0].code, 'PANEL_EXCEEDS_RAW_SHEET');
    assert.equal(tooSmall.productionApproved, false);
  }
  for (const sheetSizeMm of [[820], [820, 418, 16], {lengthMm: 820, widthMm: '418'}]) {
    await assert.rejects(checkProductionRules({project, shopProfile: {sheetSizeMm}}));
  }
});

test('measured preflight uses local clipped blanks and per-material grain before drawing generation', () => {
  const plan = planMeasured({
    source: 'synthetic grain and edge trim', width: 330, height: 800, depth: 400,
    runs: [{id: 'main', width: 330, levels: [{id: 'body', height: 800,
      cabinet: {panelThicknessMm: 16, shelfCount: 0, depthMm: 400}}]}]
  });
  const compile = changes => compileMeasuredDraftRecipe(plan, {
    materialName: 'oak', frontEdgeBand: {thicknessMm: 2},
    shopProfile: {sheetSizeMm: [820, 418], trimMm: 10, kerfMm: 4, ...changes}
  }).compliance;
  const exact = compile({});
  assert.equal(exact.ok, true);
  assert.ok(!exact.unverified.includes('SHEET_GRAIN_NOT_CONFIGURED'));
  const sides = ['main/body/side-left', 'main/body/side-right'];
  for (const changes of [{sheetSizeMm: [820, 417.999]}, {grain: 'none', grainByMaterial: {oak: 'x'}}]) {
    const report = compile(changes);
    assert.equal(report.ok, false);
    assert.deepEqual(report.shopIssues.map(i => i.id).sort(), sides);
    assert.deepEqual(report.shopIssues[0].sizeMm, [398, 800]);
  }
});
