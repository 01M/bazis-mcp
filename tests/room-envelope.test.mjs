import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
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
