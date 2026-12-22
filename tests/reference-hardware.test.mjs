import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {reviewHardware} from '../scripts/reference-hardware.mjs';

const x=[1,0,0],y=[0,1,0],z=[0,0,1],nx=[-1,0,0],o=[0,0,0];
const hole=(panel,diameterMm,depthMm,position,direction,drillMode=2)=>
  ({panel,diameterMm,depthMm,position,direction,drillMode,fastenerUid:'f'});
const rows=[
  ['Шкант 8х30',[hole('a',8,10,o,nx),hole('b',8,22,o,x)]],
  ['KON 7,0 x 50 IB',[hole('a',8,16,o,x,1),hole('b',5,37,[16,0,0],x)]],
  ['2574 20',[hole('a',5,13,o,nx),hole('b',15,11,[6.5,-7,0],y)]],
  ['9059487',[hole('a',5,12,o,nx),hole('b',8,34,o,x),hole('b',15,13,[34,-8,0],y)]],
  ['71B3550 MB',[hole('a',3,2,[8,0,-52],x),hole('a',3,2,[8,0,-20],x),
    hole('b',35,13,o,z),hole('b',3,2,[-9.5,-22.5,0],z),hole('b',3,2,[-9.5,22.5,0],z)]]
];
function review(name,holes){
  return reviewHardware([{kind:'fastener',uid:'f',name:'test\r'+name}],
    ['a','b'].map(uid=>({uid,bores:holes.filter(h=>h.panel===uid)}))).issues;
}
test('observed joint layouts require the correct panel pair and machining geometry',()=>{
  for(const [name,holes] of rows){
    assert.deepEqual(review(name,holes),[]);
    assert.equal(review(name,holes.slice(1)).length,1);
    assert.equal(review(name,holes.map(h=>({...h,panel:'a'}))).length,1);
    for(const field of ['diameterMm','depthMm','drillMode']){
      const bad=structuredClone(holes);
      bad[0][field]+=1;
      assert.equal(review(name,bad)[0].code,'REFERENCE_JOINT_LAYOUT');
    }
  }
  const [name,holes]=rows[3];
  const shortened=structuredClone(holes);
  shortened[2].depthMm=12.5;
  assert.equal(review(name,shortened).length,1);
});
test('property: joint review respects rigid poses but rejects a displaced entry',()=>{
  property('joint-patterns',64,r=>{
    const [name,holes]=r.pick(rows);
    const angle=r.int(-180,180)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const rotate=([a,b,d])=>[a*c-b*s,a*s+b*c,d];
    const shift=[r.int(-1000,1000),r.int(-1000,1000),r.int(-1000,1000)];
    const moved=holes.map(h=>({...h,direction:rotate(h.direction),
      position:rotate(h.position).map((v,i)=>v+shift[i])})).reverse();
    assert.deepEqual(review(name,moved),[]);
    moved[0].position[0]+=0.5;
    assert.equal(review(name,moved).length,1);
  });
});
test('TIP-ON requires its own separate bore and catch in the same group',()=>{
  const tip={name:'956A1002',worldPose:[o,x,y,z]};
  const catchPlate={name:'955.1008',worldPose:[[-1,0,-9],[-1,1,-9],[-1,0,-8],[0,0,-9]]};
  const drill={name:'d10x76\r-Отв.'};
  const group=[tip,catchPlate,drill].map((f,i)=>({...f,kind:'fastener',uid:String(i),parentUid:'group'}));
  const bore={...hole('a',10,76,[0,0,-9],x),fastenerUid:'2'};
  const run=()=>reviewHardware(group,[{uid:'a',bores:[bore]}]).issues;
  assert.deepEqual(run(),[]);
  bore.depthMm=75;
  assert.equal(run().length,1);
  bore.depthMm=76;
  group[1].parentUid='other';
  assert.equal(run().length,2);
});
