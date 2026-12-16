import test from 'node:test';
import assert from 'node:assert/strict';
import {verifySectionPositionGroups} from '../scripts/section-position-groups.mjs';
test('article grouping permits identical local manufacturing profiles and rejects differing geometry, finish or machining',()=>{
 const a={articlePosition:'7',profile:{size:[400,800,16],material:'MDF',edges:[{index:1,material:'PVC'}]},drilling:[
 {localEntry:[10,20,0],localDirection:[0,0,1],diameterMm:8,depthMm:10,drillMode:2},
 {localEntry:[30,40,0],localDirection:[0,0,1],diameterMm:8,depthMm:10,drillMode:2}]};
 const b=structuredClone(a);b.drilling.reverse();
 assert.equal(verifySectionPositionGroups([a,b]),true);
 for(const change of [p=>p.profile.size[0]++,p=>p.profile.edges[0].index++,p=>p.drilling[0].depthMm++,p=>p.drilling.pop()]){
  const bad=structuredClone(b);change(bad);
  assert.throws(()=>verifySectionPositionGroups([a,bad]),/share article position/);
  bad.articlePosition='8';assert.equal(verifySectionPositionGroups([a,bad]),true);
 }
});
