import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {addStrike} from '../fixtures/measured-strike.mjs';
import {reviewCatalogGeometry} from '../scripts/catalog-geometry.mjs';
import {compositeHingeSite} from '../fixtures/measured-fittings.mjs';
import {validateFittingLayout,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';

function sample(sign=1,hand='left',gap=0,front=200,level=100,width=400) {
  const left=hand==='left',x=left?16:width-16;
  const catchX=width===400?(left?340:60):(left?503:603);
  const rear=front+gap;
  function panel(id,lo,hi) {
    const z=[sign*lo[2],sign*hi[2]];
    return {panelId:id,identity:'a/'+id,worldMinMm:[lo[0],lo[1],Math.min(...z)],
      worldMaxMm:[hi[0],hi[1],Math.max(...z)]};
  }
  const side=panel('side-'+hand,[left?0:x,0,front-180],[left?x:width,1000,front]);
  const door=panel('door-'+hand,[2,0.25,rear],[width-2,998,rear+22]);
  const body=panel('bottom',[16,0,front-180],[width-16,16,front]);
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
  const verify=(adjust=()=>{})=>{
    const calculated=mounts.flatMap(f=>f.bores.map(b=>({...structuredClone(b),fittingId:f.id})));
    adjust(calculated);
    return verifyFittingEvidence(mounts,assemblies,[leaf,magnet],calculated);
  };
  return {assemblies,tip,hinge,magnet,leaf,body,door,verify,validate:()=>validateFittingLayout(mounts,assemblies)};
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
    assert.equal(f.verify()[1].strikePlate.modelSide,'door-side-catalog-convention');
    for (const p of v.slice(3)) p[2]+=0.5*s;
    plate.pose[0][2]+=0.5*s;
    assert.throws(f.verify,/penetrates door .* by 1.5 mm/);
    for (const p of v.slice(3)) p[2]-=2.5*s;
    plate.pose[0][2]-=2.5*s;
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

// Model the measured hinge hierarchy. The cup and both links are anonymous
// siblings under the same article. Their poses alone cannot separate them.
function clipSample(s,h,front,y) {
  const f=sample(s,h,0,front,y,1106);
  const left=h==='left', x=left?16:1090;
  const at=([u,v,z])=>[left?u:1106-u,y+v-100.25,s*(front+z-195)];
  const triangle=points=>(s===(left?1:-1)?points:points.reverse()).map(at);
  const rim=triangle([[6.306015,104.162484,194.900005],[5.956980,102.220065,194.900005],
    [5.039326,101.422550,194.900005]]);
  const lip=triangle([[6.292286,93.65,195.700001],[5.987425,94.496861,203.200001],
    [5.974347,94.492153,194.900005]]);
  const link=triangle([[17.9,92.7,165],[20,98,156.8],[21,100,174]]);
  const plate=triangle([[16,74,158],[16,100,179],[18,100,158]]);
  const members=[{name:'kit',parentIndex:null,firstTriangle:0,triangleCount:0}];
  const member=(name,parentIndex,firstTriangle,triangleCount)=>
    members.push({name,parentIndex,firstTriangle,triangleCount});
  member('70T3550.TLMB',0,0,0);
  member('',1,0,2);
  member('',1,2,1);
  member('',1,3,1);
  member('173L6100',0,4,0);
  member('',5,4,1);
  Object.assign(f.leaf,{members,float32Source:true,vertices:[...rim,...lip,...link,...structuredClone(link),...plate]});
  return {...f,x,rim};
}

test('only the seated CLIP cup can meet the side in the 0.1 mm front flange',()=>{
  const check=(s,h,z,y)=>{
    const fresh=()=>clipSample(s,h,z,y);
    const f=fresh();
    assert.equal(f.validate(),6);
    assert.equal(f.verify().length,2);
    for (const k of [2,3,4]) {
      // Even identical coordinates under a link or the plate must fail.
      const g=fresh();
      g.leaf.vertices.splice(3*k,3,...g.rim);
      assert.throws(g.verify,/hinge mesh cuts side/);
      const cut=fresh();
      cut.leaf.vertices[k*3][0]=cut.x+(h==='left'?-0.00005:0.00005);
      assert.throws(cut.verify,/hinge mesh cuts side/);
    }
    for (const d of [0.10001,0.15,3.1]) {
      const g=fresh();
      for (const p of g.rim) p[2]=s*(z-d);
      assert.throws(g.verify,/hinge mesh cuts side/);
    }
    const drift=fresh();
    for (const p of drift.leaf.vertices.slice(0,6)) if (s*p[2]<z) p[2]=s*(z-0.1005);
    const moveBore=rows=>{rows.find(b=>b.d===35).at[2]-=s*0.0005;};
    assert.equal(f.verify(moveBore).length,2);
    assert.throws(()=>drift.verify(moveBore),/hinge mesh cuts side/);
    const outside=fresh();
    outside.rim[0][1]+=12;
    assert.throws(outside.verify,/hinge mesh cuts side/);
    const lost=fresh();
    lost.leaf.vertices.slice(3,6).forEach(p=>p[2]=s*(z+1));
    assert.throws(lost.verify,/hinge mesh cuts side/);
    const obstacle=fresh();
    const x=h==='left'?6:1100;
    obstacle.assemblies[0].panels.push({identity:'a/insert',
      worldMinMm:[x-2,y+1,s*z+3*s-0.2],worldMaxMm:[x+2,y+5,s*z+3*s+0.2]});
    assert.throws(obstacle.verify,/installed CLIP cup/);
  };
  for (const s of [-1,1]) for (const h of ['left','right']) check(s,h,195,100.25);
  property('CLIP member contact',12,r=>check(r.pick([-1,1]),r.pick(['left','right']),r.int(190,500),r.int(80,900)));
});

// A synthetic extrusion with the measured rim, independently triangulated.
// Positive depth follows the leaf normal. Reversing Z also reverses winding.
function prism(f,s,z,offset,thickness=1,dx=0) {
  const plate=f.magnet.members[2],x=f.tip.bores[0].at[0]+dx;
  const rim=[[9,0],[8.488696,3.400368],[7,6.5],[-7,6.5],[-8.488696,3.400368],
    [-9,0],[-8.488696,-3.400368],[-7,-6.5],[7,-6.5],[8.488696,-3.400368]];
  const pts=[offset,offset+thickness].flatMap(d=>rim.map(([u,v])=>[x+u,7+v,s*(z+d)]));
  const faces=[];
  for (let i=0;i<10;i++) {
    const j=(i+1)%10;
    faces.push([i,j,j+10],[i,j+10,i+10]);
    if (i>=1 && i<=8) faces.push([0,i+1,i],[10,i+10,i+11]);
  }
  f.magnet.vertices.splice(3,Infinity,...faces.flatMap(t=>(s===1?t:t.reverse()).map(k=>[...pts[k]])));
  plate.triangleCount=36;
  plate.pose[0]=[x,7,s*(z+offset+thickness)];
  return plate;
}

test('955.1008 requires two oriented caps, a closed rim and a pose on the signed outer plane',()=>{
  const check=(s,h,z,gap)=>{
    const rear=z+gap;
    for (const offset of [-1,0]) {
      const fresh=()=>sample(s,h,gap,z,100.25,1106);
      const f=fresh(),m=prism(f,s,rear,offset);
      const plate=f.verify()[1].strikePlate;
      assert.equal(plate.modelSide,offset?'air-side':'door-side-catalog-convention');
      assert.deepEqual([plate.minSignedMm,plate.maxSignedMm,plate.thicknessMm],[offset,offset+1,1]);
      assert.deepEqual(plate.centerMm,[h==='left'?503:603,7,s*rear]);
      assert.deepEqual([plate.lowerMarginMm,plate.overhangMm],[0.25,0]);
      assert.ok(Math.abs(plate.contactAreaMm2-214.954508)<0.0001);
      m.pose[0][2]-=s;
      assert.throws(f.verify,/pose mismatch/);
      m.pose[0][2]+=s;
      const v=f.magnet.vertices;
      for (const k of [0,4,5]) {
        const j=3+3*k;
        [v[j],v[j+1]]=[v[j+1],v[j]];
        assert.throws(f.verify,/contact normal|reversed strike/);
        [v[j],v[j+1]]=[v[j+1],v[j]];
      }
      for (const [side,k,at] of [['worldMinMm',1,1],['worldMaxMm',1,13],
        ['worldMinMm',0,plate.centerMm[0]-8.5],['worldMaxMm',0,plate.centerMm[0]+8.5]]) {
        const prev=f.door[side][k];
        f.door[side][k]=at;
        assert.throws(f.verify,/955.1008 overhang/);
        f.door[side][k]=prev;
      }
      f.tip.workingGapMm=0.5;
      assert.throws(f.verify,/cuts carrier/);
      f.tip.workingGapMm=3;
      prism(f,s,rear,offset,1,9.5);
      assert.throws(f.verify,/missed magnet/);
      prism(f,s,rear,offset,1,8.999);
      assert.equal(f.verify().length,2);
      assert.throws(()=>f.verify(rows=>{
        rows.find(b=>b.d===10).axis=[0.0009,0,-s*Math.sqrt(1-0.0009**2)];
      }),/missed magnet/);
      prism(f,s,rear,offset);
      for (const p of v.slice(3)) if (p[0]===plate.centerMm[0]+9) p[0]+=0.5;
      assert.throws(f.verify,/pose mismatch|footprint/);
      prism(f,s,rear,offset);
      v[3][1]+=0.1;
      assert.throws(f.verify,/distorted prism/);
      prism(f,s,rear,offset);
      v.splice(3,3,...structuredClone(v.slice(6,9)));
      assert.throws(f.verify,/duplicate or reversed/);
      prism(f,s,rear,offset);
      v.splice(-3);
      m.triangleCount--;
      assert.throws(f.verify,/open strike/);
      prism(f,s,rear,-1.5);
      assert.throws(f.verify,/contact or footprint/);
      prism(f,s,rear,0,1.5);
      assert.throws(f.verify,/penetrates door .* by 1.5 mm/);
      prism(f,s,rear,0,0.75);
      assert.throws(f.verify,/contact or footprint/);
    }
  };
  for (const s of [1,-1]) for (const h of ['left','right']) for (const g of [0,3]) check(s,h,195,g);
  property('signed strike convention',12,r=>check(r.pick([-1,1]),r.pick(['left','right']),r.int(200,700),r.pick([0,2,3])));
});

test('catalog strike clips only the rear contact surface to the radius strip',()=>{
  const check=(sign,hand,gap,front,r)=>{
    const {tip,magnet,assemblies}=sample(sign,hand,gap,front);
    const radii=[0,.25,1,2,14,r];
    const measured=tip.bores.map(b=>({...b,fittingId:tip.id}));
    const report=reviewCatalogGeometry({assemblies,fittings:[tip]},[magnet],
      {calculatedBores:measured,rearEdgeRadiusMm:radii});
    assert.equal(report.physicalFitVerified,false);
    assert.equal(report.strikes.length,1);
    const [strike]=report.strikes;
    assert.equal(strike.id,tip.id);
    assert.equal(strike.marginMm,.25);
    assert.equal(strike.projectedAreaMm2,234);
    assert.deepEqual(strike.radii.map(t=>t.radiusMm),radii);
    for(const t of strike.radii) {
      const area=18*Math.min(13,Math.max(0,t.radiusMm-.25));
      assert.ok(Math.abs(t.affectedAreaMm2-area)<1e-7);
      assert.ok(Math.abs(t.affectedPercent-100*area/234)<1e-7);
    }
    // The tapered rim cuts a trapezoid. The same area applies to either
    // catalog convention, even though they place the solid on opposite sides.
    for(const offset of [-1,0]) {
      prism({tip,magnet},sign,front+gap,offset);
      const [rim]=reviewCatalogGeometry({assemblies,fittings:[tip]},[magnet],{calculatedBores:measured}).strikes;
      assert.equal(rim.modelSide,offset?'air-side':'door-side-catalog-convention');
      assert.deepEqual(rim.radii.map(t=>t.radiusMm),[1,2]);
      for(const t of rim.radii) {
        const h=t.radiusMm-.25;
        const trapezoid=h*(14+h*1.488696/(6.5-3.400368));
        assert.ok(Math.abs(t.affectedAreaMm2-trapezoid)<1e-7);
      }
    }
  };
  check(1,'left',3,200,3.2);
  property('radius strip area',10,({int,pick})=>check(pick([-1,1]),pick(['left','right']),
    pick([0,2,3]),int(200,800),int(1,150)/10));
});
