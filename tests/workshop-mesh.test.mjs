import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {addStrike} from '../fixtures/measured-strike.mjs';
import {compositeHingeSite} from '../fixtures/measured-fittings.mjs';
import {validateFittingLayout,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';

function sample(sign=1,hand='left',gap=0,front=200,level=100) {
  const left=hand==='left',x=left?16:384,catchX=left?340:60;
  const rear=front+gap;
  function panel(id,lo,hi) {
    const z=[sign*lo[2],sign*hi[2]];
    return {panelId:id,identity:'a/'+id,worldMinMm:[lo[0],lo[1],Math.min(...z)],
      worldMaxMm:[hi[0],hi[1],Math.max(...z)]};
  }
  const side=panel('side-'+hand,[left?0:x,0,front-180],[left?x:400,1000,front]);
  const door=panel('door-'+hand,[2,0.25,rear],[398,998,rear+22]);
  const body=panel('bottom',[16,0,front-180],[384,16,front]);
  const assemblies=[{panels:[body,door,side]}];
  const pair={modelGapMm:gap,workingGapMm:3};
  const hinge={...compositeHingeSite({side:hand,sideInnerX:x,y:level,doorRearZ:sign*rear}),
    ...pair,catalogId:'clip',requiredMemberPatterns:['70T3550','173L6100'],mechanism:'unsprung'};
  for (const b of hinge.bores) {
    if (b.panelId===door.identity) b.axis[2]=sign;
    else b.at[2]=sign*(front-(37-gap));
  }
  const tip={id:'push',catalogId:'magnet',sha256:'c'.repeat(64),kind:'ejector',assembly:'composite',
    ...pair,mechanism:'magnetic',requiredMemberPatterns:['956A1002','955.1008'],meshPolicy:'required',
    datumMode:'faceFace',panelIds:[body.identity,door.identity],position:[catchX,16,sign*(rear-1)],
    bores:[{panelId:body.identity,at:[catchX,7,sign*front],axis:[0,0,-sign],d:10,t:76-gap,
      definitionStandoffMm:gap,drillMode:2}]};
  function actual(f,names,vertices) {
    const members=[{kind:'assembly',name:'kit',parentIndex:null,firstTriangle:0,triangleCount:0},
      ...names.map((name,i)=>({name,kind:'fastener',parentIndex:0,firstTriangle:i,triangleCount:1}))];
    return {id:f.id,assembly:'composite',datumMode:'faceFace',frame:'global',members,carrierCount:1,
      definitions:structuredClone(f.bores),vertices};
  }
  const inset=left?1:-1;
  const leaf=actual(hinge,['70T3550.TLMB','173L6100'],
    [0,1].flatMap(d=>[[x,level,sign*(front-5-d)],[x+inset,level,sign*(front-5-d)],
      [x,level+2,sign*(front-6-d)]]));
  const magnet=actual(tip,['956A1002','955.1008'],[
    [catchX,7,sign*front],[catchX+1,7,sign*front],[catchX,8,sign*(front-15)]]);
  Object.assign(magnet.definitions[0],{at:[catchX,7,sign*rear],t:76});
  addStrike(magnet,[catchX,7,sign*rear],sign);
  const mounts=[hinge,tip];
  const verify=()=>verifyFittingEvidence(mounts,assemblies,[leaf,magnet],
    mounts.flatMap(f=>f.bores.map(b=>({...b,fittingId:f.id}))));
  return {tip,hinge,magnet,leaf,body,door,verify,validate:()=>validateFittingLayout(mounts,assemblies)};
}

test('adhesive strike has a signed closed contact patch independent of the kit point',()=>{
  const exercise=(s,h,g,z)=>{
    const f=sample(s,h,g,z);
    assert.equal(f.validate(),6);
    const strike=f.verify()[1].strikePlate;
    assert.equal(strike.centerMm[1],7);
    assert.equal(f.tip.position[1]-strike.centerMm[1],9);
    assert.equal(strike.lowerMarginMm,0.25);
    assert.equal(strike.minSignedMm,-1);
    assert.equal(strike.contactAreaMm2,234);
    const raw=sample(s,h,3,z);
    delete raw.tip.modelGapMm;
    delete raw.tip.workingGapMm;
    raw.tip.requiredMemberPatterns=['956A1002'];
    assert.throws(raw.verify,/unexpected adhesive strike/);
    if (g===0) for (const member of [f.leaf.members[1],f.leaf.members[2],f.magnet.members[1],f.magnet.members[2]]) {
      const saved=member.name;
      member.name+='.OTHER';
      assert.throws(f.verify,/unexpected calibration article/);
      member.name=saved;
    }
    f.door.worldMinMm[1]=2;
    assert.throws(f.verify,/955.1008 overhang/);
    f.door.worldMinMm[1]=0.5001;
    assert.throws(f.verify,/955.1008 overhang/);
    f.door.worldMinMm[1]=0.25;
    // Same box, different topology: flip one triangle in the contact face.
    const v=f.magnet.vertices;
    [v[3],v[4]]=[v[4],v[3]];
    assert.throws(f.verify,/contact normal/);
    [v[3],v[4]]=[v[4],v[3]];
    const plate=f.magnet.members[2];
    plate.firstTriangle=0;
    assert.throws(f.verify,/member triangle range/);
    plate.firstTriangle=1;
    for (const p of v.slice(3)) p[2]+=s;
    plate.pose[0][2]+=s;
    assert.throws(f.verify,/penetrates door .* by 1 mm/);
    for (const p of v.slice(3)) p[2]-=2*s;
    plate.pose[0][2]-=2*s;
    assert.throws(f.verify,/contact or footprint/);
    f.magnet.members.pop();
    assert.throws(f.verify,/required member/);
  };
  for (const s of [1,-1]) for (const h of ['left','right']) for (const gap of [0,2,3])
    exercise(s,h,gap,200);
  property('strike mesh contact',32,r=>exercise(r.pick([-1,1]),r.pick(['left','right']),
    r.pick([0,2,3]),r.int(200,1200)));
});

test('both 173L6100 pilots and the clipped 956A1002 depth use their own carrier fronts',()=>{
  function exercise(s,h,g,z,y) {
    const f=sample(s,h,g,z,y);
    assert.equal(f.validate(),6);
    assert.equal(f.verify().length,2);
    for (const i of [3,4]) {
      const b=f.hinge.bores[i],native=f.leaf.definitions[i];
      assert.equal(s*(s*z-b.at[2]),37-g);
      b.at[2]+=s;
      native.at[2]+=s;
      assert.throws(f.validate,/173L6100/);
      assert.throws(f.verify,/173L6100/);
      b.at[2]-=s;
      native.at[2]-=s;
    }
    if (g===0) {
      f.leaf.vertices[0][0]+=h==='left'?-0.1:0.1;
      assert.throws(f.verify,/hinge mesh cuts side/);
      f.leaf.vertices[0][0]=h==='left'?16:384;
    }
    const bore=f.tip.bores[0];
    assert.equal(f.magnet.definitions[0].t,76);
    assert.equal(bore.t,76-g);
    bore.t--;
    f.magnet.definitions[0].t--;
    assert.throws(f.validate,/956A1002 depth/);
    assert.throws(f.verify,/956A1002 depth/);
    bore.t++;
    f.magnet.definitions[0].t++;
    f.body[s===1?'worldMaxMm':'worldMinMm'][2]-=s;
    assert.throws(f.validate,/ejector model gap/);
    assert.throws(f.verify,/956A1002 depth/);
    f.body[s===1?'worldMaxMm':'worldMinMm'][2]+=s;
    delete bore.definitionStandoffMm;
    assert.throws(f.validate,/ejector model gap/);
    bore.definitionStandoffMm=g;
    f.tip.workingGapMm=0;
    assert.throws(f.validate,/model and working gap/);
  }
  for (const s of [1,-1]) for (const h of ['left','right']) for (const gap of [0,2,3])
    exercise(s,h,gap,220,100);
  property('plate and magnet carrier datums',32,r=>exercise(r.pick([1,-1]),r.pick(['left','right']),
    r.pick([0,2,3]),r.int(200,1200),r.int(80,900)));
});
