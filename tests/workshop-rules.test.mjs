import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { makeAssemblyTransfer } from '../fixtures/measured-transfer.mjs';
import { checkOverallDimension, checkShelfDeflection, checkStorageCompartment,
  evaluateProductionCompliance } from '../scripts/gost-rules.mjs';
import { evaluateMeasuredCompliance } from '../scripts/measured-compliance.mjs';
import { compileMeasuredDraftRecipe, measuredVerdict } from '../scripts/measured-draft-plan.mjs';
import { compactMeasuredResult } from '../scripts/measured-compact.mjs';

test('nominal envelopes and absent warpage measurements never certify a zero deviation', () => {
  const run = (nominalMm, widthMm) => {
    const range = checkOverallDimension({nominalMm});
    assert.equal(range.deviationMm, null);
    const measured = evaluateMeasuredCompliance({width:nominalMm, height:800, depth:400, transfer:[]});
    assert.ok(measured.unverified.includes('OVERALL_DIMENSIONS_NOT_MEASURED'));
    assert.match(measured.standardsChecked[0], /номиналов/);
    const warpage = {category:'panel',lengthMm:600,widthMm};
    const result = evaluateProductionCompliance({warpageChecks:[warpage]});
    assert.ok(result.unverified.includes('WARPAGE_NOT_MEASURED'));
    assert.equal(result.gostWarnings[0].code, 'REVIEW_WARPAGE_BOUNDARY');
    const actual = evaluateProductionCompliance({overallDimensions:[{nominalMm,actualMm:nominalMm+5}],
      warpageChecks:[{...warpage,measuredMm:0.401}]});
    assert.deepEqual(actual.gostIssues.map(i=>i.code), ['DIMENSION_DEVIATION_EXCEEDED','WARPAGE_LIMIT_EXCEEDED']);
    assert.deepEqual(actual.unverified,['SHOP_PROFILE_NOT_CONFIGURED']);
  };
  run(2000,450);
  property('shop-nominal-not-metrology', 12, r => run(r.int(400,2000),r.int(301,599)));
});

test('the deflection threshold is never rounded up at fractional millimetre spans', () => {
  const check = spanMm => {
    const floor = Math.floor(spanMm*5)/1000;
    assert.equal(checkShelfDeflection({spanMm,measuredDeflectionMm:floor}).ok, true);
    assert.equal(checkShelfDeflection({spanMm,measuredDeflectionMm:(Math.floor(spanMm*5)+1)/1000}).ok, false);
  };
  check(700.1);
  property('shop-no-upward-rounding', 15, r => check(r.int(400,1000)+0.1));
});

test('storage clearances allow both linen orientations and require full small dish depth', () => {
  const run = (extra,delta) => {
    for (const [widthMm,depthMm] of [[300+extra,400],[400,300+extra]]) {
      assert.equal(checkStorageCompartment({type:'other-linen',widthMm,depthMm}).ok,true);
    }
    assert.equal(checkStorageCompartment({type:'other-linen',widthMm:300,depthMm:400-delta}).ok,false);
    const dish = depthMm => checkStorageCompartment({type:'dishes-small',depthMm,shelfClearHeightMm:150});
    assert.equal(dish(150+extra).ok,true);
    assert.equal(dish(150-delta).ok,false);
  };
  run(0,0.001);
  property('shop-storage-orientation', 12, r => run(r.int(0,99),r.int(1,19999)/1000));
});

test('edge banders receive trimmed blanks and missing stock data stays explicit', () => {
  const run = (min,delta) => {
    const panel = {id:'side',lengthMm:800,widthMm:min,cutLengthMm:800,cutWidthMm:min,edgeBanded:true};
    const check = p => evaluateProductionCompliance({panels:[p]}, {minEdgeBandablePartMm:min});
    assert.equal(check(panel).ok,true);
    const small = check({...panel,cutWidthMm:min-delta});
    assert.equal(small.shopIssues[0].code,'PART_BELOW_EDGEBANDER_MIN');
    assert.equal(small.shopIssues[0].minSideMm,min-delta);
    assert.deepEqual(small.gostIssues,[]);
    assert.ok(check({...panel,edgeBanded:undefined}).unverified.includes('BANDING_NOT_SPECIFIED'));
    assert.throws(()=>check({...panel,cutWidthMm:undefined}));
    assert.throws(()=>evaluateProductionCompliance({}, {maxSheetLengthMm:min}));
    assert.throws(()=>evaluateProductionCompliance({}, {maxSheetWidthMm:min}));
  };
  run(80,0.001);
  property('shop-edge-blank-before-banding', 12, r => run(r.int(50,150),r.int(1,4)/2));
});

test('an overlay drawer keeps the design limit without posing as a door', () => {
  const check = (gap,sectioned) => {
    const drawers = [{id:'d',front:{mode:'overlay',perimeterGapMm:gap}}];
    const spec = sectioned ? {sections:[{id:'unit',drawers}]} : {drawers};
    const result = measuredVerdict({transfer:[{id:'mod',spec}]},{ok:true},null);
    assert.equal(result.ok,gap<=2);
    if (gap>2) assert.equal(result.zones[0].issues[0].code,'OVERLAY_DRAWER_REVEAL_EXCEEDED');
    const assembly = makeAssemblyTransfer({id:'mod'});
    assembly.spec.drawers = drawers;
    const plan = {source:'synthetic drawer',width:600,height:800,depth:360,transfer:[assembly]};
    const {compliance,verdict} = compileMeasuredDraftRecipe(plan);
    assert.equal(verdict.ok,gap<=2);
    assert.deepEqual(compliance.gostIssues,[]);
    assert.ok(!compliance.standardsChecked.some(s=>s.includes('5.2.2')));
    assert.ok(!compliance.unverified.includes('INSET_DRAWER_OPENING_UNVERIFIED'));
  };
  check(2,false);
  check(2.001,true);
  property('shop-overlay-is-not-inset', 12, r => check(r.int(1,4),r.pick([true,false])));
});

test('declared kitchen storage uses installed inner planes and reports only advisory departures', () => {
  const run = (depth, gap, setback, baseY, shelfY) => {
    // Transfer coordinates before rotation. The back is inset by 8 mm.
    const panel = (panelId,lo,hi) => ({panelId,worldMinMm:lo,worldMaxMm:hi,faceSizeMm:[300,400,16]});
    const layout = {placements:[
      panel('side-left',[0,baseY,20],[16,baseY+800,depth+20]),
      panel('plinth',[20,baseY,20+setback],[380,baseY+79,36+setback]),
      panel('countertop',[0,baseY+800,0],[400,baseY+838,610]),
      panel('back',[0,baseY,depth+12],[400,baseY+800,depth+20]),
      panel('door-left',[1,baseY,4-gap],[399,baseY+800,20-gap]),
      panel('shelf-1',[16,shelfY-16,20],[384,shelfY,depth+12])
    ]};
    const assembly = {id:'a/base',layout};
    const plan = {source:'synthetic',width:400,height:2500,depth:610,transfer:[assembly]};
    assert.deepEqual(evaluateMeasuredCompliance(plan).kitchenMeasurements,[]);
    assembly.kitchenUse = 'base';
    const res = evaluateMeasuredCompliance(plan);
    assert.equal(res.ok,true);
    assert.deepEqual(res.kitchenMeasurements,[{id:'a/base',type:'kitchen-base',depthMm:depth-8+gap,
      worktopHeightMm:baseY+838,worktopDepthMm:610,plinthHeightMm:79,plinthSetbackMm:setback}]);
    const has = field => res.gostWarnings.some(w=>w.field===field);
    assert.equal(has('depthMm'),depth-8+gap<460);
    assert.equal(has('plinthSetbackMm'),setback<50);
    assert.equal(has('plinthHeightMm'),true);
    assert.equal(has('worktopDepthMm'),true);
    assert.equal(has('worktopHeightMm'),baseY<12 || baseY>62);
    assembly.kitchenUse='wall';
    const wall = evaluateMeasuredCompliance(plan);
    assert.equal(wall.gostWarnings.some(w=>w.field==='depthMm'),depth-8+gap<270);
    assert.equal(wall.gostWarnings.some(w=>w.code==='REVIEW_HIGH_SHELF_USE'),shelfY>1900);
    layout.placements = layout.placements.filter(p=>p.panelId!=='back');
    assert.ok(evaluateMeasuredCompliance(plan).gostWarnings.some(w=>w.field==='depthMm' &&
      w.code==='KITCHEN_DIMENSION_UNVERIFIED' && w.actualMm===null));
  };
  run(465,2,0,11,1901);
  run(276,2,50,12,1900);
  property('shop-kitchen-datums', 18, r => run(r.int(255,480),r.int(1,4),r.int(40,55),r.int(0,90),r.int(1750,2100)));
});

test('the compiler forwards declared kitchen dimensions and compact review preserves the warning', () => {
  const run = (depthMm,frontFacing) => {
    const transfer = makeAssemblyTransfer({id:'a/base',depthMm,originMm:[0,0,18],doors:'overlay-double16'});
    transfer.kitchenUse = 'wall';
    const plan = {source:'synthetic',width:600,height:800,depth:depthMm+18,transfer:[transfer]};
    const result = compileMeasuredDraftRecipe(plan,{frontFacing});
    assert.equal(result.compliance.derivedPanels,6);
    assert.equal(result.compliance.kitchenMeasurements.length,1);
    const row = compactMeasuredResult(result).openQuestions.find(q=>q.code==='KITCHEN_DIMENSION_UNVERIFIED');
    assert.equal(row.field,'depthMm');
    assert.equal(row.id,'a/base');
  };
  run(360,'+Z');
  property('shop-compact-review', 6, r => run(r.int(250,600),r.pick(['+Z','-Z'])));
});
