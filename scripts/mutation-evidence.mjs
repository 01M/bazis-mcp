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
  if(result.status!==1||!namedResult(result.log,expected,'not ok'))throw Error('Mutation survived or failed for wrong reason: '+name+'\n'+result.log);
}
