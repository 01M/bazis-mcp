import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {nativeSectionFixture,draftFixtureLayout} from '../fixtures/sectioned-native.mjs';
import {hingedSectionFixture} from '../fixtures/hinged-section-native.mjs';
test('native section worker builds actual fronts and mounts calibrated hinge trees with all dowels present',()=>{
 const f=nativeSectionFixture(hingedSectionFixture()),r=f.run(),ins=r.inspection;
 assert.equal(ins.panels,10);assert.equal(ins.hinges,4);assert.equal(ins.fittings,24);assert.equal(ins.calculatedHoles,68);
 assert.equal(ins.frontAttachmentVerified,true);assert.equal(ins.motionClearanceVerified,false);
 assert.equal(ins.attachmentVerified,true);assert.equal(ins.physicalMeshVerified,false);
 assert.equal(ins.hingeEvidence.length,4);assert.ok(ins.hingeEvidence.every(h=>h.rows.length===14));
 assert.equal(ins.panelEvidence.filter(p=>p.edges?.length===4).length,2);
 assert.equal(f.events.filter(e=>e==='hinge-mount').length,4);
 assert.equal(f.native.filename,f.output);assert.ok(f.files.has(f.output));
 assert.equal(f.reports.get('build-result.json').buildMethod,'native-shared-carcass-hinges');
 assert.deepEqual(f.reports.get('build-result.json').inspection,f.reports.get('reopen-result.json').inspection);
});
test('native hinged section rejects changed catalog, wrong carriers, old bore changes and reparent/reopen corruption',()=>{
 for(const fault of ['catalog-mismatch','hinge-bore','hinge-identity','hinge-mutates-dowel','hinge-reparent','hinge-reopen','numbering','save']){
  const f=nativeSectionFixture(hingedSectionFixture(),fault);
  assert.throws(f.run,undefined,fault);assert.equal(f.files.has(f.output),false,fault);
  assert.equal(f.native.filename,f.filename,fault);
  assert.equal(f.reports.get('build-failure.json').recovery.status,'reopened-base-verified',fault);
  if(['hinge-reparent','hinge-identity'].includes(fault)){
   assert.equal(f.reports.get('build-failure.json').stage,'hinge-mount',fault);
   assert.equal(f.events.includes('commit'),false,fault);
  }
 }
});
test('native front admission rejects shifted sites, extra bands, wrong support and changed combined inventory before mutation',()=>{
 for(const change of [
  r=>{r.frontRecipe.sites[0].position[0]+=1;},r=>{r.frontRecipe.placements[0].bands[0].lengthMm+=1;},
  r=>{r.frontRecipe.sites[0].supportPanelId='partition-1';},r=>{r.plan.calculatedHoles--;},
  r=>{r.frontRecipe.sites[0].bores[0].diameterMm=34;},r=>{r.plan.hingeCatalogId='c'.repeat(64);}
 ]){
  const r=hingedSectionFixture();change(r);const f=nativeSectionFixture(r);
  assert.throws(f.run);assert.equal(f.events.length,0);assert.equal(f.files.has(f.output),false);
 }
});
test('property: native hinge placement and combined drilling remain associated to the requested outer side',()=>{
 property('hinged-section-native',24,r=>{
  const base=draftFixtureLayout(r.int(300,600),r.int(300,600),r.int(750,1200),r.int(390,550),2,r.int(0,40));
  const sides=r.pick([['left'],['right'],['left','right']]),f=nativeSectionFixture(hingedSectionFixture(base,sides)),ins=f.run().inspection;
  assert.equal(ins.calculatedHoles,48+10*sides.length);assert.equal(ins.hinges,2*sides.length);
  assert.equal(ins.bores.filter(h=>h.fittingId.startsWith('front-')).length,10*sides.length);
  assert.equal(ins.panelEvidence.filter(p=>p.edges?.length===4).length,sides.length);
 });
});
