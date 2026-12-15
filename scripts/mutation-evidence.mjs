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
export function assertMutationKilled(result,expected,name){
  const namedFailure=result.log.split(/\r?\n/).some(line=>/^not ok \d+ - /.test(line)&&line.slice(line.indexOf(' - ')+3)===expected);
  if(result.status!==1||!namedFailure)throw Error('Mutation survived or failed for wrong reason: '+name+'\n'+result.log);
}
