import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const source=fs.readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8');
const sandbox={require:createRequire(import.meta.url),process};
assert.throws(()=>vm.runInNewContext(source,sandbox),/Prepare hardware laboratory first/);
const c=sandbox.furnitureAcceptanceContract(2);
const clone=x=>JSON.parse(JSON.stringify(x));

test('calibrated Blum hinge contract matches measured left and right bores',()=>{
  const left=clone(c.expectedBores({side:'left',worldPosition:[1016,100,-2]}));
  const right=clone(c.expectedBores({side:'right',worldPosition:[1784,620,-2]}));
  assert.deepEqual(left.map(h=>h.position),[[1022.5,100,-2],[1032,77.5,-2],[1032,122.5,-2],[1016,84,35],[1016,116,35]]);
  assert.deepEqual(right.map(h=>h.position),[[1777.5,620,-2],[1768,597.5,-2],[1768,642.5,-2],[1784,604,35],[1784,636,35]]);
  assert.deepEqual(left.map(h=>h.direction),[[0,0,-1],[0,0,-1],[0,0,-1],[-1,0,0],[-1,0,0]]);
  assert.deepEqual(right.map(h=>h.direction),[[0,0,-1],[0,0,-1],[0,0,-1],[1,0,0],[1,0,0]]);
  assert.deepEqual(left.map(h=>[h.diameterMm,h.depthMm]),[[35,13],[2,10],[2,10],[2,10],[2,10]]);
});
test('catalog drilling rejects duplicates, wrong panels, depths and directions',()=>{
  const expected=clone(c.expectedBores({side:'left',worldPosition:[1016,100,-2]}));
  assert.equal(c.exactBores(clone(expected).reverse(),expected),true);
  const close=clone(expected);close[0].position[0]+=0.00001;
  assert.equal(c.exactBores(close,expected),true);
  for(const mutate of [
    a=>a.pop(),a=>{a[0]=a[1]},a=>{a[0].panelId='door-right'},
    a=>{a[0].depthMm=14},a=>{a[0].direction=[0,0,1]},
    a=>{a[0].position[0]+=1},a=>{a[0].drillMode=1}
  ]){
    const a=clone(expected);mutate(a);assert.equal(c.exactBores(a,expected),false);
  }
});
test('semantic readback comparison tolerates numerical noise but not changed hierarchy',()=>{
  const a={hardware:[{parentIndex:null,worldPose:[[1,2,3]],name:'71B3550'},
    {parentIndex:0,holes:[{depthMm:13}]}]};
  const b=clone(a);b.hardware[0].worldPose[0][0]+=0.0001;
  assert.equal(c.comparable(a,b),true);
  b.hardware[1].parentIndex=1;assert.equal(c.comparable(a,b),false);
  assert.equal(c.comparable({a:1},{a:1,b:2}),false);
  assert.equal(c.comparable([1,2],[2,1]),false);
});

test('property: translated left/right hinges retain measured coaxial bore semantics and reject changed drilling',()=>{
  property('hinge-drilling',96,r=>{
    const side=r.pick(['left','right']),p=[r.int(100,2000),r.int(100,2000),r.int(-20,20)],expected=clone(c.expectedBores({side,worldPosition:p}));
    const sign=side==='left'?1:-1;
    assert.deepEqual(expected[0].position,[p[0]+6.5*sign,p[1],p[2]]);
    assert.equal(c.exactBores(r.shuffle(clone(expected)),expected),true);
    const bad=clone(expected),i=r.int(0,bad.length-1);
    bad[i].position[r.int(0,2)]+=r.int(1,20);
    assert.equal(c.exactBores(bad,expected),false);
    const duplicate=clone(expected);duplicate[i]=duplicate[(i+1)%duplicate.length];
    assert.equal(c.exactBores(duplicate,expected),false);
  });
});
