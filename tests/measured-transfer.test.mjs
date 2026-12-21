import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparePanelLayout} from '../scripts/measured-transfer.mjs';

function fixture(){
  const p={panelId:'s',worldMinMm:[1005,25,11],worldMaxMm:[1105,40,111]};
  const box={role:'panel',id:'case/s',originMm:{x:105,y:225,z:389},sizeMm:{x:100,y:15,z:100}};
  const nominal={placements:[p],blockOriginMm:[1000,0,0]};
  return {box,p,nominal,run:()=>comparePanelLayout('case',[box],{x:100,y:200,z:500},nominal)};
}
test('rejects missing reused and invalid panel evidence',()=>{
  for(const change of [f=>f.box.id='other/s',f=>f.box.sizeMm.x=0,f=>f.p.worldMaxMm[2]=NaN,
    f=>f.nominal.placements.push(f.p),f=>f.nominal.placements.push({...f.p,panelId:'extra'}),
    f=>delete f.box.originMm.y,f=>f.nominal.blockOriginMm=[0,0],f=>f.p.worldMinMm[1]=0.0001]){
    const f=fixture();change(f);assert.throws(f.run);
  }
});
test('seeded extent changes preserve both bounds and reversed depth',()=>{
  let seed=684;
  for(let i=0;i<120;i++){
    const f=fixture(),axis='xyz'[i%3];
    assert.equal(f.run().nominalBoundsMatch,true);
    const delta=1+((seed=Math.imul(seed,1664525)+1013904223>>>0)%5000);
    f.box.sizeMm[axis]+=delta/1000;
    assert.deepEqual(f.run().deltas,[{id:'s',axis,minDeltaMm:axis==='z'?-delta/1000:0,
      maxDeltaMm:axis==='z'?0:delta/1000}]);
    assert.equal(f.run().nativeBuildReady,false);
  }
});

import {measuredFrontOffsetUm,placeMeasuredCarcass} from '../scripts/measured-transfer.mjs';
test('rear depth closure and independent shelf thickness chain',()=>{
  const body={depthMm:350,back:{mode:'overlay',thicknessMm:8}};
  const front={thickness:20000,gap:1500};
  assert.equal(measuredFrontOffsetUm(body,379500,front,'case'),21500);
  assert.throws(()=>measuredFrontOffsetUm(body,379501,front,'case'));
  assert.throws(()=>measuredFrontOffsetUm(body,359000,null,'case'));
  const nominal={spec:{heightMm:800,panelThicknessMm:16,shelfThicknessMm:32,shelfCount:1},
    blockOriginMm:[0,0,0],placements:[{panelId:'shelf-1',ownerOriginMm:[16,0,100],
    worldMinMm:[16,0,0],worldMaxMm:[300,32,100],frontPlaneZ:0}]};
  const p=placeMeasuredCarcass(nominal,[0,0,0],[360500,375500]).placements[0];
  assert.equal(p.worldMinMm[1],376.5);
});

test('door front depth closure rejects missing allowance and conflicting front envelopes',()=>{
  const body={depthMm:364,back:{mode:'overlay',thicknessMm:10},doors:{mode:'overlay-double',thicknessMm:24,gapMm:2}};
  assert.equal(measuredFrontOffsetUm(body,400000,null,'case'),26000);
  assert.equal(measuredFrontOffsetUm(body,400000,{thickness:24000,gap:2000},'case'),26000);
  assert.throws(()=>measuredFrontOffsetUm(body,399999,null,'case'),/front depth mismatch/);
  assert.throws(()=>measuredFrontOffsetUm(body,400001,null,'case'),/front depth mismatch/);
  assert.throws(()=>measuredFrontOffsetUm(body,400000,{thickness:18000,gap:2000},'case'),/front and doors depth mismatch/);
  const legacy={depthMm:382,doors:'overlay-double16'};
  assert.equal(measuredFrontOffsetUm(legacy,400000,null,'case'),18000);
  assert.throws(()=>measuredFrontOffsetUm(legacy,399000,null,'case'),/front depth mismatch/);
});

test('overlay drawer fronts enforce front depth closure and reject conflicting doors or thicknesses',()=>{
  const body={depthMm:370,back:{mode:'overlay',thicknessMm:10},drawers:[{
    id:'d1',front:{mode:'overlay',thicknessMm:18,gapMm:2}
  }]};
  assert.equal(measuredFrontOffsetUm(body,400000,null,'case'),20000);
  assert.throws(()=>measuredFrontOffsetUm(body,399000,null,'case'),/front depth mismatch/);
  assert.throws(()=>measuredFrontOffsetUm({...body,doors:{mode:'overlay-single-left',thicknessMm:18,gapMm:2}},400000,null,'case'),/cannot combine/);
  assert.throws(()=>measuredFrontOffsetUm({depthMm:380,drawers:[
    {id:'d1',front:{mode:'overlay',thicknessMm:18,gapMm:2}},
    {id:'d2',front:{mode:'overlay',thicknessMm:24,gapMm:2}}
  ]},400000,null,'case'),/Conflicting overlay drawer/);
});
