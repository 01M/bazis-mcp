import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {joinedFixtureRecipe} from '../fixtures/joined-native.mjs';
import {hingedSectionFixture} from '../fixtures/hinged-section-native.mjs';
import {projectSectionProduction} from '../scripts/section-production-projection.mjs';
import {compileSectionProductionPacket} from '../scripts/section-production-packet.mjs';
const fixture=hinged=>{
 const r=hinged?hingedSectionFixture():joinedFixtureRecipe(),f=nativeSectionFixture(r),readback=JSON.parse(JSON.stringify(f.run().inspection));
 const projection=projectSectionProduction(r.plan,{placements:[...r.layout.placements,...(r.frontRecipe?.placements??[])]},readback);
 return {source:{revision:'a'.repeat(40),planVersion:r.plan.schemaVersion,modelSha256:'b'.repeat(64),readbackSha256:'c'.repeat(64)},projection,readback};
};
const run=f=>compileSectionProductionPacket(f.source,f.projection,f.readback);
test('production packet retains native positions, contours, edge locations and every local bore without inventing blank sizes',()=>{
 for(const hinged of [false,true]){
  const f=fixture(hinged),p=run(f);
  assert.equal(p.totals.panels,hinged?10:8);assert.equal(p.totals.holes,hinged?68:48);assert.equal(p.totals.bands,hinged?16:8);
  assert.equal(p.materials.length,1);assert.equal(p.parts.every(p=>p.blankSizeMm===null&&p.blankSizeVerified===false),true);
  assert.equal(p.nativeSpecificationCompared,false);assert.equal(p.nativeDrawingsVerified,false);assert.equal(p.cncApproved,false);
  assert.equal(p.productionDocumentsApproved,false);assert.equal(p.engineeringApproved,false);
  assert.equal(p.parts.flatMap(p=>p.localDrilling).length,p.totals.holes);
  if(hinged)assert.equal(p.parts.filter(p=>p.edges.length===4).length,2);
 }
});
test('production packet refuses missing identity, edge placement, associated drilling or source digests',()=>{
 for(const change of [
  f=>{f.source.modelSha256='bad';},f=>{f.projection.panels[0].articlePosition='wrong';},
  f=>{f.readback.panelEvidence[0].edge.elemIndex=99;},f=>{f.readback.panelEvidence[0].edge.lengthMm+=1;},
  f=>{f.projection.joineryHoles[0].panelId='missing';},f=>{f.readback.positionsVerified=false;},
  f=>{f.projection.panels[0].material='wrong';}
 ]){
  const f=fixture(false);change(f);assert.throws(()=>run(f));
 }
});
