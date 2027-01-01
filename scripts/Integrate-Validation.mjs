import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {optionsFor,verifyRemote} from './Verify-CiRun.mjs';

function check(value,message){
  if(!value)throw Error(message);
}

export function parseIntegration(args){
  const string={type:'string'};
  const {values:v,tokens}=parseArgs({args,tokens:true,options:{
    branch:string,parent:string,repo:string,'sync-worktree':string,'timeout-sec':string,'dry-run':{type:'boolean'}
  }});
  check(new Set(tokens.map(t=>t.name)).size===tokens.length,'Duplicate option');
  check(/^validation\/[a-z0-9][a-z0-9._-]{1,60}$/.test(v.branch)&&
    !/(\.\.|\.lock$|\.$)/.test(v.branch),'Invalid validation branch');
  check(/^[0-9a-f]{40}$/i.test(v.parent),'Invalid parent');
  const {repo,timeoutSec}=optionsFor(['--sha',v.parent,'--repo',v.repo??'01M/bazis-mcp',
    '--timeout-sec',v['timeout-sec']??'600']);
  const sync=v['sync-worktree'];
  check(sync===undefined||sync.trim(),'Invalid worktree');
  return {branch:v.branch,parent:v.parent.toLowerCase(),repo,timeoutSec,sync,dryRun:!!v['dry-run']};
}

function git(...args){
  try{
    return execFileSync('git',args,{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe'],
      env:{...process.env,GIT_NO_REPLACE_OBJECTS:'1',GIT_TERMINAL_PROMPT:'0'}}).trimEnd();
  }catch{
    throw Error('Git failed during '+(args[0]==='-C'?args[2]:args[0]));
  }
}

export async function integrate(args,run=git,verify=verifyRemote){
  const {branch,parent,repo,timeoutSec,sync,dryRun}=parseIntegration(args);
  const ref='refs/heads/'+branch,main='refs/heads/main';
  const sha=run('rev-parse','HEAD');
  const clean=(...prefix)=>check(!run(...prefix,'status','--porcelain','--untracked-files=all',
    '--ignore-submodules=none'),'Dirty worktree');
  function candidate(){
    clean();
    check(run('branch','--show-current')===branch,'Wrong candidate branch');
    check(/^[0-9a-f]{40}$/.test(sha)&&run('rev-list','--parents','-n','1','HEAD')===sha+' '+parent,
      'Expected one direct child of parent');
    check(run('show','-s','--format=%an',sha)==='01M','Unexpected author');
    const message=run('show','-s','--format=%B',sha);
    check(!/co-authored-by\s*:|\b(?:ai|gpt\w*|chatgpt|openai|codex|copilot|claude|anthropic|gemini|llm)\b|artificial intelligence|(?<!\p{L})ии(?!\p{L})|искусственн\p{L}*\s+интеллект/iu.test(message),
      'Disallowed commit attribution');
  }
  function remote(){
    for(const flags of [[],['--push']]){
      const url=run('remote','get-url',...flags,'--all','origin');
      check(['https://github.com/','git@github.com:','ssh://git@github.com/'].some(prefix=>
        url===prefix+repo||url===prefix+repo+'.git'),'Unexpected origin');
    }
    const refs=new Map();
    for(const line of run('ls-remote','--heads','origin',main,'refs/heads/validation/*').split(/\r?\n/)){
      const [id,name]=line.split('\t');
      check(/^[0-9a-f]{40}$/.test(id)&&name&&!refs.has(name),'Invalid remote refs');
      refs.set(name,id);
    }
    return refs;
  }
  candidate();
  check(run('rev-parse','origin/main')===parent&&run('rev-parse',main)===parent,'Local main moved');
  const worktrees=run('worktree','list','--porcelain','-z').split('\0\0');
  const owner=worktrees.find(row=>row.split('\0').includes('branch '+main))?.split('\0')[0].slice(9);
  const other=sync??owner;
  function checkOther(){
    if(!other)return;
    const at=(...args)=>run('-C',other,...args);
    check(resolve(at('rev-parse','--path-format=absolute','--git-common-dir'))===
      resolve(run('rev-parse','--path-format=absolute','--git-common-dir')),'Unrelated checkout');
    clean('-C',other);
    check(at('rev-parse','HEAD')===parent&&at('branch','--show-current')===(owner?'main':''),
      'Expected clean main or detached parent');
  }
  checkOther();
  const refs=remote();
  check(refs.get(main)===parent,'Remote main moved');
  check(!refs.has(ref),'Validation branch exists');
  check([...refs.keys()].every(name=>name===main||name===ref),'Other validation branches remain');
  if(dryRun)return {dryRun,repo,branch,parent,sha,sync:!!other,
    plan:['create validation','verify catalog','fast-forward main','verify main','sync','delete validation']};

  // An empty expected value only permits creation, even in a race with an ancestor push.
  run('push','origin',sha+':'+ref,'--force-with-lease='+ref+':');
  const options={branch,sha,repo,timeoutSec,wait:true,catalog:true};
  const first=await verify({...options,checkMain:false});
  check(first.ok&&first.sha===sha&&first.allCatalogIdsMatched===true&&first.validationRunId&&first.runAttempt,
    'Validation failed');
  candidate();
  checkOther();
  const before=remote();
  check(before.get(main)===parent&&before.get(ref)===sha,'Remote changed during validation');
  run('push','origin',sha+':'+main,'--force-with-lease='+main+':'+parent);
  const result=await verify({...options,checkMain:true});
  check(result.ok&&result.sha===sha&&result.allCatalogIdsMatched===true&&result.mainRunId&&
    result.validationRunId===first.validationRunId&&result.runAttempt===first.runAttempt&&
    ['reuse','full'].includes(result.mainMode),'Main verification failed');
  candidate();
  checkOther();
  const after=remote();
  check(after.get(main)===sha&&after.get(ref)===sha,'Unexpected remote before cleanup');
  if(owner)run('-C',other,'merge','--ff-only',sha);
  else{
    run('update-ref',main,sha,parent);
    if(other)run('-C',other,'checkout','--detach',sha);
  }
  run('checkout','--detach',sha);
  check(run('rev-parse',main)===sha&&run('rev-parse','HEAD')===sha&&
    (!other||run('-C',other,'rev-parse','HEAD')===sha),'Local synchronization failed');
  clean();
  if(other)clean('-C',other);
  run('push','origin',':'+ref,'--force-with-lease='+ref+':'+sha);
  run('update-ref','-d',ref,sha);
  const final=remote();
  const staleValidationBranches=[...final.keys()].filter(name=>name!==main);
  check(final.get(main)===sha&&!staleValidationBranches.length&&!run('branch','--list',branch),
    'Unexpected refs after cleanup');
  return {...result,staleValidationBranches,sync:{main:true,candidate:true,worktree:other?true:null}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{console.log(JSON.stringify(await integrate(process.argv.slice(2))));}
  catch(error){
    console.log(JSON.stringify({ok:false,error:error.message}));
    process.exitCode=1;
  }
}
