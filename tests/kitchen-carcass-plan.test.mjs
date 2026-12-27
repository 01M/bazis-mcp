import assert from 'node:assert/strict';
import test from 'node:test';
import {property} from '../fixtures/property.mjs';
import {autoConnector} from '../fixtures/measured-magnetic.mjs';
import {planCabinet} from '../dist/cabinet-plan.js';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

const base={depthMm:560,panelThicknessMm:16,shelfCount:0,plinth:{heightMm:100,frontInsetMm:60,sideMode:'under-sides'}};
const sink=()=>({...base,top:{mode:'rails',front:{depthMm:80,thicknessMm:16},
  rear:{orientation:'horizontal',depthMm:80,thicknessMm:16}},
  countertop:{thicknessMm:38,frontMm:40,cutouts:[{
    id:'sink',xMm:60,frontMm:140,widthMm:480,depthMm:350,clearanceBelowMm:200
  }]}});
const tower=()=>({...base,shelfCount:2,shelfThicknessMm:20,applianceStack:{
  shaftDepthMm:50,inletHeightMm:40,minVentAreaMm2:22000,openBackThicknessMm:6,bays:[
    {kind:'open',heightMm:480,widthMm:568,depthMm:504},
    {kind:'oven',heightMm:600,widthMm:568,depthMm:510},
    {kind:'microwave',heightMm:450,widthMm:568,depthMm:480}
  ]}});
function compile(cabinet,height,frontFacing='+Z') {
  const input={width:600,height,depth:600,source:'synthetic carcass',
    runs:[{id:'wall',width:600,levels:[{id:'body',height,cabinet}]}]};
  return compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}),{removableShelfSideGapMm:1}).recipe;
}

test('rails replace the roof, preserve a rear groove and block worktop interference on either hand',()=>{
  for (const facing of ['+Z','-Z']) {
    const c=sink();
    c.back={mode:'grooved',thicknessMm:6,grooveDepthMm:5,rearOffsetMm:12};
    const recipe=compile(c,858,facing);
    const panels=recipe.assemblies[0].panels, part=id=>panels.find(p=>p.panelId===id);
    assert.equal(part('top'),undefined);
    assert.equal(part('rail-rear').grooves.length,1);
    assert.equal(part('rail-rear').grooves[0].centerMm,facing==='+Z'?65:15);
    assert.equal(part('countertop').grooves[0].through,true);
    assert.equal(recipe.totals.grooves,5);
    part('rail-rear').grooves[0].centerMm+=0.01;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/groove datum/);
    c.top.rear.depthMm=20;
    assert.throws(()=>compile(c,858,facing),/lip/);
    c.top.rear={orientation:'vertical',heightMm:100,thicknessMm:16};
    assert.throws(()=>compile(c,858,facing),/captured back/);
    delete c.back;
    const raised=compile(c,858,facing).assemblies[0].panels.find(p=>p.panelId==='rail-upright');
    assert.deepEqual(raised.faceSizeMm,[568,100,16]);
    assert.equal(raised.bands[0].edge,'bottom');
    c.countertop.cutouts[0].depthMm=445;
    assert.throws(()=>compile(c,858,facing),/Invalid or overlapping|rail-upright/);
  }
  property('rail cutout interference',24,({int,pick})=>{
    const c=sink(), hole=c.countertop.cutouts[0];
    const z=int(60,100), depth=int(40,100), inset=int(0,30);
    c.top.front={depthMm:z,thicknessMm:int(15,21),insetMm:inset};
    c.top.rear.depthMm=depth;
    hole.frontMm=40+z+inset+1;
    hole.depthMm=560-depth-z-inset-2;
    const plan=()=>planCabinet({...c,widthMm:600,heightMm:820});
    assert.deepEqual(plan().countertopOpenings.map(g=>g.panelId),['countertop']);
    if (pick([true,false])) hole.frontMm-=2;
    else hole.depthMm+=2;
    assert.throws(plan,/obstructed by rail/);
  });
});

test('upper rail bearing remains explicit on partitions, drawer boxes and measured shelves',()=>{
  const c=sink();
  delete c.countertop.cutouts;
  delete c.shelfCount;
  c.top.front.thicknessMm=c.top.rear.thicknessMm=20;
  c.sections=[{id:'left',openingWidthMm:320,shelfCount:1,clearHeights:[200,468]},
    {id:'right',openingWidthMm:232,shelfCount:0}];
  const plan=()=>planCabinet({...c,widthMm:600,heightMm:820});
  const contacts=plan().sectionLayout.unresolvedContacts;
  assert.deepEqual(contacts.filter(m=>m.a==='partition-1').map(m=>m.b),['bottom','rail-front','rail-rear']);
  assert.deepEqual(compile(c,858).assemblies[0].panels.find(p=>p.role==='partition').faceSizeMm,[560,684,16]);
  c.top.rear={orientation:'vertical',heightMm:90,thicknessMm:18};
  assert.deepEqual(compile(c,858).assemblies[0].panels.find(p=>p.role==='partition').faceSizeMm,[542,684,16]);
  c.sections[1].drawers=[{id:'box',runner:'blum-movento-760h',nominalLengthMm:500,boxBottomYmm:701,boxHeightMm:100,
    sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:10,bottomRecessMm:12}];
  assert.throws(plan,/vertical carcass opening/);
  c.sections[1].drawers[0].boxBottomYmm=700;
  assert.equal(compile(c,858).assemblies[0].panels.filter(p=>p.drawerId==='box').length,5);
  delete c.sections;
  c.shelfCount=1;
  c.clearHeights=[300.125,367.875];
  assert.equal(compile(c,858).assemblies[0].panels.find(p=>p.role==='shelf').worldMinMm[1],416.125);
});

test('fixed appliance supports close the tower without adopting removable shelf gaps',()=>{
  const {applianceLayout:layout}=planCabinet({...tower(),heightMm:1702,widthMm:600});
  assert.deepEqual(layout.bays.map(b=>[b.kind,b.supportPanelId,b.minMm.y,b.maxMm.y,b.availableDepthMm]),[
    ['open','bottom',116,596,504],['oven','appliance-support-1',616,1216,510],
    ['microwave','appliance-support-2',1236,1686,510]]);
  assert.deepEqual([layout.inletAreaMm2,layout.shaftAreaMm2],[22720,28400]);
  assert.equal(layout.outletAreaMm2,undefined); // Requires installed site and neighbour data.
  const fractional=tower();
  Object.assign(fractional.applianceStack,{inletHeightMm:35.004,minVentAreaMm2:19882.272});
  assert.equal(compile(fractional,1702).assemblies[0].panels.find(p=>p.panelId==='plinth').faceSizeMm[1],64.996);
  fractional.applianceStack.minVentAreaMm2+=0.001;
  assert.throws(()=>compile(fractional,1702),/inlet/);
  for (const facing of ['+Z','-Z']) {
    const c=tower();
    const recipe=compile(c,1702,facing);
    const panels=recipe.assemblies[0].panels, part=id=>panels.find(p=>p.panelId===id);
    assert.deepEqual(part('stack-back-1').faceSizeMm,[568,480,6]);
    assert.equal(part('appliance-support-1').worldMinMm[1],596);
    assert.deepEqual(part('appliance-support-2').faceSizeMm,[568,510,20]);
    assert.equal(part('appliance-support-2').worldMinMm[1],1216);
    assert.equal(part('plinth').faceSizeMm[1],60);
    assert.equal(part('appliance-support-1').appliedSideGapMm,0);
    assert.equal(part('top').faceSizeMm[1],510);
    c.applianceStack.minVentAreaMm2=22721;
    assert.throws(()=>compile(c,1702,facing),/inlet/);
    c.applianceStack.minVentAreaMm2=22720;
    c.applianceStack.bays[1].heightMm=600.001;
    assert.throws(()=>compile(c,1702,facing),/heights/);
    c.applianceStack.bays[0].heightMm-=0.001;
    assert.equal(compile(c,1702,facing).assemblies[0].panels
      .find(p=>p.panelId==='appliance-support-1').worldMinMm[1],595.999);
  }
});

test('J10 on a grooved rear rail respects the remaining material in both orientations',()=>{
  for (const frontFacing of ['+Z','-Z']) {
    const c=sink();
    c.back={mode:'grooved',thicknessMm:6,grooveDepthMm:5,rearOffsetMm:12};
    const j10={...autoConnector(false),panelId:'wall/body/rail-rear',frontInsetMm:20,rearInsetMm:30};
    const pad={...autoConnector(),panelId:'wall/body/bottom'};
    const build=()=>compileMeasuredDraftRecipe(planMeasured({width:600,height:858,depth:600,
      source:'synthetic rail',runs:[{id:'wall',width:600,levels:[{id:'body',height:858,cabinet:c}]}],
      hardwareBindings:[j10,pad]},{frontFacing}));
    assert.equal(build().recipe.totals.calculatedHoles,20);
    j10.rearInsetMm=15;
    assert.throws(build,/intersects panel groove/);
  }
});

test('a fridge and a base oven require an unobstructed exhaust',()=>{
  for (const kind of ['oven','fridge']) {
    const h=kind==='oven'?600:1750;
    const c={...base,applianceStack:{shaftDepthMm:50,inletHeightMm:40,minVentAreaMm2:22000,
      bays:[{kind,heightMm:h,widthMm:568,depthMm:510}]}};
    if (kind==='oven') {
      c.countertop={thicknessMm:38,frontMm:40};
      assert.throws(()=>compile(c,h+170),/outlet/);
      c.applianceStack.outletDepthMm=50;
      const panels=compile(c,h+170).assemblies[0].panels;
      assert.deepEqual(panels.find(p=>p.role==='countertop').faceSizeMm,[600,550,38]);
      c.countertop.rearMm=2;
      assert.throws(()=>compile(c,h+170),/outlet|depth mismatch/);
    } else {
      assert.equal(compile(c,h+132).engineeringApproved,false);
      c.applianceStack.bays[0].depthMm=511;
      assert.throws(()=>compile(c,h+132),/usable depth/);
    }
  }
});
