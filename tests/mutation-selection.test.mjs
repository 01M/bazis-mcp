import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {property} from '../fixtures/property.mjs';
import {mutations} from '../scripts/MutationIntegrity.mjs';
import {checkMutationBaselines,parseMutationArgs,selectMutations} from '../scripts/mutation-evidence.mjs';
import {runMutationCatalog} from '../scripts/mutation-runner.mjs';

const source='scripts/changed.mjs',suite='tests/changed.test.mjs';
const catalog=[
  ['keep',source,suite,'first',[['clean','one']]],
  ['other',source,suite,'second',[['clean','two']]],
  ['skip','scripts/another.mjs','tests/another.test.mjs','third',[['clean','three']]]
];
const ids=rows=>rows.map(([id])=>id);

test('long runtime baseline runs alone after all named controls',async()=>{
  const runtime='tests/measured-draft-runtime.test.mjs';
  for(let workers=1;workers<=4;workers++){
    const calls=[],targets=new Map([[runtime,new Set(['first','second'])],[suite,new Set(['third'])]]);
    let active=0;
    await checkMutationBaselines(targets,async(file,name)=>{
      active++;
      await new Promise(resolve=>setImmediate(resolve));
      if(file===runtime&&!name){
        assert.equal(active,1);
        assert.equal(calls.length,4);
      }
      calls.push([file,name]);
      active--;
      return {status:0,log:(name?[name]:[...targets.get(file)]).map((n,i)=>'ok '+(i+1)+' - '+n).join('\n')};
    },Array.from({length:workers},(_,i)=>i));
    assert.equal(calls.length,5);
    assert.deepEqual(calls.at(-1),[runtime,undefined]);
  }
});

test('mutation options reject invalid ranges, missing inputs, repeats and mixed modes',()=>{
  assert.deepEqual(parseMutationArgs([]),{});
  assert.deepEqual(parseMutationArgs(['--check-targets']),{checkOnly:true});
  for(let n=2;n<=16;n++)for(let k=1;k<=n;k++)
    assert.deepEqual(parseMutationArgs(['--shard',k+'/'+n]),{shard:{k,n}});
  for(const value of ['1','1/1','0/2','1/0','-1/4','17/17','2/17','2/04','01/2','1.0/2',
    '3/2',' 1/2','1/2\n','1//2','1/2/3','1/4x','1/4.0','1e1/16','1/2 '])
    assert.throws(()=>parseMutationArgs(['--shard',value]),/shard/);
  for(const invalid of [['--shard'],['--filter','['],['--file','./'],['--file','../foo'],['--file','/root'],
    ['--check-targets','--check-targets'],['--shard','1/2','--shard','2/2'],['--unknown','foo']])
    assert.throws(()=>parseMutationArgs(invalid));
  for(const flag of ['--filter','--file']){
    const option=[flag,'x'];
    for(const args of [[flag],[flag,' '],[flag,'--file'],[...option,...option],[...option,'extra']])
      assert.throws(()=>parseMutationArgs(args));
    for(const exclusive of [['--check-targets'],['--shard','1/2']]){
      assert.throws(()=>parseMutationArgs([...exclusive,...option]));
      assert.throws(()=>parseMutationArgs([...option,...exclusive]));
    }
  }
});

test('deterministic balanced shards cover the catalog exactly once',()=>{
  const check=(rows,n)=>{
    const before=ids(rows),seen=new Set(),sizes=[];
    for(let k=1;k<=n;k++){
      const get=()=>ids(selectMutations(rows,{shard:{k,n}}));
      const part=get();
      assert.deepEqual(part,get());
      sizes.push(part.length);
      for(const id of part){
        assert.ok(!seen.has(id),'repeated '+id);
        seen.add(id);
      }
    }
    assert.ok(Math.max(...sizes)-Math.min(...sizes)<=1);
    assert.deepEqual([...seen].sort(),before.slice().sort());
    assert.deepEqual(ids(rows),before);
  };
  assert.deepEqual(ids(selectMutations(catalog,{shard:{k:1,n:2}})),['keep','other']);
  check(catalog,2);
  const heavy=['measured-draft-runtime','joinery-controller','drawing-preflight'];
  const placements=heavy.map(file=>Array.from({length:6},(_,i)=>
    selectMutations(mutations,{shard:{k:i+1,n:6}}).filter(row=>row[2]==='tests/'+file+'.test.mjs').length));
  assert.equal(new Set(placements.map(counts=>counts.findIndex(Boolean))).size,3);
  assert.ok(placements.every(counts=>counts.filter(Boolean).length===1));
  const weighted=['light','joinery-controller','measured-draft-runtime','other']
    .map(file=>[file,source,'tests/'+file+'.test.mjs','control']);
  assert.equal(selectMutations(weighted,{shard:{k:1,n:2}})[0][0],'measured-draft-runtime');
  for(let n=2;n<=16;n++)check(mutations,n);
  property('mutation shard partition',64,({int,shuffle})=>{
    const groups=int(1,23);
    const rows=Array.from({length:int(1,180)},(_,i)=>['id-'+i,source,'test-'+int(1,groups)]);
    check(shuffle(rows),int(2,16));
  });
});

test('mutation filters match id, source or test and intersect exact paths',()=>{
  const select=(...args)=>ids(selectMutations(catalog,parseMutationArgs(args)));
  assert.deepEqual(select(),['keep','other','skip']);
  assert.deepEqual(select('--filter','^keep$|^skip$'),['keep','skip']);
  assert.deepEqual(select('--filter','^scripts/changed'),['keep','other']);
  assert.deepEqual(select('--filter','another\\.test'),['skip']);
  assert.deepEqual(select('--file',suite),['keep','other']);
  assert.deepEqual(select('--filter','^keep$','--file','.\\scripts\\changed.mjs'),['keep']);
  assert.deepEqual(select('--file',source,'--filter','^other$'),['other']);
  assert.throws(()=>select('--file','changed.mjs'),/No matching/);
  assert.throws(()=>select('--filter','first'),/No matching/);
  assert.throws(()=>select('--file',source,'--filter','^skip$'),/No matching/);
});

test('partial runs check every edit first and execute only selected controls and mutants',async t=>{
  const root=fs.mkdtempSync(join(tmpdir(),'mutation-selection-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const d of ['bridge','scripts','tests','fixtures'])fs.mkdirSync(join(root,d));
  for(const [,file] of catalog)fs.writeFileSync(join(root,file),'clean');
  const calls=[],lines=[];
  const execute=async(target,name,cwd)=>{
    assert.equal(target,suite);
    const text=fs.readFileSync(join(cwd,source),'utf8');
    calls.push([name,text]);
    return text==='clean'?{status:0,log:'ok 1 - first\nok 2 - second'}:
      {status:1,log:'not ok 1 - '+name};
  };
  const run=(rows,args)=>runMutationCatalog(root,rows,{
    ...parseMutationArgs(args),workers:4,execute,log:line=>lines.push(line)
  });
  const filtered=['--filter','^keep$'],sharded=['--shard','1/2'];
  for(const args of [filtered,sharded,['--file',source]]){
    const stale=structuredClone(catalog);
    stale[2][4]=[['missing','invalid']];
    await assert.rejects(run(stale,args),/ambiguous mutation target skip/);
    const duplicate=structuredClone(catalog);
    duplicate[2][0]='keep';
    await assert.rejects(run(duplicate,args),/duplicate mutation ID/);
  }
  await assert.rejects(run(catalog,['--filter','missing']),/No matching/);
  assert.deepEqual(calls,[]);
  await run(catalog,filtered);
  assert.deepEqual(calls,[['first','clean'],[undefined,'clean'],['first','one']]);
  assert.deepEqual(lines.slice(-2),['KILLED keep','Partial filtered mutation run: 1/1 killed of 3 catalog; full sharded CI required']);
  calls.length=0;
  await run(catalog,sharded);
  assert.deepEqual(calls,[['first','clean'],['second','clean'],[undefined,'clean'],['first','one'],['second','two']]);
  assert.deepEqual(lines.slice(-3),['KILLED keep','KILLED other','Mutation shard 1/2: 2/2 killed (catalog 3)']);
});
