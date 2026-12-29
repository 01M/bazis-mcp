import test from 'node:test';
import assert from 'node:assert/strict';
import {probeBundle,verifyProbeSources,hash,json} from '../scripts/joinery-probe.mjs';
import {parametric} from './helpers/joinery-review.mjs';

test('property: both joinery entries tolerate editor trivia but no token or literal changes',()=>{
  let state=8219;
  const next=()=>state=(Math.imul(1664525,state)+1013904223)>>>0;
  for (const mode of ['reference','f3d']) {
    const grant={mode,dir:'synthetic',authorizeLab:false,authorizeSave:false},cards=parametric(20);
    const bundle=probeBundle(grant,cards);
    for (const name of ['Run-JoineryProbe.js',...(mode==='f3d'?['edited/Inspect-Edited.js']:[])]) {
      const code=bundle[name].toString();
      assert.ok(code.trim().split('\n').length<=40);
      assert.ok(!code.includes('function runJoineryProbe'));
      const verify=text=>verifyProbeSources(grant,cards,key=>key===name?Buffer.from(text):bundle[key]);
      for(let i=0;i<8;i++) {
        const text='\uFEFF'+code.replaceAll('!==',' !== ').replace('const fs=', 'const fs = ')
          .split('\n').map((line,j)=>'\t'.repeat(1+next()%3)+line+(j%5?'\r\n':'\n')).join('');
        verify(text);
        for(const [from,to] of [[',50);',','+(51+next()%100)+');'],["'joinery-body.js'","'changed-body.js'"],
          [' !== ',' === '],['grant.dir','grant.mode'],['execution.CancelExecution();','']]) {
          assert.ok(text.includes(from));
          assert.throws(()=>verify(text.replace(from,to)),/Host source/);
        }
      }
    }
  }
});

test('a single changed body byte fails even if the manifest has a matching new digest',()=>{
  const grant={mode:'f3d',dir:'synthetic'},cards=parametric(22);
  for (const [name,key] of [['joinery-body.js','body'],['edited/joinery-body.js','editBody']]) {
    const bundle=probeBundle(grant,cards),manifest=json(bundle['manifest.json']);
    const verify=()=>verifyProbeSources(grant,cards,leaf=>bundle[leaf]);
    verify();
    bundle[name][0]^=1;
    assert.throws(verify,/Changed .*joinery-body/);
    manifest[key].sha256=hash(bundle[name]);
    bundle['manifest.json']=Buffer.from(JSON.stringify(manifest));
    assert.throws(verify,/Changed manifest/);
  }
});
