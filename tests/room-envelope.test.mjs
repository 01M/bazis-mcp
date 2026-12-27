import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {analyzeOpeningKinematics} from '../scripts/opening-kinematics.mjs';
import {kitchenKeepouts} from '../scripts/kitchen-carcass.mjs';
import {validateRoomEnvelope,assessRoomEnvelope,roomMotionInputs,verifyRoomEnvelope} from '../scripts/room-envelope.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

function survey() {
  return {source:'synthetic survey',commonDatum:true,toleranceMm:1,scribeReserveMm:2,
    leftAngleDeg:90,rightAngleDeg:90,
    sections:[0,1000,2400].map(yMm=>({yMm,leftMm:3,widthMm:594})),
    levels:[{xMm:0,zMm:0,floorYMm:-6,ceilingYMm:2451},{xMm:300,zMm:300,floorYMm:-1,ceilingYMm:2421},
      {xMm:600,zMm:0,floorYMm:-3,ceilingYMm:2448}],zones:[]};
}
const part=(panelId,role,worldMinMm,worldMaxMm)=>({panelId,role,identity:'a/b/'+panelId,worldMinMm,worldMaxMm});
const model=(...panels)=>({frontFacing:'+Z',projectBoundsMm:{depth:600},assemblies:[{id:'a/b',panels}]});
const codes=r=>r.issues.map(i=>i.code);
const socket=()=>({id:'plug',kind:'socket',minMm:[40,150,0],maxMm:[100,200,10],plugAxis:'+Z',plugProjectionMm:30});

test('room samples require a shared datum, ordered sections, distinct stations and explicit socket geometry',()=>{
  for (const change of [
    r=>r.commonDatum=false,r=>r.sections.reverse(),r=>r.sections.pop(),r=>r.sections[1].yMm=0,
    r=>delete r.sections[2].leftMm,r=>r.sections[2].widthMm=NaN,r=>r.sections[0].extra=true,
    r=>r.levels[1].ceilingYMm=Infinity,r=>r.levels[2]=r.levels[0],r=>r.levels[0].floorYMm=2500,
    r=>r.toleranceMm=-1,r=>delete r.scribeReserveMm,r=>r.rightAngleDeg=180,r=>r.leftAngleDeg=0,
    r=>delete r.zones[0].plugAxis,r=>delete r.zones[0].plugProjectionMm,r=>r.zones[0].plugAxis='-A',
    r=>r.zones.push(socket()),r=>r.zones[0].minMm[2]=10,r=>r.zones[0].maxMm.push(55),
    r=>r.zones[0].kind='pipe',r=>r.zones[0].minMm[2]=0.0001
  ]) {
    const r=survey();
    r.zones.push(socket());
    change(r);
    assert.throws(()=>validateRoomEnvelope(r),/roomEnvelope/);
  }
});

test('scribed faces use both signed wall slopes, actual setbacks and interpolated panel endpoints',()=>{
  const r=survey(),m=model(part('filler-left','filler',[0,500,564],[50,1700,580]),
    part('filler-right','filler',[550,500,560],[600,1700,576]));
  r.leftAngleDeg=88.5;
  r.rightAngleDeg=91;
  r.sections.forEach((s,i)=>Object.assign(s,{leftMm:[3,7,9][i],widthMm:[570,571,567][i]}));
  const result=assessRoomEnvelope(r,m);
  assert.deepEqual(result.issues,[]);
  const [l,h]=result.scribes;
  assert.deepEqual(l.points.map(p=>p.yMm),[500,1000,1700]);
  const a=Math.tan(Math.PI/120),b=Math.tan(Math.PI/180);
  assert.equal(result.leftDriftMm,-600*a);
  assert.equal(result.rightDriftMm,600*b);
  assert.equal(l.points[0].keepMm,45-580*a);
  assert.equal(l.points[1].rearKeepMm,43-564*a);
  assert.equal(l.points[2].trimMm,50-(42-580*a));
  assert.equal(h.points[0].rearTrimMm,50-(25.5+560*b));
  assert.equal(h.points[2].keepMm,27+576*b);
  const reversed=structuredClone(m);
  reversed.frontFacing='-Z';
  for (const p of reversed.assemblies[0].panels)
    [p.worldMinMm[2],p.worldMaxMm[2]]=[600-p.worldMaxMm[2],600-p.worldMinMm[2]];
  assert.deepEqual(assessRoomEnvelope(r,reversed),result);
  m.roomEnvelope=result;
  verifyRoomEnvelope(m);
  h.points[0].trimMm+=0.001;
  assert.throws(()=>verifyRoomEnvelope(m),/report/);
});

test('scribe stock needs reserve on both faces and positive width at every height',()=>{
  const r=survey(),m=model(part('filler-left','filler',[0,0,584],[40,2400,600]));
  const assess=()=>codes(assessRoomEnvelope(r,m));
  assert.deepEqual(assess(),[]);
  r.scribeReserveMm=2.001;
  assert.deepEqual(assess(),['SCRIBE_STOCK_SHORT']);
  r.scribeReserveMm=2;
  r.sections[1].leftMm=2.999;
  assert.deepEqual(assess(),['SCRIBE_STOCK_SHORT']);
  r.sections[1].leftMm=39;
  assert.deepEqual(assess(),['SCRIBE_NO_WIDTH']);
  r.sections[1].leftMm=3;
  r.sections[2].yMm=2399.999;
  assert.deepEqual(assess(),['ROOM_SECTION_COVERAGE']);
  r.sections[2].yMm=2400;
  m.assemblies[0].wing='B';
  assert.deepEqual(assess(),['SCRIBE_RETURN_UNMEASURED','ROOM_WALL']);
  delete m.assemblies[0].wing;
  r.leftAngleDeg=89;
  r.scribeReserveMm=12.3;
  assert.deepEqual(assess(),['SCRIBE_STOCK_SHORT']); // face has 13.47, rear 13.19
});

test('side and worktop collision use panel depth and intermediate wall extrema',()=>{
  const r=survey(),m=model(part('side-left','side',[20,0,0],[36,1200,560]),
    part('countertop','countertop',[20,1200,0],[580,1238,620]));
  r.leftAngleDeg=88.6;
  assert.equal(assessRoomEnvelope(r,m).ok,true);
  r.leftAngleDeg=88.4;
  const report=assessRoomEnvelope(r,m);
  assert.deepEqual(codes(report),['COUNTERTOP_WALL_CONFLICT']);
  assert.ok(Math.abs(report.issues[0].gapMm-(16-620*Math.tan(1.6*Math.PI/180)))<1e-10);
  r.leftAngleDeg=90;
  r.sections[1].leftMm=19.001;
  assert.deepEqual(codes(assessRoomEnvelope(r,m)),['ROOM_WALL']);
  m.corner={turn:'right',A:{depthMm:600},B:{anchorId:'b/c'}};
  r.rightAngleDeg=91;
  assert.deepEqual(assessRoomEnvelope(r,m).issues[0],{code:'CORNER_ANGLE',id:'b/c'});
  property('angle and overhang sensitivity',40,({int,pick})=>{
    const sample=survey(),d=int(350,900),left=pick([true,false]),angle=int(30,350)/100;
    sample[left?'leftAngleDeg':'rightAngleDeg']=90-angle;
    const edge=4+d*Math.tan(angle*Math.PI/180);
    for (const shift of [-1,1]) {
      const margin=(Math.round(edge*1000)+shift)/1000;
      const top=part('countertop','countertop',[margin,500,0],[600-margin,538,d]);
      assert.deepEqual(codes(assessRoomEnvelope(sample,model(top))),shift<0?['COUNTERTOP_WALL_CONFLICT']:[]);
    }
  });
});

test('exact micron wall contact and reserve pass while one micron of intrusion or shortage blocks',()=>{
  const m=model(part('side-left','side',[100,0,0],[116,1200,560]));
  function check(t,reserve) {
    const r=survey();
    r.toleranceMm=t/1000;
    r.scribeReserveMm=reserve/1000;
    for (const level of r.levels) level.floorYMm=-10;
    for (const s of r.sections) s.leftMm=(100000-t)/1000;
    assert.deepEqual(codes(assessRoomEnvelope(r,m)),[]);
    r.sections[1].leftMm=(100001-t)/1000;
    assert.deepEqual(codes(assessRoomEnvelope(r,m)),['ROOM_WALL']);
    const fillers=model(part('filler-left','filler',[0,100,584],[50,1200,600]),
      part('filler-right','filler',[550,100,584],[600,1200,600]));
    for (const s of r.sections) {
      s.leftMm=(t+reserve)/1000;
      s.widthMm=(600000-2*(t+reserve))/1000;
    }
    assert.deepEqual(codes(assessRoomEnvelope(r,fillers)),[]);
    r.scribeReserveMm=(reserve+1)/1000;
    assert.deepEqual(codes(assessRoomEnvelope(r,fillers)),['SCRIBE_STOCK_SHORT','SCRIBE_STOCK_SHORT']);
  }
  check(2,1991);
  property('micron scribe stock limit',50,({int})=>check(int(1,9999),int(1,25000)));
});

test('removal clearance uses the low ceiling, fixed rail, shelf footprint and stricter site cap',()=>{
  const r=survey(),m=model(part('top','top',[10,2384,0],[590,2400,350]));
  r.sections[2].yMm=2450;
  const unit=m.assemblies[0];
  Object.assign(unit,{kitchenUse:'wall',shadowGap:15,liftOffClearanceMm:20});
  const assess=site=>assessRoomEnvelope(r,m,site);
  const report=assess();
  assert.deepEqual(report.issues,[]);
  assert.deepEqual([report.floorYMm,report.ceilingYMm,report.floorDeltaMm,report.ceilingDeltaMm],[0,2420,5,30]);
  assert.deepEqual(codes(assess(2419.999)),['LIFT_OFF_CLEARANCE']);
  assert.deepEqual(codes(assess(2399.999)),['ROOM_CEILING','SHADOW_GAP','LIFT_OFF_CLEARANCE']);
  delete unit.liftOffClearanceMm;
  assert.deepEqual(codes(assess()),['MISSING_LIFT_OFF_CLEARANCE']);
  unit.liftOffClearanceMm=20;
  r.zones.push({id:'beam',kind:'rail',minMm:[200,2417,50],maxMm:[600,2460,70]});
  assert.deepEqual(assess().clearances,[{id:unit.id,limitId:'zone/beam',availableMm:16,shadowGap:15,liftOffClearanceMm:20}]);
  assert.deepEqual(codes(assess()),['LIFT_OFF_CLEARANCE']);
  r.zones[0].minMm[0]=591;
  assert.deepEqual(assess().issues,[]);
  m.assemblies.push({id:'c/d',panels:[{...part('bottom','bottom',[580,2410,0],[590,2420,350]),identity:'c/d/bottom'}]});
  r.sections[2].yMm=2420;
  assert.equal(assess().clearances[0].limitId,'c/d/bottom');
  assert.deepEqual(codes(assess()),['SHADOW_GAP','LIFT_OFF_CLEARANCE']);
  unit.panels.push(part('side-left','side',[10,0,0],[26,2384,350]));
  r.levels[0].floorYMm=-0.999;
  assert.deepEqual(codes(assess()),['ROOM_FLOOR','SHADOW_GAP','LIFT_OFF_CLEARANCE']);
  property('room removal threshold',32,({int})=>{
    const sample=survey(),gap=int(1,50000)/1000;
    sample.sections[2].yMm=2450;
    sample.levels[1].ceilingYMm=(2401000+Math.round(gap*1000))/1000;
    sample.levels[2].ceilingYMm=2455;
    const recipe=model(unit.panels[0]);
    recipe.assemblies[0].liftOffClearanceMm=gap;
    assert.equal(assessRoomEnvelope(sample,recipe).ok,true);
    sample.levels[1].ceilingYMm=(2400999+Math.round(gap*1000))/1000;
    assert.deepEqual(codes(assessRoomEnvelope(sample,recipe)),['LIFT_OFF_CLEARANCE']);
  });
});

test('plug projections expand only toward the user and zones transform once for motion',()=>{
  const r=survey(),m=model(part('back','back',[20,50,40],[580,750,46]));
  r.zones.push(socket());
  assert.deepEqual(assessRoomEnvelope(r,m).issues,[{code:'ROOM_ZONE',id:'a/b/back',zoneId:'plug'}]);
  const inputs=(face,corner=false)=>roomMotionInputs(r,600,face,corner).obstacles[0];
  assert.deepEqual(inputs('+Z'),{id:'zone/plug',minMm:[39,149,559],maxMm:[101,201,601]});
  assert.deepEqual(inputs('-Z'),{id:'zone/plug',minMm:[39,149,-1],maxMm:[101,201,41]});
  assert.deepEqual(inputs('+Z',true),inputs('-Z'));
  r.zones[0].plugProjectionMm=29;
  assert.deepEqual(assessRoomEnvelope(r,m).issues,[]);
  property('plug axis',48,({pick,int})=>{
    const axis=int(0,2),sign=pick(['+','-']),projection=int(1,80);
    const z={...socket(),plugAxis:sign+'XYZ'[axis],plugProjectionMm:projection};
    r.zones=[z];
    const {minMm,maxMm}=inputs('-Z');
    for (let i=0;i<3;i++) {
      assert.equal(minMm[i],z.minMm[i]-1-(i===axis && sign==='-'?projection:0));
      assert.equal(maxMm[i],z.maxMm[i]+1+(i===axis && sign==='+'?projection:0));
    }
  });
});

test('room constraints survive compiler overrides and tampering in an installed drawer recipe',()=>{
  const plan=golaSurvey(),r=survey();
  plan.frontFacing='+Z';
  plan.roomEnvelope=r;
  r.sections.forEach(s=>Object.assign(s,{leftMm:-1,widthMm:602}));
  r.zones.push({id:'stop',kind:'service',minMm:[50,100,550],maxMm:[80,120,560]});
  const draft=()=>compileMeasuredDraftRecipe(plan,{kinematics:{obstacles:[],ceilingYMm:2700}});
  const {recipe,verdict}=draft();
  assert.equal(verdict.status,'blocked');
  assert.equal(recipe.roomEnvelope.ok,true);
  assert.equal(recipe.kitchenMotion.ceilingYMm,2420);
  assert.ok(verdict.issues.some(i=>i.ids?.includes('zone/stop') && i.ids.includes('r/a/d-facade')));
  recipe.kitchenMotion.obstacles=[];
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/motion constraints/);
  r.zones[0].minMm=[22,100,100];
  r.zones[0].maxMm=[25,110,105];
  const blocked=draft();
  assert.ok(blocked.verdict.issues.some(i=>i.code==='ROOM_ZONE' && i.id==='r/a/d-side-left'));
  blocked.recipe.verdict.issues=blocked.verdict.issues.filter(i=>!i.check);
  assert.throws(()=>validateMeasuredDraftRecipe(blocked.recipe),/Installation verdict/);
});

test('side walls match solid obstacles for opening motion and obey the surveyed slope and height',()=>{
  const room=survey();
  for (const s of room.sections) Object.assign(s,{leftMm:-1,widthMm:602});
  function compare(side,angle) {
    const door={id:'swing',hingeSide:side,minMm:[2,50,-16],maxMm:[598,750,0],maxAngleDeg:angle};
    const fixed={id:'wall/'+side,minMm:[side==='left'?-800:600,0,-900],maxMm:[side==='left'?0:1400,2400,600]};
    const run=inputs=>analyzeOpeningKinematics({doors:[door],...inputs}).conflicts;
    const actual=run(roomMotionInputs(room,600,'+Z',false));
    assert.deepEqual(actual,run({obstacles:[fixed]}));
    assert.equal(actual.length,angle>=8?1:0);
  }
  compare('left',110);
  compare('right',6);
  property('equivalent side obstacle',24,({int,pick})=>compare(pick(['left','right']),int(1,110)));
  for (const face of ['+Z','-Z']) {
    const plan={...golaSurvey(),frontFacing:face,roomEnvelope:structuredClone(room)};
    const r=plan.roomEnvelope;
    r.leftAngleDeg=89.5;
    for (const s of r.sections) Object.assign(s,{leftMm:-10,widthMm:611});
    const run=()=>compileMeasuredDraftRecipe(plan,{kinematics:{obstacles:[]}});
    assert.equal(run().ok,true);
    r.sections.splice(1,0,{yMm:200,leftMm:-4.6,widthMm:605.6});
    const hit=run();
    assert.ok(hit.recipe.roomEnvelope.ok);
    assert.equal(hit.ok,false);
    assert.ok(hit.kinematics.conflicts.some(c=>c.obstacleId==='wall/left' && c.drawerId==='r/a/d-facade'));
    r.toleranceMm=0;
    assert.equal(run().ok,true);
    r.toleranceMm=1;
    r.sections[1].yMm=1500;
    r.sections.splice(2,1);
    assert.equal(run().ok,true);
  }
  for (const face of ['+Z','-Z']) for (const sign of [1,-1]) {
    const plus=face==='+Z',dir=sign>0?'+X':'-X';
    const z=plus?600:-16;
    const drawer={id:'return',frontFacing:dir,minMm:[270,100,z],maxMm:[330,500,z+16],travelMm:275};
    const door={id:'upper',frontFacing:face,minMm:[30,700,z],maxMm:[550,1100,z+16],
      hingeSide:'top',maxAngleDeg:90};
    const run=()=>analyzeOpeningKinematics({doors:[door],drawers:[drawer],...roomMotionInputs(room,600,face,true)});
    room.leftAngleDeg=90;
    assert.deepEqual(run().conflicts,[{kind:'drawer-vs-obstacle',drawerId:'return',
      obstacleId:sign>0?'wall/right':'wall/left',firstConflictPullMm:275}]);
    room.leftAngleDeg=88;
    assert.ok(run().conflicts.some(c=>c.doorId==='upper' && c.obstacleId==='wall/left' && c.firstConflictAngleDeg>0));
    door.maxAngleDeg=20;
    assert.ok(!run().conflicts.some(c=>c.doorId==='upper'));
  }
});

test('a flaring 91 degree wall is tightest at the rear edge',()=>{
  const r=survey();
  r.leftAngleDeg=91;
  const p=part('side-left','side',[2,100,100],[18,900,600]);
  const [hit]=assessRoomEnvelope(r,model(p)).issues;
  assert.equal(hit.code,'ROOM_WALL');
  assert.equal(hit.gapMm,100*Math.tan(Math.PI/180)-2);
  p.worldMinMm[0]=2.5;
  assert.ok(assessRoomEnvelope(r,model(p)).ok);
});

test('exact diagonal slopes reject zero or tolerance-only scribe stock on either side',()=>{
  function check(t,d) {
    const r=survey();
    r.toleranceMm=t/1000;
    r.levels.forEach(l=>l.floorYMm=-5);
    r.leftAngleDeg=r.rightAngleDeg=45;
    const m=model(part('filler-left','filler',[0,100,d-16],[d+10,700,d]),
      part('filler-right','filler',[1990-d,100,d-16],[2000,700,d]));
    for(const offset of [-1,0,1,t]) {
      const x=(10000-t+offset)/1000;
      for(const s of r.sections) Object.assign(s,{leftMm:x,widthMm:(2000000-2*Math.round(x*1000))/1000});
      const result=assessRoomEnvelope(r,m);
      assert.equal(result.leftDriftMm,-600);
      for(const cut of result.scribes) assert.equal(cut.points[0].keepMm,(t-offset)/1000);
      assert.deepEqual(codes(result),offset<0?[]:['SCRIBE_NO_WIDTH','SCRIBE_NO_WIDTH']);
    }
    r.leftAngleDeg=r.rightAngleDeg=135;
    assert.equal(assessRoomEnvelope(r,m).rightDriftMm,600);
  }
  check(1000,560); // edges 8.999, 9, 9.001 and 10
  property('exact signed scribe slopes',24,({int})=>check(int(10,3000),int(200,800)));
});

test('lift-off checks interior constrictions and survey coverage above each part',()=>{
  const r=survey(),m=model(part('top','top',[30,1984,0],[560,2000,350]),
    part('lower','shelf',[10,984,0],[590,1000,350]));
  const asm=m.assemblies[0];
  asm.liftOffClearanceMm=20;
  const read=()=>assessRoomEnvelope(r,m);
  const top=r.sections.pop();
  function station(yMm,leftMm=3) { return {yMm,leftMm,widthMm:597-leftMm}; }
  r.sections.push(station(1010,15),station(1020),station(2000),station(2010,35),station(2020));
  const hit=read();
  assert.deepEqual(codes(hit),['LIFT_OFF_CLEARANCE']);
  assert.equal(hit.clearances[0].limitId,'wall/left');
  assert.equal(hit.clearances[0].availableMm,5);
  r.sections[2]=station(1010,9);
  assert.equal(read().clearances[0].availableMm,8.125);
  r.sections[5]=station(2010,29);
  assert.ok(read().ok);
  r.sections[6]=station(2019.999);
  assert.deepEqual(codes(read()),['ROOM_SECTION_COVERAGE','LIFT_OFF_CLEARANCE']);
  r.sections[6]=top;
  assert.ok(read().ok);
  property('interior pinch above a projecting shelf',24,({int})=>{
    const height=int(1000001,1019999)/1000;
    r.sections[2]=station(height,9.001);
    assert.deepEqual(codes(read()),['LIFT_OFF_CLEARANCE']);
  });
  r.sections[2]=station(1010);
  asm.panels.push(part('filler-left','filler',[0,0,200],[40,1200,216]));
  r.sections[1]=station(1000,5);
  assert.equal(read().clearances[0].availableMm,0);
});

test('a rail touching a projecting shelf below the roof leaves zero upward travel',()=>{
  const r=survey(),m=model(part('top','top',[10,984,0],[590,1000,300]),
    part('shelf','shelf',[10,810,0],[590,826,400]));
  m.assemblies[0].liftOffClearanceMm=12;
  r.zones.push({id:'stop',kind:'rail',minMm:[100,827,350],maxMm:[300,850,370]});
  for (const gap of [0,11.999,12]) {
    r.zones[0].minMm[1]=827+gap;
    const result=assessRoomEnvelope(r,m);
    assert.equal(result.clearances[0].availableMm,gap);
    assert.equal(result.ok,gap===12);
  }
});

test('removal carries physical Gola stock and the maximum signed handle envelope',()=>{
  const r=survey(),plan=golaSurvey();
  for (const s of r.sections) Object.assign(s,{leftMm:-1,widthMm:602});
  plan.roomEnvelope=r;
  plan.transfer[0].liftOffClearanceMm=10;
  const rail={id:'stop',kind:'rail',minMm:[100,911,24],maxMm:[150,950,27]};
  r.zones=[rail];
  for (const frontFacing of ['-Z','+Z']) {
    rail.minMm=[100,911,frontFacing==='-Z'?24:373];
    rail.maxMm=[150,950,frontFacing==='-Z'?27:376];
    assert.ok(compileMeasuredDraftRecipe(plan,{frontFacing}).ok);
    rail.minMm[1]=910.999;
    const hit=compileMeasuredDraftRecipe(plan,{frontFacing}).recipe.roomEnvelope;
    assert.deepEqual(codes(hit),['LIFT_OFF_CLEARANCE']);
    assert.equal(hit.clearances[0].availableMm,9.999);
  }
  for (const facing of ['+Z','-Z','+X','-X']) for (const role of ['door','drawer-facade','dishwasher-facade']) {
    const k=facing[1]==='X'?0:2,plus=facing[0]==='+';
    const p=part('face',role,[250,100,250],[350,900,350]),m=model(p);
    m.roomMotion={handleProjectionMm:k===0?5:30};
    if (k===0) m.corner={turn:'right',A:{depthMm:600},B:{anchorId:'a/b'},handleMm:{B:30}};
    Object.assign(m.assemblies[0],{liftOffClearanceMm:10,frontFacing:facing,wing:k===0?'B':'A'});
    rail.minMm=[280,910.999,280]; rail.maxMm=[310,940,310];
    rail.minMm[k]=plus?381:200;
    rail.maxMm[k]=plus?400:219;
    const read=()=>assessRoomEnvelope(r,m);
    assert.ok(read().ok);
    (plus?rail.minMm:rail.maxMm)[k]+=plus?-0.001:0.001;
    assert.deepEqual(codes(read()),['LIFT_OFF_CLEARANCE']);
    assert.equal(read().clearances[0].limitId,'zone/stop');
    rail.minMm[1]=911;
    assert.ok(read().ok);
  }
});

test('the removable module owns its vent but foreign keepouts and service zones still stop it',()=>{
  const r=survey(),m=model(part('toe','plinth',[20,0,500],[580,60,516]));
  const asm=m.assemblies[0];
  asm.blockOriginMm=[0,0,0];
  asm.spec={widthMm:600,heightMm:820,depthMm:560,panelThicknessMm:16,plinth:{heightMm:100},
    applianceStack:{shaftDepthMm:50,inletHeightMm:40,minVentAreaMm2:20000,bays:[]}};
  asm.liftOffClearanceMm=10;
  const read=()=>assessRoomEnvelope(r,m);
  assert.ok(kitchenKeepouts(m).every(b=>b.owner===asm.id));
  assert.ok(read().ok);
  r.zones=[{id:'external',kind:'service',minMm:[60,65,490],maxMm:[120,90,510]}];
  assert.deepEqual(codes(read()),['ROOM_ZONE','LIFT_OFF_CLEARANCE']);
  assert.equal(read().clearances[0].limitId,'zone/external');
  r.zones=[];
  m.assemblies.push({id:'other/unit',panels:[],blockOriginMm:[0,0,0],spec:asm.spec});
  assert.equal(read().clearances[0].limitId,'other/unit/air-inlet');
  assert.deepEqual(codes(read()),['LIFT_OFF_CLEARANCE']);
  property('vent owner and independent clearance',12,({int})=>{
    const inlet=int(30,55);
    asm.spec.applianceStack.inletHeightMm=inlet;
    asm.panels[0].worldMaxMm[1]=100-inlet;
    const neighbour=m.assemblies.pop();
    assert.ok(read().ok);
    m.assemblies.push(neighbour);
    assert.equal(read().clearances[0].availableMm,0);
    assert.deepEqual(codes(read()),['LIFT_OFF_CLEARANCE']);
  });
});
