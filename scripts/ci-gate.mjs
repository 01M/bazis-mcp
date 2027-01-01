// An incomplete diff or incomplete Actions evidence always costs a full matrix.
import {execFileSync} from 'node:child_process';
import {appendFileSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const shaPattern = /^[0-9a-f]{40}$/;
const success = row => row?.status === 'completed' && row.conclusion === 'success';
const windows = ['22.14.0','26'].flatMap(node => [
  ...[1,2].map(shard => ['test ('+node+', '+shard+')','Run full tests']),
  ...[1,2,3,4,5,6].map(shard => ['mutations ('+node+', '+shard+')','Run source-only mutations'])
]);

export function docsOnly(raw) {
  // git diff --raw -z --no-renames represents both sides of a rename.
  const fields = raw.split('\0');
  if (fields.pop() !== '' || !fields.length || fields.length % 2) return false;
  for (let i = 0; i < fields.length; i += 2) {
    if (!/^:(100644|000000) (100644|000000) [0-9a-f]+ [0-9a-f]+ [AMD]$/.test(fields[i]) ||
        !/^(?:docs\/(?:[^/]+\/)*)?[^/]+\.md$/.test(fields[i+1])) return false;
  }
  return true;
}

export function matchesRun(run, repo, sha) {
  return Number.isSafeInteger(run?.id) && run.id > 0 &&
    Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0 &&
    run.event === 'push' && run.name === 'CI' && run.path === '.github/workflows/ci.yml' &&
    run.repository?.full_name === repo && run.head_repository?.full_name === repo &&
    shaPattern.test(sha) && run.head_sha === sha;
}

// The attempt endpoint must contain exactly the gate and the sixteen Windows jobs.
export function fullMatrix(run, {jobs,total_count}) {
  if (!Array.isArray(jobs) || total_count !== jobs.length || jobs.length !== 17 ||
      !jobs.every(success) || jobs.some(job => job.run_id !== run.id ||
        job.run_attempt !== run.run_attempt || job.head_sha !== run.head_sha)) return false;
  const byName = new Map(jobs.map(job => [job.name,job]));
  if (!byName.has('gate')) return false;
  for (const [name,step] of windows) {
    const job = byName.get(name);
    if (!Array.isArray(job?.labels) || !job.labels.includes('windows-latest') ||
        !Array.isArray(job.steps)) return false;
    const steps = job.steps.filter(s => s?.name === step);
    if (steps.length !== 1 || !success(steps[0])) return false;
  }
  return true;
}

export function validatedRun({repo,sha,ref,event,runId}, api) {
  if (event !== 'push' || ref !== 'refs/heads/main' || !shaPattern.test(sha)) return;
  try {
    const base = 'repos/'+repo+'/actions/';
    const page = api(base+'workflows/ci.yml/runs?event=push&head_sha='+sha+'&per_page=100');
    if (page.total_count !== page.workflow_runs.length) return;
    // Never combine jobs from different runs or fall back past a failed candidate.
    const run = page.workflow_runs.filter(r => r.head_branch?.startsWith('validation/'))
      .sort((a,b) => b.id-a.id)[0];
    if (!matchesRun(run,repo,sha) || run.id === Number(runId) || !success(run)) return;
    const attempt = api(base+'runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
    if (fullMatrix(run,attempt)) return run.id;
  } catch {
    console.log('Actions evidence unavailable. Running full matrix.');
  }
}

function decide() {
  const {GITHUB_EVENT_NAME:event,GITHUB_REF:ref,GITHUB_SHA:sha,GITHUB_REPOSITORY:repo,
    GITHUB_EVENT_PATH,GITHUB_RUN_ID:runId} = process.env;
  const payload = JSON.parse(readFileSync(GITHUB_EVENT_PATH,'utf8'));
  const before = event === 'push' ? payload.before : payload.pull_request?.base.sha;
  if (shaPattern.test(before) && !/^0+$/.test(before) && shaPattern.test(sha)) {
    const range = [before,sha,'--'];
    let diff;
    try {
      diff = execFileSync('git',['diff','--raw','-z','--no-renames',...range],{encoding:'utf8'});
    } catch {
      return 'full';
    }
    if (docsOnly(diff)) {
      execFileSync('git',['diff','--check',...range],{stdio:'inherit'});
      console.log('Markdown only. Checked whitespace and conflict markers.');
      return 'docs';
    }
  }
  const id = validatedRun({repo,sha,ref,event,runId}, path =>
    JSON.parse(execFileSync('gh',['api',path],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','ignore']})));
  if (!id) return 'full';
  console.log('Reusing CI validation '+id+' for '+sha+' on Windows Node 22.14.0 and 26.');
  return 'reuse';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = decide();
  console.log('CI mode = '+mode);
  appendFileSync(process.env.GITHUB_OUTPUT,'mode='+mode+'\n');
}
