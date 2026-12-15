import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {nativeSectionFixture,draftFixtureLayout} from '../fixtures/sectioned-native.mjs';
import {compileSectionDraft,verifySectionDraftEvidence} from '../scripts/sectioned-worker-plan.mjs';
test('property: independent artifact evidence rejects coherent mutations of generated native section geometry',()=>{
 property('section-draft-artifact',32,r=>{
  const recipe=draftFixtureLayout(r.int(200,600),r.int(200,600),r.int(600,1500),r.int(300,600),r.int(0,3),r.int(0,40));
  const {plan,layout}=compileSectionDraft(recipe.plan.spec,recipe.plan.projectId);
  assert.deepEqual(plan,recipe.plan);
  assert.deepEqual(layout.placements,recipe.layout.placements);
  const f=nativeSectionFixture(recipe),ins=JSON.parse(JSON.stringify(f.run().inspection));
  assert.equal(verifySectionDraftEvidence(plan,ins),true);
  for(const change of [x=>{x.attachmentVerified=true;},x=>{x.calculatedHoles=1;},
   x=>{x.panelEvidence[0].boundsMin[0]+=1;},x=>{x.panelEvidence[0].edge.elemIndex=(x.panelEvidence[0].edge.elemIndex+1)%4;},
   x=>{x.panelEvidence[0].segments[0].globalA[0]+=1;},x=>{x.panelEvidence[0].articlePosition='';},
   x=>{x.panelEvidence[1].panelId=x.panelEvidence[0].panelId;}]){
   const bad=structuredClone(ins);change(bad);assert.throws(()=>verifySectionDraftEvidence(plan,bad));
  }
 });
});
