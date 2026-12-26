import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setImmediate as tick} from 'node:timers/promises';
import {mutationQueue} from '../scripts/mutation-evidence.mjs';
import {runMutationCatalog,mutationWorkers} from '../scripts/mutation-runner.mjs';
import {property,propertyAsync} from '../fixtures/property.mjs';

test('mutation capacity respects the hard ceiling and resource limits',()=>{
  const threshold=1536*1024*1024;
  assert.equal(mutationWorkers(undefined,2,threshold),2);
  assert.equal(mutationWorkers('2',2,threshold-1),1);
  assert.equal(mutationWorkers('1',16,threshold*4),1);
  assert.equal(mutationWorkers('2',1,threshold*4),1);
  property('mutation capacity',20,({int,pick})=>{
    assert.throws(()=>mutationWorkers(pick(['','0','1.5','-1',String(int(3,300))]),16,threshold*2),/must be/);
    assert.equal(mutationWorkers('2',int(2,64),int(0,threshold-1)),1);
  });
});

test('mutation queues stop assigning and drain the other copy on failure',async()=>{
  const started=[],finished=[];
  const schedule=mutationQueue([0,1],[0,1,2,3],async (worker,n)=>{
    started.push(n);
    if(!worker)throw Error('stop');
    await tick();finished.push(n);
  });
  await assert.rejects(schedule,/stop/);
  assert.deepEqual(started,[0,1]);
  assert.deepEqual(finished,[1]);
  await propertyAsync('isolated mutation workers',16,async({int,shuffle})=>{
    const copies=int(1,2),jobs=shuffle(Array.from({length:int(3,19)},(_,i)=>i));
    const active=new Set(),seen=[];
    await mutationQueue([0,1].slice(0,copies),jobs,async (worker,id)=>{
      assert.ok(!active.has(worker));active.add(worker);
      await tick();seen.push(id);active.delete(worker);
    });
    assert.deepEqual(seen.sort(),jobs.sort());
  });
});

test('source-only copies are isolated and wait for every baseline before edits',async t=>{
  const root=fs.mkdtempSync(join(tmpdir(),'mutation-queue-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const d of ['bridge','scripts','tests','fixtures','dist','node_modules'])fs.mkdirSync(join(root,d));
  const file='scripts/source.js',original='clean\r\n';
  fs.writeFileSync(join(root,file),original);
  const mutations=['a','b','c','d'].map(id=>[id,file,'suite','case',[['clean',id]]]);
  const dirs=new Set(),edits=[],lines=[];
  let baseline=0;
  const opts={workers:2,log:line=>lines.push(line),execute:async(_target,name,cwd)=>{
    dirs.add(cwd);
    assert.deepEqual(fs.readdirSync(cwd).sort(),['bridge','fixtures','scripts','tests']);
    const current=fs.readFileSync(join(cwd,file),'utf8');
    if(current===original){
      if(name)await tick();
      baseline++;
      return {status:0,log:'ok 1 - case'};
    }
    assert.equal(baseline,2);
    edits.push(current.trim());
    await tick();
    assert.equal(fs.readFileSync(join(cwd,file),'utf8'),current);
    return {status:1,log:'not ok 1 - case'};
  }};
  await runMutationCatalog(root,mutations,{...opts,checkOnly:true});
  assert.equal(dirs.size,0);
  await runMutationCatalog(root,mutations,opts);
  assert.equal(dirs.size,2);
  assert.equal(lines.at(-1),'Mutation integrity: 4/4 killed');
  assert.deepEqual(edits.sort(),['a','b','c','d']);
  assert.equal(fs.readFileSync(join(root,file),'utf8'),original);
  for(const dir of dirs)assert.ok(!fs.existsSync(dir));
  dirs.clear();
  await assert.rejects(runMutationCatalog(root,mutations,{...opts,execute:async(_,name,cwd)=>{
    dirs.add(cwd);
    assert.equal(fs.readFileSync(join(cwd,file),'utf8'),original);
    if(name)throw Error('filtered failure');
    await tick();
    return {status:0,log:'ok 1 - case'};
  }}),/filtered failure/);
  assert.equal(dirs.size,2);
  for(const dir of dirs)assert.ok(!fs.existsSync(dir));
});
