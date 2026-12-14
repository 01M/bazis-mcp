import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {compileLocalProjectDefinition} from '../scripts/local-project-definition.mjs';
import {resolveProjectPlan} from '../scripts/reference-plan.mjs';
function fixture(){
 const def={schemaVersion:1,assets:[{id:'a',family:'hinged',runDirectory:path.resolve('synthetic-a')},
   {id:'b',family:'movento',runDirectory:path.resolve('synthetic-b')}],
   layouts:[{sections:['a','a','b','a'],gapMm:25},{sections:['b','a'],gapMm:35}]};
 const register=(family,dir)=>({family,path:dir,file:{sha256:(family==='hinged'?'a':'b').repeat(64),bytes:10},
   panels:family==='hinged'?16:13,calculatedHoles:family==='hinged'?184:174,roots:family==='hinged'?1:3});
 let i=0;return {def,register,nextId:()=> 'layout-'+String(++i).repeat(32)};
}
test('local definition compiles multiple sections, repeated components and explicit layout gaps without exposing paths',()=>{
 const {def,register,nextId}=fixture(),{sources,projectPlans}=compileLocalProjectDefinition(def,register,nextId);
 assert.equal(sources.length,2);
 const [a,b]=projectPlans;
 assert.equal(a.panels,61);assert.equal(a.calculatedHoles,726);assert.equal(a.gapMm,25);
 assert.equal(b.panels,29);assert.equal(b.calculatedHoles,358);
 assert.deepEqual(resolveProjectPlan(a,sources).map(x=>x.family),['hinged','hinged','movento','hinged']);
 assert.equal(JSON.stringify(a).includes('synthetic-a'),false);
 for(const patch of [{panels:1},{components:a.components.map((c,i)=>i===1?{...c,componentId:'f'.repeat(64)}:c)},{components:a.components.map((c,i)=>i===1?{...c,id:'section-1'}:c)}])
   assert.throws(()=>resolveProjectPlan({...a,...patch},sources));
});
test('local definitions reject unknown, unused, duplicate or unbounded assets and invalid layouts',()=>{
 for(const change of [
   d=>d.assets.push({...d.assets[0]}),d=>d.assets[0].runDirectory='relative',
   d=>d.layouts[0].sections=['a','unknown'],d=>d.layouts[0].sections=['a','a','a','a','a'],
   d=>d.layouts[0].gapMm=0,d=>d.layouts[1]=structuredClone(d.layouts[0]),
   d=>{d.layouts.forEach(l=>l.sections=['a','a']);},d=>d.layouts[0].extra=true
 ]){
   const {def,register,nextId}=fixture();change(def);assert.throws(()=>compileLocalProjectDefinition(def,register,nextId));
 }
});
