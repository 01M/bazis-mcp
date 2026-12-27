import test from 'node:test';
import assert from 'node:assert/strict';
import {planCabinet} from '../dist/cabinet-plan.js';
import {planMeasured} from '../scripts/measured-design.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {lighting,wardrobeExample} from '../fixtures/wardrobe.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {grooveReceipt} from '../fixtures/groove-snapshot.mjs';

const compile=(design,options)=>compileMeasuredDraftRecipe(planMeasured(design,options),options);
const body=()=>({depthMm:650,panelThicknessMm:18,shelfCount:0,...lighting()});
function project(cabinet) {
  return {source:'synthetic light',width:800,depth:650,height:2450,
    runs:[{id:'unit',width:800,levels:[{id:'body',height:2350,cabinet},{id:'gap',height:100,reserve:true}]}]};
}

test('nominal intent survives compilation and a reversed multi-cut readback with no equipment roots',()=>{
  const input={widthMm:800,heightMm:2350,...body()};
  const nominal=planCabinet(input);
  assert.equal(nominal.equipmentIntent.ledChannels.length,3);
  assert.equal(nominal.equipmentIntent.status,'requires-measured-compile');
  assert.throws(()=>planCabinet({...input,ledChannels:[{bad:0}]}),/LED/);
  assert.throws(()=>planCabinet({...input,wardrobeRails:[{bad:0}]}),/anchor/);
  const {design,options}=wardrobeExample();
  const {recipe,ok}=compile(design,options);
  assert.equal(ok,true);
  assert.equal(recipe.totals.grooves,16);
  const {inspection}=grooveReceipt(recipe);
  assert.equal(inspection.rootCount,3);
  assert.equal(verifyMeasuredDraftReadback(recipe,inspection).ok,true);
  const untyped=compile(project(body())).recipe;
  for (const p of untyped.assemblies[0].panels) delete p.role;
  assert.throws(()=>validateMeasuredDraftRecipe(untyped),/typed/);
});

test('a measured shelf keeps its LED after split, trim and collapse and rejects a stale cable',()=>{
  const c=body();
  c.shelfCount=1;
  c.clearHeights=[2082,214];
  c.ledChannels.length=1;
  const [channel]=c.ledChannels;
  channel.panelId='shelf-1';
  channel.startMm-=1.25;
  channel.endMm-=1.25;
  for (const v of channel.cable.routeMm) v[1]-=232;
  const [d]=c.ledDrivers;
  d.positionMm[1]-=232;
  d.electricalProfileRef.socketMm[1]-=232;
  const design=project(c),options={removableShelfSideGapMm:1.25},moduleId='unit/body';
  assert.throws(()=>compile(design,{}),/disconnected/);
  const result=compile(design,options);
  const split=editMeasuredProject(design,[{op:'addSection',moduleId,
    section:{id:'b',openingWidthMm:80,shelfCount:0}}],options);
  assert.equal(split.recipe.ledChannels[0].panelId,'section-main-shelf-1');
  assert.deepEqual(split.recipe.assemblies[0].panels.find(p=>p.role==='shelf').grooves[0].worldMinMm,[100,2100,523]);
  const back=editMeasuredProject(split.measured,[{op:'removeSection',moduleId,sectionId:'b'}],options);
  assert.deepEqual(back.recipe.ledChannels,result.recipe.ledChannels);
  assert.deepEqual(back.recipe.ledDrivers,result.recipe.ledDrivers);
});

test('socket contact belongs only to the exact projected plug and its service path',()=>{
  const input=project(body());
  const socket={id:'outlet',kind:'socket',minMm:[270,2120,515],maxMm:[320,2180,520],plugProjectionMm:60,plugAxis:'+Z'};
  input.roomEnvelope={commonDatum:true,toleranceMm:1,scribeReserveMm:2,leftAngleDeg:90,rightAngleDeg:90,
    sections:[0,1200,2500].map(yMm=>({leftMm:-300,widthMm:1400,yMm})),
    levels:[{xMm:0,zMm:0,floorYMm:-1,ceilingYMm:2510},{xMm:800,zMm:650,floorYMm:-7,ceilingYMm:2508}],
    zones:[socket]};
  const good=compile(input);
  assert.equal(good.ok,true);
  socket.plugProjectionMm=61;
  const blocked=compile(input);
  assert.equal(blocked.ok,false);
  assert.deepEqual(blocked.recipe.roomEnvelope.issues.filter(i=>i.code==='ROOM_ZONE').map(i=>i.id),
    ['unit/body/plug/d1','unit/body/service/plug/d1']);
  socket.plugProjectionMm=60;
  input.roomEnvelope.zones.push({kind:'pipe',id:'other',minMm:[280,2130,545],maxMm:[284,2150,548]});
  const pipe=compile(input);
  assert.equal(pipe.ok,false);
  assert.ok(pipe.recipe.roomEnvelope.issues.some(i=>i.zoneId==='other' && i.id==='unit/body/plug/d1'));
});

test('a sink under a solid roof and a dishwasher both exclude LED equipment',()=>{
  const c=body(),m=project(c);
  c.ledChannels.pop();
  c.countertop={thicknessMm:38,cutouts:[{id:'sink',xMm:430,frontMm:45,widthMm:250,depthMm:220,clearanceBelowMm:300}]};
  m.runs[0].levels[0].height+=38;
  m.height+=38;
  assert.throws(()=>compile(m),/blocked clearance/);
  const kitchen=modernKitchen(),sink=kitchen.runs[0].levels[0].cabinet;
  Object.assign(sink,lighting());
  sink.ledChannels.length=1;
  const [g]=sink.ledChannels;
  Object.assign(g,{panelId:'side-right',axis:1,startMm:280,endMm:370,centerMm:300});
  g.cable.routeMm=[[604,470,300],[700,470,300],[700,300,300],[454,300,300]];
  g.cable.entryRef={article:'PASS-16',panelId:'side-right',axis:1,centerMm:300,startMm:190,endMm:210,widthMm:16};
  const [d]=sink.ledDrivers;
  d.positionMm=[280,280,180];
  d.electricalProfileRef.socketMm=[140,280,200];
  assert.throws(()=>compile(kitchen),/equipment in appliance bay/);
});
