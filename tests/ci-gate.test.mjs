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
  const jobs = ['gate','test (26)','test (22.14.0)'].map(name=>({...ok,name,run_id:11,run_attempt:2,
    labels:[name==='gate'?'ubuntu-latest':'windows-latest'],head_sha:context.sha,
    steps:[{...ok,name:'Run full tests and source-only mutations'}]}));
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

test('reuse requires both exact successful Windows jobs in one validation attempt on main',()=>{
  const {result,paths} = verify(evidence());
  assert.equal(result,11);
  assert.deepEqual(paths,['repos/owner/repo/actions/workflows/ci.yml/runs?event=push&head_sha='+context.sha+'&per_page=100',
    'repos/owner/repo/actions/runs/11/attempts/2/jobs?per_page=100']);
  for (const change of [{event:'pull_request'},{event:'workflow_dispatch'},{ref:'refs/heads/validation/order'}])
    assert.deepEqual(verify(evidence(),{...context,...change}),{result:undefined,paths:[]});
  for (const delta of [{head_sha:'b'.repeat(40)},{name:'Other'},{event:'pull_request'},{path:'other.yml'},
    {id:12},{head_branch:'main'},{repository:{full_name:'x/y'}},{head_repository:{full_name:'fork/repo'}},
    {status:'queued'},{conclusion:'failure'}]) {
    const data=evidence();
    Object.assign(data.run,delta);
    assert.equal(verify(data).result,undefined);
  }
  for (const i of [1,2]) {
    for (const delta of [{name:'other'},{run_attempt:1},{run_id:10},{head_sha:'b'.repeat(40)},
      {labels:['ubuntu-latest']},{steps:[]},{steps:[{...ok,name:'Run full tests and source-only mutations',conclusion:'skipped'}]},
      {status:'in_progress'},{conclusion:'skipped'},{conclusion:'failure'}]) {
      const data=evidence();
      Object.assign(data.jobs[i],delta);
      assert.equal(verify(data).result,undefined);
    }
    const data=evidence();
    data.jobs.splice(i,1);
    assert.equal(verify(data).result,undefined);
    data.jobs.push(data.jobs[1]);
    assert.equal(verify(data).result,undefined);
  }
  const {run,jobs}=evidence();
  assert.equal(validatedRun(context,()=>{throw Error('API unavailable');}),undefined);
  assert.equal(validatedRun(context,()=>({total_count:2,workflow_runs:[run]})),undefined);
  assert.equal(validatedRun(context,()=>({total_count:2,workflow_runs:[run,{...run,id:13,conclusion:'failure'}]})),undefined);
  assert.equal(validatedRun(context,path=>path.includes('/attempts/')?
    {total_count:4,jobs}:{total_count:1,workflow_runs:[run]}),undefined);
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
