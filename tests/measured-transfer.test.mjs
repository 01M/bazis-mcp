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
