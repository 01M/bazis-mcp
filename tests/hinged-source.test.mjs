import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const sandbox={};
vm.runInNewContext(fs.readFileSync(new URL('../bridge/hinged-product.js',import.meta.url),'utf8'),sandbox);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
test('associate native nested source before normalizing an offset block origin',()=>{
  const recipe={rows:[
    {id:'ref1',parentId:null,kind:'block',name:'Cabinet',bounds:{min:[0,0,0],max:[930,1000,400]}},
    {id:'ref2',parentId:'ref1',kind:'panel',name:'Side',bounds:{min:[0,0,0],max:[16,1000,400]}}
  ]};
  const source=[
    {uid:'native1',parent:'order',kind:'block',name:'Cabinet',bounds:{min:[865,0,0],max:[1795,1000,400]}},
    {uid:'native2',parent:'native1',kind:'panel',name:'Side',bounds:{min:[865,0,0],max:[881,1000,400]}}
  ];
  const matched=sandbox.associateHingedSource(source,recipe,'native1',[865,0,0],eq);
  assert.equal(matched.get('ref1'),'native1');assert.equal(matched.get('ref2'),'native2');
  const duplicate={...source[1],uid:'native3'};
  assert.throws(()=>sandbox.associateHingedSource([...source,duplicate],recipe,'native1',[865,0,0],eq),/ambiguous source/);
  assert.throws(()=>sandbox.associateHingedSource(source,recipe,'native1',[0,0,0],eq),/source object/);
});

test('native hinged runtime rejects unauthorized document before any native mutation',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/hinged-product.js',import.meta.url),'utf8');
  const ctx={require:n=>n==='path'?{win32:{dirname:()=>'',join:()=>'',basename:()=>''}}:{},
    productPlanner:{equivalent:eq},currentFileData:{model:{},filename:'outside.b3d'},process:{platform:'linux'}};
  vm.runInNewContext(runtime,ctx);
  assert.throws(()=>ctx.runHingedProduct({filename:'outside.b3d'}, {canonical(){throw Error('must not touch disk');}}),/Wrong hinged document scope/);
});

test('property: nested source matching is translation- and native-UID-independent but rejects ambiguity',()=>{
  property('hinged-source',96,r=>{
    const offset=Array.from({length:3},()=>r.int(-10000,10000)),width=r.int(400,2000),height=r.int(300,2200),depth=r.int(250,800);
    const recipe={rows:[
      {id:'root',parentId:null,kind:'block',name:'Cabinet',bounds:{min:[0,0,0],max:[width,height,depth]}},
      {id:'left',parentId:'root',kind:'panel',name:'Side',bounds:{min:[0,0,0],max:[16,height,depth]}},
      {id:'right',parentId:'root',kind:'panel',name:'Side',bounds:{min:[width-16,0,0],max:[width,height,depth]}}
    ]};
    const ids=recipe.rows.map((_,i)=>'native-'+i+'-'+r.int(1,999999));
    const native=recipe.rows.map((row,i)=>({uid:ids[i],parent:i?'native-placeholder':'order',kind:row.kind,name:row.name,
      bounds:Object.fromEntries(Object.entries(row.bounds).map(([k,v])=>[k,v.map((x,j)=>x+offset[j])]))}));
    native[1].parent=ids[0];native[2].parent=ids[0];
    const matched=sandbox.associateHingedSource(r.shuffle(native),recipe,ids[0],offset,eq);
    assert.deepEqual(Array.from(matched,([key,value])=>[key,value]),recipe.rows.map((row,i)=>[row.id,ids[i]]));
    const duplicate={...native[r.int(1,2)],uid:'duplicate'};
    assert.throws(()=>sandbox.associateHingedSource([...native,duplicate],recipe,ids[0],offset,eq),/ambiguous source/);
    const shifted=offset.slice();shifted[r.int(0,2)]+=1;
    assert.throws(()=>sandbox.associateHingedSource(native,recipe,ids[0],shifted,eq),/source object/);
  });
});
