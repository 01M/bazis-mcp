import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {fittingSite} from '../fixtures/measured-fittings.mjs';
import {compileMeasuredDraftRecipe as compile,validateMeasuredDraftRecipe as validate} from '../scripts/measured-draft-plan.mjs';
import {verifyPackagePolicy} from '../scripts/measured-package-evidence.mjs';
import {compactMeasuredResult} from '../scripts/measured-compact.mjs';
import {validateCraftInventory} from '../scripts/craft-defaults.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

const wire=o=>JSON.parse(JSON.stringify(o));
const limit=customSpecMaxMm=>({basis:'drawing',customSpecMaxMm});
function cabinet(doors) {
  const offset=doors?doors.thicknessMm+2:0;
  return {orderScope:'diagnostic',source:'synthetic',width:600,height:800,depth:360+offset,
    transfer:[makeAssemblyTransfer({id:'a',originMm:[0,0,offset],doors})]};
}
const pair=(centerGapMm=3,perimeterGapMm=1)=>cabinet({mode:'overlay-double',thicknessMm:18,
  centerGapMm,perimeterGapMm,centerSpec:limit(centerGapMm),
  openingSpec:{left:limit(perimeterGapMm),right:limit(perimeterGapMm)}});
const issue=(c,code)=>c.verdict.issues.find(i=>i.code===code);

test('H04 manual dowels and through connectors enforce machining without a finish preset',()=>{
  const plan=cabinet(),d=fittingSite('dowel','faceButt');
  plan.fittings=[d];
  const cut=(policy,frontFacing)=>compile(plan,{frontFacing,shopProfile:{
    stockPolicy:{bodyMaterial:'particleboard'},machiningPolicy:policy}});
  const safe={driftMm:1,tipMm:1,minWallMm:{particleboard:4},minWebMm:5};
  const good=cut(safe,'-Z');
  assert.equal(good.ok,true);
  assert.equal(good.recipe.minWebMm,5);
  assert.equal(good.compliance.machining.minWebMm,5);
  assert.equal(validate(wire(good.recipe),{native:true}),true);
  const stale=wire(good.recipe);
  stale.craft.engineering.driftMm=1.001;
  assert.throws(()=>validate(stale),/Craft conflict/);
  assert.throws(()=>validate(stale,{native:true}),/Blocked machining/);
  assert.equal(issue(cut({...safe,tipMm:8}),'BORE_BREAKTHROUGH').remainingMm,0);
  assert.equal(issue(cut({...safe,driftMm:5}),'BORE_BREAKTHROUGH').remainingMm,0);
  property('dowel residual at both sides of one micron',18,({int,pick})=>{
    const driftMm=int(0,4900)/1000,wall=(5000-Math.round(driftMm*1000))/1000;
    for (const over of [0,.001]) {
      const min=Math.round((wall+over)*1000)/1000;
      const c=cut({...safe,driftMm,minWallMm:{particleboard:min}},pick(['+Z','-Z']));
      assert.equal(c.ok,!over);
      if (over) assert.equal(issue(c,'BORE_WALL_BELOW_MIN').remainingMm,wall);
    }
  });
  const kon={...d,kind:'connector',bores:[
    {...d.bores[0],at:[0,8,40],axis:[1,0,0],t:16,d:8,drillMode:1},
    {...d.bores[1],t:37,d:5}]};
  plan.fittings=[kon];
  const blocked=compile(plan);
  assert.ok(issue(blocked,'VISIBLE_CONFIRMAT'));
  assert.ok(blocked.compliance.unverified.includes('catalogCalibrationRequired'));
  assert.throws(()=>validate(blocked.recipe,{native:true}),/catalogCalibrationRequired/);
  delete plan.fittings;
  plan.workshopHardware={joints:[{identity:'a/bottom',receiverId:'a/side-left',
    article:'KON 7x50',offsetsMm:[55],dowelOffsetsMm:[87]}]};
  const calculated=cut(safe);
  assert.ok(issue(calculated,'VISIBLE_CONFIRMAT'));
  assert.equal(calculated.recipe.craft.layout.sites.length,2);
  assert.ok(calculated.compliance.unverified.includes('catalogCalibrationRequired'));
});

test('H07 replay compares installed seams and separate reveals to the declared maximum',()=>{
  const run=(center,edge,frontFacing)=>{
    const plan=pair(center,edge);
    for (const p of plan.transfer[0].layout.placements)
      p.worldMaxMm=p.worldMaxMm.map(v=>Math.round(v*1000)/1000);
    const recipe=wire(compile(plan,{frontFacing}).recipe);
    assert.ok(recipe.verdict.ok);
    assert.equal(validate(recipe,{native:true}),true);
    for (const key of ['center','left','right']) {
      const changed=wire(recipe),d=changed.assemblies[0].spec.doors;
      const spec=key==='center'?d.centerSpec:d.openingSpec[key];
      spec.customSpecMaxMm=Math.round(spec.customSpecMaxMm*1000-1)/1000;
      assert.throws(()=>validate(changed),/door gap/);
      assert.throws(()=>validate(changed,{native:true}),/door gap/);
    }
  };
  run(3,1,'+Z');
  property('finished seam microns',16,({int,pick})=>run(int(2000,3800)/1000,int(950,1950)/1000,pick(['+Z','-Z'])));
  const plan=pair();
  plan.transfer[0].spec.doors.centerSpec=limit(2.999);
  const blocked=compile(plan);
  assert.equal(blocked.ok,false);
  assert.equal(validate(wire(blocked.recipe)),true);
  assert.throws(()=>validate(blocked.recipe,{native:true}),/door gap/);
});

test('H08 M12 package binds pulls, obstacles, movers, unverified questions and the entire sweep',()=>{
  const plan=pair();
  const identity='a/door-left';
  plan.kinematics={handleProjectionMm:4,doorMaxAngleDeg:86,doorLimiters:{[identity]:85},
    obstacles:[{id:'far',minMm:[900,0,0],maxMm:[930,780,200]}],
    hingeKinematics:[{identity,table:'clip-110',tbMm:4,edgeRadiusMm:1}]};
  const c=compile(plan,{kinematics:{handleProjectionMm:6}});
  assert.equal(c.ok,true);
  const m={ok:true,totals:c.recipe.totals,unresolved:[],verdict:c.verdict,partialAccepted:false,
    complianceOk:true,complianceOverride:false,gostIssueCount:0,shopIssueCount:0,
    kinematicsOk:true,kinematicsConflictCount:0};
  const original=wire({m,plan,...c});
  const verify=o=>verifyPackagePolicy(o.m,o.recipe,o.plan,o.compliance,o.kinematics);
  verify(original);
  const plain=pair(),compiled=compile(plain);
  const mixed=wire({m:{...m,totals:compiled.recipe.totals,verdict:compiled.verdict},plan:plain,...compiled});
  verify(mixed);
  mixed.plan.corner={handleMm:{A:40,B:0}};
  assert.throws(()=>verify(mixed),/Corner handle/);
  property('surveyed handle lower bound',12,({int})=>{
    const o=wire(original);
    o.recipe.motionSurvey.handleProjectionMm=o.plan.kinematics.handleProjectionMm=6;
    verify(o);
    o.plan.kinematics.handleProjectionMm+=int(1,1000)/1000;
    o.recipe.motionSurvey.handleProjectionMm=o.plan.kinematics.handleProjectionMm;
    assert.throws(()=>verify(o),/handle/);
  });
  for (const edit of [o=>o.plan.kinematics.obstacles[0].minMm[0]--,
    o=>o.plan.kinematics.hingeKinematics[0].table='sensys-110',
    o=>o.plan.kinematics.doorLimiters[identity]--,
    o=>o.plan.kinematics.drawers=[{id:'unknown'}],
    o=>o.recipe.hingeMotion.obstacles[0].minMm[1]++,
    o=>o.kinematics.checkedObstacles++,o=>o.kinematics.checkedDoors--,
    o=>o.kinematics.nativeKinematicsVerified=true,o=>o.kinematics.inputs.handleProjectionMm++,
    o=>delete o.kinematics.independentConflicts,o=>delete o.kinematics,
    o=>delete o.plan.kinematics.obstacles,o=>o.plan.kinematics.handleProjectionMm--,
    o=>o.compliance.unverified.pop(),o=>o.compliance.unverified.shift(),o=>o.compliance.unverified=[]]) {
    const o=wire(original);
    edit(o);
    assert.throws(()=>verify(o),undefined,String(edit));
  }
  const stale=wire(original);
  stale.recipe.motionSurvey.obstacles[0].minMm[0]=--stale.plan.kinematics.obstacles[0].minMm[0];
  assert.throws(()=>verify(stale),/motion inputs/);
  const weaker=wire(original);
  weaker.recipe.motionSurvey.doorLimiters[identity]=--weaker.plan.kinematics.doorLimiters[identity];
  assert.throws(()=>verify(weaker),/motion limits/);
});

test('S03 the motion table also selects per-leaf load and overlay arithmetic',()=>{
  const p=pair();
  p.doorHardware=['left','right'].map(hand=>({identity:'a/door-'+hand,hingeCount:3,tbMm:4,mdMm:0}));
  p.kinematics={hingeKinematics:p.doorHardware.map(({identity},i)=>({
    identity,table:i?'clip-110':'sensys-110',tbMm:4,edgeRadiusMm:1}))};
  const shopProfile={stockPolicy:{densityKgM3:750,extraMassKg:0}};
  const c=compile(p,{shopProfile});
  assert.deepEqual(c.compliance.craftEngineering.doors.map(d=>[d.hingeTable,
    d.load.hingeTable,d.load.recommendedCount,d.overlays[0].catalogFaMm]),
    [['sensys-110','sensys-110',2,16.5],['clip-110','clip-110',3,15]]);
  assert.deepEqual(c.recipe.hingeClearances.map(h=>h.minGapMm),[.6,.8]);
  assert.throws(()=>compile(p,{shopProfile:{...shopProfile,hingePreferences:{table:'clip-110'}}}),/disagree/);
  const r=wire(c.recipe);
  r.craft.engineering.hingeTable='sensys-110';
  assert.throws(()=>validate(r),/conflict|disagree/);
});

test('S05 imported recipe retains commissioning and door warnings through compact review',()=>{
  const plan=pair();
  plan.doorHardware=[{identity:'a/door-left',hingeCount:3,tbMm:4,mdMm:0,
    hingeArticle:'71B3550',plateArticle:'173L6100',endOffsetMm:100}];
  const c=compile(plan),review={};
  validate(wire(c.recipe),{review});
  assert.deepEqual(review.unverified,c.compliance.unverified);
  assert.deepEqual(review.gostWarnings,c.compliance.gostWarnings);
  assert.deepEqual(review.craftEngineering.warnings,c.compliance.craftEngineering.warnings);
  const codes=compactMeasuredResult({...c,compliance:review}).openQuestions.map(q=>q.code);
  for (const code of ['DOOR_HARDWARE_NOT_MOUNTED','catalogCalibrationRequired','DEFAULT_GOST_GAP_EXCEEDED'])
    assert.ok(codes.includes(code),code);
});

test('L01 drill operations never become accessories while real SKUs remain valid',()=>{
  const accessory={name:'Стяжка',article:'S-123',assemblyId:'a',scope:'body',qty:1};
  const check=patch=>validateCraftInventory({assemblies:[{id:'a'}],accessories:[{...accessory,...patch}]});
  for (const label of ['hole','HOLES 5','hole5','Ø5','⌀ 8','∅10','d5','T9','D5x9','d=5 t=9','blind_hole','сверление'])
    for (const key of ['article','name']) assert.throws(()=>check({[key]:label}),/accessory/);
  for (const article of ['71T3550','TARGETJ10/P16/M6','KON 7x50','8x30','S-123','FLIPPER 2574 20']) check({article});
});

test('L02 equal purchased articles preserve provenance through the independent workshop check',()=>{
  const plan=pair();
  plan.doorHardware=[{identity:'a/door-left',hingeCount:3,tbMm:4,mdMm:0,
    hingeArticle:'71B3550',plateArticle:'173L6100',endOffsetMm:100}];
  plan.accessories=[{name:'Петля',article:'71B3550',assemblyId:'a',scope:'door',qty:3}];
  const {recipe}=compile(plan),opts={layout:'compact-rd'};
  const pack=buildMeasuredDrawingPack(recipe,opts);
  assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack,opts).issues,[]);
  const rows=pack.workshop.hardware.filter(h=>h.article==='71B3550');
  assert.deepEqual(rows.map(h=>h.source).sort(),['accessory','calculated']);
  assert.equal(rows.find(h=>h.source==='accessory').assemblyId,'a');
  for (const row of rows) {
    const source=row.source;
    delete row.source;
    assert.ok(verifyMeasuredDrawingPack(recipe,pack,opts).issues.some(i=>i.code==='WORKSHOP_EXPORT'));
    row.source=source;
  }
});
