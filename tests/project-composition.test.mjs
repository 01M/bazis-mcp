import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const sandbox={};vm.runInNewContext(fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8'),sandbox);
test('independent section placement uses actual envelopes and exact clearance',()=>{
  const b=[{min:[100,-10,-20],max:[900,2500,380]},{min:[-40,20,10],max:[800,700,460]}];
  const p=JSON.parse(JSON.stringify(sandbox.compositionLayout(b,20)));
  assert.deepEqual(p,{shifts:[[-100,10,20],[860,-20,-10]],size:[1660,2510,450]});
  assert.throws(()=>sandbox.compositionLayout(b,0),/scope|layout/i);
  assert.throws(()=>sandbox.compositionLayout([b[0],{min:[0,0,0],max:[0,10,10]}],20),/envelope/);
});
