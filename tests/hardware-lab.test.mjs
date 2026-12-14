import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('unprepared catalog probe fails before native access or mutation',()=>{
 const script=readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8');
 assert.throws(()=>runInNewContext(script,{require:()=>({})}),/Prepare hardware laboratory first/);
});
