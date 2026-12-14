import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {equivalent} from '../scripts/reference-plan.mjs';
const sandbox={};vm.runInNewContext(fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8'),sandbox);
test('independent section placement uses actual envelopes and exact clearance',()=>{
  const b=[{min:[100,-10,-20],max:[900,2500,380]},{min:[-40,20,10],max:[800,700,460]}];
  const p=JSON.parse(JSON.stringify(sandbox.compositionLayout(b,20)));
  assert.deepEqual(p,{shifts:[[-100,10,20],[860,-20,-10]],size:[1660,2510,450]});
  assert.throws(()=>sandbox.compositionLayout(b,0),/scope|layout/i);
  assert.throws(()=>sandbox.compositionLayout([b[0],{min:[0,0,0],max:[0,10,10]}],20),/envelope/);
});

function snapshots(){
  const original={panels:1,envelope:{min:[0,0,0],max:[100,100,100]},rows:[
    {id:'0',parent:null,kind:'block',name:'A',identity:['assembly'],flags:{UseInDocs:true}},
    {id:'0/0',parent:'0',kind:'panel',name:'Side',identity:['panel'],size:[100,100,16]},
    {id:'0/1',parent:'0',kind:'fastener',name:'Fitting',identity:['fitting'],size:[10,10,10]},
    {id:'1',parent:null,kind:'block',name:'B',identity:['other']}
  ],bores:[{panel:'0/0',fitting:'0/1',position:[10,5,0],diameterMm:5,depthMm:10},
    {panel:'0/0',fitting:'0/1',position:[20,5,0],diameterMm:5,depthMm:10}]};
  const actual=structuredClone(original);
  const rename={'0':'1','0/0':'1/1','0/1':'1/0','1':'0'};
  actual.rows=actual.rows.map(r=>({...r,id:rename[r.id],parent:r.parent===null?null:rename[r.parent]})).sort((a,b)=>a.id.localeCompare(b.id));
  actual.bores=actual.bores.map(h=>({...h,panel:rename[h.panel],fitting:rename[h.fitting]})).reverse();
  return {original,actual};
}
test('composition comparison permits native sibling order and bore enumeration changes only',()=>{
  const {original,actual}=snapshots();
  assert.equal(sandbox.compareCompositionComponent(original,actual,equivalent),null);
  actual.bores[0].position[0]+=0.0002;
  assert.equal(sandbox.compareCompositionComponent(original,actual,equivalent),null);
  actual.bores[0].position[0]+=0.02;
  assert.match(sandbox.compareCompositionComponent(original,actual,equivalent).field,/^bore\./);
});
test('composition comparison detects geometry, identity, hierarchy and lost machining',()=>{
  for(const change of [
    c=>{c.rows.find(r=>r.kind==='panel').size[0]+=1;},
    c=>{c.rows.find(r=>r.kind==='fastener').identity[0]=null;},
    c=>{c.rows.find(r=>r.kind==='panel').parent='0';},
    c=>{c.bores.pop();},
    c=>{c.bores[0].fitting='0';}
  ]){
    const {original,actual}=snapshots();change(actual);
    assert.ok(sandbox.compareCompositionComponent(original,actual,equivalent));
  }
});

test('native composition retains MOVENTO as source document without changing project layout order',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  const worker=fs.readFileSync(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
  const prep=fs.readFileSync(new URL('../scripts/Prepare-ProjectWorker.mjs',import.meta.url),'utf8');
  assert.match(runtime,/baseIndex=1,importIndex=0/);
  assert.match(runtime,/LoadFileIntoCurrentModel\(g\.sources\[importIndex\]\.copy,model\)/);
  assert.match(runtime,/verify\(g\.filename,g\.sources\[baseIndex\]\.file\)/);
  assert.doesNotMatch(runtime,/verify\(g\.filename,g\.sources\[0\]\.file\)/);
  assert.match(worker,/const copy=i===1\?filename/);
  assert.match(worker,/bytes\(grant\.initialModel,grant\.sources\[1\]\.file\)/);
  assert.match(prep,/const first=read\(sources\[1\]\.path/);
  assert.match(prep,/const sources=\[select\('hinged',hingedDir\),select\('movento',moventoDir\)\]/);
});
