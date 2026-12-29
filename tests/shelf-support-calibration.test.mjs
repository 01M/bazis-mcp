import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {rotateAssembly,rotateVector,rotateFitting} from '../scripts/measured-corner.mjs';
import {checkBoreSubstrate,validateFittingLayout,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {auditPanelMachining} from '../scripts/machining-web.mjs';

// Separate synthetic turned parts and a rectangular underside flange.
// Do not reproduce a catalog mesh or infer drilling from the mesh.
function solid(rims) {
  const faces=[],n=rims[0].length;
  for (const [j,a] of rims.entries()) {
    const b=rims[j+1];
    if (b) for (let i=0;i<n;i++) {
      const next=(i+1)%n;
      faces.push(a[i],a[next],b[i],b[i],a[next],b[next]);
    }
    if (!j || !b) for (let i=1;i<n-1;i++)
      faces.push(a[0],a[i+(j?0:1)],a[i+(j?1:0)]);
  }
  return faces;
}

function sample(gap=1,wall=16,frontFacing='+Z',turn=0) {
  const id='a/b',width=632,height=820,depth=360;
  const hardwareBindings=['FLIPPER','D5-collar'].map((article,i)=>({
    id:'mount'+i,article,catalogId:'kit'+i,sha256:(i?'e':'d').repeat(64),panelId:id+'/shelf-'+(i+1),
    ...(i?{}:{diagnosticStud:'2574 50',reserveLevels:[-32,32]})
  }));
  const shelfDetails=[gap,1.25].map((sideGapMm,i)=>({identity:hardwareBindings[i].panelId,sideGapMm,
    source:'project',totalDeductionMm:2*sideGapMm,edgesMm:i?{left:.8,right:.8,front:.8,rear:.8}:
      {left:.4,right:.4,front:2,rear:.4}}));
  const transfer=[makeAssemblyTransfer({id,widthMm:width,depthMm:depth,panelThicknessMm:wall,
    clearHeights:[215,240,height-4*wall-455]})];
  const {recipe:r}=compileMeasuredDraftRecipe({source:'synthetic',width,height,depth,hardwareBindings,
    shelfDetails,transfer},{frontFacing});
  const snapshot=exactSnapshotFromRecipe(r);
  snapshot.rootCount+=8;
  snapshot.calculatedHoles=12;
  snapshot.bores=[];
  snapshot.fittings=r.fittings.map(f=>{
    const smooth=f.diagnosticStud!==undefined,s=f.id.includes('left')?1:-1;
    const x=s>0?wall:width-wall,y=215+wall+(smooth?0:240+wall);
    const z=f.id.includes('front')===(frontFacing==='+Z')?depth-37:37;
    const point=(dx,dy,dz)=>rotateVector([x+s*dx,y+dy,z+s*dz],turn);
    const pose=(x,y)=>[point(x,y,0),point(x+1,y,0),point(x,y-1,0),point(x,y,-1)];
    const shaft=smooth?7:-2.5;
    const rings=smooth?[[0,4.5],[1,4.5],[1,2.9],[11,2.9]]:
      [[-8,2.5],[0,2.5],[0,3.5],[1,3.5],[1,2.5],[9,2.5]];
    const pin=solid(rings.map(([dx,r])=>Array.from({length:8},(_,i)=>
      point(dx,shaft+r*Math.cos(i*Math.PI/4),r*Math.sin(i*Math.PI/4)))));
    const side={at:point(0,shaft,0),axis:rotateVector([-s,0,0],turn),d:5,t:smooth?13:9,drillMode:smooth?0:2};
    snapshot.bores.push({...side,panelId:f.panelIds[0],fittingId:f.id,drillMode:2});
    const item={id:f.id,frame:'global',datumMode:'faceFace',float32Source:true,pose:pose(0,0)};
    if (!smooth) return {...item,name:'D5',vertices:pin,definitions:[side],
      rawDefinitions:[{...side,at:[0,2.5,0],axis:[-1,0,0]}]};
    const pocket={at:point(6.5,0,0),axis:[0,1,0],d:15,t:12,drillMode:2};
    snapshot.bores.push({...pocket,panelId:f.panelIds[1],fittingId:f.id});
    const plate=solid([0,15].map(a=>[point(a,0,-9),point(a,0,9),point(a,-1.2,9),point(a,-1.2,-9)]));
    const mount={parentIndex:0,kind:'fastener',carrier:true,boreCount:1};
    return {...item,assembly:'composite',carrierCount:2,vertices:[...plate,...pin],definitions:[pocket,side],
      rawDefinitions:[{...pocket,at:[6.5,0,0],axis:[0,-1,0]},{...side,at:[0,0,0],axis:[0,0,-1]}],
      members:[{kind:'assembly',parentIndex:null,carrier:false,boreCount:0,name:'kit',firstTriangle:0,triangleCount:0},
        {...mount,name:'2574 20',firstTriangle:0,triangleCount:plate.length/3,pose:pose(0,0)},
        {...mount,name:'2574 50',firstTriangle:plate.length/3,triangleCount:pin.length/3,
          pose:[side.at,point(0,7,1),point(0,6,0),point(1,7,0)]}]};
  });
  snapshot.bores=structuredClone(snapshot.bores);
  if (turn) {
    r.assemblies=r.assemblies.map(a=>rotateAssembly(a,turn));
    r.fittings=r.fittings.map(f=>rotateFitting(f,turn));
  }
  const inspect=()=>verifyFittingEvidence(r.fittings,r.assemblies,snapshot.fittings,snapshot.bores);
  const read=()=>verifyMeasuredDraftReadback(r,{...snapshot,placement:inspect()});
  return {r,snapshot,inspect,read};
}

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
