import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {evaluateMeasuredCompliance} from '../scripts/measured-compliance.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {checkOverallDimension, checkWarpageLimit, checkGlassShelfThickness,
  evaluateProductionCompliance, checkShopProductionProfile} from '../scripts/gost-rules.mjs';

test('inset drawer reveals use the four installed edges of the individual opening', () => {
  // The declared front stays unchanged while the physical edges move.
  const check = (bottom, top, left, right, y) => {
    const unit = makeAssemblyTransfer({id:'m',originMm:[0,y,0],heightMm:800});
    const drawer = {id:'d',front:{mode:'inset',bottomYmm:17.5,heightMm:180,perimeterGapMm:1.5}};
    unit.spec.sections = [{id:'a'},{id:'b',drawers:[drawer]}];
    const panel = (panelId,x0,y0,x1,y1,z=0) => ({panelId,faceSizeMm:[x1-x0,y1-y0,16],
      worldMinMm:[x0,y+y0,z],worldMaxMm:[x1,y+y1,360]});
    const shelf = panel('section-b-shelf-1',316,199,584,215);
    const face = panel('d-facade',(316000+left)/1000,0,(584000-right)/1000,180);
    face.worldMinMm[1] = ((y+16)*1000+bottom)/1000;
    face.worldMaxMm[1] = ((y+199)*1000-top)/1000;
    face.worldMaxMm[2] = 16;
    unit.layout.placements.push(panel('partition-1',300,16,316,784),
      panel('section-a-shelf-1',16,198,300,214),shelf,face);
    const run = () => evaluateMeasuredCompliance({width:600,height:y+800,depth:360,transfer:[unit]});
    const actual = run();
    const expected = Object.entries({left,right,bottom,top}).map(([side,u]) =>
      ({id:'m/d-front-gap-'+side,kind:'inset-drawer',gapMm:u/1000}));
    assert.deepEqual(actual.insetDrawerGaps,expected);
    assert.equal(actual.ok,expected.every(g => g.gapMm<=1.5));
    assert.deepEqual(actual.gostIssues.map(({code,id,gapMm,limitMm}) => [code,id,gapMm,limitMm]),
      expected.filter(g => g.gapMm>1.5).map(g => ['OPENING_GAP_EXCEEDED',g.id,g.gapMm,1.5]));
    assert.ok(!actual.unverified.includes('INSET_DRAWER_VERTICAL_GAPS_UNVERIFIED'));
    // A recessed shelf no longer bounds the front. The tall space above it
    // is not a reveal. Side clearances remain independently measurable.
    shelf.worldMinMm[2]=16;
    const open=run();
    assert.ok(open.unverified.includes('INSET_DRAWER_VERTICAL_GAPS_UNVERIFIED'));
    assert.deepEqual(open.insetDrawerGaps,expected.slice(0,2));
    assert.equal(open.ok,left<=1500 && right<=1500);
    unit.layout.placements.pop();
    assert.ok(run().unverified.includes('INSET_DRAWER_OPENING_UNVERIFIED'));
  };
  for (const gap of [1500,1501,3000,20000]) {
    check(gap,1500,1500,1500,0);
    check(1500,gap,1501,1502,722);
  }
  property('inset-installed-edges',20,r => check(r.int(1000,3000),r.int(1000,3000),
    r.int(1000,2000),r.int(1000,2000),r.int(0,1200)));
});

test('GOST table tiers and boundary reviews use whole micrometres after dimension sums', () => {
  const sum=960.1+560.2+479.7;
  assert.ok(sum>2000);
  assert.equal(checkOverallDimension({nominalMm:sum,actualMm:2004.001}).ok,false);
  const check = (sign, factor) => {
    const noisy = n => n + sign*factor*n*Number.EPSILON;
    for (const [n,tol,next] of [[2000,4,5],[3150,5,8],[5000,8,12],[8000,12,null]]) {
      const report=checkOverallDimension({nominalMm:noisy(n),actualMm:n+tol});
      assert.equal(report.ok,true);
      assert.equal(report.toleranceMm,tol);
      assert.equal(report.deviationMm,tol);
      assert.equal(checkOverallDimension({nominalMm:n+.001}).toleranceMm,next);
    }
    const warp=(lengthMm,widthMm) => ({category:'door',lengthMm,widthMm});
    assert.equal(checkWarpageLimit(warp(800,noisy(300))).regulated,false);
    assert.equal(checkWarpageLimit(warp(800,300.001)).limitMm,1.2);
    for (const [w,limit] of [[warp(noisy(600),400),.2],[warp(700,noisy(600)),1.2]]) {
      const result=evaluateProductionCompliance({warpageChecks:[w]});
      assert.deepEqual(result.gostWarnings.map(r=>[r.code,r.limitMm]),[['REVIEW_WARPAGE_BOUNDARY',limit]]);
    }
    for (const [n,at,above] of [[500,4,5],[650,5,6],[900,6,null]]) {
      const glass=spanMm => checkGlassShelfThickness({spanMm,thicknessMm:at});
      assert.equal(glass(noisy(n)).minThicknessMm,at);
      assert.equal(glass(n+.001).minThicknessMm,above);
      assert.equal(glass(n+.001).ok,false);
    }
  };
  check(1,1);
  check(-1,1);
  property('gost-micrometre-tiers',12,r => check(r.pick([-1,1]),r.int(1,100)));
  assert.throws(()=>checkWarpageLimit({category:'door',lengthMm:600.0001,widthMm:400}),RangeError);
  assert.throws(()=>checkGlassShelfThickness({spanMm:500.0001,thicknessMm:4}),RangeError);
});

test('sheet limits see the clipped blank on either axis and never mix partial pairs', () => {
  const run = (depth,band) => {
    const plan = {source:'synthetic',width:260,height:300,depth,
      transfer:[makeAssemblyTransfer({id:'m',widthMm:260,heightMm:300,depthMm:depth})]};
    const check = maxSheetLengthMm => compileMeasuredDraftRecipe(plan,
      {frontEdgeBand:{thicknessMm:band},shopProfile:{maxSheetLengthMm,maxSheetWidthMm:300}}).compliance;
    const blank=depth-band;
    assert.equal(check(blank).ok,true);
    const small=check(blank-.001);
    assert.equal(small.ok,false);
    assert.deepEqual(small.shopIssues.map(i=>i.sizeMm),[[blank,300],[blank,300],[228,blank],[228,blank]]);
    const direct = panel => checkShopProductionProfile({panels:[panel]},
      {maxSheetLengthMm:300,maxSheetWidthMm:blank});
    assert.equal(direct({lengthMm:blank,widthMm:300}).ok,true);
    const p={lengthMm:depth,widthMm:301};
    assert.equal(direct(p).ok,false);
    assert.equal(direct({...p,cutLengthMm:blank,cutWidthMm:300}).ok,true);
    assert.equal(direct({...p,cutLengthMm:blank,cutWidthMm:300.001}).ok,false);
    assert.throws(()=>direct({...p,cutLengthMm:blank}),RangeError);
    assert.throws(()=>direct({...p,cutWidthMm:300}),RangeError);
  };
  run(400,2);
  property('shop-bounds-blank',10,r=>run(r.int(350,800),r.pick([.5,1,2])));
});

test('shelf span limits canonicalize thickness keys and reject contradictory aliases', () => {
  const check=(coreMm,limit) => {
    const key=coreMm.toFixed(3);
    const run=(maxUnsupportedShelfSpanMm,spanMm=limit) => checkShopProductionProfile(
      {shelves:[{id:'p',coreMm,spanMm}]},{maxUnsupportedShelfSpanMm});
    assert.equal(run({[key]:limit}).ok,true);
    assert.equal(run({[key]:limit,[key+'0']:limit}).ok,true);
    const over=run({[key]:limit},limit+.001);
    assert.equal(over.issues[0].code,'UNSUPPORTED_SHELF_SPAN_EXCEEDED');
    assert.equal(over.issues[0].maxSpanMm,limit);
    assert.throws(()=>run({[coreMm]:limit,[key+'0']:limit+1}),/Conflicting/);
  };
  check(16,800);
  assert.throws(()=>checkShopProductionProfile({}, {maxUnsupportedShelfSpanMm:{16:800,'16.0':801}}),/Conflicting/);
  for (const key of ['0','16.0001','1.6e1','16 ','16.0000000000000001']) {
    assert.throws(()=>checkShopProductionProfile({}, {maxUnsupportedShelfSpanMm:{[key]:800}}));
  }
  property('shop-shelf-key-aliases',20,r=>check(r.int(12000,32000)/1000,r.int(300,1200)));
});

test('the highest shelf and shared boards are measured for their installed kitchen module', () => {
  const run=(lower,upper,setback,reverse) => {
    const wall=makeAssemblyTransfer({id:'wall',heightMm:2400,clearHeights:[lower-32,upper-lower-16,2384-upper]});
    wall.kitchenUse='wall';
    const owner=makeAssemblyTransfer({id:'owner'}), base=makeAssemblyTransfer({id:'base',originMm:[600,0,40]});
    base.kitchenUse='base';
    const shared = (panelId,lo,hi) => ({panelId,worldMinMm:lo,worldMaxMm:hi,
      faceSizeMm:[1200,hi[1]-lo[1],hi[2]-lo[2]], sharedAssemblyIds:['owner','base']});
    owner.layout.placements.push(shared('countertop',[0,820,0],[1200,858,600]),
      shared('plinth',[0,0,40+setback],[1200,100,56+setback]));
    if (reverse) wall.layout.placements.reverse();
    const result=evaluateMeasuredCompliance({width:1200,height:2400,depth:600,
      transfer:reverse?[wall,base,owner]:[owner,base,wall]});
    const byId=id=>result.kitchenMeasurements.find(k=>k.id===id);
    assert.equal(byId('wall').upperShelfHeightMm,upper);
    assert.equal(result.gostWarnings.some(w=>w.code==='REVIEW_HIGH_SHELF_USE'),upper>1900);
    assert.deepEqual(byId('base'),{id:'base',type:'kitchen-base',worktopHeightMm:858,worktopDepthMm:600,
      plinthHeightMm:100,plinthSetbackMm:setback});
  };
  run(1760,1900.001,50,false);
  run(1800,1900,49,true);
  property('kitchen-highest-and-shared',12,r=>run(r.int(1600,1800),r.int(1901,2200),r.int(40,70),r.pick([true,false])));
});
