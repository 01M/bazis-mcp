import test from 'node:test';
import assert from 'node:assert/strict';
import {integrate,parseIntegration} from '../scripts/Integrate-Validation.mjs';

const parent='a'.repeat(40),sha='b'.repeat(40),branch='validation/topic',ref='refs/heads/'+branch;
const args=['--parent',parent,'--branch',branch,'--sync-worktree','other'];
function fixture(change={}){
  const writes=[],checks=[];
  let main=parent,local=parent,remote=change.exists?parent:null,detached=false;
  function git(...argv){
    const other=argv[0]==='-C';
    if(other)argv.splice(0,2);
    const [op,key,value]=argv;
    switch(op){
      case 'status':return (other?change.otherDirty:change.dirty)?'?? new':'';
      case 'branch':return key==='--list'?'':other?'main':detached?'':branch;
      case 'rev-list':return sha+' '+(change.parents??parent);
      case 'rev-parse':return key==='HEAD'?(other?local:sha):key==='origin/main'?parent:
        key==='refs/heads/main'?local:'common';
      case 'show':return value==='--format=%an'?change.author??'01M':change.message??'Improve coverage';
      case 'worktree':return 'worktree other\0HEAD '+local+'\0branch refs/heads/main\0\0';
      case 'remote':return 'https://github.com/01M/bazis-mcp.git';
      case 'ls-remote':return (change.moved??main)+'\trefs/heads/main'+(remote?'\n'+remote+'\t'+ref:'');
      case 'push':
        if(value.endsWith(':refs/heads/main'))main=sha;
        else remote=value.startsWith(':')?null:sha;
        break;
      case 'merge':local=value;break;
      case 'checkout':detached=true;break;
      case 'update-ref':break;
      default:assert.fail(op);
    }
    writes.push(argv);
  }
  async function verify(options){
    checks.push(options);
    if(change.fail)throw Error('CI failed');
    return {ok:true,sha,allCatalogIdsMatched:!change.partial,validationRunId:12,runAttempt:1,
      mainRunId:options.checkMain?13:null,mainMode:options.checkMain?change.mode??'reuse':null};
  }
  return {writes,checks,go:(extra=[])=>integrate([...args,...extra],git,verify)};
}

test('integration preflight blocks unsafe publication',async()=>{
  for(const invalid of ['validation/x','validation/../a','validation/Aa','main','validation/a.lock'])
    assert.throws(()=>parseIntegration(['--branch',invalid,'--parent',parent]));
  for(const invalid of ['a','x'.repeat(40),parent+'0'])
    assert.throws(()=>parseIntegration(['--branch',branch,'--parent',invalid]));
  for(const change of [{dirty:true},{otherDirty:true},{parents:sha},{parents:parent+' '+sha},
    {author:'other'},{exists:true},{moved:sha},{message:'ok\nCo-Authored-By: someone'},
    {message:'Written by AI'},{message:'ИИ'},{message:'Codex'}]){
    const f=fixture(change);
    await assert.rejects(f.go());
    assert.deepEqual(f.writes,[]);
  }
  const f=fixture();
  assert.equal((await f.go(['--dry-run'])).dryRun,true);
  assert.deepEqual([f.writes,f.checks],[[],[]]);
});

test('failed evidence preserves the diagnostic branch',async()=>{
  for(const change of [{fail:true},{partial:true},{mode:'docs'}]){
    const f=fixture(change);
    await assert.rejects(f.go());
    assert.equal(f.writes.length,change.mode?2:1);
    assert.equal(f.writes[0][2],sha+':'+ref);
  }
});

test('integration binds both checks and leases and cleans up after synchronization',async()=>{
  for(const mode of ['reuse','full']){
    const f=fixture({mode}),result=await f.go();
    assert.equal(result.mainMode,mode);
    assert.deepEqual(result.staleValidationBranches,[]);
    assert.deepEqual(f.checks,[false,true].map(checkMain=>({branch,sha,repo:'01M/bazis-mcp',
      wait:true,catalog:true,timeoutSec:600,checkMain})));
    assert.deepEqual(f.writes,[
      ['push','origin',sha+':'+ref,'--force-with-lease='+ref+':'],
      ['push','origin',sha+':refs/heads/main','--force-with-lease=refs/heads/main:'+parent],
      ['merge','--ff-only',sha],['checkout','--detach',sha],
      ['push','origin',':'+ref,'--force-with-lease='+ref+':'+sha],['update-ref','-d',ref,sha]
    ]);
  }
});
