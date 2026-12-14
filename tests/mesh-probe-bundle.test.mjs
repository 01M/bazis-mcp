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
