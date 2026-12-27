import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {property} from '../fixtures/property.mjs';
import {rail} from '../fixtures/wardrobe-rail.mjs';
import {compileWardrobeRails,verifyWardrobeRails,wardrobeMotion,wardrobeObstacles} from '../scripts/wardrobe-rails.mjs';
import {analyzeWardrobeMotion} from '../scripts/opening-kinematics.mjs';
import {evaluateMeasuredCompliance} from '../scripts/measured-compliance.mjs';
import {evaluateDelivery} from '../scripts/delivery-erection.mjs';
import {assessRoomEnvelope} from '../scripts/room-envelope.mjs';

const lift=()=>rail('lift','pantograph','short-clothing');
const prefix='unit/wardrobe/lift/';
const survey=()=>({commonDatum:true,toleranceMm:1,scribeReserveMm:2,leftAngleDeg:90,rightAngleDeg:90,
  sections:[0,1200,2500].map(yMm=>({leftMm:-300,widthMm:1400,yMm})),
  levels:[{xMm:0,zMm:0,floorYMm:-1,ceilingYMm:2510},{xMm:800,zMm:650,floorYMm:-7,ceilingYMm:2508}],
  zones:[]});

// Independent, already finished world boxes. The two carriers need not have
// the same width, and a shifted block datum need not be the surveyed floor.
function unit(data=lift(),facing='-Z',rise=0) {
  const spec={widthMm:800,heightMm:2350,depthMm:650,wardrobeRails:[data]};
  const k=facing[1]==='X'?0:2;
  const point=([x,y,z])=>{
    const along=facing[0]==='+'?668-z:z;
    return k===2?[x,y+rise,along]:[along,y+rise,800-x];
  };
  function panel(panelId,role,a,b) {
    const lo=point(a),hi=point(b);
    return {panelId,identity:'unit/'+panelId,role,worldMinMm:lo.map((n,i)=>Math.min(n,hi[i])),
      worldMaxMm:lo.map((n,i)=>Math.max(n,hi[i])),faceSizeMm:[764,650,18]};
  }
  return {id:'unit',frontFacing:facing,blockOriginMm:point([0,0,18]),spec,panels:[
    panel('side-left','side',[0,0,18],[18,2350,668]),panel('side-right','side',[782,0,18],[800,2350,668]),
    panel('bottom','bottom',[18,0,18],[782,18,668]),panel('top','top',[18,2332,18],[782,2350,668]),
    panel('back','back',[12,12,647],[788,2338,653]),panel('door-left','door',[2,2,0],[798,2348,16])
  ]};
}
function recipe(asm,room) {
  const assemblies=[asm],frontFacing=asm.frontFacing;
  return {assemblies,frontFacing,projectBoundsMm:{width:800,height:2350,depth:668},
    ...(room?{roomEnvelope:{survey:room}}:{}),wardrobeRails:compileWardrobeRails(assemblies,frontFacing,room)};
}
function compliance(asm,room,extras) {
  return evaluateMeasuredCompliance({width:800,height:2350,depth:668,roomEnvelope:room,
    transfer:[{id:asm.id,spec:asm.spec,layout:{blockOriginMm:asm.blockOriginMm,placements:asm.panels}}]}, {extras});
}
function solve(asm,options={}) {
  return analyzeWardrobeMotion({rails:recipe(asm).wardrobeRails,...options});
}
const block=(id,minMm,maxMm=minMm.map(n=>n+1))=>({id,minMm,maxMm});
const hits=(report,kind,id)=>report.conflicts.some(c=>c.railId===prefix+kind && c.obstacleId===id);

test('W1 width and load are closed product intervals with a bound two-sided mechanism',()=>{
  const r=lift(),p=r.productRef;
  for (const limit of ['minWidthMm','maxWidthMm']) {
    const edge=structuredClone(r);
    edge.productRef[limit]=764;
    assert.equal(recipe(unit(edge)).wardrobeRails[0].openingWidthMm,764);
    edge.productRef[limit]+=limit==='minWidthMm'?0.001:-0.001;
    assert.throws(()=>recipe(unit(edge)),/opening width/);
  }
  for (const kg of [p.minLoadKg,p.maxLoadKg]) assert.equal(recipe(unit({...r,designLoadKg:kg})).wardrobeRails[0].designLoadKg,kg);
  for (const kg of [p.minLoadKg-0.001,p.maxLoadKg+0.001,NaN,null]) {
    assert.throws(()=>recipe(unit({...r,designLoadKg:kg})),/load/);
  }
  for (const change of [
    v=>delete v.motionProfileRef,v=>v.motionProfileRef.productArticle='different',
    v=>v.motionProfileRef.sweepDeg=181,v=>v.motionProfileRef.armWidthMm=36,
    v=>v.productRef.kind='fixed',v=>delete v.productRef.sourceRef,v=>v.supportRefs.splice(1),
    v=>v.supportRefs[0].article='',v=>v.hangingEnvelope.widthMm=695,
    v=>v.hasPantograph=true,v=>v.axisYmm=Infinity,v=>v.lowerPanelId='back',
    v=>v.frontInsetMm=1,v=>v.productRef.profileHeightMm=0
  ]) {
    const copy=lift();
    change(copy);
    assert.throws(()=>recipe(unit(copy)),/wardrobeRails/);
  }
  const same=unit();
  same.spec.wardrobeRails.push(lift());
  assert.throws(()=>recipe(same),/duplicate/);
  const fixed=rail('row');
  fixed.motionProfileRef=r.motionProfileRef;
  assert.throws(()=>recipe(unit(fixed)),/fixed rail/);
  for (const omit of ['back','door']) {
    const asm=unit();
    asm.panels=asm.panels.filter(p=>p.role!==omit);
    assert.throws(()=>recipe(asm),/finished back/);
  }
});

test('W2 finished planes, profile top and lowest floor govern clothing compliance',()=>{
  const room=survey(),r=rail('long');
  r.axisYmm=1780;
  const asm=unit(r,'-Z',100),ok=compliance(asm,room);
  assert.deepEqual(ok.wardrobeMeasurements,[{id:'unit/wardrobe/long',type:'long-clothing',
    depthMm:631,railTopYmm:1892,railToBottomMm:1774,railToTopShelfMm:540,
    railHeightFromFloorMm:1900,hasPantograph:false}]);
  assert.equal(ok.ok,true);
  const actual=recipe(asm,room).wardrobeRails[0];
  assert.deepEqual([actual.floorYMm,actual.railHeightFromFloorMm,actual.railTopYmm],[-8,1900,1892]);
  r.axisYmm+=0.001;
  const bad=compliance(asm,room);
  assert.equal(bad.gostIssues[0].field,'railHeightFromFloorMm');
  assert.equal(bad.gostIssues[0].actualMm,1900.001);
  assert.throws(()=>compliance(asm,room,{compartments:[{id:actual.identity,hasPantograph:true}]}),/Duplicate/);
  const p=unit();
  assert.equal(compliance(p,room).ok,true);
  assert.equal(compliance(p,room).wardrobeMeasurements[0].hasPantograph,true);
  for (const [use,min] of [['long-clothing',1400],['short-clothing',900]]) {
    const row=rail('row','fixed',use);
    row.axisYmm=min+18-12;
    assert.equal(compliance(unit(row)).ok,true);
    row.axisYmm-=0.001;
    assert.equal(compliance(unit(row)).gostIssues[0].field,'railToBottomMm');
  }
  const nearRoof=lift();
  nearRoof.axisYmm=2270.001;
  assert.equal(compliance(unit(nearRoof)).gostIssues[0].field,'railToTopShelfMm');
  const shallow=unit();
  shallow.panels.find(p=>p.role==='back').worldMinMm[2]=575.999;
  assert.equal(compliance(shallow).gostIssues[0].field,'depthMm');
});

test('W3 arms rotate continuously while the rail, handle and clothing stay vertical',()=>{
  const asm=unit(),r=recipe(asm).wardrobeRails[0];
  assert.deepEqual(r.axisMm,[400,2100,318]);
  assert.deepEqual(r.motion.pivotMm,[400,1420,318]);
  const angle=100*Math.PI/180;
  const y=1420+680*Math.cos(angle),z=318-680*Math.sin(angle);
  assert.deepEqual(r.motion.loweredAxisMm,[400,y,z]);
  const dropped=r.motion.loweredParts.find(p=>p.kind==='clothing');
  assert.equal(dropped.maxMm[1]-dropped.minMm[1],850);
  assert.equal(dropped.maxMm[2]-dropped.minMm[2],450);
  assert.equal(dropped.minMm[1],y+12-850);
  const obstacles=[
    block('collar',[311,2110,300]),block('hem',[320,470,-500]),block('handle',[400,610,-352]),
    block('left',[41,1700,60]),block('right',[760,1700,60]),block('housing',[30,1430,300]),
    // The 90 degree tip reaches beyond both endpoint poses.
    block('tip',[160,1420,-371],[180,1420.5,-370.98]),
    block('beyond',[160,1420,-371.06],[180,1420.5,-371.03])
  ];
  const result=solve(asm,{obstacles});
  for (const [kind,id] of [['clothing','collar'],['clothing','hem'],['handle','handle'],['arm-left','left'],
    ['arm-right','right'],['support-left','housing'],['rail','tip']]) assert.ok(hits(result,kind,id),id);
  assert.ok(!hits(result,'rail','beyond'));
  const hem=result.sweeps.find(s=>s.kind==='clothing');
  for (const kind of ['arm-left','arm-right']) {
    const arm=result.sweeps.find(s=>s.kind===kind);
    assert.ok(Math.abs(arm.minMm[1]-(y-12.5*Math.sin(angle)))<1e-8);
  }
  assert.ok(Math.abs(hem.minMm[1]-dropped.minMm[1])<1e-8);
  assert.equal(hem.minMm[2],-587);
  // A 10 µm obstruction catches the tip of one arm at 41.4°. Transform
  // its centre back into the arm at each whole degree. Even enlarging
  // the box by its half-diagonal leaves every such sample clear.
  const t=41.4*Math.PI/180;
  const Y=679.99*Math.cos(t)-12.49*Math.sin(t),Z=-12.49*Math.cos(t)-679.99*Math.sin(t);
  for (let j=0;j<=100;j++) {
    const a=j*Math.PI/180;
    assert.ok(Math.abs(Z*Math.cos(a)+Y*Math.sin(a))>12.51 || Y*Math.cos(a)-Z*Math.sin(a)>680.01);
  }
  const chip=block('chip',[41,1420+Y-0.005,318+Z-0.005],[44,1420+Y+0.005,318+Z+0.005]);
  assert.ok(hits(solve(asm,{obstacles:[chip]}),'arm-left','chip'));
  assert.ok(hits(solve(asm,{floorYMm:470}),'clothing','floor'));
  assert.ok(hits(solve(asm,{ceilingYMm:2111}),'rail','ceiling'));
});

test('W4 parked owner doors, moving drawers, walls and independent neighbouring rails block travel',()=>{
  const asm=unit(),door={...block('unit/door-left',[2,2,0],[798,2348,16]),hingeSide:'left',maxAngleDeg:110};
  assert.equal(solve(asm,{doors:[door]}).conflicts.length,0);
  assert.ok(hits(solve(asm,{doors:[door],doorLimiters:{[door.id]:50}}),'rail',door.id));
  assert.ok(hits(solve(asm,{doors:[{...door,id:'other'}]}),'rail','other'));
  const drawer={...block('drawer',[310,620,78],[440,660,128]),travelMm:340};
  assert.ok(hits(solve(asm,{drawers:[drawer]}),'clothing','drawer'));
  const wall={id:'wall',normal:[0,0,1],rows:[0,1200,2500].map(y=>({y,limit:-575}))};
  assert.ok(hits(solve(asm,{sideWalls:[wall]}),'clothing','wall'));
  assert.ok(hits(solve(asm,{sideWalls:[{...wall,rows:wall.rows.slice(1)}]}),'clothing','wall/sections'));
  asm.spec.wardrobeRails.push(rail('fixed'));
  assert.ok(solve(asm).conflicts.some(c=>c.railId==='unit/wardrobe/fixed/rail' && c.obstacleId===prefix+'clothing'));
  const plus=recipe(unit(lift(),'+Z'));
  const result={ok:true,conflicts:[],independentConflicts:[]};
  wardrobeMotion(plus,{},result,{derivedDoors:[],derivedDrawers:[],fixedPanels:[
    ...wardrobeObstacles(plus),block('LED',[180,1420,-370],[190,1421,-368])
  ]});
  assert.equal(result.ok,false);
  assert.ok(hits(result,'rail','LED'));
  assert.equal(result.wardrobeSweeps.find(s=>s.kind==='rail').maxMm[2],1039);
});

test('W5 replay locks references and verdict, installation includes garments but shipping is unloaded',()=>{
  const room=survey(),model=recipe(unit(),room);
  verifyWardrobeRails(model,isDeepStrictEqual);
  for (const edit of [
    r=>r.wardrobeRails[0].cutLengthMm++,r=>r.wardrobeRails[0].productRef.article='wrong',
    r=>r.wardrobeRails[0].motion.loweredParts.pop(),r=>r.wardrobeRails[0].status='verified',
    r=>r.roomEnvelope.survey.levels[1].floorYMm--,r=>delete r.wardrobeRails
  ]) {
    const changed=structuredClone(model);
    edit(changed);
    assert.throws(()=>verifyWardrobeRails(changed,isDeepStrictEqual),/wardrobeRails/);
  }
  const bad=recipe(unit({...rail('f'),axisYmm:1980}),room);
  bad.verdict={ok:true,status:'complete',complianceOk:true};
  assert.throws(()=>verifyWardrobeRails(bad,isDeepStrictEqual),/storage verdict/);
  room.zones.push({...block('plug',[300,1390,300]),kind:'other'});
  const report=assessRoomEnvelope(room,model);
  assert.deepEqual(report.issues,[{code:'ROOM_ZONE',id:prefix+'clothing',zoneId:'plug'}]);
  model.roomEnvelope=report;
  model.ledObstacles=['driver','vent','service'].map((kind,j)=>
    ({assemblyId:'unit',...block('unit/'+kind+'/d',[100,2350,100],[200,2380+j*20,140])}));
  const delivery=evaluateDelivery({minCeilingMm:2400,clearanceMm:5,doors:[{widthMm:940,heightMm:2400}]},model);
  assert.equal(delivery.modules[0].sizeMm[1],2380);
  assert.deepEqual(delivery.parts.slice(6).map(p=>p.id),[...model.wardrobeRails[0].parts
    .filter(p=>p.kind!=='clothing').map(p=>p.id),'unit/driver/d']);
});

test('seeded rail-datum, signed-frame and rail-obstruction invariants',()=>{
  property('rail-datum',30,({int})=>{
    const room=survey(),rise=int(0,300),floor=-int(5,60),t=int(1,4);
    room.levels[1].floorYMm=floor;
    room.toleranceMm=t;
    const r=rail('f');
    r.productRef.profileHeightMm=2*int(7,21);
    r.axisYmm=1900+floor-t-rise-r.productRef.profileHeightMm/2;
    assert.equal(compliance(unit(r,'-Z',rise),room).ok,true);
    r.axisYmm+=0.001;
    assert.equal(compliance(unit(r,'-Z',rise),room).ok,false);
  });
  property('signed-frame',36,({pick,int})=>{
    const face=pick(['+X','-X','+Z','-Z']),k=face[1]==='X'?0:2,plus=face[0]==='+';
    const r=lift();
    r.supportRefs[0].widthMm=int(23,60);
    r.frontInsetMm=int(250,340);
    const asm=unit(r,face),data=recipe(asm).wardrobeRails[0];
    assert.equal(data.axisMm[k],plus?650-r.frontInsetMm:18+r.frontInsetMm);
    assert.equal(data.depthMm,631);
    assert.equal(data.cutLengthMm,764-r.supportRefs[0].widthMm-35);
    assert.equal(data.axisStartMm[2-k],k===0?782-r.supportRefs[0].widthMm:18+r.supportRefs[0].widthMm);
    const garment=solve(asm).sweeps.find(s=>s.kind==='clothing');
    const edge=plus?garment.maxMm[k]:garment.minMm[k];
    assert.equal(edge,data.axisMm[k]+(plus?905:-905));
  });
  property('rail-obstruction',30,({int})=>{
    const angle=int(30,85)*Math.PI/180,mid=318-680*Math.sin(angle);
    const v=1420+680*Math.cos(angle);
    const z=mid+int(-200,200),x=int(220,370);
    const obstacles=[block('inside',[x,v-800,z]),block('far',[x,v-800,-640])];
    const report=solve(unit(),{obstacles});
    assert.ok(hits(report,'clothing','inside'));
    assert.ok(!hits(report,'clothing','far'));
  });
});
