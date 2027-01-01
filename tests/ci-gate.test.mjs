import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {docsOnly,validatedRun} from '../scripts/ci-gate.mjs';

const context = {event:'push',ref:'refs/heads/main',repo:'owner/repo',sha:'a'.repeat(40),runId:'12'};
const ok = {status:'completed',conclusion:'success'};
function evidence() {
  const repository = {full_name:context.repo};
  const run = {...ok,id:11,run_attempt:2,name:'CI',path:'.github/workflows/ci.yml',event:'push',
    head_branch:'validation/order',repository,head_repository:repository,head_sha:context.sha};
  const jobs = [
    'gate','test (26, 1)','test (26, 2)','test (22.14.0, 1)','test (22.14.0, 2)',
    'mutations (22.14.0, 1)','mutations (22.14.0, 2)','mutations (22.14.0, 3)','mutations (22.14.0, 4)',
    'mutations (22.14.0, 5)','mutations (22.14.0, 6)','mutations (26, 5)','mutations (26, 6)',
    'mutations (26, 1)','mutations (26, 2)','mutations (26, 3)','mutations (26, 4)'
  ].map(name=>({...ok,name,run_id:11,run_attempt:2,
    labels:[name==='gate'?'ubuntu-latest':'windows-latest'],head_sha:context.sha,
    steps:[{...ok,name:'Set up job'},{...ok,name:name==='gate'?'Check changed paths and exact validation evidence':
      name.startsWith('test')?'Run full tests':'Run source-only mutations'}]}));
  return {run,jobs};
}
function verify({run,jobs},params=context) {
  const paths = [];
  const result = validatedRun(params,path=>{
    paths.push(path);
    return paths.length===1 ? {total_count:1,workflow_runs:[run]} : {total_count:jobs.length,jobs};
  });
  return {result,paths};
}

test('reuse requires all sixteen exact successful Windows jobs in one validation attempt on main',()=>{
  const {result,paths} = verify(evidence());
  assert.equal(result,11);
  assert.deepEqual(paths,['repos/owner/repo/actions/workflows/ci.yml/runs?event=push&head_sha='+context.sha+'&per_page=100',
    'repos/owner/repo/actions/runs/11/attempts/2/jobs?per_page=100']);
  for (const change of [{event:'pull_request'},{event:'workflow_dispatch'},{ref:'refs/heads/validation/order'}])
    assert.deepEqual(verify(evidence(),{...context,...change}),{result:undefined,paths:[]});
  for (const delta of [{head_sha:'b'.repeat(40)},{name:'Other'},{event:'pull_request'},{path:'other.yml'},
    {id:12},{id:0},{run_attempt:0},{run_attempt:1.5},
    {head_branch:'main'},{repository:{full_name:'x/y'}},{head_repository:{full_name:'fork/repo'}},
    {status:'queued'},{conclusion:'failure'}]) {
    const data=evidence();
    Object.assign(data.run,delta);
    assert.equal(verify(data).result,undefined);
  }
  const {run,jobs}=evidence();
  // Internally consistent evidence for another commit must never authorize this push.
  assert.equal(verify({run,jobs},{...context,sha:'b'.repeat(40)}).result,undefined);
  for (let i=1;i<jobs.length;i++) {
    const step = jobs[i].steps[1];
    for (const delta of [{name:'other'},{run_attempt:1},{run_id:10},{head_sha:'b'.repeat(40)},
      {labels:['ubuntu-latest']},{labels:'windows-latest'},{steps:[]},
      {steps:[{...ok,name:i<=4?'Run source-only mutations':'Run full tests'}]},
      {steps:[{...step,conclusion:'skipped'}]},{steps:[{...step,status:'in_progress'}]},
      {steps:[step,step]},{steps:[{...step,conclusion:'failure'}]},
      {status:'in_progress'},{conclusion:'skipped'},{conclusion:'failure'}]) {
      const data=evidence();
      Object.assign(data.jobs[i],delta);
      assert.equal(verify(data).result,undefined,jobs[i].name+' '+JSON.stringify(delta));
    }
    const data=evidence();
    data.jobs.splice(i,1);
    assert.equal(verify(data).result,undefined);
    data.jobs.push(data.jobs[1]);
    assert.equal(verify(data).result,undefined);
  }
  assert.equal(verify({run,jobs:[...jobs,jobs[1]]}).result,undefined);
  assert.equal(verify({run,jobs:[{...jobs[0],name:'unknown'},...jobs.slice(1)]}).result,undefined);
  assert.equal(verify({run,jobs:[{...jobs[0],conclusion:'skipped'},...jobs.slice(1)]}).result,undefined);
  assert.equal(validatedRun(context,()=>{throw Error('API unavailable');}),undefined);
  for (const workflow_runs of [[run],[run,{...run,id:13,conclusion:'failure'}]]) {
    // Both a truncated listing and a later failure rule out the older complete run.
    assert.equal(validatedRun(context,path=>path.includes('/attempts/')?
      {total_count:jobs.length,jobs}:{total_count:2,workflow_runs}),undefined);
  }
  assert.equal(validatedRun(context,path=>path.includes('/attempts/')?
    {total_count:jobs.length+1,jobs}:{total_count:1,workflow_runs:[run]}),undefined);
});

test('property: shuffled matrix evidence cannot borrow a job from another attempt',()=>{
  property('ci-shuffled-attempts',64,({int,shuffle})=>{
    const {run,jobs}=evidence();
    const data={run,jobs:shuffle(jobs)};
    assert.equal(verify(data).result,run.id);
    data.jobs[int(0,jobs.length-1)].run_attempt += int(1,5);
    assert.equal(verify(data).result,undefined);
  });
});

test('docs shortcut requires a complete nonempty diff of ordinary Markdown paths',()=>{
  const entry=(name,mode='100644 100644',status='M')=>':'+mode+' abc1234 000def0 '+status+'\0'+name+'\0';
  const docs=entry('NEXT_SESSION.md')+entry('docs/archive/replay.md','000000 100644','A')+
    entry('docs/старый файл.md','100644 000000','D');
  assert.equal(docsOnly(docs),true);
  for(const raw of ['',docs.slice(0,-1),entry('scripts/tool.md'),entry('tests/file.md'),
    entry('fixtures/example.md'),entry('.github/workflows/test.md'),entry('docs/link.md','100644 120000'),
    entry('old.js','100644 000000','D')+entry('new.md','000000 100644','A')])
    assert.equal(docsOnly(raw),false);
  property('ci-mixed-paths',48,({pick,int})=>{
    const others=pick(['src/x.ts','.github/workflows/ci.yml','a.md\nb.js','docs/image.png','package.json','README.md.js']);
    assert.equal(docsOnly(docs.repeat(int(0,100))+entry(others)+docs.repeat(int(0,100))),false);
  });
});
