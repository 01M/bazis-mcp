import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {nativeSectionFixture,draftFixtureLayout} from '../fixtures/sectioned-native.mjs';
import {joinedFixtureRecipe} from '../fixtures/joined-native.mjs';

test('joined native section worker clones calibrated donors, calculates real mock geometry and independently reopens both outputs',()=>{
 const recipe=joinedFixtureRecipe(),f=nativeSectionFixture(recipe),r=f.run(),ins=r.inspection;
 assert.equal(ins.panels,8);assert.equal(ins.fittings,24);assert.equal(ins.contacts,12);assert.equal(ins.calculatedHoles,48);
 assert.equal(ins.attachmentVerified,true);assert.equal(ins.nativeMountVerified,true);assert.equal(ins.physicalMeshVerified,false);
 assert.equal(ins.positionsVerified,true);assert.equal(f.native.filename,f.output);assert.equal(f.native.model.Count,1);
 assert.equal(f.native.model.Objects[0].Count,32);assert.ok(f.files.has(f.candidate)&&f.files.has(f.output));
 assert.deepEqual(f.events.filter(e=>e.startsWith('load:')),['load:calibration.b3d','load:model.b3d','load:candidate.b3d','load:result.b3d']);
 assert.equal(f.events.filter(e=>e==='clone').length,24);assert.equal(f.events.filter(e=>e==='import-donor').length,1);
 assert.equal(f.reports.get('build-result.json').buildMethod,'native-shared-carcass-dowels');
 assert.equal(f.reports.get('reopen-result.json').inspection.bores.length,48);
});
test('joined native worker faults recover the private fixture and refuse publication',()=>{
 for(const fault of ['donor-geometry','import-mesh','clone-hole','missing-bore','wrong-body','numbering','commit','save','candidate-load','published-corrupt','report']){
  const f=nativeSectionFixture(joinedFixtureRecipe(),fault);
  assert.throws(f.run,undefined,fault);assert.equal(f.files.has(f.output),false,fault);
  assert.equal(f.native.filename,f.filename,fault);assert.equal(f.native.model.Count,2,fault);
  assert.equal(f.reports.get('build-failure.json').recovery.status,'reopened-base-verified',fault);
  assert.equal(f.reports.get('build-failure.json').retryAllowed,false);
 }
});
test('native joined admission rejects shared-partition drilling conflicts before creating any objects',()=>{
 const f=nativeSectionFixture(joinedFixtureRecipe(draftFixtureLayout(400,552,800,400,1,0)));
 assert.throws(f.run,/Wrong shared carcass draft plan or authorization/);
 assert.equal(f.events.length,0);assert.equal(f.files.has(f.output),false);
});
test('property: joined native lifecycle retains independent bore/part associations for generated dimensions and rejects shifted bores',()=>{
 property('joined-native',24,r=>{
  const recipe=joinedFixtureRecipe(draftFixtureLayout(r.int(300,600),r.int(300,600),r.int(750,1200),r.int(390,550),2,r.int(0,40)));
  const f=nativeSectionFixture(recipe),ins=f.run().inspection;
  assert.equal(ins.calculatedHoles,48);assert.equal(ins.fittings,24);
  assert.equal(ins.attachmentVerified,true);assert.equal(ins.bores.filter(h=>Math.abs(h.depthMm-10)<0.001).length,24);
  const bad=structuredClone(recipe);bad.jointRecipe.recipes[0].bores[0].position[2]+=1;bad.jointRecipe.bores=bad.jointRecipe.recipes.flatMap(r=>r.bores);
  const rejected=nativeSectionFixture(bad);assert.throws(rejected.run);assert.equal(rejected.events.length,0);
 });
});
