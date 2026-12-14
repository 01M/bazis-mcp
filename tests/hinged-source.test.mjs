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
