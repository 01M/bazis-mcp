import {suiteCosts} from './Run-Tests.mjs';
// Shared deterministic mutation-runner checks. No top-level effects.
// Mutations intentionally execute in a source-only sandbox: no dist or node_modules.
export const mutationSandboxDirectories=Object.freeze(['bridge','scripts','tests','fixtures']);
export function parseMutationArgs(args){
  if(args.length===1 && args[0]==='--check-targets')return {checkOnly:true};
  if(args[0]==='--shard'){
    const match=/^([1-9]\d?)\/([2-9]|1[0-6])$/.exec(args[1]);
    if(args.length!==2 || !match || +match[1]>+match[2])throw Error('Expected --shard k/n with 1 <= k <= n and 2 <= n <= 16');
    return {shard:{k:Number(match[1]),n:Number(match[2])}};
  }
  const options={};
  for(let i=0;i<args.length;i+=2){
    const flag=args[i],value=args[i+1];
    if(!['--filter','--file'].includes(flag) || Object.hasOwn(options,flag.slice(2)) ||
       !value?.trim() || value.startsWith('--') || /[\r\n\0]/.test(value))
      throw Error('Usage: MutationIntegrity.mjs [--check-targets | --shard k/n | [--filter pattern] [--file path]]');
    if(flag==='--filter')options.filter=new RegExp(value);
    else {
      options.file=value.replaceAll('\\','/').replace(/^\.\//,'');
      if(options.file.includes(':') || options.file.split('/').some(s=>!s.trim() || s==='.' || s==='..'))
        throw Error('Expected --file path relative to the repository root');
    }
  }
  return options;
}

// Approximate milliseconds per completion from Node 22 KILLED timestamps
// (53207654759, four workers). Round noisy short groups to the common cost.
const mutationMs={
  'measured-draft-runtime':110,'joinery-controller':270,'joinery-review':75,
  'drawing-preflight':175,'installation-drawings':140,'compact-audit':150,
  'resident-batch-cli':435,'legacy-worker-admission':170,'corner-kinematics':480,
  'donor-xml':130,'measured-workshop-cards':120,'d5-xml':130,'measured-drawings':130,
  'measured-drawings-output':125,'kitchen-drawings':90,'wardrobe-drawings':90
};

function groupCost(rows){
  const key=rows[0][2].slice(6,-9),ms=mutationMs[key]??55;
  // Charge mutant time,
  // distinct clean controls and one full suite shared by this group.
  return ms*rows.length+ms*new Set(rows.map(row=>row[3])).size+
    55+125*(suiteCosts[key]??0);
}

export function selectMutations(catalog,{shard,filter,file}){
  if(shard){
    const {k,n}=shard;
    // Schedule expensive groups first while retaining the exact count bound.
    const bins=Array.from({length:n},(_,i)=>({
      rows:[],load:0,space:Math.floor(catalog.length/n)+(i<catalog.length%n?1:0)
    }));
    const groups=Object.values(Object.groupBy(catalog,row=>row[2]))
      .map(rows=>({rows,cost:groupCost(rows)}));
    // Pair high per-row costs with cheap large groups before filling gaps.
    groups.sort((a,b)=>b.cost-a.cost||b.rows.length-a.rows.length);
    const mean=groups.reduce((sum,g)=>sum+g.cost,0)/catalog.length;
    while(groups.length){
      const {rows:group}=groups.shift();
      while(group.length){
        const fits=bins.filter(bin=>bin.space>=group.length);
        const bin=fits.length?fits.reduce((a,b)=>b.load<a.load?b:a):
          bins.reduce((a,b)=>b.space>a.space?b:a);
        const chunk=group.splice(0,bin.space);
        bin.rows.push(...chunk);
        bin.load+=groupCost(chunk);
        bin.space-=chunk.length;
        // Reserve cheap slots for bins already above the mean cost per row.
        while(bin.space && bin.load>mean*bin.rows.length){
          const cheap=groups.filter(g=>g.rows.length<=bin.space && g.cost<mean*g.rows.length)
            .sort((a,b)=>a.cost/a.rows.length-b.cost/b.rows.length)[0];
          if(!cheap)break;
          groups.splice(groups.indexOf(cheap),1);
          bin.rows.push(...cheap.rows);
          bin.space-=cheap.rows.length;
          bin.load+=cheap.cost;
        }
      }
    }
    return bins[k-1].rows;
  }
  if(!filter && !file)return catalog;
  const matches=catalog.filter(([id,source,target])=>
    (!file || file===source || file===target) && (!filter || [id,source,target].some(s=>filter.test(s))));
  if(!matches.length)throw Error('No matching mutations in catalog');
  return matches;
}

export function mutationControls(mutations){
  const targets=new Map();
  for(const [,,target,expected] of mutations){
    if(!targets.has(target))targets.set(target,new Set());
    targets.get(target).add(expected);
  }
  return targets;
}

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
  const ids=new Set(),problems=[];
  for(const [id,file,target,expected,edits] of mutations){
    try{
      if(!id||ids.has(id))throw Error('Missing/duplicate mutation ID');
      ids.add(id);
      exactTestPattern(expected);
      const original=source(file);
      if(applyMutationEdits(original,edits,id)===original.replace(/\r\n/g,'\n'))throw Error('No net change');
    }catch(error){problems.push(file+' ['+id+'] '+error.message);}
  }
  if(problems.length||!ids.size)throw Error('Invalid mutation catalog\n'+problems.join('\n'));
  return mutationControls(mutations);
}

// One in-flight operation per copy. On failure drain active operations (including
// their source restoration) before the caller can remove the sandboxes.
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
  // Require both controls to finish before any source edit.
  suites.sort((a,b)=>a.expectedNames.length-b.expectedNames.length);
  // In 53210264485 the full measured runtime hit the 30 s process
  // deadline on both Nodes when competing with three filtered controls.
  const isolated=[];
  for(const suite of suites){
    if(suite.target==='tests/measured-draft-runtime.test.mjs')isolated.push(suite);
    else controls.push(suite);
  }
  async function baseline(copy,{target,name,expectedNames}){
    const result=await run(target,name,copy);
    assertMutationBaseline(result,name?target+' / '+name:target,expectedNames);
  }
  await mutationQueue(copies,controls,baseline);
  for(const suite of isolated)await baseline(copies[0],suite);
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
