import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
// Assemble only trusted, repository-local source; tolerate Git's Windows EOL conversion.
export function bundleProductWorker({runtime,planner,worker,bridge,grant,hingedRuntime='',compositionRuntime='',cabinetRuntime='',dowelRuntime='',sectionHingeRuntime=''}){
  const lf=s=>s.replace(/\r\n?/g,'\n');
  runtime=lf(runtime);
  const start='(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT';
  const entry=runtime.lastIndexOf(start);
  if(entry<=0||runtime.indexOf(start)!==entry)throw Error('Missing or ambiguous standalone runtime entry.');
  const core=runtime.slice(0,entry);
  const marker='const productGrant = null; // BAZIS_PRODUCT_WORKER';
  bridge=lf(bridge);
  if(bridge.split(marker).length!==2)throw Error('Missing or ambiguous worker grant marker.');
  return 'const productPlanner=(()=>{\n'+lf(planner).replace(/^export /gm,'')+
    '\nreturn {planTemplateWidth,equivalent,resizeHingedWidth,resizeHingedDepth,planHingedSeedDimensions,resolveProjectPlan,projectBaseIndex,verifyCompositionSource};})();\n'+core+'\n'+lf(hingedRuntime)+'\n' +lf(compositionRuntime)+'\n'+lf(cabinetRuntime)+'\n'+lf(dowelRuntime)+'\n'+lf(sectionHingeRuntime)+'\n'+lf(worker)+'\n'+
    bridge.replace(marker,()=> 'const productGrant = '+JSON.stringify(grant)+'; // BAZIS_PRODUCT_WORKER');
}

const sha=s=>createHash('sha256').update(s).digest('hex');
export function currentCleanRevision({includeUntracked=false}={}){
  const cwd=fileURLToPath(new URL('../',import.meta.url));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  const revision=git('rev-parse','HEAD');
  if(!/^[a-f0-9]{40}$/.test(revision)||git('status','--porcelain',includeUntracked?'--untracked-files=normal':'--untracked-files=no'))
    throw Error('Worker evidence requires a clean tracked checkout.');
  return revision;
}
// The running grant carries a fingerprint of all normalized bundled sources.
// A separate local hash binds the generated file, including its private grant.
// This is provenance for a trusted local operator, not remote attestation.
export function workerFingerprint(input,revision){
  if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid worker revision.');
  const sources=['runtime','planner','worker','bridge','hingedRuntime','compositionRuntime','cabinetRuntime','dowelRuntime','sectionHingeRuntime']
    .map(k=>[k,(input[k]??'').replace(/\r\n?/g,'\n')]);
  return sha(JSON.stringify(sources));
}
export function prepareWorkerBundle(input,revision=currentCleanRevision()){
  const implementationSha256=workerFingerprint(input,revision);
  const provenance={revision,implementationSha256};
  const script=bundleProductWorker({...input,grant:{...input.grant,provenance}});
  return {script,grant:{...input.grant,provenance},session:{Revision:revision,ImplementationSha256:implementationSha256,ScriptSha256:sha(script)}};
}

// Build one trusted resident host. It executes only compiled-in adapters,
// never the code in a prepared worker file or a request.
export function bundleResidentHost(input,hostSource,config){
  if(config.anchorMode==='empty-seed'){
    const lf=s=>s.replace(/\r\n?/g,'\n');
    // The worker's shared IO gate is the sole legacy dependency of this host.
    const io=lf(input.worker).match(/^function nativeWorkerIO\(fs,path,crypto\)\{[\s\S]*?^\}$/gm);
    if(io?.length!==1)throw Error('Missing or ambiguous native worker IO.');
    let regions=0;
    const host=lf(hostSource).replace(/^ *\/\/ BAZIS_LEGACY_BEGIN\n[\s\S]*?^ *\/\/ BAZIS_LEGACY_END\n/gm,()=>{
      regions++;return '';
    });
    if(regions!==6||host.includes('BAZIS_LEGACY_'))throw Error('Invalid legacy host boundaries.');
    return [io[0],
      'const measuredDraftPlan={PINNED_SYNTHETIC_FIXTURE:'+JSON.stringify(input.fixture)+'};',
      'function withMeasuredPlan(measuredDraftPlan){',lf(input.measuredRuntime),
      'return runMeasuredDraftBuild;','}',host,
      'startResidentHost('+JSON.stringify(config)+');',''].join('\n');
  }
  const script=bundleProductWorker({...input,grant:null});
  const marker='\nstartBazisBridge();';
  if(script.split(marker).length!==2)throw Error('Missing or ambiguous bridge startup.');
  return script.replace(marker,'\n')+'\n'+(input.extensionRuntime??'').replace(/\r\n?/g,'\n')+'\n'+(input.measuredRuntime??'').replace(/\r\n?/g,'\n')+'\n'+hostSource.replace(/\r\n?/g,'\n')+'\nstartResidentHost('+JSON.stringify(config)+');\n';
}
