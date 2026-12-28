import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {craftExample} from '../fixtures/craft.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {computePanelCutSizeMm} from '../scripts/panel-finish-geometry.mjs';
import {planMeasuredProject,editMeasuredProject,generateMeasuredDrawings} from '../dist/measured-tools.js';

const flags=['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'];
const body=m=>m.runs[0].levels[0].cabinet;
function build({measured,shopProfile}) {
  const options={shopProfile};
  return compileMeasuredDraftRecipe(planMeasured(measured,options),options);
}

test('standard-rf binds the three independent dimensions, finished leaves and physical checks',()=>{
  const ex=craftExample(),before=structuredClone(ex);
  const c=build(ex);
  assert.deepEqual(ex,before);
  const saved=planMeasured(before.measured,{shopProfile:before.shopProfile});
  before.shopProfile.reveals.nicheGapMm=7;
  assert.throws(()=>compileMeasuredDraftRecipe(saved,{shopProfile:before.shopProfile}),/changed/);
  assert.equal(c.ok,true);
  const [asm]=c.recipe.assemblies;
  assert.deepEqual(asm.blockOriginMm.slice(0,2),[3,3]);
  assert.deepEqual([asm.spec.widthMm,asm.spec.heightMm],[900,1180]);
  const report=c.compliance.craftEngineering;
  assert.deepEqual(report.seams.map(s=>[s.gapMm,s.projectedGapMm]),[[3,3]]);
  assert.equal(report.doors.length,2);
  assert.equal(c.recipe.totals.calculatedHoles,0);
  assert.equal(c.recipe.fittings,undefined);
  assert.ok(c.compliance.unverified.includes('DOOR_HARDWARE_NOT_MOUNTED'));
  assert.ok(c.compliance.gostWarnings.some(w=>w.referenceOnly && w.exceedsDefaultGost));
  for (const d of report.doors) {
    const p=asm.panels.find(q=>q.identity===d.id);
    assert.deepEqual(computePanelCutSizeMm(p),[447.5,1178]);
    assert.deepEqual([d.hingeCount,d.load.recommendedCount,d.overlays[0].faMm],[3,3,17]);
    assert.equal(d.load.massKg,8.8320834);
    assert.deepEqual([d.ejectors[0].gapMm,d.ejectors[0].minGapMm,d.ejectors[0].overhangMm],[3,2.6,0]);
  }
  assert.ok(flags.every(k=>c.recipe[k]===false));
  assert.equal(validateMeasuredDraftRecipe(JSON.parse(JSON.stringify(c.recipe))),true);
  const stale=structuredClone(c.recipe);
  stale.doorHardware[0].ejector.centerMm[1]-=2;
  assert.throws(()=>validateMeasuredDraftRecipe(stale),/Craft conflict/);
  const thin=craftExample();
  body(thin.measured).panelThicknessMm=16;
  for (const d of thin.measured.doorHardware) {d.ejector.centerMm[1]=11;d.tbMm=4;}
  const rejected=build(thin);
  assert.equal(rejected.ok,false);
  assert.deepEqual(rejected.compliance.craftEngineering.bores.map(b=>b.remainingMm),[2.75,2.75]);
  assert.equal(rejected.verdict.issues.filter(i=>i.code==='BORE_WALL_BELOW_MIN').length,2);
  const raw=craftExample();
  delete body(raw.measured).finish.door;
  const draft=build(raw);
  assert.equal(draft.recipe.paintedEdges,undefined);
  assert.ok(draft.compliance.unverified.includes('MDF_FINISH_UNVERIFIED'));
  const missing=compileMeasuredDraftRecipe(planMeasured(raw.measured,{preset:'standard-rf'}));
  assert.ok(missing.compliance.unverified.includes('SHOP_PROFILE_NOT_CONFIGURED'));
  assert.ok(missing.compliance.unverified.includes('DOOR_MASS_UNVERIFIED'));
});

test('changing a real back gap or plate extent cannot be repaired by a generous centre specification',()=>{
  function check(air,drop) {
    const ex=craftExample();
    const {measured:m,shopProfile:p}=ex,c=body(m);
    p.reveals.centerSpecMaxMm=8;
    c.doors.gapMm=air;
    c.depthMm+=3-air;
    m.doorHardware[1].ejector.centerMm[1]-=drop;
    if (air===0) return assert.throws(()=>build(ex),/physical door gap/);
    const result=build(ex);
    const issues=result.verdict.issues;
    assert.equal(issues.filter(i=>i.code==='EJECTOR_GAP_TOO_SMALL').length,air<2.6?2:0);
    const over=issues.filter(i=>i.code==='STRIKE_PLATE_OVERHANG');
    assert.deepEqual(over.map(i=>i.overhangMm),drop>1.5?[drop-1.5]:[]);
    const wall=4-drop-0.25;
    assert.equal(issues.filter(i=>i.code==='BORE_WALL_BELOW_MIN').length,Number(wall<3));
    assert.equal(result.ok,air>=2.6 && drop<=1.5 && wall>=3);
    assert.equal(result.compliance.openingGapChecks.filter(g=>g.customSpecApplied).length,1);
  }
  check(0,2);
  check(1,2);
  property('air-and-plate',32,r=>check(r.int(0,4),r.pick([0,0.75,1,1.5,2])));
});

test('defaults survive both MCP forms, stored edits, and compact RD without modifying original intent',async()=>{
  const example=craftExample(),original=structuredClone(example);
  const full=await planMeasuredProject(example);
  assert.ok(full.ok && full.appliedDefaults.length>10);
  const ref={draftHandle:full.draftHandle,revision:full.revision};
  const compact=await planMeasuredProject({...example,compact:true});
  assert.deepEqual(compact.appliedDefaults,full.appliedDefaults);
  assert.ok(compact.openQuestions.some(q=>q.code==='DEFAULT_GOST_GAP_EXCEEDED'));
  const edited=await editMeasuredProject({...ref,operations:[{op:'addShelf',moduleId:'bay/wall'}]});
  assert.ok(edited.appliedDefaults.some(d=>d.subject==='bay/wall/shelf-3' && d.parameter==='grain'));
  assert.equal(body(edited.measured).doors.centerGapMm,undefined);
  const drawings=await generateMeasuredDrawings({...example,layout:'compact-rd',titleBlock:{revision:'B'},compact:true});
  assert.equal(drawings.summary.verification.sheetCount,4);
  assert.equal(drawings.ok,true);
  assert.deepEqual(drawings.appliedDefaults,full.appliedDefaults);
  assert.deepEqual(example,original);
  for(const item of [full,compact,edited,drawings]) assert.ok(flags.every(k=>item[k]===false));
  delete example.shopProfile.preset;
  assert.deepEqual((await planMeasuredProject({...example,preset:'standard-rf'})).appliedDefaults,full.appliedDefaults);
  example.measured.preset='standard-rf';
  assert.deepEqual((await planMeasuredProject(example)).appliedDefaults,full.appliedDefaults);
});
