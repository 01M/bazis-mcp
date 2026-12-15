import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {draftFixtureLayout,nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {syntheticAcceptedCalibration} from '../fixtures/joined-native.mjs';
import {hingedSectionFixture,catalog} from '../fixtures/hinged-section-native.mjs';
import {readCalibratedDowelSource} from '../scripts/joined-section-plan.mjs';
import {compileHingedSection,verifyHingedSectionEvidence} from '../scripts/hinged-section-plan.mjs';
import {equivalent} from '../scripts/reference-plan.mjs';
test('compiled hinged section matches independently derived native fixture and rechecks all reopened evidence',()=>{
 const source=readCalibratedDowelSource(syntheticAcceptedCalibration());
 property('hinged-section-compiler',24,r=>{
  const base=draftFixtureLayout(r.int(300,600),r.int(300,600),r.int(750,1200),r.int(390,550),2,r.int(0,40)),
   sides=r.pick([['left'],['right'],['left','right']]),expected=hingedSectionFixture(base,sides),
   compiled=compileHingedSection(base.plan.spec,base.plan.projectId,source,sides,catalog.file);
  assert.deepEqual(compiled.plan,expected.plan);assert.ok(equivalent(compiled.frontRecipe,expected.frontRecipe));
  assert.ok(equivalent(compiled.recipe,expected.jointRecipe));
  const f=nativeSectionFixture({...compiled,jointRecipe:compiled.recipe,hingeCatalog:catalog}),ins=JSON.parse(JSON.stringify(f.run().inspection));
  assert.equal(verifyHingedSectionEvidence(compiled.plan,ins,source,catalog.file),true);
  for(const change of [
   x=>{x.frontAttachmentVerified=false;},x=>{x.bores.at(-1).depthMm+=1;},
   x=>{x.hingeEvidence[0].rows[1].name='changed';},x=>{x.panelEvidence.at(-1).edges[0].side='wrong';},
   x=>{x.numberingTransition.before.at(-1).frontFace+=1;},
   x=>{x.hingeNumberingTransition.before[0].rows[1].pose[0][0]+=1;},
   x=>{for(const r of [x.hingeEvidence,x.hingeNumberingTransition.before,x.hingeNumberingTransition.after]){
    r[0].rows.find(r=>r.kind==='fastener').holes[0].depthMm-=1;}}
  ]){
   const bad=structuredClone(ins);change(bad);assert.throws(()=>verifyHingedSectionEvidence(compiled.plan,bad,source,catalog.file));
  }
 });
});


test('production projection of the native hinged result retains all panel-local holes and four front edges',async()=>{
 const {projectSectionProduction}=await import('../scripts/section-production-projection.mjs');
 const r=hingedSectionFixture(),f=nativeSectionFixture(r),ins=JSON.parse(JSON.stringify(f.run().inspection));
 const p=projectSectionProduction(r.plan,{placements:[...r.layout.placements,...r.frontRecipe.placements]},ins);
 assert.equal(p.panels.length,10);assert.equal(p.joineryHoles.length,68);assert.equal(p.expectedHinges,4);
 assert.equal(p.panels.filter(p=>p.bands===4).length,2);
 assert.equal(p.joineryHoles.filter(h=>h.diameterMm===35).length,4);
 assert.equal(p.productionDocumentsVerified,false);assert.equal(p.manufacturingBlankSizesVerified,false);
});
