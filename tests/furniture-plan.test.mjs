import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {planFurnitureIntent,FurnitureIntentError} from '../dist/furniture-plan.js';
const drawer={runner:'blum-tandem-560h',nominalLengthMm:350,sideThicknessMm:16,frontBackThicknessMm:16,
 boxHeightMm:100,bottomThicknessMm:6,bottomRecessMm:13,grooveDepthMm:5,grooveClearanceMm:0.2,boxBottomYmm:10,boxFrontZmm:0};
const intent=(left=400,right=552,height=800,depth=450,inset=20)=>({
 cabinet:{widthMm:left+right+48,heightMm:height,depthMm:depth,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
  sections:[{id:'left',openingWidthMm:left,shelfCount:2,shelfFrontInsetMm:inset},{id:'right',openingWidthMm:right,shelfCount:1}]},
 fronts:[{sectionId:'left',hingeSide:'left',policy:'outer-overlay-71B3550-candidate'}],
 drawers:[{family:'tandem',openingId:'right-opening-1',construction:drawer}],back:'overlay6'
});
test('combined intent uses the existing shared carcass and drawer plans with explicit unresolved native work',()=>{
 const s=intent(),p=planFurnitureIntent(s);
 assert.equal(p.carcass.panels.length,8);
 assert.deepEqual(p.fronts[0].panel,{id:'front-left',originMm:{x:2,y:2,z:-18},sizeMm:{x:421,y:796,z:16}});
 assert.equal(p.fronts[0].supportPanelId,'side-left');assert.equal(p.fronts[0].hinges.length,2);
 assert.equal(p.fronts[0].hinges.flatMap(h=>h.expectedBores).length,10);
 assert.deepEqual(p.finishedEnvelopeMm,{min:{x:0,y:0,z:-18},max:{x:1000,y:800,z:456}});
 assert.equal(p.back.attachmentVerified,false);assert.equal(p.drawers[0].mountInterface.leftPanelId,'partition-1');
 assert.equal(p.drawers[0].geometry.openingMm.x,552);
 assert.equal(p.drawers[0].geometry.panels[0].originMm.x,437);
 assert.equal(p.nativeBuildReady,false);assert.equal(p.nativeBuildAuthorized,false);assert.equal(p.engineeringApproved,false);
 assert.equal(p.joineryConflictVerified,false);assert.equal(p.productionDocumentsVerified,false);
});
test('invalid component assignments cannot become a seemingly buildable intent',()=>{
 for(const patch of [
  s=>{s.fronts[0].hingeSide='right';},s=>{s.fronts[0].sectionId='missing';},
  s=>{s.drawers[0].openingId='left-opening-1';},s=>{s.drawers.push(s.drawers[0]);},
  s=>{s.drawers[0].openingId='right-opening-9';},s=>{s.drawers[0].construction={...drawer,nominalLengthMm:600};},
  s=>{s.fronts.push(s.fronts[0]);},s=>{s.cabinet.carcassJoinery='dowel8x30';}
 ]){
  const s=structuredClone(intent());patch(s);assert.throws(()=>planFurnitureIntent(s));
 }
 const m=intent();m.drawers=[{family:'movento',openingId:'right-opening-2',componentId:'a'.repeat(64)}];
 const d=planFurnitureIntent(m).drawers[0];
 assert.equal(d.family,'movento');assert.equal(d.geometry,null);assert.equal(d.sourceBindingVerified,false);
});
test('property: component coordinate frames, support IDs and bore envelopes stay in their intended panels',()=>{
 property('furniture-intent-frames',96,r=>{
  const a=r.int(240,650),b=r.int(240,650),H=r.int(750,1400),D=r.int(390,650),inset=r.int(0,30);
  const s=intent(a,b,H,D,inset);
  if(r.pick([true,false])){
   s.fronts=[{sectionId:'right',hingeSide:'right',policy:'outer-overlay-71B3550-candidate'}];
   s.drawers=[{family:'tandem',openingId:'left-opening-1',construction:drawer}];
  }
  const p=planFurnitureIntent(s),f=p.fronts[0],opening=p.drawers[0].mountInterface;
  assert.equal(f.hinges.length,2);
  assert.equal(f.panel.originMm.z+f.panel.sizeMm.z,-2);
  assert.equal(f.panel.originMm.y+f.panel.sizeMm.y,H-2);
  for(const h of f.hinges.flatMap(h=>h.expectedBores)){
   const body=h.panelId===f.panel.id?f.panel:p.carcass.panels.find(p=>p.id===h.panelId);
   for(const axis of ['x','y','z']){
    assert.ok(h.clearanceEnvelope.minMm[axis]>=body.originMm[axis]);
    assert.ok(h.clearanceEnvelope.maxMm[axis]<=body.originMm[axis]+body.sizeMm[axis]);
   }
  }
  for(const part of p.drawers[0].geometry.panels)for(const axis of ['x','y','z']){
   assert.ok(part.originMm[axis]>=opening.originMm[axis]);
   assert.ok(part.originMm[axis]+part.sizeMm[axis]<=opening.originMm[axis]+opening.clearSizeMm[axis]);
  }
  assert.equal(p.nativeBuildReady,false);
 });
});

test('property: valid legacy carcasses are rejected by the section-only furniture compiler with a typed error',()=>{
 property('furniture-reject-legacy-carcass',48,r=>{
  const s=intent(r.int(240,650),r.int(240,650),r.int(750,1400),r.int(390,650),0);
  delete s.cabinet.sections;
  s.cabinet.shelfCount=r.int(0,8);
  s.fronts=[];s.drawers=[];
  assert.throws(()=>planFurnitureIntent(s),{name:'Error',message:'Use explicit shared-carcass sections without synthetic joinery.'});
  assert.throws(()=>planFurnitureIntent(s),FurnitureIntentError);
 });
});

test('explicit calibrated rear overlay plans 16 mm geometry without claiming attachment or production approval',()=>{
 const s=intent();s.back='calibrated-rear-overlay16-v1';
 const p=planFurnitureIntent(s);
 assert.equal(p.back.panel.id,'rear-overlay16');assert.equal(p.back.panel.sizeMm.z,16);assert.equal(p.finishedEnvelopeMm.max.z,466);
 assert.equal(p.back.attachmentVerified,false);assert.equal(p.back.engineeringApproved,false);assert.equal(p.nativeBuildAuthorized,false);
 s.cabinet.panelThicknessMm=18;s.cabinet.widthMm+=6;s.fronts=[];s.drawers=[];
 assert.throws(()=>planFurnitureIntent(s));
});
