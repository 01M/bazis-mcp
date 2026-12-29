import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {supportSample as sample} from '../fixtures/shelf-support-calibration.mjs';
import {validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {checkBoreSubstrate,validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {auditPanelMachining} from '../scripts/machining-web.mjs';

test('smooth FLIPPER and D5 reconcile local carriers, drilling, closed rings and shelf clearance',()=>{
  const ok=sample();
  assert.deepEqual(ok.read().issues,[]);
  const original=sample(0);
  const hit=original.inspect()[0];
  assert.equal(hit.physicalMeshVerified,false);
  assert.ok(hit.shelfPocket.intersectingTriangles>0);
  assert.ok(Math.abs(hit.shelfPocket.radialExcessMm-(Math.hypot(6.5,4.5)-7.5))<1e-6);
  assert.equal(original.read().issues.filter(i=>i.code==='FLIPPER_COLLAR_INTERFERENCE').length,4);
  assert.equal(evaluateCraftEngineering(original.r).issues.filter(i=>i.code==='FLIPPER_COLLAR_INTERFERENCE').length,4);
  assert.throws(()=>validateMeasuredDraftRecipe(original.r,{native:true}),/Blocked machining/);
  const {snapshot:s,r,inspect}=ok;
  for (const edit of [
    site=>site.members[2].name='2574 36',
    site=>site.members[1].carrier=false,
    site=>site.members[2].pose[3][0]++,
    site=>site.rawDefinitions[1].t=9,
    site=>site.rawDefinitions[0].axis[1]=1,
    site=>site.definitions[1].at[1]--,
    site=>site.definitions[1].t=9,
    site=>site.vertices.pop(),
    site=>site.vertices.forEach(p=>{if (p[0]===31) p[0]=32;}),
    site=>site.vertices.forEach(p=>{if (p[0]===27) p[0]=26;})
  ]) {
    const before=structuredClone(s.fittings[0]);
    edit(s.fittings[0]);
    assert.throws(inspect);
    s.fittings[0]=before;
    assert.equal(inspect()[0].physicalMeshVerified,true);
  }
  const d5=s.fittings[4];
  for (const edit of [
    site=>site.rawDefinitions[0].at[1]=2,
    site=>site.vertices.forEach(p=>{if (p[0]===8) p[0]=9;}),
    site=>site.vertices.forEach(p=>{if (p[0]===17) p[0]=16.8;}),
    site=>site.vertices.splice(0,3)
  ]) {
    s.fittings[4]=structuredClone(d5);
    edit(s.fittings[4]);
    assert.throws(inspect);
  }
  s.fittings[4]=d5;
  assert.equal(inspect()[4].physicalMeshVerified,true);
  const loose=r.assemblies[0].panels.find(p=>p.panelId==='shelf-2');
  loose.worldMinMm[0]-=.75;
  assert.throws(inspect,/collar clearance/);
  property('bound shelf calibration and hand',10,({pick,int})=>{
    const gap=pick([0,.25,.5,1]),wall=pick([16,18]),front=pick(['+Z','-Z']);
    const {r,inspect,snapshot}=sample(gap,wall,front,int(-1,1));
    assert.equal(validateFittingLayout(r.fittings,r.assemblies,r),12);
    const evidence=inspect();
    // The synthetic ring is tangent at 0.5. The full collar still needs 1 mm.
    for (const p of evidence.slice(0,4)) assert.equal(p.physicalMeshVerified,gap>=.5);
    assert.equal(r.verdict.ok,gap===1);
    for (const {metrics:m} of evidence.slice(4)) {
      assert.deepEqual([m.collarDiameterMm,m.collarThicknessMm,m.projectionMm,m.depthMm,m.supportRadiusMm]
        .map(x=>Math.round(x*1000)/1000),[7,1,9,8,2.5]);
    }
    snapshot.bores[0].t=9;
    assert.throws(inspect,/calculated bore mismatch/);
  });
});

test('smooth pockets stay on the carrier across gaps, returns and independent native drift',()=>{
  function exercise(gap,wall,front,turn) {
    const {r,snapshot,inspect}=sample(gap,wall,front,turn);
    const parts=new Map(r.assemblies[0].panels.map(p=>[p.identity,p]));
    const evidence=inspect();
    for (const [i,site] of r.fittings.slice(0,4).entries()) {
      const [pin,cup]=site.bores,[side,shelf]=site.panelIds.map(id=>parts.get(id));
      const k=turn?2:0,s=-pin.axis[k];
      const inner=(s>0?side.worldMaxMm:side.worldMinMm)[k];
      const edge=(s>0?shelf.worldMinMm:shelf.worldMaxMm)[k];
      assert.equal(cup.at[k],inner+s*6.5);
      assert.ok(Math.abs(7.5-s*(cup.at[k]-edge)-(1+gap))<1e-9);
      if (gap===1) assert.deepEqual(evidence[i].shelfPocket,{intersectingTriangles:0,radialExcessMm:0});
      checkBoreSubstrate(shelf,cup,side,1);
      const far=structuredClone(shelf);
      (s>0?far.worldMinMm:far.worldMaxMm)[k]=inner+s*1.0005;
      assert.throws(()=>checkBoreSubstrate(far,cup,side,1),/edge opening/);
      for (const drift of [-.001,.001,1]) {
        const moved=structuredClone(cup);
        moved.at[k]+=s*drift;
        assert.throws(()=>checkBoreSubstrate(shelf,moved,side,1),/edge opening|must open/);
      }
      const native=snapshot.fittings[i].definitions[0];
      const calculated=snapshot.bores.find(b=>b.fittingId===site.id && b.panelId===shelf.identity);
      for (const hole of [native,calculated]) {
        const start=hole.at[k];
        hole.at[k]+=s*.0005;
        assert.throws(inspect,/native FLIPPER pocket datum/);
        hole.at[k]=start;
      }
    }
  }
  exercise(1,16,'+Z',0);
  property('smooth pocket opening at the actual carrier',9,({pick,int})=>
    exercise(pick([0,.25,.5,.875,1]),pick([16,18]),pick(['-Z','+Z']),int(-1,1)));
});

test('smooth pins preserve blind wall, tip, opposed bores and eight virtual axes',()=>{
  for (const wall of [16,18]) {
    const {r}=sample(1,wall);
    const options={tipMm:.5,bodyMaterial:'particleboard',minWallMm:{particleboard:3}};
    const report=evaluateCraftEngineering(r,options);
    const pins=report.bores.filter(b=>b.depthMm===13);
    assert.equal(pins.length,4);
    assert.ok(pins.every(b=>b.nominalMm===wall-13 && b.remainingMm===wall-13.5));
    assert.equal(report.issues.filter(i=>i.code==='BORE_WALL_BELOW_MIN').length,wall===16?4:0);
    const axes=report.unverified.find(i=>i.code==='FLIPPER_RESERVE_NOT_DRILLED').bores;
    assert.equal(axes.length,8);
    assert.ok(axes.every(b=>b.d===5 && b.t===13 && Math.abs(b.at[1]-215-wall-7)===32));
    assert.equal(report.machining.boreCount,12);
    const b=r.fittings[0].bores[0];
    const opposed={id:'opposing',bores:[{...b,at:[0,...b.at.slice(1)],axis:[1,0,0]}]};
    assert.equal(auditPanelMachining(r,[opposed]).issues[0].relation,'opposed');
    r.craft.engineering.tipMm=wall-13;
    assert.ok(auditPanelMachining(r).issues.some(i=>i.code==='MACHINING_BREAKTHROUGH'));
    for (const change of [{t:9},{at:[wall,215+wall+6,b.at[2]]},{drillMode:2}]) {
      const wrong=structuredClone(r.fittings);
      Object.assign(wrong[0].bores[0],change);
      assert.throws(()=>validateFittingLayout(wrong,r.assemblies,r),/invalid diagnostic stud/);
    }
  }
});
