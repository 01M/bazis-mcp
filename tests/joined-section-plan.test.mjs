import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {draftFixtureLayout,nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {joinedFixtureRecipe,syntheticAcceptedCalibration} from '../fixtures/joined-native.mjs';
import {readCalibratedDowelSource,compileJoinedSection,verifyJoinedSectionEvidence} from '../scripts/joined-section-plan.mjs';
import {equivalent} from '../scripts/reference-plan.mjs';
const report=()=>syntheticAcceptedCalibration();
test('calibration admission rechecks every native fitting and bore, not only the completion status',()=>{
 const r=report(),source=readCalibratedDowelSource(r);
 assert.equal(source.selected.length,2);
 for(const change of [
  r=>{r.restored=false;},r=>{r.physicalMeshVerified=true;},r=>{r.published=true;},
  r=>{r.inspection.fittingEvidence[9].pose[0][0]+=1;},
  r=>{r.inspection.bores[20].depthMm+=1;},r=>{r.inspection.bores[20].panelId='bottom';},
  r=>{r.inspection.panelEvidence[3].boundsMin[0]+=1;},r=>{r.inspection.fittingEvidence[0].representation.mesh.triangles=1;}
 ]){
  const bad=structuredClone(r);change(bad);assert.throws(()=>readCalibratedDowelSource(bad));
 }
});
test('property: calibrated compiler independently matches native admission and verifies reopened joined artifacts',()=>{
 const source=readCalibratedDowelSource(report());
 property('joined-section-plan',24,r=>{
  const base=draftFixtureLayout(r.int(300,600),r.int(300,600),r.int(750,1200),r.int(390,550),2,r.int(0,40)),
   expected=joinedFixtureRecipe(base),actual=compileJoinedSection(base.plan.spec,base.plan.projectId,source);
  assert.deepEqual(actual.plan,expected.plan);
  assert.ok(equivalent(actual.recipe,expected.jointRecipe));
  const f=nativeSectionFixture({...actual,jointRecipe:actual.recipe}),ins=JSON.parse(JSON.stringify(f.run().inspection));
  assert.equal(verifyJoinedSectionEvidence(actual.plan,ins,source),true);
  for(const change of [
   x=>{x.attachmentVerified=false;},x=>{x.physicalMeshVerified=true;},x=>{x.bores[0].position[0]+=1;},
   x=>{x.fittingEvidence[3].holeDefinitions[0].depthMm+=1;},x=>{x.fittingEvidence[3].articlePosition='';},
   x=>{delete x.numberingTransition;},x=>{x.numberingTransition.before[0].textureOrientation+=1;},
   x=>{x.numberingTransition.after[0].designation='changed';}
  ]){
   const bad=structuredClone(ins);change(bad);assert.throws(()=>verifyJoinedSectionEvidence(actual.plan,bad,source));
  }
 });
});
test('calibrated section planning rejects aligned opposing holes and short seams without adapting the measured sites',()=>{
 const source=readCalibratedDowelSource(report());
 for(const base of [draftFixtureLayout(400,552,800,400,1,0),draftFixtureLayout(400,552,800,280,2,20)])
  assert.throws(()=>compileJoinedSection(base.plan.spec,base.plan.projectId,source));
 const spec={widthMm:1400,heightMm:900,depthMm:450,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
  sections:[{id:'a',openingWidthMm:280,shelfCount:0},{id:'b',openingWidthMm:300,shelfCount:1},
   {id:'c',openingWidthMm:340,shelfCount:2,shelfFrontInsetMm:20},{id:'d',openingWidthMm:400,shelfCount:2,shelfFrontInsetMm:35}]};
 const p=compileJoinedSection(spec,'layout-'+'f'.repeat(32),source);
 assert.equal(p.plan.panels,12);assert.equal(p.plan.contacts,20);assert.equal(p.plan.fittings,40);assert.equal(p.plan.calculatedHoles,80);
 const ins=JSON.parse(JSON.stringify(nativeSectionFixture({...p,jointRecipe:p.recipe}).run().inspection));
 assert.equal(verifyJoinedSectionEvidence(p.plan,ins,source),true);
});
