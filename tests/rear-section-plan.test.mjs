import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {joinedFixtureRecipe} from '../fixtures/joined-native.mjs';
import {draftFixtureLayout} from '../fixtures/sectioned-native.mjs';
import {compileRearSection,verifyRearDrilling} from '../scripts/rear-section-plan.mjs';
const fixture=(base=draftFixtureLayout())=>{
 const r=joinedFixtureRecipe(base),material='МДФ тестовый 16 мм\rLAB-MDF16';
 const panelEvidence=r.layout.placements.map(p=>({panelId:p.panelId,boundsMin:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],
  boundsMax:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)],material,thickness:16}));
 return {plan:r.plan,inspection:{attachmentVerified:true,fixtureFree:true,positionsVerified:true,calibrationId:r.plan.calibrationId,panelEvidence,
  bores:r.jointRecipe.bores},source:{file:{sha256:r.plan.calibrationId},selected:r.jointRecipe.donors.map(d=>({
   source:{fittingId:d.id,componentId:r.plan.calibrationId},fitting:d.fitting}))}};
};
const run=f=>compileRearSection(f.plan,f.inspection,f.source);
test('rear overlay uses real calibrated dowels on both vertical and horizontal full rear seams',()=>{
 const f=fixture(),r=run(f);
 assert.deepEqual(r.panel.bounds,{min:[0,0,400],max:[1000,800,416]});
 assert.equal(r.contacts.length,8);assert.equal(r.recipes.length,16);assert.equal(r.bores.length,32);
 assert.equal(r.nativeMountVerified,false);assert.equal(r.engineeringApproved,false);
 assert.deepEqual(r.recipes[0].bores[0].position,[7.75,72,400]);
 assert.deepEqual(r.recipes[0].bores[1].direction,[0,0,-1]);
 assert.equal(verifyRearDrilling(r,r.bores),true);
 const bad=structuredClone(r.bores);bad[0].depthMm++;assert.throws(()=>verifyRearDrilling(r,bad));
});
test('rear attachment rejects changed stock, short seams and existing machining conflicts before mutation',()=>{
 for(const patch of [
  f=>{f.inspection.panelEvidence[0].material='Different stock';},
  f=>{f.inspection.panelEvidence[0].boundsMax[1]=290;},
  f=>{f.inspection.bores[0]={panelId:'side-left',fittingId:'old',position:[16,72,390],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2};},
  f=>{f.source.selected[0].fitting.holeDefinitions[0].depthMm++;},
  f=>{f.inspection.panelEvidence[0].boundsMax[2]--;}
 ]){
  const f=fixture();patch(f);assert.throws(()=>run(f));
 }
});
test('property: rear seam rotation retains proper local basis and exact drilling for generated joined layouts',()=>{
 property('rear-rotated-dowels',32,r=>{
  const f=fixture(draftFixtureLayout(r.int(340,600),r.int(340,600),r.int(750,1200),r.int(390,550),2,r.int(0,40))),p=run(f);
  assert.equal(p.bores.length,32);
  for(const j of p.recipes){
   const [o,x,y,z]=j.fitting.pose,sub=a=>a.map((n,i)=>n-o[i]),a=sub(x),b=sub(y);
   assert.deepEqual([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]].map(n=>n||0),sub(z).map(n=>n||0));
   assert.equal(j.bores[0].depthMm,10);assert.equal(j.bores[1].depthMm,22);
  }
 });
});
