import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {cornerProject} from '../fixtures/corner.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {bundleMeasuredDraftLibrary,loadMeasuredDraftSources} from '../scripts/measured-draft-bundle.mjs';
import {property} from '../fixtures/property.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

const route=()=>({minCeilingMm:2240,clearanceMm:5,doors:[{widthMm:900,heightMm:2050}],
  elevator:{widthMm:1000,heightMm:2150,depthMm:2445,door:{widthMm:780,heightMm:2050}},
  turns:[{entryWidthMm:900,exitWidthMm:800,widthMm:2600,depthMm:2700,heightMm:2300}]});

test('room and lift motion use absolute ceiling Y even when a lower route limits erection',()=>{
  const check=(frontFacing,lift,cap)=>{
    const cabinet={depthMm:382,panelThicknessMm:16,shelfCount:1,liftOffClearanceMm:16};
    if (lift) cabinet.doors={mode:'overlay-lift',thicknessMm:16};
    const measured={source:'upper survey',width:600,height:900,depth:400,
      site:{height:980,minGap:0,maxGap:100,commonDatum:true,source:'survey'},
      roomEnvelope:{commonDatum:true,toleranceMm:1,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,
        levels:[0,600].map(xMm=>({xMm,zMm:0,floorYMm:-11,ceilingYMm:1010})),
        sections:[0,550,1100].map(yMm=>({yMm,leftMm:-200,widthMm:1000})),zones:[]},
      deliveryAndErection:{minCeilingMm:910,clearanceMm:5,doors:[{widthMm:800,heightMm:2000}]},
      runs:[{id:'r',width:600,levels:[{id:'upper',height:900,cabinet}]}],
      kinematics:{ceilingYMm:960,doorMaxAngleDeg:90}};
    const plan=planMeasured(measured,{frontFacing});
    const compile=ceilingYMm=>compileMeasuredDraftRecipe(plan,{kinematics:{ceilingYMm}});
    const {recipe,kinematics,ok}=compile(cap);
    const motion=lift?'liftMotion':'roomMotion';
    assert.equal(ok,true);
    assert.equal(recipe[motion].ceilingYMm,cap);
    assert.equal(recipe.deliveryAndErection.ceilingYMm,cap);
    assert.equal(recipe.deliveryAndErection.clearHeightMm,910);
    if(lift) assert.equal(kinematics.liftSweeps[0].ceilingClearanceMm,cap-898);
    const other=compile(955).recipe;
    const pack=buildMeasuredDrawingPack(recipe);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    for(const key of [motion,'roomEnvelope','verdict']) {
      const bad={...recipe,[key]:other[key]};
      assert.throws(()=>validateMeasuredDraftRecipe(bad),/ceiling/i);
      assert.ok(verifyMeasuredDrawingPack(bad,pack).issues.some(i=>i.code==='INSTALLATION_SOURCE'));
    }
  };
  for(const sign of ['+Z','-Z']) for(const lift of [false,true]) check(sign,lift,920);
  property('room and lift ceiling substitution',6,({int,pick})=>check(pick(['+Z','-Z']),pick([true,false]),int(916,950)));
});

test('delivery checks each compiled board on either wing and blocks a short cabin across recipe admission',()=>{
  const {code}=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
  const validate=vm.runInNewContext(code+'\nmeasuredDraftPlan.validateMeasuredDraftRecipe');
  for (const frontFacing of ['+Z','-Z']) for (const swap of [false,true]) {
    const project=modernKitchen();
    if (swap) {
      [project.runs,project.corner.runs]=[project.corner.runs,project.runs];
      [project.width,project.corner.width]=[project.corner.width,project.width];
      project.corner.turn='right';
    }
    project.deliveryAndErection=route();
    const compile=()=>compileMeasuredDraftRecipe(planMeasured(project,{frontFacing}));
    const {recipe,ok}=compile();
    assert.ok(ok);
    const report=recipe.deliveryAndErection;
    assert.equal(report.verdict,'assemble-upright-required');
    assert.equal(report.modules.length,4);
    assert.deepEqual(report.modules.find(m=>m.id==='tower/full').sizeMm,[600,2200,600]);
    const planned=recipe.assemblies.flatMap(a=>a.panels);
    const sorted=a=>a.slice().sort((p,q)=>p-q);
    assert.deepEqual(report.parts.map(p=>[p.id,sorted(p.sizeMm)]),
      planned.map(p=>[p.identity,sorted(p.faceSizeMm)]));
    const top=report.parts.find(p=>p.id==='sink/base/countertop');
    // A carries the full corner extension, B stops against A.
    assert.deepEqual(top.sizeMm,[swap?1840:2440,38,600]);
    assert.equal(report.parts.every(p=>p.route.ok),true);
    assert.ok(validate(JSON.parse(JSON.stringify(recipe))));
    project.deliveryAndErection.elevator.depthMm=swap?1844.999:2444.999;
    project.deliveryAndErection.elevator.door.heightMm=1800;
    const bad=compile();
    assert.equal(bad.ok,false);
    assert.equal(bad.verdict.status,'blocked');
    assert.equal(bad.verdict.installation.deliveryVerdict,'split-or-replan-required');
    assert.deepEqual(bad.verdict.zones.find(z=>z.id==='sink/base').issues,
      [{code:'DELIVERY_PART_BLOCKED',id:top.id,check:'deliveryAndErection'}]);
    assert.ok(validate(bad.recipe));
    bad.recipe.deliveryAndErection.issues=[];
    assert.throws(()=>validate(bad.recipe),/evidence mismatch/);
    assert.throws(()=>validateMeasuredDraftRecipe(bad.recipe),/evidence mismatch/);
  }
});

test('assembly measurements include signed handles and cannot clear simultaneous door conflicts',()=>{
  for (const frontFacing of ['+Z','-Z']) for (const hand of ['left','right']) {
    const project=cornerProject(hand);
    project.corner.handleMm={A:21,B:27};
    project.kinematics={handleProjectionMm:24};
    project.deliveryAndErection=route();
    const {recipe,ok,verdict}=compileMeasuredDraftRecipe(planMeasured(project,{frontFacing}),
      {kinematics:{handleProjectionMm:12}});
    assert.equal(ok,false);
    assert.ok(verdict.issues.some(i=>i.code==='door-vs-door'));
    const d=recipe.deliveryAndErection;
    assert.equal(d.verdict,'lift-ok');
    assert.deepEqual(d.modules.map(m=>m.sizeMm),[[600,720,602],[600,720,605]]);
  }
});
