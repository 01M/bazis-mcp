import test from 'node:test';
import assert from 'node:assert/strict';
import {property,propertyAsync} from '../fixtures/property.mjs';
test('property runner deterministically reproduces generated cases and independent property names',async()=>{
 const sample=r=>[r.int(-100,100),r.pick(['a','b','c']),r.shuffle([1,2,3,4])];
 const a=[],b=[],c=[],d=[];
 property('runner-replay',32,r=>a.push(sample(r)));
 property('runner-replay',32,r=>b.push(sample(r)));
 property('runner-independent',32,r=>c.push(sample(r)));
 await propertyAsync('runner-replay',32,async r=>d.push(sample(r)));
 assert.deepEqual(a,b);assert.deepEqual(a,d);assert.notDeepEqual(a,c);
 assert.throws(()=>property('runner-failure',5,()=>{throw Error('synthetic');}),e=>e.message.includes('case=0')&&e.message.includes('BAZIS_PROPERTY_SEED=')&&e.cause.message==='synthetic');
 await assert.rejects(propertyAsync('runner-failure',5,async()=>{throw Error('synthetic');}),e=>e.message.includes('case=0')&&e.cause.message==='synthetic');
});
