import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {property} from '../fixtures/property.mjs';
import {shardArgs,testFiles,testShards,suiteCosts} from '../scripts/Run-Tests.mjs';

test('test shard discovery and ranges are strict',t=>{
  for(let n=2;n<=8;n++)for(let k=1;k<=n;k++)
    assert.deepEqual(shardArgs(['--shard',k+'/'+n]),{k,n});
  for(const value of ['1/1','0/2','2/1','3/2','1/9','01/2','1/02','1/2 ','1/2\n','2.0/3'])
    assert.throws(()=>shardArgs(['--shard',value]));
  for(const args of [[],['--shard'],['--x','1/2'],['--shard','1/2','1/2']])assert.throws(()=>shardArgs(args));
  const root=fs.mkdtempSync(join(tmpdir(),'test-shard-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(join(root,'tests/sub/deep'),{recursive:true});
  for(const file of ['tests/sub/deep/a.test.mjs','tests/z.test.mjs','tests/helper.mjs','native.test.mjs'])
    fs.writeFileSync(join(root,file),'');
  assert.deepEqual(testFiles(root),['tests/sub/deep/a.test.mjs','tests/z.test.mjs']);
});

test('test shards cover every file exactly once with stable balanced membership',()=>{
  const files=testFiles();
  const check=(input,n)=>{
    const parts=testShards(input,n);
    assert.equal(parts.length,n);
    assert.ok(parts.every(part=>part.length));
    assert.deepEqual(parts.flat().sort(),[...input].sort());
    assert.deepEqual(parts,testShards([...input].reverse(),n));
  };
  for(let n=2;n<=8;n++)check(files,n);
  const loads=testShards(files,2).map(part=>part.reduce((s,f)=>s+1+(suiteCosts[f.slice(6,-9)]??0),0));
  assert.ok(Math.abs(loads[0]-loads[1])<=1);
  assert.throws(()=>testShards(['a','a'],2));
  assert.throws(()=>testShards(['a'],2));
  property('test shard partition',64,({int,shuffle})=>{
    const n=int(2,8);
    check(shuffle(files).slice(0,int(n,files.length)),n);
  });
});
