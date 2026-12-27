import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
import {measuredToolErrorResult} from '../scripts/measured-compact.mjs';
import {verifyGolaClearance} from '../scripts/kitchen-gola.mjs';

function survey(ceiling=1050) {
  const plan=golaSurvey();
  plan.roomEnvelope={commonDatum:true,toleranceMm:1,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,
    levels:[0,600].map(xMm=>({xMm,zMm:0,floorYMm:-1,ceilingYMm:ceiling+1})),
    sections:[0,500,1100].map(yMm=>({yMm,leftMm:-20,widthMm:640})),zones:[]};
  plan.deliveryAndErection={minCeilingMm:1200,clearanceMm:5,doors:[{widthMm:800,heightMm:2000}]};
  plan.transfer[0].liftOffClearanceMm=16;
  return plan;
}

test('one ceiling binds removal, motion, assembly and verdict across every input order',()=>{
  const check=(site,measured,options,room)=>{
    const plan=survey(room);
    plan.ceilingYMm=site;
    plan.kinematics={ceilingYMm:measured};
    const {recipe,ok}=compileMeasuredDraftRecipe(plan,{kinematics:{ceilingYMm:options}});
    const expected=Math.min(site,measured,options,room);
    assert.deepEqual(recipe.ceilingSourcesYMm,{site,measured,options,room});
    for (const value of [recipe.roomEnvelope,recipe.kitchenMotion,recipe.verdict,recipe.deliveryAndErection])
      assert.equal(value.ceilingYMm,expected);
    assert.equal(recipe.deliveryAndErection.clearHeightMm,expected);
    assert.equal(recipe.roomEnvelope.clearances[0].availableMm,Math.round((expected-900)*1000)/1000);
    assert.equal(ok,expected>=916);
    assert.equal(recipe.verdict.issues.some(i=>i.code==='LIFT_OFF_CLEARANCE'),!ok);
  };
  for(const n of [915.999,916,916.001]) for(let i=0;i<4;i++) {
    const values=[1000,1030,1040,1050];
    values[i]=n;
    check(...values);
  }
  property('independent ceiling caps',12,({int})=>check(...Array.from({length:4},()=>int(910000,930000)/1000)));
});

test('another ceiling cannot supply even a passing room, motion, route or verdict to a drawing',()=>{
  const base=survey();
  const compile=ceilingYMm=>compileMeasuredDraftRecipe(base,{kinematics:{ceilingYMm}}).recipe;
  const low=compile(920), high=compile(940);
  assert.equal(low.verdict.ok,true);
  assert.equal(high.verdict.ok,true);
  const pack=buildMeasuredDrawingPack(high);
  assert.deepEqual(verifyMeasuredDrawingPack(high,pack).issues,[]);
  function reject(change) {
    const bad=structuredClone(high);
    change(bad);
    assert.throws(()=>validateMeasuredDraftRecipe(bad),/ceiling|motion constraints/i);
    const rebuilt=buildMeasuredDrawingPack(bad);
    assert.ok(verifyMeasuredDrawingPack(bad,rebuilt).issues.some(i=>i.code==='INSTALLATION_SOURCE'));
  }
  for(const key of ['roomEnvelope','kitchenMotion','verdict','deliveryAndErection','ceilingSourcesYMm'])
    reject(r=>r[key]=low[key]);
  reject(r=>{r.roomEnvelope=low.roomEnvelope;r.verdict=low.verdict;});
  reject(r=>delete r.ceilingSourcesYMm);
  reject(r=>r.ceilingSourcesYMm.room++);
  reject(r=>r.ceilingSourcesYMm.measured='1200');
  reject(r=>r.roomMotion=low.kitchenMotion);
});

test('only diagnosed survey zones may obstruct Gola installation or grip without throwing',()=>{
  function check(frontFacing,y,depth) {
    const plan=survey();
    const z=frontFacing==='+Z'?399-depth:depth;
    plan.roomEnvelope.zones.push({kind:'service',id:'strip',minMm:[250,y,z],maxMm:[260,y+1,z+1]});
    const compile=()=>compileMeasuredDraftRecipe(plan,{frontFacing});
    const {recipe,verdict}=compile();
    const id='r/a/gola/'+(y<500?'C1':'L')+(depth<20?'/grip':'');
    assert.equal(verdict.status,'blocked');
    assert.equal(recipe.roomEnvelope.ok,false);
    assert.ok(verdict.issues.some(i=>i.code==='ROOM_ZONE' && i.id===id && i.zoneId==='strip'));
    assert.ok(validateMeasuredDraftRecipe(recipe));
    const copy=structuredClone(recipe);
    copy.kitchenMotion.obstacles[0].minMm[0]--;
    assert.throws(()=>verifyGolaClearance(copy),/obstacle .* obstructs/);
    const position=[252,y+0.5,z+0.5];
    recipe.fittings=[{id:'mount',kind:'hinge',position,bores:[]}];
    assert.throws(()=>verifyGolaClearance(recipe),/mount obstructs/);
    recipe.fittings=[{id:'bore',kind:'connector',position:[252,330,z],bores:[{at:position,axis:[1,0,0],d:4,t:6}]}];
    assert.throws(()=>verifyGolaClearance(recipe),/drilling obstructs/);
    plan.kinematics={obstacles:[{...recipe.kitchenMotion.obstacles[0],id:'zone/unknown'}]};
    assert.throws(compile,/obstacle zone\/unknown obstructs/);
  }
  for(const face of ['+Z','-Z']) for(const y of [450,880]) for(const d of [7,30,42]) check(face,y,d);
  property('Gola mounting space',8,({pick,int})=>check(pick(['+Z','-Z']),pick([450,880]),pick([int(4,16),int(22,40)])));
});

test('measured errors carry the same bounded JSON on both MCP wires',()=>{
  function check(length,compact) {
    const error={code:'INVALID_MEASURED_PROJECT',message:'Ж'.repeat(length)};
    const reply=measuredToolErrorResult(error,compact);
    assert.equal(reply.isError,true);
    const parsed=JSON.parse(reply.content[0].text);
    assert.deepEqual(reply.structuredContent,parsed);
    if (!compact) assert.deepEqual(parsed,error);
    else assert.deepEqual(parsed,{compact:true,ok:false,code:error.code,message:error.message.slice(0,512),
      truncated:length>512,engineeringApproved:false,productionApproved:false,
      manufacturingBlankSizesVerified:false,attachmentVerified:false});
  }
  for (const compact of [true,false]) for (const length of [1,512,513]) check(length,compact);
  property('error wire length',16,({int,pick})=>check(int(1,1024),pick([true,false])));
});
