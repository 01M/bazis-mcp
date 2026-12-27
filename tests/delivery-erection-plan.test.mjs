import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {cornerProject} from '../fixtures/corner.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {bundleMeasuredDraftLibrary,loadMeasuredDraftSources} from '../scripts/measured-draft-bundle.mjs';

const route=()=>({minCeilingMm:2240,clearanceMm:5,doors:[{widthMm:900,heightMm:2050}],
  elevator:{widthMm:1000,heightMm:2150,depthMm:2445,door:{widthMm:780,heightMm:2050}},
  turns:[{entryWidthMm:900,exitWidthMm:800,widthMm:2600,depthMm:2700,heightMm:2300}]});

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
