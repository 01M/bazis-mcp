import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {magnet} from '../fixtures/measured-magnetic.mjs';
import {analyzeMeasuredMotion,compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {doorPolygonXZ,analyzeOpeningKinematics} from '../scripts/opening-kinematics.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
import {doorGaps} from '../scripts/measured-panel-semantics.mjs';
import {resolveCraftDefaults} from '../scripts/craft-defaults.mjs';

function example(modelGapMm,workingGapMm,frontFacing,width=860,kinematics) {
  const pair={modelGapMm,workingGapMm};
  const doors={mode:'overlay-double',thicknessMm:22,gapMm:modelGapMm,perimeterGapMm:2};
  const depth=352+workingGapMm;
  const a=makeAssemblyTransfer({id:'one/cab',widthMm:width,heightMm:1100,depthMm:330,doors,
    originMm:[0,0,22+workingGapMm]});
  delete doors.gapMm;
  Object.assign(doors,pair);
  const b=makeAssemblyTransfer({id:'one/open',widthMm:250,depthMm:depth,originMm:[width,0,0]});
  b.alignFrontWith=a.id;
  const hardwareBindings=['left','right'].flatMap(hand=>{
    const push=magnet(hand);
    return [{...push,...pair},{id:'hinge'+hand,article:'70T3550',panelId:push.panelId,catalogId:'clip',
      sha256:'a'.repeat(64),calibration:{cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32},...pair}];
  });
  return compileMeasuredDraftRecipe({source:'synthetic',width:width+250,height:1100,depth,
    transfer:[a,b],hardwareBindings},{frontFacing,frontEdgeBand:null,kinematics});
}

test('explicit face pivots keep the leaf thickness on the correct side of the jamb',()=>{
  const leaf={id:'sash',hingeSide:'left',minMm:[2,1,0],maxMm:[551.5,1190,22]};
  const face={...leaf,pivotEdge:'front'};
  const xs=(item,deg)=>doorPolygonXZ(item,deg).map(p=>p[0]);
  const range=(item,angle)=>[Math.min(...xs(item,angle)),Math.max(...xs(item,angle))];
  assert.deepEqual(range(leaf,90).map(Math.round),[-20,2]);
  assert.deepEqual(range(face,90).map(Math.round),[2,24]);
  assert.ok(Math.abs(range(face,110)[0]+185.940)<.001);
  assert.ok(Math.abs(range(leaf,110)[0]+206.613)<.001);
  const gap=item=>1106-2*range(item,2.293)[1];
  assert.ok(Math.abs(gap(face)-2.120)<.001 && Math.abs(gap(leaf)-3.880)<.001);
  const run=d=>analyzeOpeningKinematics({doors:[d],obstacles:[
    {id:'jamb',minMm:[-100,0,25],maxMm:[-2,1300,220]}]});
  assert.equal(run(leaf).ok,false);
  assert.equal(run(face).ok,true);
  assert.equal(run(face).nativeKinematicsVerified,false);
  assert.throws(()=>run({...face,pivotEdge:'middle'}),/pivotEdge/);
  assert.throws(()=>run({...face,pivotOffsetMm:[0,2]}),/pivotEdge/);
  property('signed leaf pivot without pull',28,({int,pick})=>{
    const axis=pick([0,2]),sign=pick([-1,1]),left=pick([true,false]),pull=int(1,44);
    const t=int(16,28), w=int(280,660);
    const d={...face,frontFacing:(sign<0?'-':'+')+(axis===0?'X':'Z'),
      hingeSide:left?'left':'right',minMm:[0,0,0],maxMm:axis===0?[t,800,w]:[w,800,t],handleProjectionMm:pull};
    const pts=doorPolygonXZ(d,90);
    const widths=pts.map(v=>v[1-axis/2]);
    assert.ok(Math.abs(Math.min(...widths)-(left?-pull:w-t))<1e-8);
    assert.ok(Math.abs(Math.max(...widths)-(left?t:w+pull))<1e-8);
  });
});

test('installed swing and printed arc use the verified animation edge after the signed gap shift',()=>{
  function run(frontFacing,angle,width,pull,draw) {
    const face=angle>90, positive=frontFacing==='+Z', z=face?0:22;
    const cfg={doorMaxAngleDeg:angle,nativeAnimation:true,handleProjectionMm:pull};
    const {recipe,kinematics}=example(0,3,frontFacing,width,cfg);
    const a=recipe.assemblies[0];
    assert.equal(kinematics.sidePivots.length,2);
    for (const p of kinematics.sidePivots) {
      const block=a.animatedBlocks.find(b=>b.id===p.doorId);
      const x=block.salonType==='doorLeft'?2:width-2;
      assert.equal(p.angleDeg,angle);
      assert.equal(p.trajectory,'pivot');
      assert.equal(p.animationEdge,face?'front':'rear');
      assert.equal(p.pivotEdge,p.animationEdge);
      assert.deepEqual(p.pivotXZMm,[x,z]);
      assert.deepEqual(p.installedWorldXZMm,[x,positive?355-z:z]);
      assert.deepEqual(p.animationWorldXZMm,[x,positive?352-z:z+3]);
    }
    assert.throws(()=>analyzeMeasuredMotion(recipe,{doorMaxAngleDeg:angle-1}),/sweep disagree/);
    if (draw) {
      const pack=buildMeasuredDrawingPack(recipe,{layout:'detailed',kinematics});
      const check=()=>verifyMeasuredDrawingPack(recipe,pack,{kinematics}).issues;
      assert.deepEqual(check(),[]);
      const sheet=pack.sheets.find(s=>s.kind==='overview');
      const arc=sheet.primitives.arcs[0];
      assert.ok(Math.abs(arc.cy-sheet.sourceCoverage.planTopY-(355-z)*sheet.scaleRatio)<.005001);
      arc.cy+=(face?-22:22)*sheet.scaleRatio;
      assert.ok(check().some(i=>i.code==='DOOR_SWEEP_MISMATCH'));
      a.animatedBlocks[0].animation.axisEndMm[2]++;
      assert.ok(check().some(i=>i.code==='DOOR_SWEEP_AXIS'));
      assert.throws(()=>analyzeMeasuredMotion(recipe,cfg),/axis mismatch/);
    }
  }
  for(const front of ['+Z','-Z']) for(const angle of [90,110]) run(front,angle,860,0,true);
  property('installed swing frame',8,({int,pick})=>
    run(pick(['+Z','-Z']),int(861,1100)/10,int(780,990),int(1,35),false));
});

test('signed installed air and native seating are independent of the strike mount point',()=>{
  for(const gapMm of [2,3]) assert.deepEqual(doorGaps({gapMm}),{modelGapMm:gapMm,workingGapMm:gapMm});
  for (const bad of [{gapMm:0},{modelGapMm:0},{workingGapMm:3},{modelGapMm:2,workingGapMm:0},
    {modelGapMm:2,gapMm:2,workingGapMm:3}]) assert.throws(()=>doorGaps(bad));
  const check=(model,working,front,width)=>{
    const {recipe:r,compliance}=example(model,working,front,width);
    const sign=front==='+Z'?1:-1;
    const report=compliance.craftEngineering;
    assert.equal(report.issues.some(i=>i.code==='EJECTOR_GAP_TOO_SMALL'),working<2.6);
    assert.equal(r.frontDatums.length,2);
    const evidence=[];
    for (const [i,row] of r.frontDatums.entries()) {
      assert.equal(row.installedDepthMm,352+working);
      assert.equal(row.openInserts[0].faceMm,sign===1?352+working:0);
      assert.equal(row.openInserts[0].modelRecessMm,Math.round((working-model)*1000)/1000);
      assert.ok(Math.abs((row.installedFaceMm-row.modelFaceMm)*sign-working+model)<1e-6);
      const {ejectors:[e]}=report.doors[i];
      assert.equal(e.gapMm,working);
      assert.equal(e.margins,null);
      const f=r.fittings.find(f=>f.kind==='ejector' && f.panelIds[1]===row.identity);
      assert.equal(f.bores[0].t,76-model);
      assert.equal(f.position[1],16);
      evidence.push({id:f.id,strikePlate:{centerMm:[f.bores[0].at[0],7,f.bores[0].at[2]+sign*model],
        widthMm:18,heightMm:13}});
    }
    const result=evaluateCraftEngineering(r,{},evidence);
    assert.deepEqual(result.doors.map(d=>d.ejectors[0].margins[2]),[-1.5,-1.5]);
    assert.equal(result.issues.filter(i=>i.code==='STRIKE_PLATE_OVERHANG').length,2);
    const stale=structuredClone(r);
    stale.frontDatums[0].installedFaceMm++;
    assert.throws(()=>validateMeasuredDraftRecipe(stale),/datum mismatch/);
    if (!model) {
      const missing=structuredClone(r);
      delete missing.hardwareBindings;
      assert.throws(()=>validateMeasuredDraftRecipe(missing),/diagnostic/);
    }
  };
  for (const m of [0,2,3]) for (const w of [2.59,2.60,3,3.09,3.10])
    for (const f of ['+Z','-Z']) check(m,w,f,860);
  property('split-air',18,r=>check(r.pick([0,2,3]),r.int(2000,3100)/1000,r.pick(['-Z','+Z']),r.int(800,1050)));
});

test('both albums dimension installed fronts and label a different model seat',()=>{
  for (const f of ['+Z','-Z']) for (const layout of ['compact-rd','detailed']) {
    const {recipe}=example(0,3,f);
    const pack=buildMeasuredDrawingPack(recipe,{layout});
    const verify=()=>verifyMeasuredDrawingPack(recipe,pack,{layout}).issues;
    assert.deepEqual(verify(),[]);
    const note=pack.sheets.flatMap(s=>s.labels).find(l=>l.text.includes('Монтаж Г 355 · зазор 3 · условно в модели 0 мм'));
    assert.ok(note);
    note.text=note.text.replace('355','352');
    assert.ok(verify().some(i=>['RD_NICHE','INSTALLATION_DATUM'].includes(i.code)));
  }
});

test('shop defaults distinguish total niche deduction, contour, free seam and mechanical travel',()=>{
  const body={doors:{mode:'overlay-double',thicknessMm:22},niche:{}};
  const run=(preset,reveals)=>resolveCraftDefaults({runs:[{id:'r',levels:[{id:'l',cabinet:body}]}]},
    {preset,shopProfile:{reveals,openingPreferences:{modelGapMm:2,workingGapMm:3}}}).input.runs[0].levels[0].cabinet;
  for(const [preset,contour,seam] of [['workshop-v1',2,3],['standard-rf',1,3],['italian-2-4',2,4]]) {
    const {doors:d,niche:n}=run(preset,{nicheWidthDeductionMm:4});
    assert.deepEqual([d.perimeterGapMm,d.centerGapMm,d.modelGapMm,d.workingGapMm],[contour,seam,2,3]);
    assert.deepEqual([n.widthDeductionMm,n.leftGapMm,n.rightGapMm],[4,2,2]);
  }
  for (const centerGapMm of [2,3,4]) assert.equal(run('workshop-v1',{centerGapMm}).doors.centerGapMm,centerGapMm);
  assert.throws(()=>run('workshop-v1',{nicheWidthDeductionMm:4,nicheGapMm:4}));
  assert.throws(()=>run('workshop-v1',{centerGapMm:5}));
});
