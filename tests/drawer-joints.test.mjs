import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectDrawer} from '../scripts/drawer-joints.mjs';

function example(width=300,depth=200) {
  function panel(id,length,height) {
    return {id,length,height,lowZ:-1,highZ:19,bores:[]};
  }
  const low=panel('L',depth,100), high=panel('H',depth,100);
  const front=panel('F',width,70), back=panel('B',width,70), bottom=panel('D',width,depth);
  const counts={};
  function add(p,localEntry,localDirection,diameterMm,depthMm) {
    p.bores.push({localEntry,localDirection,diameterMm,depthMm,drillMode:2});
  }
  for(const [side,x,s,z] of [[low,0,1,19],[high,width,-1,-1]]) {
    for(const [key,p,at,level] of [
      ['front',front,depth-9,60],['back',back,11,60],['bottom',bottom,depth-80,21]]) {
      counts[key+(s===1?'-low':'-high')]=1;
      add(p,[x,p===bottom?80:30,10],[s,0,0],6,20);
      add(side,[at,level,z],[0,0,-s],6,8);
    }
  }
  for(const [key,p,y] of [['front',front,9],['back',back,depth-11]]) {
    counts[key+'-bottom']=3;
    for(const x of [25,width/2,width-25]) {
      add(p,[x,0,10],[0,1,0],6,24);
      add(p,[x,24,19],[0,0,-1],12,14);
      add(bottom,[x,y,19],[0,0,-1],4,9);
    }
  }
  return {frame:'flush-top-opposed-sides-v1',panels:{low,high,front,back,bottom},counts,
    rules:[{edgeDiameter:6,edgeDepth:20,faceDiameter:6,faceDepth:8,cup:null},
      {edgeDiameter:6,edgeDepth:24,faceDiameter:4,faceDepth:9,
        cup:{diameter:12,depth:14,direction:{front:-1,back:-1,bottom:-1}}}]};
}

test('drawer matches every allocated bore across opposed panels',()=>{
  const r=inspectDrawer(example());
  assert.equal(r.diagnosticOnly,true);
  assert.equal(r.jointBores,30);
  assert.equal(r.joints.length,12);
  assert.equal(r.joints.filter(j=>j.cup).length,6);
  assert.equal(r.minSideResidualMm,12);
  assert.equal(r.recessMm,10);
});

test('drawer rejects translated edge and cup with unchanged span',()=>{
  const data=example();
  for(const i of [2,3,6,7]) data.panels.front.bores[i].localEntry[0]-=0.25;
  assert.throws(()=>inspectDrawer(data),/Opposing face/);
});

test('drawer rejects detached cup even with intact axial pair',()=>{
  const data=example();
  data.panels.front.bores[3].localEntry[1]+=1;
  assert.throws(()=>inspectDrawer(data),/Cup axis/);
});

test('drawer rejects mismatched recipe, planes and allocation',()=>{
  for(const edit of [
    p=>p.front.bores.pop(),
    p=>p.high.bores.push(structuredClone(p.high.bores[0])),
    p=>p.low.bores[0].localEntry[2]--,
    p=>p.low.bores[0].localDirection[2]=1,
    p=>p.low.bores[0].depthMm=7,
    p=>p.low.bores[0].depthMm=20,
    p=>p.back.bores[0].drillMode=1,
    p=>p.bottom.bores[1].localEntry[1]=NaN,
    p=>p.front.bores[0].localDirection[0]=0.9995,
    p=>p.back.id=p.low.id,
    p=>p.front.height++,
    p=>p.front.bores.push({...p.front.bores[3],localEntry:[90,22,19]}),
    p=>p.front.bores[4].localEntry[0]=25,
  ]) {
    const data=example();
    edit(data.panels);
    assert.throws(()=>inspectDrawer(data));
  }
});

test('seeded drawer sizes retain matches and catch one displaced face',()=>{
  let seed=9103;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0);
  for(let n=0;n<64;n++) {
    const data=example(200+rand()%600,180+rand()%250);
    for(const panel of Object.values(data.panels)) {
      const holes=panel.bores;
      holes.push(...holes.splice(0,rand()%holes.length));
    }
    assert.equal(inspectDrawer(data).jointBores,30);
    data.panels.low.bores[rand()%3].localEntry[0]+=0.125;
    assert.throws(()=>inspectDrawer(data),/Opposing face/);
  }
});
