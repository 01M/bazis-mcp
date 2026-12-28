import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

function room(width) {
  return {commonDatum:true,toleranceMm:1,scribeReserveMm:2,leftAngleDeg:90,rightAngleDeg:90,zones:[],
    sections:[0,1200,2450].map(yMm=>({yMm,leftMm:-1,widthMm:width+2})),
    levels:[{xMm:0,zMm:0,floorYMm:-1,ceilingYMm:2470},{xMm:width,zMm:0,floorYMm:-7,ceilingYMm:2421}]};
}
const compile=(m,frontFacing)=>compileMeasuredDraftRecipe(planMeasured(m,{frontFacing}));
const issue=(r,code)=>r.verdict.issues.some(i=>i.code===code);

test('workshop niche totals survive profile expansion and measured compilation',()=>{
  const m={preset:'workshop-v1',source:'sample',width:600,height:800,depth:360,
    runs:[{id:'one',width:600,levels:[{id:'tall',height:800,cabinet:{panelThicknessMm:16,
      shelfCount:0,depthMm:360,niche:{widthMm:600,depthMm:360}}}]}]};
  const original=structuredClone(m);
  const plan=reveals=>planMeasured(m,{shopProfile:{reveals}});
  for (const [reveals,total] of [[{nicheWidthDeductionMm:4},4],[{nicheGapMm:3},6],[{nicheGapMm:4},8]]) {
    const p=plan(reveals);
    const {spec}=compileMeasuredDraftRecipe(p).recipe.assemblies[0];
    assert.equal(spec.widthMm,600-total);
    assert.deepEqual(spec.niche,{widthMm:600,depthMm:360,widthDeductionMm:total,leftGapMm:total/2,rightGapMm:total/2});
    assert.equal(p.constraints.find(c=>c.id.endsWith('/niche')).widthDeductionMm,total);
  }
  assert.deepEqual(m,original);
  assert.throws(()=>plan({nicheWidthDeductionMm:4,nicheGapMm:4}),/niche width/i);
  delete m.preset;
  const n=m.runs[0].levels[0].cabinet.niche;
  Object.assign(n,{leftGapMm:4,rightGapMm:4,widthDeductionMm:4});
  assert.throws(()=>planMeasured(m),/widthDeductionMm/);
});

test('wall survey is bound to installed doors and backs in both depth frames',()=>{
  for (const facing of ['+Z','-Z']) {
    const cabinet={panelThicknessMm:16,depthMm:340,shelfCount:1,kitchenUse:'wall',
      back:'overlay6',doors:'overlay-double16',shadowGap:12,liftOffClearanceMm:20};
    const m={source:'synthetic upper row',width:600,height:2400,depth:364,
      runs:[{id:'a',width:600,levels:[{id:'space',height:1600,reserve:true},{id:'top',height:800,cabinet}]}]};
    assert.throws(()=>planMeasured(m),/require roomEnvelope/);
    m.roomEnvelope=room(m.width);
    const zones=m.roomEnvelope.zones;
    const result=()=>compile(m,facing);
    const tight=result();
    assert.deepEqual(tight.kinematics.conflicts.map(c=>[c.doorId,c.obstacleId]),
      [['a/top/door-left','wall/left'],['a/top/door-right','wall/right']]);
    assert.equal(tight.verdict.status,'blocked');
    for (const s of m.roomEnvelope.sections) { s.leftMm-=130; s.widthMm+=260; }
    assert.equal(result().ok,true);
    delete cabinet.liftOffClearanceMm;
    delete cabinet.shadowGap;
    assert.ok(issue(result(),'MISSING_LIFT_OFF_CLEARANCE'));
    cabinet.liftOffClearanceMm=20.001;
    assert.ok(issue(result(),'LIFT_OFF_CLEARANCE'));
    cabinet.liftOffClearanceMm=20;
    const plus=facing==='+Z';
    zones.push({kind:'socket',id:'plug',minMm:[80,1830,plus?-30:384],maxMm:[120,1880,plus?-20:394],
      plugAxis:facing,plugProjectionMm:19});
    assert.equal(result().ok,true);
    zones[0].plugProjectionMm=19.001;
    const closed=result();
    assert.ok(closed.verdict.zones.find(z=>z.id==='a/top').issues.some(i=>i.code==='ROOM_ZONE' && i.id==='a/top/back'));
    zones[0]={kind:'service',id:'valve',minMm:[110,1800,plus?490:-176],maxMm:[160,1900,plus?540:-126]};
    const swing=result();
    assert.equal(swing.recipe.roomEnvelope.ok,true);
    assert.equal(swing.verdict.status,'blocked');
    assert.ok(swing.kinematics.conflicts.some(c=>c.doorId==='a/top/door-left' && c.obstacleId==='zone/valve'));
    m.kinematics={enforce:true};
    assert.throws(result,/Opening kinematics conflict/);
  }
});

test('edits re-evaluate scribe stock without mutating the survey or passing narrow fillers',()=>{
  const m={source:'synthetic niche',width:680,height:2000,depth:560,roomEnvelope:room(680),
    runs:[{id:'a',width:680,levels:[{id:'tall',height:2000,cabinet:{
      panelThicknessMm:16,depthMm:560,shelfCount:3,fillers:[{side:'left',widthMm:50}]}}]}]};
  m.roomEnvelope.leftAngleDeg=88.5;
  m.roomEnvelope.sections.forEach((s,i)=>{s.leftMm=[3,7,5][i];s.widthMm=681-s.leftMm;});
  const original=structuredClone(m);
  const {recipe,ok}=compile(m);
  assert.equal(ok,true);
  const filler=recipe.roomEnvelope.scribes[0];
  assert.deepEqual(filler.points.map(p=>p.yMm),[0,1200,2000]);
  assert.equal(filler.points[1].keepMm,43-560*Math.tan(Math.PI/120));
  const change=widthMm=>editMeasuredProject(m,[{op:'setFillers',moduleId:'a/tall',fillers:[{side:'left',widthMm}]}]);
  const revised=change(40);
  assert.equal(revised.recipe.roomEnvelope.scribes[0].points[1].keepMm,33-560*Math.tan(Math.PI/120));
  const blocked=change(20);
  assert.ok(issue(blocked,'SCRIBE_NO_WIDTH'));
  assert.ok(issue(blocked,'ROOM_WALL'));
  assert.deepEqual(m,original);
  filler.points[1].rearKeepMm+=0.001;
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/roomEnvelope/);
});

test('return walls use full world depth for both hands and identify an angled worktop joint',()=>{
  for (const turn of ['left','right']) for (const facing of ['+Z','-Z']) {
    const m=cornerProject(turn);
    m.kinematics={doorMaxAngleDeg:30};
    m.roomEnvelope=room(m.width);
    for (const row of [m,m.corner]) row.runs[0].levels[0].cabinet.countertop={thicknessMm:38,frontMm:18};
    const left=turn==='left',plus=facing==='+Z',opposite=left?'right':'left';
    assert.deepEqual(compile(m,facing).kinematics.conflicts,[{kind:'door-vs-obstacle',
      doorId:'a/base/door-'+opposite,obstacleId:'wall/'+opposite,firstConflictAngleDeg:8,maxSafeDoorLimiterDeg:7}]);
    for (const s of m.roomEnvelope.sections) { if (!left) s.leftMm-=10; s.widthMm+=10; }
    assert.equal(compile(m,facing).ok,true);
    m.roomEnvelope.zones.push({id:'heat',kind:'radiator',minMm:[left?620:590,200,plus?1020:100],
      maxMm:[left?630:600,400,plus?1120:200]});
    const blocked=compile(m,facing);
    assert.equal(blocked.verdict.status,'blocked');
    assert.deepEqual(blocked.kinematics.conflicts,[{kind:'door-vs-obstacle',doorId:'b/base/door-'+turn,
      obstacleId:'zone/heat',firstConflictAngleDeg:12,maxSafeDoorLimiterDeg:11}]);
    m.roomEnvelope.zones=[];
    m.roomEnvelope[turn+'AngleDeg']=88.5;
    const result=compile(m,facing);
    assert.ok(issue(result,'CORNER_ANGLE'));
    const hit=result.recipe.roomEnvelope.issues.find(i=>i.code==='COUNTERTOP_WALL_CONFLICT' && i.id==='b/base/countertop');
    assert.equal(hit.side,turn);
    assert.equal(hit.gapMm,-1220*Math.tan(Math.PI/120));
    m.roomEnvelope[turn+'AngleDeg']=91.5;
    const open=compile(m,facing);
    assert.ok(issue(open,'CORNER_ANGLE'));
    assert.equal(issue(open,'COUNTERTOP_WALL_CONFLICT'),false);
  }
});
