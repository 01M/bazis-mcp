import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {equivalent} from '../scripts/reference-plan.mjs';
import {property} from '../fixtures/property.mjs';

const composition=readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
const probe=readFileSync(new URL('../bridge/dowel-calibration-probe.js',import.meta.url),'utf8');
const start=composition.indexOf('function compositionMeshEvidence'),end=composition.indexOf('function runNativeComposition');
assert.ok(start>=0&&end>start);
const hash=s=>createHash('sha256').update(s).digest('hex');
const ctx={productPlanner:{equivalent},objectTypeChecker:{ObjectIsFastener:o=>o.kind==='fastener'}};
vm.runInNewContext(composition.slice(start,end)+'\n'+probe,ctx);
const point=(x,y,z)=>({x,y,z});
const object=(n=0,holes=2,color=123,delta=0)=>({
 kind:'fastener',Name:'Шкант 8х30',List:false,Holes:{Count:holes},
 TriListsCount:n?1:0,TriCount:()=>n,TriLists:n?[{Count:n,
  Material:{MaterialName:'Wood',DiffuseColor:color,Path:''},
  Triangles:Array.from({length:n},(_,i)=>({Vertex1:point(i,0,0),Vertex2:point(i+1,0,0),Vertex3:point(i,1,delta)}))}]:[]
});
const read=o=>ctx.dowelNativeRepresentation(o,hash);

test('drilling-only native dowels retain exact source representation; missing definitions and mesh changes fail closed',()=>{
 const empty=read(object());
 assert.equal(empty.kind,'native-drilling-only');
 assert.equal(empty.mesh.triangles,0);assert.equal(empty.mesh.rawBounds,null);
 assert.equal(empty.holeDefinitionCount,2);
 assert.doesNotThrow(()=>ctx.verifyDowelRepresentation(read(object()),empty));
 const solid=read(object(1));
 assert.equal(solid.kind,'native-solid-mesh');
 assert.throws(()=>ctx.verifyDowelRepresentation(empty,solid),/representation differs/);
 assert.throws(()=>ctx.verifyDowelRepresentation(solid,empty),/representation differs/);
 assert.throws(()=>ctx.verifyDowelRepresentation(read(object(1,2,456)),solid),/representation differs/);
 assert.throws(()=>ctx.verifyDowelRepresentation(read(object(1,2,123,1)),solid),/representation differs/);
 assert.throws(()=>ctx.verifyDowelRepresentation(read(object(0,1)),empty),/representation differs/);
 for(const bad of [object(0,0),object(0,65),{...object(),Name:'other'}, {...object(),List:true},{...object(),kind:'panel'}])
  assert.throws(()=>read(bad),/Expected native dowel/);
 assert.throws(()=>read({...object(1),TriCount:()=>2}),/triangle total/);
});
test('property: dowel representation preserves empty or nonempty native mesh across copies and rejects coherent metadata and geometry changes',()=>{
 property('dowel-representation',96,r=>{
  const n=r.int(0,4),holes=r.int(1,12),color=r.int(1,100000),delta=r.int(0,5);
  const a=read(object(n,holes,color,delta)),b=read(object(n,holes,color,delta));
  assert.equal(a.kind,n?'native-solid-mesh':'native-drilling-only');
  assert.equal(a.mesh.triangles,n);assert.equal(a.holeDefinitionCount,holes);
  assert.doesNotThrow(()=>ctx.verifyDowelRepresentation(b,a));
  assert.throws(()=>ctx.verifyDowelRepresentation(read(object(n,holes+1,color,delta)),a),/representation differs/);
  assert.throws(()=>ctx.verifyDowelRepresentation(read(object(n?0:1,holes,color,delta)),a),/representation differs/);
  if(n)assert.throws(()=>ctx.verifyDowelRepresentation(read(object(n,holes,color,delta+1)),a),/representation differs/);
 });
});
