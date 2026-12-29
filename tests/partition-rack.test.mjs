import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {partitionRack} from '../fixtures/partition-rack.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {compactMeasuredResult} from '../scripts/measured-compact.mjs';

function build({measured,shopProfile},frontFacing='+Z') {
  const config={shopProfile,frontFacing};
  return compileMeasuredDraftRecipe(planMeasured(measured,config),config);
}

test('one shared partition binds all opposed rows, rejected levels and purchase intent on replay',()=>{
  const hit=build(partitionRack({staggerMm:0}));
  assert.equal(hit.ok,false);
  assert.equal(hit.verdict.issues.length,12);
  assert.ok(hit.verdict.issues.every(i=>i.id==='bay/rack/partition-1' &&
    i.code==='MACHINING_INTERSECTION' && i.relation==='opposed'));
  assert.equal(hit.verdict.issues.filter(i=>i.sites.every(s=>s.includes('/reserve/'))).length,8);
  assert.equal(hit.verdict.zones[0].issues.length,12);
  const thin=build(partitionRack({staggerMm:8}));
  assert.equal(thin.ok,false);
  assert.ok(thin.verdict.issues.every(i=>i.code==='MACHINING_WEB_BELOW_MIN' && i.webMm===3));
  const compact=compactMeasuredResult(thin);
  assert.equal(compact.discrepancies[0].webMm,3);
  const result=build(partitionRack({staggerMm:9}));
  assert.equal(result.ok,true);
  assert.equal(result.recipe.totals.calculatedHoles,0);
  assert.equal(result.recipe.craft.machining.boreCount,64);
  assert.equal(result.recipe.craft.layout.catalogCalibrationRequired,true);
  const snapshot=exactSnapshotFromRecipe(result.recipe);
  assert.ok(verifyMeasuredDraftReadback(result.recipe,snapshot).issues.some(i=>i.code==='CATALOG_CALIBRATION_REQUIRED'));
  assert.throws(()=>validateMeasuredDraftRecipe(result.recipe,{native:true}),/calibrated binding/);
  for (const edit of [r=>delete r.workshopHardware,r=>delete r.craft.layout,
    r=>r.craft.layout.sites[0].bores[0].at[2]++,r=>r.craft.layout.rows[0].levelsMm.pop(),
    r=>r.craft.layout.catalogCalibrationRequired=false,r=>r.craft.engineering.tipMm++,
    r=>r.craft.machining.pairs++,r=>r.workshopHardware.shelves[0].frontInsetMm++]) {
    const r=JSON.parse(JSON.stringify(result.recipe));
    edit(r);
    assert.throws(()=>validateMeasuredDraftRecipe(r),/Craft conflict/);
  }
  const fixed=partitionRack();
  fixed.shopProfile.shelfPolicy.beam.fixedShelfIds=[fixed.measured.workshopHardware.shelves[0].identity];
  assert.ok(build(fixed).verdict.issues.some(i=>i.code==='SHELF_FIXITY_CONFLICT'));
  delete fixed.shopProfile.preset;
  assert.throws(()=>build(fixed),/preset/);
  property('opposed-stock-and-reserve',32,r=>{
    const staggerMm=r.pick([0,5,8,8.999,9,10,16]),pitchMm=r.pick([30,32]),thickness=r.pick([16,18]);
    const ex=partitionRack({thickness,pitchMm,staggerMm});
    const limit=r.int(3,6);
    ex.shopProfile.machiningPolicy.minWebMm=limit;
    ex.measured.workshopHardware.shelves=r.shuffle(ex.measured.workshopHardware.shelves);
    const c=build(ex,r.pick(['+Z','-Z']));
    const thinWall=thickness===16,web=staggerMm<5+limit;
    assert.equal(c.ok,!thinWall && !web);
    const walls=c.verdict.issues.filter(i=>i.code==='BORE_WALL_BELOW_MIN');
    assert.equal(walls.length,thinWall?48:0);
    assert.ok(walls.every(i=>i.remainingMm===2.5 && i.minWallMm===3));
    assert.equal(c.verdict.issues.length,walls.length+(web?12:0));
    assert.equal(c.compliance.craftEngineering.shelves.length,4);
    assert.ok(validateMeasuredDraftRecipe(JSON.parse(JSON.stringify(c.recipe))));
  });
});
