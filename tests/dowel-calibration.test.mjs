import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {property} from '../fixtures/property.mjs';
import {nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {dowelDonor} from '../fixtures/dowel-calibration.mjs';
import {collectReferenceJoints,transferReferenceJoint,transferBareDowelCalibration,boreFitsPanel,verifyJointBores} from '../scripts/reference-joints.mjs';
import {compileDowelCalibration} from '../scripts/dowel-calibration-plan.mjs';
import {bundleDowelProbe} from '../scripts/dowel-probe-bundle.mjs';

const panel=(id,min,max,normal,thickness=16,veneerCount=0)=>({id,bounds:{min,max},normal,thickness,veneerCount});
test('observed dowel calibration keeps strict transfer intact and permits only measured unveneered 16 mm hypothesis',()=>{
 const c=collectReferenceJoints(dowelDonor()).candidates[0];assert.ok(c);
 const a=panel('receiver',[0,0,0],[16,200,400],[1,0,0]),b=panel('edge',[16,0,0],[300,16,400],[0,1,0]);
 assert.throws(()=>transferReferenceJoint(c,a,b,'strict'),/thickness/);
 const q=transferBareDowelCalibration(c,a,b,'calibration');
 assert.equal(q.calibration,'bare-mdf16-dowel8x30-v1');assert.equal(q.nativeMountVerified,false);
 assert.deepEqual(q.bores.map(h=>h.position),[[16,8.25,72],[16,8.25,72]]);
 assert.deepEqual(q.bores.map(h=>h.depthMm),[10,22]);
 for(const change of [
  c=>{c.fitting.name='different article';},c=>{c.bores[0].depthMm=11;},c=>{c.bores[1].diameterMm=6;},
  c=>{c.bores[0].position[1]+=1;c.bores[1].position[1]+=1;}
 ]){
  const bad=structuredClone(c);change(bad);assert.throws(()=>transferBareDowelCalibration(bad,a,b,'bad'));
 }
 assert.throws(()=>transferBareDowelCalibration(c,{...a,thickness:15},b,'bad'));
 assert.throws(()=>transferBareDowelCalibration(c,a,{...b,veneerCount:1},'bad'));
});
test('property: dowel hypothesis preserves observed offsets and exact native bore dimensions for both receiver directions',()=>{
 property('bare-dowel-calibration',96,r=>{
  const count=r.pick([1,2]),offset=count===1?r.pick([-0.25,0.25]):0;
  const c=collectReferenceJoints(dowelDonor(16+count*0.5,count,offset)).candidates[r.int(0,1)];assert.ok(c);
  const x=r.int(100,300),y=r.int(30,150),sign=r.pick([-1,1]);
  const a=sign===1?panel('receiver',[x-16,0,0],[x,300,400],[1,0,0]):panel('receiver',[x,0,0],[x+16,300,400],[1,0,0]);
  const b=sign===1?panel('edge',[x,y,0],[x+80,y+16,400],[0,1,0]):panel('edge',[x-80,y,0],[x,y+16,400],[0,1,0]);
  const q=transferBareDowelCalibration(c,a,b,'new');
  assert.equal(q.bores[0].position[1],y+8+sign*offset);
  assert.deepEqual(q.bores[0].direction,[-sign,0,0]);assert.deepEqual(q.bores[1].direction,[sign,0,0]);
  assert.ok(boreFitsPanel(q.bores[0],a)&&boreFitsPanel(q.bores[1],b));
  assert.deepEqual(q.fitting.holeDefinitions,c.fitting.holeDefinitions);
  assert.equal(verifyJointBores(q.bores.slice().reverse(),q.bores),true);
 });
});
test('accepted eight-panel draft compiles every real contact twice and bundles a private-only native diagnostic',()=>{
 const f=nativeSectionFixture(),inspection=JSON.parse(JSON.stringify(f.run().inspection));
 const p=compileDowelCalibration(f.recipe.plan,inspection,dowelDonor());
 assert.equal(p.contacts.length,12);assert.equal(p.recipes.length,24);assert.equal(p.bores.length,48);
 assert.equal(p.nativeMountVerified,false);assert.equal(p.engineeringApproved,false);
 assert.ok(p.contacts.some(a=>a.includes('partition-1')&&a.includes('top')));
 assert.ok(p.contacts.some(a=>a.includes('partition-1')&&a.includes('section-left-shelf-1')));
 assert.equal(new Set(p.recipes.map(r=>r.fittingId)).size,24);
 assert.ok(p.bores.every(h=>h.diameterMm===8&&[10,22].includes(h.depthMm)));
 const code=bundleDowelProbe({recipe:p});
 assert.doesNotThrow(()=>new vm.Script(code));
 assert.ok(code.includes('runDowelCalibrationProbe(')&&code.includes('function inspectSectionPanels'));
 // No standalone worker/bridge launch and no public candidate publication.
 assert.ok(!code.includes('startBazisBridge();')&&!code.includes('const grant=null; // BAZIS_MOVENTO_GRANT'));
 const bad=structuredClone(inspection);bad.panelEvidence[0].boundsMin[0]+=1;
 assert.throws(()=>compileDowelCalibration(f.recipe.plan,bad,dowelDonor()));
 const noRear=dowelDonor();noRear.sourceEvidence.plan.rows.pop();noRear.sourceEvidence.plan.bores.splice(2);
 noRear.sourceEvidence.plan.summary.joinery=1;noRear.sourceEvidence.plan.summary.calculatedHoles=2;
 assert.throws(()=>compileDowelCalibration(f.recipe.plan,inspection,noRear),/Missing measured dowel/);
});
