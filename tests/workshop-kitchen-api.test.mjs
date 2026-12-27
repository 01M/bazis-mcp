import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {cornerProject} from '../fixtures/corner.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {runnerDrawer} from '../fixtures/measured-runner-binding.mjs';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {bundleMeasuredDraftLibrary,loadMeasuredDraftSources} from '../scripts/measured-draft-bundle.mjs';
import {planMeasuredProject, generateMeasuredDrawings} from '../dist/measured-tools.js';
import {checkProductionRules} from '../dist/production-rules.js';

test('compiled inset drawers and the offline script agree across the 1.5 mm reveal', () => {
  const {code}=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
  const bundled=vm.runInNewContext(code+'\nmeasuredDraftPlan.compileMeasuredDraftRecipe');
  for (const bottomYmm of [17.5,17.501,19]) {
    const height=215, heightMm=(197500-Math.round(bottomYmm*1000))/1000;
    const drawer={...runnerDrawer(),front:{mode:'inset',bottomYmm,heightMm,thicknessMm:16}};
    const cabinet={depthMm:480,panelThicknessMm:16,shelfCount:0,drawers:[drawer]};
    const plan=planMeasured({source:'inset',width:600,height,depth:480,
      runs:[{id:'m',width:600,levels:[{id:'base',height,cabinet}]}]});
    for (const compile of [compileMeasuredDraftRecipe,bundled]) {
      const {compliance,ok}=compile(plan);
      assert.equal(ok,bottomYmm===17.5);
      const gap=(Math.round(bottomYmm*1000)-16000)/1000;
      assert.deepEqual(Array.from(compliance.insetDrawerGaps,g=>g.gapMm),[1.5,1.5,gap,1.5]);
      assert.deepEqual(Array.from(compliance.gostIssues,i=>[i.id,i.code,i.gapMm,i.limitMm]),
        ok?[]:[['m/base/d-front-gap-bottom','OPENING_GAP_EXCEEDED',gap,1.5]]);
    }
  }
});

test('wall units on both corner wings flag the upper of two shelves for either front direction', () => {
  for (const turn of ['left','right']) for (const frontFacing of ['-Z','+Z']) {
    const input=cornerProject(turn);
    input.height=2200;
    for (const row of [input,input.corner]) {
      const levels=row.runs[0].levels;
      const cabinet={...levels[0].cabinet,kitchenUse:'wall',shelfCount:2};
      levels.push({id:'space',height:760,reserve:true},{id:'upper',height:720,cabinet});
    }
    const {recipe,compliance}=compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}));
    const high=compliance.gostWarnings.filter(w=>w.code==='REVIEW_HIGH_SHELF_USE');
    assert.equal(high.length,2);
    for (const id of ['a/upper','b/upper']) {
      const shelves=recipe.assemblies.find(a=>a.id===id).panels.filter(p=>p.role==='shelf');
      assert.deepEqual(shelves.map(p=>p.worldMaxMm[1]),[1731,1966]);
      assert.equal(high.find(w=>w.id===id).actualMm,1966);
    }
  }
});

test('the non-owner base reports both boards shared across the dishwasher', () => {
  for (const frontFacing of ['-Z','+Z']) {
    const input=modernKitchen();
    input.runs[2].levels[0].cabinet.kitchenUse='base';
    const {recipe,compliance}=compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}));
    const base=recipe.assemblies.find(a=>a.id==='drawers/base');
    assert.ok(!base.panels.some(p=>['countertop','plinth'].includes(p.role)));
    assert.deepEqual(compliance.kitchenMeasurements,[{id:base.id,type:'kitchen-base',
      worktopHeightMm:858,worktopDepthMm:600,plinthHeightMm:100,plinthSetbackMm:50}]);
    assert.deepEqual(compliance.gostWarnings.map(w=>w.field),['depthMm']);
  }
});

test('production rules accept paired cut dimensions and unambiguous thickness aliases',async()=>{
  const panel={id:'side',lengthMm:400,widthMm:300,coreMm:16,cutLengthMm:398,cutWidthMm:300};
  const run=(p,maxSheetLengthMm=398,maxUnsupportedShelfSpanMm={'16.0':800}) => checkProductionRules({
    project:{panels:[p],shelves:[{id:'s',coreMm:16,spanMm:800}]},
    shopProfile:{maxSheetLengthMm,maxSheetWidthMm:300,maxUnsupportedShelfSpanMm}});
  assert.equal((await run(panel)).ok,true);
  assert.deepEqual((await run(panel,397.999)).shopIssues.map(i=>i.sizeMm),[[398,300]]);
  await assert.rejects(run({...panel,cutWidthMm:undefined}),/Supply both/);
  await assert.rejects(run(panel,398,{16:799,'16.0':800}),/Conflicting/);
});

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
