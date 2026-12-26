import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {planMeasuredProject, generateMeasuredDrawings} from '../dist/measured-tools.js';
import {checkProductionRules} from '../dist/production-rules.js';

test('kitchen measurements agree with the installed solids in both handed corners', () => {
  function run(turn, frontFacing, lip, inset) {
    const input = cornerProject(turn);
    for (const row of [input,input.corner]) {
      row.depth = 560+lip;
      const cabinet = row.runs[0].levels[0].cabinet;
      cabinet.kitchenUse = 'base';
      cabinet.back = {mode:'inset',thicknessMm:10};
      cabinet.countertop = {thicknessMm:38,frontMm:lip};
      cabinet.plinth = {heightMm:80,frontInsetMm:inset};
    }
    const {recipe,compliance} = compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}));
    assert.equal(compliance.kitchenMeasurements.length,2);
    for (const asm of recipe.assemblies) {
      const m = compliance.kitchenMeasurements.find(value=>value.id===asm.id);
      const part = role => asm.panels.find(p=>p.role===role);
      const k = asm.wing==='A' ? 2 : 0;
      const positive = asm.frontFacing[0] === '+';
      const near = p => positive ? p.worldMaxMm[k] : p.worldMinMm[k];
      const far = p => positive ? p.worldMinMm[k] : p.worldMaxMm[k];
      assert.equal(m.depthMm,Math.abs(near(part('back'))-far(part('door'))));
      assert.equal(m.worktopHeightMm,part('countertop').worldMaxMm[1]);
      assert.equal(m.worktopDepthMm,Math.abs(near(part('countertop'))-far(part('countertop'))));
      assert.equal(m.plinthSetbackMm,Math.abs(near(part('side'))-near(part('plinth'))));
      assert.equal(m.plinthHeightMm,part('plinth').worldMaxMm[1]);
    }
    assert.equal(compliance.gostWarnings.filter(w=>w.field==='worktopHeightMm').length,2);
    assert.equal(compliance.gostWarnings.filter(w=>w.field==='plinthSetbackMm').length,inset<50?2:0);
    assert.equal(compliance.gostWarnings.filter(w=>w.field==='worktopDepthMm').length,lip===40?0:2);
    assert.deepEqual(compliance.gostIssues,[]);
    assert.deepEqual(compliance.shopIssues,[]);
    assert.equal(compliance.ok,true);
  }
  run('right','-Z',40,50);
  property('shop-kitchen-two-walls',8,r=>run(r.pick(['left','right']),r.pick(['+Z','-Z']),r.int(20,48),r.int(25,60)));
});

test('measured MCP planning and drawing reports surface actual kitchen clearances independently of a shop failure', async () => {
  const cabinet = {kitchenUse:'wall',panelThicknessMm:16,depthMm:276,shelfCount:1,
    doors:'overlay-double16',back:{mode:'inset',thicknessMm:10}};
  const measured = {source:'synthetic upper unit',width:600,height:2300,depth:294,runs:[{id:'a',width:600,levels:[
    {id:'void',height:1600,reserve:true},{id:'upper',height:700,cabinet}
  ]}]};
  for (const fn of [planMeasuredProject,generateMeasuredDrawings]) {
    const args = {measured,frontEdgeBand:{thicknessMm:2},shopProfile:{minEdgeBandablePartMm:275}};
    const result = await fn(args);
    assert.equal(result.ok,false);
    assert.equal(result.compliance.kitchenMeasurements[0].depthMm,268);
    assert.equal(result.compliance.kitchenMeasurements[0].upperShelfHeightMm,1958);
    assert.deepEqual(result.compliance.gostIssues,[]);
    assert.deepEqual(result.compliance.gostWarnings.map(w=>w.code),['BELOW_FUNCTIONAL_MINIMUM','REVIEW_HIGH_SHELF_USE']);
    assert.ok(result.compliance.shopIssues.some(i=>i.code==='PART_BELOW_EDGEBANDER_MIN' && i.minSideMm===274));
    const compact = await fn({...args,compact:true});
    assert.equal(compact.openQuestions.find(q=>q.field==='depthMm').actualMm,268);
    assert.ok(compact.discrepancies.some(q=>q.code==='PART_BELOW_EDGEBANDER_MIN'));
  }
  const direct = await checkProductionRules({project:{compartments:[{type:'kitchen-base',
    depthMm:460,plinthHeightMm:79,plinthSetbackMm:0}]}});
  assert.deepEqual(direct.gostIssues.map(i=>i.field),['plinthHeightMm','plinthSetbackMm']);
  assert.deepEqual(direct.gostWarnings,[]);
});
