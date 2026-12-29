import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {craftProfile} from '../scripts/craft-defaults.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {shelfDeflection,assessShelves} from '../scripts/shelf-deflection.mjs';
import {compactMeasuredResult} from '../scripts/measured-compact.mjs';

const sample={depthMm:350,coreThicknessMm:16,spanMm:800,loadKgM2:40,material:'particleboard',modulusMPa:2000};
const beam=o=>shelfDeflection({...sample,...o});
const close=(a,b)=>assert.ok(Math.abs(a/b-1)<1e-10,a+' != '+b);

test('beam loads use core depth and thickness and separate the two service limits',()=>{
  assert.equal(beam({spanMm:750}).status,'ok');
  const warning=beam({});
  assert.equal(warning.status,'warning');
  assert.equal(warning.basis,'shop-profile');
  assert.equal(warning.unverified,false);
  close(warning.lineLoadNmm,0.1372931);
  close(warning.inertiaMm4,350*4096/12);
  close(warning.deflectionMm,3.064578125);
  const critical=warning.criticalSpanMm;
  assert.equal(beam({spanMm:critical+.0001}).status,'block');
  assert.equal(beam({spanMm:critical-.0001}).status,'warning');
  const clamped=beam({support:'fixed'});
  assert.equal(clamped.status,'ok');
  assert.equal(clamped.unverified,true);
  close(clamped.simplySupportedMm,warning.deflectionMm);
  close(clamped.criticalSpanMm,critical*Math.cbrt(5));
  property('beam-units-and-scaling',120,r=>{
    const L=r.int(400,1350),t=r.pick([16,18,19,22]),b=r.int(200,720);
    const loadKgM2=r.int(10,95),modulusMPa=r.int(1600,3300);
    const args={spanMm:L,depthMm:b,coreThicknessMm:t,loadKgM2,modulusMPa};
    // Independent SI strip of unit width, E in Pa and pressure in N/m².
    const metres=5/32*(loadKgM2*9.80665)*(L/1000)**4/(modulusMPa*1e6*(t/1000)**3);
    for (const support of ['simple','fixed']) {
      const deflection=metres*(support==='simple'?1000:200);
      const row=beam({...args,support});
      close(row.deflectionMm,deflection);
      close(row.deflectionMm,beam({...args,support,depthMm:b*2}).deflectionMm);
      assert.equal(row.status,deflection*250>L?'block':deflection*300>L?'warning':'ok');
      assert.equal(row.criticalSpanMm<L,row.status==='block');
    }
  });
});

test('reference moduli never certify an unspecified board or a missing load',()=>{
  for (const [material,t,E] of [['particleboard',13,null],['particleboard',16,1600],
    ['particleboard',20,1600],['particleboard',22,1500],['particleboard',26,null],
    ['mdf',12,null],['mdf',19,2200],['mdf',22,2100],['mdf',31,null]]) {
    const row=beam({material,coreThicknessMm:t,modulusMPa:undefined});
    assert.equal(row.modulusMPa,E);
    assert.equal(row.unverified,true);
    if (E===null) assert.equal(row.status,'unverified');
    else assert.match(row.basis,/EN 310/);
  }
  for (const arg of [{material:undefined},{loadKgM2:undefined}]) {
    assert.equal(beam(arg).deflectionMm,null);
    assert.equal(beam(arg).status,'unverified');
  }
  for (const bad of [null,{loadKgM2:0},{loadKgM2:NaN},{modulusMPa:{mdf:Infinity}},
    {modulusMPa:{}},{modulusMPa:{wood:1000}},{fixedShelfIds:['x','x']},{load:15}])
    assert.throws(()=>craftProfile({shelfPolicy:{beam:bad}}),/policy/);
  for (const bad of [{coreThicknessMm:0},{spanMm:Infinity},{depthMm:-1},{support:'other'},{modulusMPa:null}])
    assert.throws(()=>beam(bad),/inputs/);
});

function draft(loadKgM2,fixedShelfIds) {
  const id='bay/u';
  const profile=craftProfile({preset:'standard-rf',stockPolicy:{bodyMaterial:'particleboard'},
    shelfPolicy:{sideGapMm:1,beam:{loadKgM2,modulusMPa:{particleboard:2000},
      ...(fixedShelfIds?{fixedShelfIds}:{})}}});
  const entry=makeAssemblyTransfer({id,widthMm:834,clearHeights:[240,240,256]});
  return compileMeasuredDraftRecipe({source:'synthetic',width:834,height:800,depth:360,transfer:[entry],
    craft:{profile,policies:{[id]:{body:'ldsp',door:'ldsp'}}},appliedDefaults:[]});
}

test('compiled spans preserve restraint per shelf and carry the block into compact and replay',()=>{
  const fixed='bay/u/shelf-1',other='bay/u/shelf-2';
  const warning=draft(40,[fixed]);
  assert.equal(warning.ok,true);
  const report=warning.compliance.craftEngineering;
  assert.deepEqual(report.shelves.map(s=>[s.support,s.spanMm,s.status]),
    [['fixed',802,'ok'],['simple',800,'warning']]);
  assert.ok(report.warnings.some(i=>i.id===other && i.code==='SHELF_DEFLECTION_WARNING'));
  assert.ok(report.unverified.some(i=>i.id===fixed && i.code==='SHELF_RESTRAINT_UNVERIFIED'));
  assert.throws(()=>draft(40,['wrong']),/identity/);
  // The independent contact inventory also rejects a missing shelf. Exercise
  // the beam policy directly so that it cannot mask a lost beam check.
  assert.throws(()=>assessShelves(warning.recipe,{shelfBeam:{fixedShelfIds:[fixed,'wrong']}},
    {issues:[],warnings:[],unverified:[]}),/Unknown fixed shelf identity/);
  const blocked=draft(55,[fixed]);
  assert.equal(blocked.ok,false);
  const [issue]=blocked.verdict.issues;
  assert.equal(issue.code,'SHELF_DEFLECTION_BLOCK');
  assert.equal(issue.id,other);
  assert.ok(issue.criticalSpanMm<800);
  const compact=compactMeasuredResult(blocked);
  assert.equal(compact.discrepancies[0].criticalSpanMm,issue.criticalSpanMm);
  assert.throws(()=>validateMeasuredDraftRecipe(blocked.recipe,{native:true}),/Blocked/);
  blocked.recipe.verdict.issues.length=0;
  assert.throws(()=>validateMeasuredDraftRecipe(blocked.recipe),/Craft conflict/);
  property('installed-beam',24,r=>{
    const load=r.int(12,75),fixedId=r.pick([fixed,other]);
    const c=draft(load,[fixedId]);
    const status=beam({loadKgM2:load}).status;
    assert.equal(c.ok,status!=='block');
    assert.equal(c.compliance.craftEngineering.shelves.find(s=>s.id!==fixedId).status,status);
    assert.ok(validateMeasuredDraftRecipe(JSON.parse(JSON.stringify(c.recipe))));
  });
});

test('a rotated board frame cannot exchange support span and shelf depth',()=>{
  const run=(width,depth)=>{
    const entry=makeAssemblyTransfer({id:'m',widthMm:width,depthMm:depth,clearHeights:[400,352]});
    const shelf=entry.layout.placements.find(p=>p.panelId==='shelf-1');
    Object.assign(shelf,{faceSizeMm:[depth,width-32,16],localX:[0,0,-1],localY:[-1,0,0],
      ownerOriginMm:[width-16,416,depth]});
    const profile={preset:'standard-rf',stockPolicy:{bodyMaterial:'particleboard'},
      shelfPolicy:{beam:{loadKgM2:75,modulusMPa:{particleboard:1800}}}};
    const plan={source:'synthetic',width,height:800,depth,transfer:[entry]};
    const {preset,...raw}=profile;
    assert.throws(()=>compileMeasuredDraftRecipe(plan,{shopProfile:raw}),/preset/);
    const c=compileMeasuredDraftRecipe({...plan,craft:{profile,policies:{m:{body:'ldsp',door:'ldsp'}}},appliedDefaults:[]});
    assert.equal(c.ok,false);
    const [row]=c.compliance.craftEngineering.shelves;
    assert.deepEqual([row.spanMm,row.depthMm,row.status],[width-32,depth,'block']);
  };
  run(1000,360);
  property('rotated-board',12,r=>run(r.int(900,1300),r.int(270,460)));
});
