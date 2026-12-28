import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {sampleOrder} from '../fixtures/order-review.mjs';
import {revisionFixture,pin} from '../fixtures/order-revision.mjs';
import {checkOrderRevision} from '../scripts/order-revision.mjs';
import {reconcileOrder} from '../scripts/order-reconcile.mjs';
import {assessRoomEnvelope,installedPanelBounds,nicheWidthDeductionMm,validateRoomEnvelope} from '../scripts/room-envelope.mjs';
import {evaluateDelivery} from '../scripts/delivery-erection.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

function survey() {
  return {measurementStage:'finished',floorDatum:'finished',source:'sample',commonDatum:true,
    openingPath:{source:'swept area',floorMaxYMm:3,rugMm:3,sagMm:1},
    toleranceMm:1,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,zones:[],
    sections:[0,800,2400].map(yMm=>({leftMm:-800,yMm,widthMm:2200})),
    levels:[0,600].map(xMm=>({xMm,zMm:0,floorYMm:0,ceilingYMm:2600}))};
}

function build(roomEnvelope,frontFacing='+Z') {
  const transfer=[makeAssemblyTransfer({id:'s',originMm:[0,14,18],doors:'overlay-double16'})];
  return compileMeasuredDraftRecipe({source:'sample',width:600,height:814,depth:378,roomEnvelope,transfer},{frontFacing});
}

test('niche deduction is a total across two explicit sides',()=>{
  const width=(leftGapMm,rightGapMm,widthDeductionMm)=>2400-nicheWidthDeductionMm({leftGapMm,rightGapMm,widthDeductionMm});
  assert.equal(width(2,2,4),2396);
  assert.equal(width(3,3,6),2394);
  assert.equal(width(4,4,8),2392);
  assert.throws(()=>width(4,4,4),/widthDeduction/);
  assert.throws(()=>width(4,undefined,4),/widthDeduction/);
  property('both niche sides',40,({int})=>{
    const a=int(0,20),b=int(1,20);
    assert.equal(width(a,b,a+b),2400-a-b);
    assert.throws(()=>width(a,b,a),/widthDeduction/);
  });
  const unit=makeAssemblyTransfer({id:'s',originMm:[2,0,0],widthMm:596});
  unit.spec.niche={widthMm:600,depthMm:360,widthDeductionMm:4,leftGapMm:2,rightGapMm:2};
  const {recipe}=compileMeasuredDraftRecipe({source:'niche',width:600,height:800,depth:360,transfer:[unit]});
  recipe.assemblies[0].spec.niche.widthDeductionMm=8;
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Niche/);
});

test('rough survey deducts the finished floor once and still requires a final survey',()=>{
  function check(rise,t) {
    const room={...survey(),measurementStage:'rough',floorDatum:'rough',floorBuildUpMm:rise,toleranceMm:t};
    const model={frontFacing:'+Z',projectBoundsMm:{depth:500},assemblies:[]};
    const result=()=>assessRoomEnvelope(room,model);
    const rough=result();
    assert.equal(rough.clearHeightMm,2600-rise-2*t);
    assert.equal(rough.floorYMm,rise+t);
    assert.deepEqual(rough.issues.map(i=>i.code),['FINISHED_SURVEY_REQUIRED']);
    room.floorDatum='finished';
    for (const l of room.levels) l.floorYMm+=rise;
    assert.throws(result,/floorBuildUpMm/);
    room.floorBuildUpMm=0;
    assert.equal(result().clearHeightMm,rough.clearHeightMm);
    assert.equal(result().ok,false);
    room.measurementStage='finished';
    assert.equal(result().ok,true);
    room.floorBuildUpMm=rise;
    assert.throws(result,/floorBuildUpMm/);
    room.floorDatum='rough';
    assert.throws(result,/floorBuildUpMm/);
  }
  check(20,0);
  property('projected floor and stated datum',36,({int})=>check(int(1,60),int(0,5)));
  const rough={...survey(),measurementStage:'rough',floorDatum:'rough'};
  assert.throws(()=>validateRoomEnvelope(rough),/floorBuildUpMm/);
  for (const field of ['measurementStage','source','floorDatum']) {
    const room=survey();
    delete room[field];
    assert.throws(()=>validateRoomEnvelope(room),/source/);
  }
});

test('opening path includes the highest floor, rug, sag and tolerance down to one micron',()=>{
  const room=survey();
  for (const facing of ['+Z','-Z']) {
    const {recipe,ok}=build(room,facing);
    assert.equal(ok,true);
    assert.deepEqual(recipe.roomEnvelope.openingClearances.map(p=>p.availableMm),[8,8]);
    recipe.roomEnvelope.openingClearances[0].availableMm=9;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/report differs/);
    const low=survey();
    low.openingPath.floorMaxYMm=3.001;
    const blocked=build(low,facing);
    assert.equal(blocked.ok,false);
    assert.equal(blocked.verdict.issues.filter(i=>i.code==='OPENING_FLOOR_CLEARANCE'&&i.availableMm===7.999).length,2);
    low.openingPath.floorMaxYMm=0;
    low.levels[1].floorYMm=3.001;
    assert.equal(build(low,facing).ok,false);
    delete low.openingPath;
    assert.ok(build(low,facing).verdict.issues.some(i=>i.code==='OPENING_PATH_UNVERIFIED'));
  }
  property('rug and sag consume the full sweep allowance',32,({int,pick})=>{
    const r=survey(),a=r.openingPath,delta=pick([-1,0,1]);
    a.rugMm=int(0,3);
    a.sagMm=int(0,2);
    a.floorMaxYMm=(7000+delta)/1000-a.rugMm-a.sagMm;
    a.floorMaxYMm=Math.round(a.floorMaxYMm*1000)/1000;
    assert.equal(build(r,pick(['+Z','-Z'])).ok,delta<=0);
  });
  for (const field of ['source','floorMaxYMm','rugMm','sagMm']) {
    const r=survey();
    delete r.openingPath[field];
    assert.throws(()=>build(r),/openingPath/);
  }
});

test('room and transport use the signed installed door plane',()=>{
  function check(facing,modelGapMm,workingGapMm) {
    const k=facing[1]==='X'?0:2,positive=facing[0]==='+';
    const point=(w,y,d)=>k===2?[w,y,d]:[d,y,w];
    const p={identity:'s/door',role:'door',hingeSide:'left',sectionId:'bay',
      worldMinMm:point(2,16,positive?300+modelGapMm:3-modelGapMm),
      worldMaxMm:point(598,798,positive?316+modelGapMm:19-modelGapMm)};
    const doors={mode:'overlay-single-left',workingGapMm,modelGapMm};
    const asm={id:'s',frontFacing:facing,quarterTurn:k===0?1:0,spec:{widthMm:600,heightMm:800,depthMm:300,
      sections:[{id:'bay',doors}]},panels:[p,{identity:'s/side',role:'side',
        worldMinMm:point(0,12,positive?0:19),worldMaxMm:point(16,812,positive?300:319)}]};
    const recipe={frontFacing:'-Z',projectBoundsMm:{depth:319},assemblies:[asm]};
    const room=survey();
    room.toleranceMm=0;
    const saved=structuredClone(p);
    const d=installedPanelBounds(asm,p,recipe.frontFacing);
    assert.equal(d.minMm[k],positive?300+workingGapMm:3-workingGapMm);
    assert.equal(d.maxMm[k],positive?316+workingGapMm:19-workingGapMm);
    const zone={id:'lip',kind:'service',minMm:point(30,40,d.maxMm[k]),maxMm:point(50,60,d.maxMm[k]+1)};
    room.zones=[zone];
    assert.equal(assessRoomEnvelope(room,recipe).ok,true);
    zone.minMm[k]-=0.001;
    assert.ok(assessRoomEnvelope(room,recipe).issues.some(i=>i.code==='ROOM_ZONE'&&i.id===p.identity));
    const route={minCeilingMm:2600,clearanceMm:0,doors:[{widthMm:900,heightMm:2000}]};
    assert.equal(evaluateDelivery(route,recipe).modules[0].sizeMm[2],316+workingGapMm);
    assert.deepEqual(p,saved);
  }
  for (const f of ['+Z','-Z','+X','-X']) check(f,0,3);
  property('signed installation across both wings',36,({pick})=>check(pick(['+X','-X','+Z','-Z']),pick([0,2,3]),pick([2,3])));
});

test('installation sheets verify projected floor levels and actual leaf clearance',()=>{
  for (const stage of ['rough','finished']) {
    const room={...survey(),measurementStage:stage,floorDatum:stage,floorBuildUpMm:stage==='rough'?2:0};
    const {recipe}=build(room);
    const pack=buildMeasuredDrawingPack(recipe);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    const tables=pack.sheets.flatMap(s=>s.tables);
    assert.equal(tables.find(t=>t.id==='site-datum-1').rows[0][3],stage==='rough'?'2596':'2598');
    const row=tables.find(t=>t.id==='site-swing-1').rows[0];
    assert.equal(row[4],stage==='rough'?'6':'8');
    row[4]='9';
    assert.ok(verifyMeasuredDrawingPack(recipe,pack).issues.some(i=>i.code==='INSTALLATION_ROWS'&&i.key==='swing'));
  }
});

function unsigned(result) {
  assert.equal(result.signatureStatus,'unsigned');
  for (const key of ['engineeringApproved','productionApproved','attachmentVerified','manufacturingBlankSizesVerified'])
    assert.equal(result[key],false);
}

test('fresh bytes leave open decisions and signatures unresolved',()=>{
  property('independent question and byte drift',30,({pick,int})=>{
    const o=revisionFixture({openQuestions:['x'.repeat(int(2,30))]}),compact=pick([true,false]);
    const read=()=>checkOrderRevision({...o,compact});
    const report=read();
    assert.equal(report.ok,true);
    assert.equal(report.freshness,'current');
    assert.equal(report.technicalCompleteness.status,'incomplete');
    assert.deepEqual(report.technicalCompleteness.reasons,['openQuestions']);
    unsigned(report);
    o.current.openQuestions=[];
    o.current.xml=pin('9');
    const drift=read();
    assert.equal(drift.freshness,'stale');
    assert.equal(drift.technicalCompleteness.status,'unverified');
    unsigned(drift);
    o.current.xml=null;
    assert.deepEqual(read().technicalCompleteness.reasons,['xml.missing']);
  });
  const o=revisionFixture({intent:{measured:{roomEnvelope:{measurementStage:'rough'}}}});
  const result=checkOrderRevision(o);
  assert.equal(result.ok,true);
  assert.equal(result.reviewRequired,true);
  assert.deepEqual(result.technicalCompleteness.reasons,['finishedSurvey']);
});

test('reconciliation names dependent outputs without certifying file freshness',()=>{
  property('material conflicts and ambiguous references',12,({pick})=>{
    const o=sampleOrder(),compact=pick([true,false]);
    const read=()=>reconcileOrder({...o,compact});
    const clean=read();
    assert.equal(clean.freshness,'not-assessed');
    assert.equal(clean.technicalCompleteness.status,'unverified');
    unsigned(clean);
    o.nextRecipe=sampleOrder({material:'new'}).recipe;
    const part=o.snapshot.rows.find(p=>p.semanticId==='a/top');
    part.material='manual';
    const report=read();
    assert.equal(report.technicalCompleteness.status,'incomplete');
    assert.deepEqual(report.technicalCompleteness.reasons,['conflict']);
    assert.deepEqual(report.rows.find(r=>r.semanticId===part.semanticId).affectedOutputs,
      ['album','cutting','machining','specification']);
    unsigned(report);
    part.semanticId=null;
    assert.ok(read().technicalCompleteness.reasons.includes('ambiguous'));
  });
});
