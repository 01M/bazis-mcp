import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {bindMoventoSource} from '../scripts/furniture-source-binding.mjs';
const fixture=()=>({request:{family:'movento',componentId:'a'.repeat(64),mountInterface:{openingId:'left-opening-1',clearSizeMm:{x:800,y:200,z:560}}},
 asset:{family:'movento',file:{sha256:'a'.repeat(64)},evidence:'worker-verified-record',sourceEvidence:{
  plan:{openingWidthMm:800,runner:{boxSize:[800,180,550]},drawer:{boxSize:[800,190,550]}},
  inspection:{fixtureFree:true,positionsVerified:true}}}});
test('MOVENTO binding requires exact registered identity and never approves transfer from dimensions alone',()=>{
 const f=fixture(),r=bindMoventoSource(f.request,f.asset);
 assert.equal(r.sourceBindingVerified,true);assert.equal(r.dimensionScreenPassed,true);
 assert.equal(r.nativeBuildReady,false);assert.equal(r.attachmentVerified,false);
 for(const patch of [f=>{f.asset.file.sha256='b'.repeat(64);},f=>{f.asset.sourceEvidence.inspection.positionsVerified=false;},
  f=>{f.asset.sourceEvidence.plan.runner.boxSize[0]++;},f=>{f.asset.sourceEvidence.plan.drawer.boxSize[1]=0;}]){
  const bad=fixture();patch(bad);assert.throws(()=>bindMoventoSource(bad.request,bad.asset));
 }
});
test('property: MOVENTO source dimension screen rejects even one undersized opening axis without substitution',()=>{
 property('movento-source-opening',64,r=>{
  const f=fixture(),w=r.int(300,1200),h=r.int(100,300),d=r.int(350,650);
  f.asset.sourceEvidence.plan={openingWidthMm:w,runner:{boxSize:[w,h-1,d]},drawer:{boxSize:[w,h,d-1]}};
  f.request.mountInterface.clearSizeMm={x:w,y:h,z:d};
  assert.equal(bindMoventoSource(f.request,f.asset).dimensionScreenPassed,true);
  f.request.mountInterface.clearSizeMm[r.pick(['x','y','z'])]--;
  assert.equal(bindMoventoSource(f.request,f.asset).dimensionScreenPassed,false);
 });
});
