import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {bundleMeshProbe} from '../scripts/mesh-probe-bundle.mjs';

test('both generated diagnostic bundles parse and call only the intended entrypoint',()=>{
 const config={directory:'C:\\private\\mesh-probe-test',row:'2/1/1',name:'Профиль1',expectedMesh:{triangles:44}};
 for(const full of [false,true]){
   const code=bundleMeshProbe(config,full),entry=full?'runMeshCompositionProbe':'runMeshAccuracyProbe';
   const marker='\n'+entry+'('+JSON.stringify(config)+');\n';
   assert.ok(code.endsWith(marker));
   assert.equal(code.split(marker).length,2);
   const context=vm.createContext({});
   new vm.Script(code.slice(0,-marker.length)).runInContext(context);
   assert.equal(typeof context[entry],'function');
   assert.equal(typeof context.compositionMeshEvidence,'function');
   if(full){
     assert.equal(typeof context.makeProbeCapture,'function');
     assert.equal(typeof context.compareCompositionComponent,'function');
     assert.equal(typeof context.compositionLayout,'function');
   }else assert.equal(context.runMeshCompositionProbe,undefined);
 }
});

test('property: private diagnostic bundle encodes generated data without executing native code during preparation',()=>{
 property('diagnostic-bundle',16,r=>{
   const config={directory:'C:\\private\\probe-'+r.int(1,100000),row:[r.int(1,9),r.int(1,9),r.int(1,9)].join('/'),
     name:r.pick(['Профиль','Shaft','Профиль "A"'])+' '+r.int(1,1000),expectedMesh:{triangles:r.int(4,100)}};
   for(const full of [false,true]){
     const entry=full?'runMeshCompositionProbe':'runMeshAccuracyProbe',code=bundleMeshProbe(config,full),marker='\n'+entry+'('+JSON.stringify(config)+');\n';
     assert.ok(code.endsWith(marker));assert.equal(code.split(marker).length,2);
     const ctx=vm.createContext({});new vm.Script(code.slice(0,-marker.length)).runInContext(ctx);
     assert.equal(typeof ctx[entry],'function');assert.equal(typeof ctx.compositionMeshEvidence,'function');
   }
 });
});
