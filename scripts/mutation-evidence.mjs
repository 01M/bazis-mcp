// Shared deterministic mutation-runner checks. No top-level effects.
// Mutations intentionally execute in a source-only sandbox: no dist or node_modules.
export const mutationSandboxDirectories=Object.freeze(['bridge','scripts','tests','fixtures']);
export function mutationTestEnvironment(env){
  const child={...env,NO_COLOR:'1'};delete child.NODE_TEST_CONTEXT;return child;
}
export function applyMutationEdits(source,edits,name){
  let changed=source.replace(/\r\n/g,'\n');
  for(const [before,after] of edits){
    if(!before||before===after||changed.split(before).length!==2)throw Error('Missing/ambiguous mutation target '+name);
    changed=changed.replace(before,()=>after);
  }
  return changed;
}
export function exactTestPattern(expected){
  if(!expected || /[\r\n]/.test(expected))throw Error('Missing or multiline test name');
  return '^'+expected.replace(/[.*+?^\$\{\}()|[\]\\]/g,'\\$&')+'$';
}
// Check every independent edit against the same unmodified source before
// starting any child processes. A single refactor can invalidate several IDs.
export function checkMutationTargets(mutations,source){
  const ids=new Set(),problems=[],targets=new Map();
  for(const [id,file,target,expected,edits] of mutations){
    try{
      if(!id||ids.has(id))throw Error('Missing/duplicate mutation ID');
      ids.add(id);
      exactTestPattern(expected);
      const original=source(file);
      if(applyMutationEdits(original,edits,id)===original.replace(/\r\n/g,'\n'))throw Error('No net change');
      if(!targets.has(target))targets.set(target,new Set());
      targets.get(target).add(expected);
    }catch(error){problems.push(file+' ['+id+'] '+error.message);}
  }
  if(problems.length||!ids.size)throw Error('Invalid mutation catalog\n'+problems.join('\n'));
  return targets;
}

// One in-flight operation per copy. On failure drain active operations (including
// their source restoration) before the caller can remove either sandbox.
export async function mutationQueue(copies,items,execute){
  let next=0,failure;
  await Promise.all(copies.map(async copy=>{
    while(!failure && next<items.length){
      try{await execute(copy,items[next++]);}
      catch(error){failure??={error};}
    }
  }));
  if(failure)throw failure.error;
}

export async function checkMutationBaselines(targets,run,copies){
  const controls=[],suites=[];
  for(const [target,names] of targets){
    suites.push({target,expectedNames:[...names]});
    // Filtering may skip a setup test, making unchanged code fail too.
    for(const name of names)controls.push({target,name,expectedNames:[name]});
  }
  // npm test shares the Windows runner at startup. Queue whole suites after
  // filters, with the most heavily targeted files last. Keep the same timeout
  // and require both controls to finish before any source edit.
  suites.sort((a,b)=>a.expectedNames.length-b.expectedNames.length);
  controls.push(...suites);
  await mutationQueue(copies,controls,async (copy,{target,name,expectedNames})=>{
    const result=await run(target,name,copy);
    assertMutationBaseline(result,name?target+' / '+name:target,expectedNames);
  });
}
function namedResult(log,expected,verdict){
  const lines=log.split(/\r?\n/).filter(line=>/^(?:not )?ok \d+ - /.test(line)&&
    line.slice(line.indexOf(' - ')+3)===expected);
  return lines.length===1 && lines[0].startsWith(verdict+' ');
}
export function assertMutationBaseline(result,target,expectedNames){
  if(result.status!==0 || !expectedNames.every(expected=>namedResult(result.log,expected,'ok')))
    throw Error('Mutation baseline failed '+target+'\n'+result.log);
}
export function assertMutationKilled(result,expected,name){
  if(result.status!==1||!namedResult(result.log,expected,'not ok')||
    result.log.match(/^not ok \d+ - /gm)?.length!==1)
    throw Error('Mutation survived or failed for wrong reason: '+name+'\n'+result.log);
}
