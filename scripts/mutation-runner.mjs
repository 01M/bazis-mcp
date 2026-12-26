import {cpSync,lstatSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {availableParallelism,tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {applyMutationEdits,mutationTestEnvironment,checkMutationTargets,checkMutationBaselines,
  assertMutationKilled,exactTestPattern,mutationSandboxDirectories,mutationQueue} from './mutation-evidence.mjs';

export function mutationWorkers(setting,cpus=availableParallelism(),memory=process.availableMemory()){
  if(setting!==undefined && setting!=='1' && setting!=='2')
    throw Error('BAZIS_MUTATION_WORKERS must be 1 or 2.');
  // Leave headroom for npm test on a shared runner. Never raise this above two.
  return setting==='1' || cpus<2 || memory<1536*1024*1024 ? 1 : 2;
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

export async function runMutationCatalog(root,mutations,{checkOnly=false,workers,execute=run,log=console.log}){
  if(workers!==1 && workers!==2)throw Error('Invalid mutation worker count');
  const base=mkdtempSync(join(tmpdir(),'bazis-mutation-'));
  try{
    const copies=Array.from({length:checkOnly?1:workers},(_,i)=>join(base,'copy-'+i));
    for(const cwd of copies)for(const d of mutationSandboxDirectories)
      cpSync(join(root,d),join(cwd,d),{recursive:true});
    const targets=checkMutationTargets(mutations,file=>readFileSync(join(copies[0],file),'utf8'));
    const names=[...targets.values()].reduce((n,group)=>n+group.size,0);
    log('Mutation edits: '+mutations.length+' valid, '+targets.size+' files with '+names+' named controls');
    if(checkOnly)return;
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
    log('Mutation integrity: '+killed+'/'+mutations.length+' killed');
  }finally{rmSync(base,{recursive:true,force:true,maxRetries:3});}
}
