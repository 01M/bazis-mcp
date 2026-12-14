import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {bundleProductWorker} from '../scripts/product-worker-bundle.mjs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const sources={
  runtime:read('../bridge/build-reference-movento.js'),
  planner:read('../scripts/reference-plan.mjs'),
  worker:read('../bridge/product-worker.js'),
  hingedRuntime:read('../bridge/hinged-product.js'),
  compositionRuntime:read('../bridge/project-composition.js'),
  bridge:read('../bridge/bazis-bridge.js')
};
test('worker bundler accepts real LF and Windows CRLF files, removes standalone invocation',()=>{
  let original;
  for(const newline of ['\n','\r\n']){
    const input=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,v.replace(/\r?\n/g,newline)]));
    const bundled=bundleProductWorker({...input,grant:{test:true}});
    if(original!==undefined)assert.equal(bundled,original);
    original=bundled;
    assert.doesNotThrow(()=>new vm.Script(bundled));
    assert.ok(!bundled.includes('const grant=null; // BAZIS_MOVENTO_GRANT'));
    assert.ok(bundled.includes('const productGrant = {"test":true};'));
    const required=[];
    assert.throws(()=>vm.runInNewContext(bundled,{require(name){required.push(name);throw Error('bridge-start');}}),/bridge-start/);
    // The bridge must start directly; standalone MOVENTO execution would require fs first.
    assert.deepEqual(required,['http']);
  }
});
test('worker bundler rejects missing or duplicate entry and grant markers',()=>{
  assert.throws(()=>bundleProductWorker({...sources,runtime:'invalid',grant:{}}),/standalone runtime entry/);
  assert.throws(()=>bundleProductWorker({...sources,runtime:sources.runtime+'\n'+sources.runtime,grant:{}}),/standalone runtime entry/);
  assert.throws(()=>bundleProductWorker({...sources,bridge:'invalid',grant:{}}),/worker grant marker/);
});
