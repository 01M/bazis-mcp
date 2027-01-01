import {cpSync,lstatSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {availableParallelism,tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {applyMutationEdits,mutationTestEnvironment,checkMutationTargets,checkMutationBaselines,selectMutations,mutationControls,
  assertMutationKilled,exactTestPattern,mutationSandboxDirectories,mutationQueue} from './mutation-evidence.mjs';

export function mutationWorkers(setting,cpus=availableParallelism(),memory=process.availableMemory()){
  if(setting!==undefined && !['1','2','3','4'].includes(setting))
    throw Error('BAZIS_MUTATION_WORKERS must be 1, 2, 3 or 4.');
  if(!Number.isSafeInteger(cpus) || !Number.isFinite(memory))return 1;
  const capacity=Math.floor(memory/(768*1024*1024));
  return Math.max(1,Math.min(Number(setting??4),cpus,capacity));
}

function run(file,expected,cwd){
  // Each invocation already owns a fresh Node process and exactly one file.
  // Run node:test there directly. Keep TAP separate from suite stdout/stderr.
  const tap=join(cwd,'..',randomUUID()+'.tap');
  const args=['--test-reporter=tap','--test-reporter-destination='+tap];
  if(expected!==undefined)args.push('--test-name-pattern='+exactTestPattern(expected));
  args.push(file);
  return new Promise((resolve,reject)=>{
    execFile(process.execPath,args,{cwd,encoding:'utf8',timeout:30000,windowsHide:true,
      env:mutationTestEnvironment(process.env)},(error,stdout,stderr)=>{
      try{
        if(error && (error.code!==1 || error.signal || error.killed))throw error;
        const stat=lstatSync(tap);
        if(!stat.isFile() || stat.nlink!==1 || stat.size>1024*1024)throw Error('Invalid TAP file');
        const log=readFileSync(tap,'utf8'),status=error?.code??0;
        if(!/^# cancelled 0\r?$/m.test(log)||!log.split(/\r?\n/).includes('# fail '+status))
          throw Error('Incomplete or inconsistent TAP report\n'+log);
        resolve({status,log});
      }catch(cause){
        reject(Error('Test execution failed '+file+': '+cause.message+'\n'+stdout+'\n'+stderr));
      }
    });
  });
}

export async function runMutationCatalog(root,catalog,{checkOnly=false,workers,execute=run,log=console.log,shard,filter,file}){
  if(!Number.isInteger(workers) || workers<1 || workers>4)throw Error('Invalid mutation worker count');
  const base=mkdtempSync(join(tmpdir(),'bazis-mutation-'));
  try{
    const copies=Array.from({length:workers},(_,i)=>join(base,'copy-'+i));
    for(const d of mutationSandboxDirectories)
      cpSync(join(root,d),join(copies[0],d),{recursive:true});
    const all=checkMutationTargets(catalog,path=>readFileSync(join(copies[0],path),'utf8'));
    const names=[...all.values()].reduce((n,group)=>n+group.size,0);
    log('Mutation edits: '+catalog.length+' valid, '+all.size+' files with '+names+' named controls');
    if(checkOnly)return;
    const mutations=selectMutations(catalog,{shard,filter,file});
    const targets=mutations===catalog?all:mutationControls(mutations);
    // All workers start from the exact clean sources checked above.
    for(const cwd of copies.slice(1))cpSync(copies[0],cwd,{recursive:true});
    log('Mutation workers: '+workers);
    await checkMutationBaselines(targets,execute,copies);
    let killed=0;
    await mutationQueue(copies,mutations,async (cwd,[name,file,target,expected,edits])=>{
      const filename=join(cwd,file),original=readFileSync(filename);
      try{
        writeFileSync(filename,applyMutationEdits(original.toString('utf8'),edits,name));
        assertMutationKilled(await execute(target,expected,cwd),expected,name);
        killed++;log('KILLED '+name);
      }finally{writeFileSync(filename,original);}
    });
    if(killed!==mutations.length)throw Error('Incomplete mutation queue');
    const result=killed+'/'+mutations.length+' killed';
    if(shard)log('Mutation shard '+shard.k+'/'+shard.n+': '+result+' (catalog '+catalog.length+')');
    else if(filter || file)log('Partial filtered mutation run: '+result+' of '+catalog.length+' catalog; full sharded CI required');
    else log('Mutation integrity: '+result);
  }finally{rmSync(base,{recursive:true,force:true,maxRetries:3});}
}
