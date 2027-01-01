// Read-only evidence for the latest validation push at one exact revision.
import {execFile,execFileSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {parseArgs,promisify,stripVTControlCharacters} from 'node:util';
import {testFiles,testShards} from './Run-Tests.mjs';
import {fullMatrix,matchesRun} from './ci-gate.mjs';

function check(condition,message) {
  if (!condition) throw Error(message);
}

export function optionsFor(args,head=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()) {
  const string={type:'string'},flag={type:'boolean'};
  const {values,tokens}=parseArgs({args,tokens:true,options:{
    sha:string,repo:string,wait:flag,'check-main':flag,catalog:flag,'timeout-sec':string
  }});
  check(new Set(tokens.map(t=>t.name)).size===tokens.length,'Duplicate option');
  const sha=values.sha??head(),repo=values.repo??'01M/bazis-mcp',timeout=values['timeout-sec']??'600';
  check(/^[0-9a-f]{40}$/i.test(sha),'Expected a 40-hex commit SHA');
  check(/^[a-z0-9][a-z0-9-]*\/(?!\.{1,2}$)[a-z0-9_.-]+$/i.test(repo),'Expected owner/name');
  check(/^[1-9]\d*$/.test(timeout)&&Number.isSafeInteger(Number(timeout)*1000),'Invalid timeout');
  return {sha:sha.toLowerCase(),repo,wait:!!values.wait,checkMain:!!values['check-main'],
    catalog:!!values.catalog,timeoutSec:Number(timeout)};
}

function lines(raw) {
  return stripVTControlCharacters(raw).split(/\r?\n/).map(line=>
    line.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /,'').trimEnd());
}

function one(rows,pattern,label) {
  const matches=rows.filter(line=>pattern.test(line));
  check(matches.length===1,'Missing or ambiguous '+label);
  return matches[0].match(pattern);
}

// Node 22 emits TAP, while newer runners can default to the spec reporter.
export function testTotals(raw) {
  const rows=lines(raw);
  const count=key=>Number(one(rows,new RegExp('^(?:#|ℹ) '+key+' (\\d+)$'),key)[1]);
  const tests=count('tests'),pass=count('pass'),fail=count('fail'),skipped=count('skipped');
  check(Number.isSafeInteger(tests)&&tests>0&&pass===tests&&fail===0&&skipped===0&&
    count('cancelled')===0&&count('todo')===0,'Incomplete test run');
  return {tests,pass,fail,skipped};
}

export function matrixTotals(logs,catalogIds) {
  const files=testFiles(),parts=testShards(files,2);
  let catalogCount;
  const expected=catalogIds && new Set(catalogIds);
  if (expected) check(expected.size===catalogIds.length,'Duplicate local mutation ID');
  function nodeTotals(node) {
    const seen=new Set();
    const totals={tests:0,pass:0,fail:0,skipped:0};
    for(let k=1;k<=2;k++){
      const name='test ('+node+', '+k+')',raw=logs.get(name);
      const [,part,count,total]=one(lines(raw),
        /^Test shard (\d+)\/2: (\d+) files \(catalog (\d+)\)$/,name);
      check(part===String(k)&&Number(count)===parts[k-1].length&&Number(total)===files.length,
        'Inconsistent test shard in '+name);
      for(const [key,value] of Object.entries(testTotals(raw))){
        totals[key]+=value;
        check(Number.isSafeInteger(totals[key]),'Invalid combined test count');
      }
    }
    for (let k=1;k<=6;k++) {
      const name='mutations ('+node+', '+k+')',rows=lines(logs.get(name));
      const [,index,killed,length,total]=one(rows,
        /^Mutation shard (\d+)\/6: (\d+)\/(\d+) killed \(catalog (\d+)\)$/,name);
      catalogCount??=Number(total);
      const entries=rows.filter(line=>/^KILLED(?:\s|$)/.test(line));
      check(index===String(k)&&killed===length&&entries.length>0&&entries.length===Number(killed)&&
        Number(total)===catalogCount,'Inconsistent shard summary in '+name);
      for (const entry of entries) {
        const id=entry.slice(7);
        check(entry.startsWith('KILLED ')&&/^\S+$/.test(id)&&!seen.has(id),'Invalid or duplicate kill in '+name);
        seen.add(id);
      }
    }
    check(seen.size===catalogCount,'Incomplete mutation coverage on Node '+node);
    if (expected) check(seen.size===expected.size&&[...seen].every(id=>expected.has(id)),
      'Mutation IDs differ from local catalog on Node '+node);
    return {...totals,mutationsKilled:seen.size};
  }
  const node22=nodeTotals('22.14.0'),node26=nodeTotals('26');
  return {node22,node26,catalogCount,allCatalogIdsMatched:expected?true:null};
}

export function selectRuns(page,{repo,sha,checkMain}) {
  check(Array.isArray(page.workflow_runs)&&page.total_count===page.workflow_runs.length,
    'Incomplete workflow run list');
  const runs=page.workflow_runs.slice().sort((a,b)=>b.id-a.id);
  const validation=runs.find(r=>r.head_branch?.startsWith('validation/'));
  const main=checkMain?runs.find(r=>r.head_branch==='main'):undefined;
  for (const run of [validation,main]) {
    if (!run) continue;
    check(matchesRun(run,repo,sha),'Wrong CI push identity');
    if (run.status==='completed') check(run.conclusion==='success','CI run '+run.id+' ended: '+run.conclusion);
  }
  if (validation?.status==='completed'&&(!checkMain||main?.status==='completed')) return {validation,main};
}

function duration(jobs) {
  const start=Date.parse(jobs.find(j=>j.name==='gate').started_at);
  const end=Math.max(...jobs.map(j=>Date.parse(j.completed_at)));
  check(Number.isFinite(end-start)&&end>=start,'Invalid validation timestamps');
  return (end-start)/1000;
}

async function review(run,validation,api,catalogIds) {
  const page=await api('actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
  const {jobs,total_count}=page;
  check(Array.isArray(jobs)&&total_count===jobs.length&&new Set(jobs.map(j=>j.id)).size===jobs.length&&
    jobs.every(j=>Number.isSafeInteger(j.id)&&j.id>0&&j.run_id===run.id&&j.run_attempt===run.run_attempt&&
      j.head_sha===run.head_sha&&j.status==='completed'),'Incomplete or mixed jobs for '+run.id);
  const gate=jobs.find(j=>j.name==='gate');
  check(gate?.conclusion==='success','Missing successful gate');
  const log=job=>api('actions/jobs/'+job.id+'/logs');
  const rows=lines(await log(gate));
  const mode=one(rows,/^CI mode = (\w+)$/,'gate mode')[1];
  if (mode==='reuse'&&run.head_branch==='main'&&run.id!==validation.id) {
    const evidence=one(rows,/^Reusing CI validation (\d+) for ([0-9a-f]{40}) on Windows Node 22\.14\.0 and 26\.$/,'reuse evidence');
    check(evidence[1]===String(validation.id)&&evidence[2]===validation.head_sha,'Wrong reused validation');
    const skipped=jobs.filter(j=>j!==gate);
    check(skipped.length===2&&skipped.every(j=>j.conclusion==='skipped')&&
      skipped.map(j=>j.name).sort().join(',')==='mutations,test','Unexpected main reuse jobs');
    return {mode};
  }
  check(mode==='full'&&fullMatrix(run,page),'Missing full Windows matrix for '+run.id);
  const logs=new Map();
  // Bound parallel reads of raw job logs. Never print raw API or log content.
  const pending=jobs.filter(j=>j!==gate);
  while (pending.length) {
    await Promise.all(pending.splice(0,4).map(async job=>logs.set(job.name,await log(job))));
  }
  return {mode,totals:matrixTotals(logs,catalogIds),durationSec:duration(jobs)};
}

export async function verifyCi(options,api,catalogIds,pause=sleep) {
  const {sha,checkMain,wait,catalog}=options;
  check(!catalog||Array.isArray(catalogIds),'Missing local catalog');
  let delay=3000,runs;
  while (!runs) {
    const page=await api('actions/workflows/ci.yml/runs?event=push&head_sha='+sha+'&per_page=100');
    runs=selectRuns(page,options);
    if (runs) break;
    check(wait,'Matching CI push not completed');
    await pause(delay);
    delay=Math.min(15000,delay*2);
  }
  const {validation,main}=runs;
  if(options.branch)check(validation.head_branch===options.branch,'Unexpected validation branch');
  const ids=catalog?catalogIds:undefined;
  const result=await review(validation,validation,api,ids);
  const mainMode=checkMain?(await review(main,validation,api,ids)).mode:null;
  const refs=await api('git/matching-refs/heads/validation/');
  check(Array.isArray(refs)&&refs.every(r=>r.ref.startsWith('refs/heads/validation/')),'Invalid refs');
  return {ok:true,sha,validationRunId:validation.id,runAttempt:validation.run_attempt,...result.totals,
    mainRunId:main?.id??null,mainMode,staleValidationBranches:refs.map(r=>r.ref.slice(11)).sort(),
    durationSec:result.durationSec};
}

export async function verifyRemote(options) {
  const deadline=Date.now()+options.timeoutSec*1000;
  function remaining() {
    const ms=deadline-Date.now();
    check(ms>0,'CI verification timed out');
    return ms;
  }
  const gh=promisify(execFile);
  async function api(path) {
    const raw=path.endsWith('/logs'),refs=path.startsWith('git/matching-refs/');
    const args=['api','--method','GET','repos/'+options.repo+'/'+path];
    if (raw) args.push('--allow-escape-sequences');
    if (refs) args.push('--paginate','--slurp');
    const timeout=Math.min(30000,remaining());
    try {
      const {stdout}=await gh('gh',args,{encoding:'utf8',timeout,windowsHide:true,maxBuffer:32*1024*1024});
      if (raw) return stdout;
      const data=JSON.parse(stdout);
      return refs?data.flat():data;
    } catch {
      remaining();
      throw Error('gh api GET failed for '+path);
    }
  }
  const ids=options.catalog?(await import('./MutationIntegrity.mjs')).mutations.map(([id])=>id):undefined;
  return verifyCi(options,api,ids,ms=>sleep(Math.min(ms,remaining())));
}

if (process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await verifyRemote(optionsFor(process.argv.slice(2))))); }
  catch (error) {
    console.log(JSON.stringify({ok:false,error:error.message}));
    process.exitCode=1;
  }
}
