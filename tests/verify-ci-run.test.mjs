import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {testFiles,testShards} from '../scripts/Run-Tests.mjs';
import {matrixTotals,optionsFor,selectRuns,testTotals,verifyCi} from '../scripts/Verify-CiRun.mjs';

const sha='a'.repeat(40),repo='owner/repo',options={sha,repo,checkMain:true,catalog:true};
const ids=['a','b','c','d','e','f','g','h','i','j','k','l'];
const summary={tests:21,pass:21,fail:0,skipped:0};
const stamp='2026-01-02T03:04:05.1234567Z ';
const tap=['tests 21','pass 21','fail 0','cancelled 0','skipped 0','todo 0'].map(s=>stamp+'# '+s).join('\r\n');
const spec=tap.replaceAll('# ','\x1b[34mℹ ').replaceAll('\r\n','\x1b[0m\n');
const ok={status:'completed',conclusion:'success'};
const repository={full_name:repo};
const validation={...ok,id:11,run_attempt:2,event:'push',name:'CI',path:'.github/workflows/ci.yml',
  repository,head_repository:repository,head_sha:sha,head_branch:'validation/topic'};
const main={...validation,id:12,head_branch:'main',run_attempt:1};
const page=(...runs)=>({workflow_runs:runs,total_count:runs.length});

function matrix() {
  const logs=new Map(),files=testFiles();
  for(const node of ['22.14.0','26'])testShards(files,2).forEach((part,i)=>{
    logs.set('test ('+node+', '+(i+1)+')',(node==='26'?spec:tap)+'\n'+stamp+
      'Test shard '+(i+1)+'/2: '+part.length+' files (catalog '+files.length+')');
  });
  for (const node of ['22.14.0','26']) for (let k=1;k<=6;k++) {
    logs.set('mutations ('+node+', '+k+')',[
      stamp+'KILLED '+ids[2*k-1],stamp+'KILLED '+ids[2*k-2],
      stamp+'Mutation shard '+k+'/6: 2/2 killed (catalog 12)'
    ].join('\n'));
  }
  return logs;
}

test('verification CLI validates identity, timeout and independent switches',()=>{
  assert.deepEqual(optionsFor([],()=>sha),{sha,repo:'01M/bazis-mcp',wait:false,
    catalog:false,checkMain:false,timeoutSec:600});
  assert.deepEqual(optionsFor(['--sha',sha.toUpperCase(),'--repo',repo,'--check-main',
    '--catalog','--wait','--timeout-sec','30']),{...options,wait:true,timeoutSec:30});
  for (const bad of [['--repo','owner/..'],['--repo','org/r?q'],['--repo','x/y/z'],['--sha','a'],
    ['--sha','g'.repeat(40)],['--catalog','--catalog'],['--repo'],['--write'],['--timeout-sec','0'],
    ['--timeout-sec','-1'],['--timeout-sec','0.5'],['--timeout-sec','1e3'],['main']])
    assert.throws(()=>optionsFor(bad,()=>sha));
});

test('test logs require complete unique passing TAP or spec totals',()=>{
  assert.deepEqual(testTotals(tap),summary);
  assert.deepEqual(testTotals(spec),summary);
  for (const bad of [tap+'\n# tests 21',tap.replace('pass 21','pass 20'),tap.replaceAll('21','0'),
    ...['fail','skipped','cancelled','todo'].flatMap(k=>[tap.replace(k+' 0',k+' 1'),tap.replace(k+' 0','')])])
    assert.throws(()=>testTotals(bad));
});

test('each runtime must kill exactly the catalog once across its six distinct shards',()=>{
  const totals={...summary,tests:42,pass:42,mutationsKilled:12};
  assert.deepEqual(matrixTotals(matrix(),ids),{node22:totals,node26:totals,catalogCount:12,allCatalogIdsMatched:true});
  assert.equal(matrixTotals(matrix()).allCatalogIdsMatched,null);
  for (const local of [ids.slice(1),[...ids,'extra'],[...ids,'a']])
    assert.throws(()=>matrixTotals(matrix(),local));
  for(const node of ['22.14.0','26'])for(const k of [1,2]){
    const name='test ('+node+', '+k+')';
    for(const pattern of [/catalog \d+/,/\d+ files/,/Test shard \d/,/skipped 0/,/todo 0/,/cancelled 0/,/fail 0/]){
      const logs=matrix();
      logs.set(name,logs.get(name).replace(pattern,m=>m.replace(/\d+/,'9999')));
      assert.throws(()=>matrixTotals(logs,ids));
    }
  }
  const key='mutations (26, 4)';
  for (const [from,to] of [['4/6','3/6'],['2/2','1/2'],['2/2','2/3'],['catalog 12','catalog 9'],
    ['KILLED h','KILLED a'],['KILLED h',''],['KILLED h','KILLED extra'],['KILLED h','KILLED h\nKILLED x']]) {
    const logs=matrix();
    logs.set(key,logs.get(key).replace(from,to));
    assert.throws(()=>matrixTotals(logs,ids));
  }
  property('ci independent shard coverage',64,({pick,int,shuffle})=>{
    const logs=new Map(shuffle([...matrix()]));
    const node=pick(['22.14.0','26']),k=int(1,6),name='mutations ('+node+', '+k+')';
    const id=ids[2*k-int(1,2)];
    logs.set(name,logs.get(name).replace('KILLED '+id,'KILLED '+pick(['foreign',ids[(2*k)%12]])));
    assert.throws(()=>matrixTotals(logs,shuffle(ids)));
  });
});

test('the latest validation and main must be successful exact CI pushes',()=>{
  assert.deepEqual(selectRuns(page(main,validation),options),{validation,main});
  assert.equal(selectRuns(page(validation),options),undefined);
  assert.equal(selectRuns(page({...validation,status:'in_progress'},main),options),undefined);
  assert.throws(()=>selectRuns({...page(validation),total_count:3},options));
  for (const run of [validation,main]) for (const change of [{head_sha:'b'.repeat(40)},
    {event:'pull_request'},{repository:{full_name:'x/y'}},{conclusion:'failure'},{run_attempt:0}])
    assert.throws(()=>selectRuns(page(validation,main,{...run,id:17,...change}),options));
});

// Model the run, attempt-specific job and raw job log endpoints without a network.
function fixture(reuse=true) {
  const responses=new Map();
  const runs='actions/workflows/ci.yml/runs?event=push&head_sha='+sha+'&per_page=100';
  responses.set(runs,page(main,validation));
  responses.set('git/matching-refs/heads/validation/',[{ref:'refs/heads/validation/topic'}]);
  function add(run,skip) {
    const logs=skip?new Map([['test',null],['mutations',null]]):matrix();
    logs.set('gate',skip?stamp+'Reusing CI validation 11 for '+sha+' on Windows Node 22.14.0 and 26.\nCI mode = reuse':'CI mode = full');
    const jobs=Array.from(logs,([name,raw],i)=>{
      const id=run.id*100+i;
      if (raw) responses.set('actions/jobs/'+id+'/logs',raw);
      return {...ok,id,name,run_id:run.id,run_attempt:run.run_attempt,head_sha:sha,
        conclusion:raw?'success':'skipped',labels:[name==='gate'?'ubuntu-latest':'windows-latest'],
        started_at:'2026-01-02T03:04:00Z',completed_at:name==='gate'?'2026-01-02T03:04:05Z':'2026-01-02T03:06:30Z',
        steps:[{...ok,name:name.startsWith('test')?'Run full tests':'Run source-only mutations'}]};
    });
    responses.set('actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100',{jobs,total_count:jobs.length});
    return jobs;
  }
  const jobs=add(validation,false),mainJobs=add(main,reuse);
  function api(path) {
    assert.ok(responses.has(path),'Unexpected request '+path);
    return responses.get(path);
  }
  return {api,responses,jobs,mainJobs,runs};
}

test('read-only report binds main reuse to the validation ID and SHA or verifies another full matrix',async()=>{
  const totals={...summary,tests:42,pass:42,mutationsKilled:12};
  for (const reuse of [true,false]) {
    const {api}=fixture(reuse);
    assert.deepEqual(await verifyCi(options,api,ids),{ok:true,sha,validationRunId:11,runAttempt:2,
      node22:totals,node26:totals,catalogCount:12,allCatalogIdsMatched:true,mainRunId:12,
      mainMode:reuse?'reuse':'full',staleValidationBranches:['validation/topic'],durationSec:150});
  }
  for (const change of [
    f=>f.jobs[0].run_attempt--,f=>f.jobs[1].steps.length=0,f=>f.mainJobs[0].conclusion='failure',
    f=>f.jobs[1].id=f.jobs[0].id,f=>f.mainJobs[0].head_sha='b'.repeat(40),
    ...[['validation 11','validation 13'],[sha,'b'.repeat(40)],['reuse','docs']].map(([from,to])=>f=>{
      const key='actions/jobs/1202/logs';
      f.responses.set(key,f.responses.get(key).replace(from,to));
    })
  ]) {
    const f=fixture();
    change(f);
    await assert.rejects(verifyCi(options,f.api,ids));
  }
  const full=fixture(false);
  full.mainJobs[0].steps[0].conclusion='skipped';
  await assert.rejects(verifyCi(options,full.api,ids));
});

test('polling backs off while a push is missing or active, never past a terminal failure',async()=>{
  const {runs,api}=fixture();
  const delays=[],queue=[page(),...Array(3).fill(page({...validation,status:'queued'}))];
  const read=path=>path===runs&&queue.length?queue.shift():api(path);
  const report=await verifyCi({...options,wait:true,checkMain:false},read,ids,ms=>delays.push(ms));
  assert.deepEqual(delays,[3000,6000,12000,15000]);
  assert.equal(report.mainRunId,null);
  await assert.rejects(verifyCi(options,()=>page(),ids),/not completed/);
  await assert.rejects(verifyCi({...options,wait:true},()=>page({...validation,conclusion:'cancelled'}),ids),
    /cancelled/);
});
