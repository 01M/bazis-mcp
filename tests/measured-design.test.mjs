import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planMeasured} from '../scripts/measured-design.mjs';

const sample=()=>({width:800,height:500,depth:340,source:'synthetic',
  runs:[{id:'a',width:200,levels:[{id:'base',height:500,reserve:true}]},
    {id:'b',width:600,levels:[{id:'low',height:100},{id:'high',height:400,bays:[
      {id:'x',x:10,y:15,width:280.5,height:370},{id:'y',x:310,y:15,width:280,height:370}]}]}]});
test('local coordinates and deterministic opening identity',()=>{
  const s=sample(),p=planMeasured(s);
  assert.deepEqual(p.openings[1].originMm,{x:510,y:115,z:0});
  assert.deepEqual(p.unresolved,['b/low']);
  assert.equal(p.productionApproved,false);
  s.runs[1].levels[1].bays.reverse();
  assert.deepEqual(planMeasured(s),p);
});
test('rejects overlaps, missing dimensions, duplicate ids and unclosed chains',()=>{
  for(const edit of [s=>s.width++,s=>s.height--,s=>delete s.depth,s=>s.depth=Infinity,
    s=>s.runs[0].id='b',(_,b)=>b.x=290,(_,b)=>b.id='x',(_,b)=>b.y++,(_,b)=>b.width=291,
    (_,b)=>b.height--,(_,b)=>b.x=0.0001]){
    const s=sample();edit(s,s.runs[1].levels[1].bays[1]);assert.throws(()=>planMeasured(s));
  }
});
test('seeded rows tile the elevation once, including fractional dimensions',()=>{
  let state=312;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)%1000)/10;
  for(let i=0;i<180;i++){
    const s=sample(),[a,b]=s.runs[1].levels[1].bays;
    a.width=Math.round((180+rand())*10)/10; b.x=Math.round((300+rand())*10)/10; b.width=150;
    const p=planMeasured(s),all=[...p.boxes,...p.openings];
    let area=0;
    for(const [j,{originMm:o,sizeMm:d}] of all.entries()){
      area+=d.x*d.y;
      for(const {originMm:q,sizeMm:r} of all.slice(0,j))
        assert.ok(['x','y'].some(k=>o[k]+d[k]<=q[k]+1e-9||q[k]+r[k]<=o[k]+1e-9));
    }
    assert.ok(Math.abs(area-s.width*s.height)<1e-7);
    b.x=Math.round((a.x+a.width-1)*1000)/1000;
    assert.throws(()=>planMeasured(s),/invalid bay/);
  }
});
test('existing cabinet planner places shelves into rear-origin frame',()=>{
  const s=sample(),l=s.runs[1].levels[1];delete l.bays;
  l.cabinet={panelThicknessMm:16,shelfCount:1,depthMm:320};
  const panels=planMeasured(s).boxes.filter(p=>p.role==='panel');
  assert.equal(panels.length,5);
  assert.ok(panels.every(p=>p.originMm.z===20&&p.originMm.x>=200&&p.originMm.y>=100));
  l.cabinet.depthMm=341;
  assert.throws(()=>planMeasured(s),/depth/);
});
