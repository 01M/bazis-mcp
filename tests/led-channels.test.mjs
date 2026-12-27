import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {ledStock} from '../fixtures/led-stock.mjs';
import {lightingSurvey} from '../fixtures/groove-snapshot.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {property} from '../fixtures/property.mjs';
import {validateLedIntent,compileLedChannels,verifyLedChannels,verifyLedClearance} from '../scripts/led-channels.mjs';
import {rotateAssembly} from '../scripts/measured-corner.mjs';

function build(edit=()=>{},web=4) {
  const assemblies=ledStock(),a=assemblies[0],p=a.panels[0];
  const {ledChannels:c,ledDrivers:[d]}=a.spec;
  edit(c,d,p,a);
  const {schedule}=compileLedChannels(assemblies,'+Z',web);
  const recipe={assemblies,frontFacing:'+Z',projectBoundsMm:{depth:650},kitchenMotion:{handleProjectionMm:0},...schedule};
  verifyLedChannels(recipe,isDeepStrictEqual);
  verifyLedClearance(recipe);
  return recipe;
}
const obstacle=(a,min,max)=>a.panels.push({identity:'wall',role:'side',worldMinMm:min,worldMaxMm:max});
const single=c=>c.splice(1);

test('L1 LED identity, local cutter limits and clipped stock bind the actual face',()=>{
  const recipe=build();
  const p=recipe.assemblies[0].panels[0];
  assert.deepEqual(p.grooves[0].worldMinMm,[100,2332,523]);
  assert.deepEqual(p.grooves[2].worldMaxMm,[300,2350,537]);
  assert.equal(p.grooves[3].through,true);
  const input=ledStock()[0].spec;
  input.ledChannels[1].opId=input.ledChannels[0].opId;
  assert.throws(()=>validateLedIntent(input),/identity/);
  assert.throws(()=>build(c=>c[0].face='front'),/dimensions/);
  assert.throws(()=>build(c=>c[0].endMode='open-start'),/end mode/);
  for (const bad of [{curve:{}},{role:'back'},{mitreCuts:[{}]},{plastics:[{}]}])
    assert.throws(()=>build((c,d,p)=>Object.assign(p,bad)),/unsupported/);
  assert.throws(()=>build((c,d,p)=>p.bands[0].thicknessMm=110),/clipped/);
  assert.doesNotThrow(()=>build((c,d,p)=>p.bands[0].thicknessMm=109));
  assert.doesNotThrow(()=>build(c=>{c[0].startMm=0;c[0].endMode='open-start'}));
  assert.throws(()=>build(c=>c[0].startMm=1),/clipped/);
  p.grooves.reverse();
  verifyLedChannels(recipe,isDeepStrictEqual);
  p.grooves[0].centerMm++;
  assert.throws(()=>verifyLedChannels(recipe,isDeepStrictEqual),/machining/);
});

test('L2 LED bridges to cuts, opposing pockets and blind bores retain the local minimum',()=>{
  assert.throws(()=>build(c=>c[2].depthMm=7.001),/opposing/);
  assert.throws(()=>build(undefined,4.001),/opposing/);
  assert.throws(()=>build(c=>c[2].face='low'),/exit/);
  for (const role of ['gola','countertop','rear']) {
    const add=(c,d,p)=>{p.grooves=[{opId:role,role,axis:0,startMm:82,endMm:282,
      centerMm:132,widthMm:4,depthMm:role==='rear'?5:18,highFace:false,...(role==='rear'?{}:{through:true})}]};
    assert.throws(()=>build(add),/ligament/);
  }
  const recipe=build(single);
  const bore={panelId:'case/top',axis:[0,-1,0],at:[150,2350,530],d:35,t:7};
  recipe.fittings=[{id:'cup',position:[150,2350,530],panelIds:['case/top'],bores:[bore]}];
  verifyLedClearance(recipe);
  bore.t=7.001;
  assert.throws(()=>verifyLedClearance(recipe),/wall to bore/);
  bore.at[0]=330;
  verifyLedClearance(recipe);
  const actual=[{id:'mount',vertices:[[145,2335,528],[150,2335,530],[152,2335,535]]}];
  assert.throws(()=>verifyLedClearance(recipe,actual),/mesh obstructs/);
  actual[0].vertices=[[145,2335,522.99],[150,2335,522.99],[152,2335,522.97]];
  assert.throws(()=>verifyLedClearance(recipe,actual),/mesh obstructs/);
});

test('L3 cable entry passes the whole plug along every leg and through the turn',()=>{
  const {ledChannels:c}=build();
  assert.deepEqual(c.map(x=>x.cable.lengthMm),[335.416,335.416,510.54]);
  assert.throws(()=>build(c=>c[2].cable.entryRef.widthMm=7.998),/connector/);
  assert.throws(()=>build(c=>c[2].cable.entryRef.centerMm=184.001),/connector/);
  assert.throws(()=>build(c=>c[2].cable.entryRef='none'),/connector/);
  assert.throws(()=>build(c=>c[0].cable.exit='start'),/exit/);
  assert.throws(()=>build(c=>c[0].cable.routeMm.at(-1)[1]++),/driver/);
  assert.throws(()=>build(c=>c[0].cable.routeMm.at(-1)[1]--),/disconnected/);
  assert.throws(()=>build(c=>{for (const pt of c[0].cable.routeMm.slice(-2)) pt[0]=446}),/disconnected/);
  assert.throws(()=>build(c=>c[0].cable.routeMm[1][0]++),/orthogonal/);
  assert.throws(()=>build(c=>{
    single(c);
    c[0].cable.routeMm=[[300,2328,530],[300,2290,530],[500,2290,530],[500,2260,530],
      [400,2260,530],[400,2310,530],[550,2310,530],[550,2184,530]];
  }),/self-crossing/);
  assert.throws(()=>build(c=>c[0].cable.minBendRadiusMm=39),/bend/);
  assert.throws(()=>build((c,d,p,a)=>obstacle(a,[302,2291,535],[303,2292,536])),/connector/);
  assert.throws(()=>build((c,d,p,a)=>obstacle(a,[380,2293,532],[381,2294,533])),/connector/);
  property('led-route',32,r=>{
    const x=r.int(320,475),y=r.int(0,3),z=r.int(0,3);
    assert.throws(()=>build((c,d,p,a)=>obstacle(a,[x,2290+y,530+z],[x+1,2291+y,531+z])),/connector/);
    assert.doesNotThrow(()=>build((c,d,p,a)=>obstacle(a,[x,2290,534],[x+1,2291,535])));
  });
});

test('L4 supply, ventilation and service volumes include plug access and removal',()=>{
  assert.throws(()=>build((c,d,p,a)=>obstacle(a,[450,2120,640],[455,2130,641])),/service/);
  assert.throws(()=>build((c,d,p,a)=>obstacle(a,[280,2120,640],[285,2130,641])),/service/);
  assert.throws(()=>build((c,d,p,a)=>obstacle(a,[443,2120,365],[445,2130,368])),/vent/);
  assert.throws(()=>build((c,d,p,a)=>obstacle(a,[500,2120,365],[505,2130,368])),/driver/);
  const input=ledStock()[0].spec;
  delete input.ledDrivers[0].ventilationRef.clearanceMm;
  assert.throws(()=>validateLedIntent(input),/ventilation/);
  assert.throws(()=>build((c,d)=>delete d.electricalProfileRef.socketMm),/plug/);
  assert.throws(()=>build((c,d)=>d.electricalProfileRef.socketMm[1]=-100),/clearance/);
  function service(angle) {
    return build((c,d,p,a)=>{
      a.panels.push({role:'door',identity:'case/lift',worldMinMm:[2,2,652],worldMaxMm:[798,2348,668],
        hingeSide:'top',openingAngleDeg:angle});
    });
  }
  assert.doesNotThrow(()=>service(90));
  assert.throws(()=>service(20),/service path/);
  const recipe=build();
  recipe.kitchenMotion.ceilingYMm=2383;
  assert.throws(()=>verifyLedClearance(recipe),/clearance/);
  const sink=build(single);
  const [a]=sink.assemblies;
  a.spec.countertop={cutouts:[{id:'sink',clearanceBelowMm:200}]};
  a.panels[0].grooves.push({role:'countertop',opId:'countertop-sink',
    worldMinMm:[430,2332,320],worldMaxMm:[710,2350,620]});
  assert.throws(()=>verifyLedClearance(sink),/blocked clearance/);
});

test('L4 measured socket contact is restricted to the actual plug projection',()=>{
  const survey=lightingSurvey();
  const zone={id:'power',kind:'socket',minMm:[270,2120,515],maxMm:[320,2180,520],
    plugProjectionMm:60,plugAxis:'+Z'};
  survey.roomEnvelope={commonDatum:true,toleranceMm:1,scribeReserveMm:2,leftAngleDeg:90,rightAngleDeg:90,
    sections:[0,1200,2500].map(yMm=>({leftMm:-300,widthMm:1400,yMm})),
    levels:[{xMm:0,zMm:0,floorYMm:-1,ceilingYMm:2510},{xMm:800,zMm:650,floorYMm:-7,ceilingYMm:2508}],
    zones:[zone]};
  const run=()=>compileMeasuredDraftRecipe(survey);
  assert.equal(run().ok,true);
  property('led-socket',8,r=>{
    zone.plugProjectionMm=r.int(1,59);
    assert.equal(run().ok,false);
  });
  zone.plugProjectionMm=60;
  zone.minMm[0]++;
  assert.equal(run().ok,false);
});

test('L5 passport power, supply derating and voltage use every strip on a driver',()=>{
  const rated=n=>build((c,d)=>d.electricalProfileRef.ratedW=n);
  assert.equal(rated(9).ledDrivers[0].loadW,7.2);
  assert.throws(()=>rated(8.999),/overloaded/);
  assert.throws(()=>build(c=>c[2].stripRef.voltageV=12),/incompatible/);
  assert.throws(()=>build(c=>c[1].stripRef.wattsPerM=NaN),/incompatible/);
  assert.throws(()=>build(c=>c[0].driverId='d2'),/incompatible/);
  assert.throws(()=>build((c,d)=>delete d.electricalProfileRef.maxUtilization),/electrical/);
  const recipe=build();
  recipe.ledDrivers[0].loadW=0;
  assert.throws(()=>verifyLedChannels(recipe,isDeepStrictEqual),/ledDrivers/);
  const copy=build();
  copy.ledChannels[0].stripRef.article='different';
  assert.throws(()=>verifyLedChannels(copy,isDeepStrictEqual),/ledChannels/);
  const entry=build();
  entry.ledChannels[2].cable.entryRef.article='different';
  assert.throws(()=>verifyLedChannels(entry,isDeepStrictEqual),/ledChannels/);
});

test('L6 signed returns rotate cable paths, extractor sweep and connector entry together',()=>{
  for (const turn of [-1,1]) {
    const a=rotateAssembly(ledStock()[0],turn,[1000,0,1000]);
    const {schedule}=compileLedChannels([a],'+Z');
    const recipe={assemblies:[a],corner:{},frontFacing:'+Z',kitchenMotion:{},...schedule};
    verifyLedClearance(recipe);
    const {ledObstacles:boxes,ledDrivers:[d],ledChannels:[c]}=recipe;
    assert.deepEqual(c.cable.routeMm[0],[1000+turn*530,2328,1000-turn*300]);
    assert.deepEqual(d.sizeMm,[240,60,170]);
    assert.deepEqual(d.electricalProfileRef.plugSizeMm,[60,60,50]);
    const path=boxes.find(b=>b.id==='case/service/d1');
    assert.equal(turn===1?path.maxMm[0]:path.minMm[0],1000+turn*902);
    boxes.pop();
    assert.throws(()=>verifyLedChannels(recipe,isDeepStrictEqual),/ledObstacles/);
  }
});
