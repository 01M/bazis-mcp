import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {nativeSectionFixture,draftFixtureLayout} from '../fixtures/sectioned-native.mjs';

test('native section draft executes clean construction and independent candidate and published reloads',()=>{
 const f=nativeSectionFixture(),r=f.run();
 assert.equal(r.inspection.panels,8);assert.equal(r.inspection.calculatedHoles,0);assert.equal(r.inspection.attachmentVerified,false);
 assert.equal(r.inspection.positionsVerified,true);assert.equal(f.native.filename,f.output);assert.equal(f.native.model.Count,1);
 assert.equal(f.native.model.Objects[0].Count,8);assert.ok(f.files.has(f.candidate)&&f.files.has(f.output));
 assert.deepEqual(f.events.filter(e=>e.startsWith('delete:')),['delete:106','delete:105']);
 assert.deepEqual(f.events.filter(e=>e.startsWith('load:')),['load:candidate.b3d','load:result.b3d']);
 assert.ok(f.events.indexOf('number')<f.events.indexOf('commit')&&f.events.indexOf('commit')<f.events.indexOf('save'));
 assert.equal(f.reports.get('reopen-result.json').inspection.panelEvidence.length,8);
});
test('native section draft faults recover original fixture and never publish an unverified output',()=>{
 for(const fault of ['numbering','unexpected-hole','commit','save','candidate-load','published-corrupt','report']){
  const f=nativeSectionFixture(undefined,fault);
  assert.throws(f.run,undefined,fault);assert.equal(f.files.has(f.output),false,fault);
  assert.equal(f.native.filename,f.filename,fault);assert.equal(f.native.model.Count,2,fault);
  assert.equal(f.reports.get('build-failure.json').recovery.status,'reopened-base-verified',fault);
  assert.equal(f.reports.get('build-failure.json').retryAllowed,false);
 }
});
test('property: native section draft preserves generated widths and shelf counts through distinct reload wrappers',()=>{
 property('clean-native-section',32,r=>{
  const recipe=draftFixtureLayout(r.int(200,600),r.int(200,600),r.int(600,1500),r.int(300,600),r.int(0,3),r.int(0,40));
  const f=nativeSectionFixture(recipe),result=f.run(),ins=result.inspection;
  assert.equal(ins.panels,recipe.plan.panels);assert.equal(ins.attachmentVerified,false);assert.equal(ins.calculatedHoles,0);
  assert.deepEqual(Array.from(ins.sizeMm),[recipe.plan.spec.widthMm,recipe.plan.spec.heightMm,recipe.plan.spec.depthMm]);
  assert.equal(f.events.filter(e=>e==='panel').length,recipe.plan.panels);
  assert.equal(f.events.filter(e=>e==='drill').length,8);
  const bad=nativeSectionFixture(recipe,r.pick(['unexpected-hole','published-corrupt','numbering']));
  assert.throws(bad.run);assert.equal(bad.files.has(bad.output),false);
 });
});
