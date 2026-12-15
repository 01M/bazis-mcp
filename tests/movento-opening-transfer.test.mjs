import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {moventoOpeningFixture} from '../fixtures/movento-opening-transfer.mjs';
import {screenMoventoTransfers} from '../scripts/section-transfer-screen.mjs';
import {compileMoventoOpeningTransfer} from '../scripts/movento-opening-transfer.mjs';
const run=f=>compileMoventoOpeningTransfer(f.request,f.asset,f.target);
test('MOVENTO transfer retains exact observed drawer and runner geometry and drilling without native authorization',()=>{
 const f=moventoOpeningFixture(),r=run(f);
 assert.deepEqual(r.translationMm,[-984,-84,-30]);
 assert.deepEqual(r.supportMap,{L:'side-left',R:'side-right'});
 assert.deepEqual(r.drawerPanels[0].bounds,{min:[26,26,30],max:[42,126,380]});
 assert.deepEqual(r.bores[0].position,[16,46,50]);
 assert.deepEqual(r.bores[1].position,[416,46,50]);
 assert.equal(r.bores.length,4);assert.equal(r.drawerJoinery.length,1);
 assert.equal(r.combinedBoreEnvelopeVerified,true);
 assert.equal(r.nativeBuildAuthorized,false);assert.equal(r.nativeMountVerified,false);assert.equal(r.motionClearanceVerified,false);
});
test('MOVENTO transfer rejects wrong support finish, changed native bores, cross-boundary joinery and collisions',()=>{
 for(const patch of [
  f=>{f.asset.sourceEvidence.plan.walls[0].plastics=[{}];f.asset.sourceEvidence.inspection.panels[0].veneers=1;},
  f=>{f.target.inspection.panelEvidence[0].material='Different stock';},
  f=>{f.asset.sourceEvidence.inspection.runnerHoles[0].depthMm++;},
  f=>{f.asset.sourceEvidence.plan.expectedJoineryHoles[0].panelId='L';f.asset.sourceEvidence.inspection.joineryHoles[0].panelId='L';},
  f=>{f.target.inspection.bores[0].position=[16,46,50];},
  f=>{f.asset.sourceEvidence.plan.drawer.panels[0].expectedBounds.max[2]=600;f.asset.sourceEvidence.inspection.panels[2].bounds.max[2]=600;},
  f=>{f.asset.sourceEvidence.plan.expectedRunnerHoles[0].panelId='unknown';f.asset.sourceEvidence.inspection.runnerHoles[0].panelId='unknown';}
 ]){
  const f=moventoOpeningFixture();patch(f);assert.throws(()=>run(f));
 }
});
test('property: MOVENTO transfer preserves every native bore under independent target translation and rejects incompatible opening faces',()=>{
 property('movento-opening-translation',64,r=>{
  const f=moventoOpeningFixture(),offset=r.int(20,120);
  f.request.mountInterface.originMm.y+=offset;
  const result=run(f);
  assert.equal(result.translationMm[1],-84+offset);
  assert.deepEqual(result.bores[0].position,[16,46+offset,50]);
  f.target.inspection.panelEvidence[1].boundsMin[0]++;
  assert.throws(()=>run(f));
 });
});

test('MOVENTO screening reports every eligible pair without selecting or authorizing a donor',()=>{
 const f=moventoOpeningFixture(),bad=structuredClone(f.asset);
 bad.file.sha256='c'.repeat(64);bad.sourceEvidence.plan.walls[0].plastics=[{}];bad.sourceEvidence.inspection.panels[0].veneers=1;
 const planIntent=s=>{
  if(!s.drawers.length)return {carcass:{sectionLayout:{sections:[{id:'left',openings:[{id:'left-opening-1'},{id:'left-opening-2'}]}]}}};
  const d=s.drawers[0];if(d.openingId==='left-opening-2')throw Error('Opening blocked.');
  return {drawers:[{...f.request,componentId:d.componentId}]};
 };
 const out=screenMoventoTransfers(f.target,[f.asset,bad],planIntent);
 assert.equal(out.checkedPairs,4);assert.equal(out.candidates.length,1);assert.equal(out.rejections.length,3);
 assert.equal(out.candidates[0].componentId,f.asset.file.sha256);assert.equal(out.selected,null);assert.equal(out.nativeBuildAuthorized,false);
 assert.ok(out.rejections.some(r=>r.reason.includes('veneer mismatch')));
 assert.throws(()=>screenMoventoTransfers(f.target,[f.asset,f.asset],planIntent));
});
