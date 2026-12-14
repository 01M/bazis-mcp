import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
const sandbox={};
vm.runInNewContext(source.slice(0,source.lastIndexOf('(() => {')),sandbox);
const fixture=()=>[
  {uid:'1',parent:null,kind:'frame',name:'Габаритная рамка'},
  {uid:'2',parent:null,kind:'other',isBlock:true,name:'BAZIS Lab'},
  {uid:'3',parent:'2',kind:'panel',name:'Тестовая панель',designation:'LAB.01.001',
    material:'МДФ тестовый 16 мм\rLAB-MDF16',thickness:16,bands:0,cuts:0,veneers:1,
    contour:[[],[],[],[]],size:[600,400,16.5],bounds:{min:[0,0,0],max:[600,400,16.5]}},
  {uid:'4',parent:null,kind:'other',name:'Product'},
  {uid:'5',parent:'4',kind:'frame',name:'Габаритная рамка'},
  {uid:'6',parent:'4',kind:'panel',name:'Side'}
];
test('only the pinned fixture is selected; nested product frames survive',()=>{
  const r=sandbox.selectMoventoLabFixture(fixture());
  assert.deepEqual(Array.from(r.roots),['2','1']);
  assert.deepEqual(Array.from(r.all),['2','1','3']);
});
test('fixture removal fails closed if identity or hierarchy changes',()=>{
  for(const mutate of [
    r=>r.push({...r[0],uid:'7'}),
    r=>r.push({uid:'7',parent:'2',kind:'panel'}),
    r=>r[2].designation='OTHER',
    r=>r[2].material='OTHER',
    r=>r[2].bounds.max[0]=599,
    r=>r[1].isBlock=false
  ]){const r=fixture();mutate(r);assert.throws(()=>sandbox.selectMoventoLabFixture(r));}
});

test('property: changing unrelated native objects never removes them; changed fixture geometry is rejected',()=>{
  property('fixture-removal',64,r=>{
    const rows=fixture(),n=r.int(1,8);
    for(let i=0;i<n;i++)rows.push({uid:String(100+i),parent:'4',kind:'panel',name:'Product '+r.int(1,10000)});
    assert.deepEqual(Array.from(sandbox.selectMoventoLabFixture(rows).all),['2','1','3']);
    rows[2].bounds.max[0]-=r.int(1,100);
    assert.throws(()=>sandbox.selectMoventoLabFixture(rows));
  });
});
