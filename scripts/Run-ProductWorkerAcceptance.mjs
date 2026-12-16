// Real stdio MCP acceptance, not direct HTTP. Run only on an authorized local worker.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {write} from './local-preparation.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
const child=spawn(process.execPath,[fileURLToPath(new URL('../dist/server.js',import.meta.url))],{stdio:['pipe','pipe','inherit']});
const exited=once(child,'close'),lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
let id=0;
async function call(method,params={}){
  const seq=++id;
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:seq,method,params})+'\n');
  for(;;){
    const line=await lines.next();
    if(line.done)throw Error('MCP server exited.');
    const reply=JSON.parse(line.value);
    if(reply.id!==seq)continue;
    if(reply.error)throw Error(JSON.stringify(reply.error));
    return reply.result;
  }
}
async function tool(name,args={}){
  const r=await call('tools/call',{name,arguments:args});
  const value=JSON.parse(r.content[0].text);
  if(r.isError)throw Object.assign(Error(value.message),{code:value.code});
  return value;
}
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const watchdog=setTimeout(()=>child.kill(),240000);
const resident=process.argv[3]==='--resident';let authorized=false;
try{
  await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'native-product-acceptance',version:'1'}});
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const w=await tool('bazis_product_worker');
  if(process.argv[2])check(w.workerId===process.argv[2],'Wrong worker: stop the old script and open the latest prepared model/script.');
  check(w.state==='idle'&&w.remainingJobs>=2,'Worker is not ready for two jobs.');
  const jobs=[],plans=[],family=w.family??'movento',project=w.mode==='project';
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');
  verifyWorkerSession(lab,w,process.argv[2],currentCleanRevision());authorized=true;
  const cases=project?w.projectIds.map(projectId=>({projectId})):w.templateDepthMm===undefined?[{widthMm:w.maxWidthMm},{widthMm:w.minWidthMm}]:
    [{widthMm:w.maxWidthMm,depthMm:w.maxDepthMm},{widthMm:w.minWidthMm,depthMm:w.minDepthMm}];
  for(const dimensions of cases){
    const args=project?dimensions:{...dimensions,family};
    const plan=await tool(project?'bazis_plan_project':'bazis_plan_product',args);
    check(project?plan.projectId===dimensions.projectId:plan.widthMm===dimensions.widthMm&&plan.depthMm===dimensions.depthMm,'Plan intent differs.');
    const jobId='accept-'+randomUUID().replaceAll('-','');
    console.log(JSON.stringify({jobId,...dimensions,plan}));
    try{await tool(project?'bazis_build_project':'bazis_submit_product',{jobId,...args});}
    catch(error){if(error.code!=='JOB_OUTCOME_UNKNOWN')throw error;}
    const deadline=Date.now()+100000;
    let job;
    while(Date.now()<deadline){
      try{job=await tool('bazis_product_job',{jobId});}
      catch(error){if(!['TIMEOUT','BRIDGE_UNAVAILABLE','JOB_NOT_FOUND'].includes(error.code))throw error;await delay(500);continue;}
      if(['verified','failed'].includes(job.state))break;
      await delay(500);
    }
    check(job?.state==='verified'&&job.fixtureFree===true&&job.positionsVerified===true,'Clean product did not verify: '+jobId+' '+JSON.stringify(job));
    check(project?job.projectId===dimensions.projectId:job.widthMm===dimensions.widthMm&&job.depthMm===dimensions.depthMm,'Job intent differs.');
    verifyWorkerArtifact(lab,w,job,plan);
    const same=await tool(project?'bazis_build_project':'bazis_submit_product',{jobId,...args});
    check(same.state==='verified'&&same.sha256===job.sha256,'Duplicate submission was not idempotent.');
    console.log(JSON.stringify(job));jobs.push(job);plans.push(plan);
  }
  const after=await tool('bazis_product_worker');
  check(after.state==='idle'&&after.remainingJobs===w.remainingJobs-2,'Worker did not remain ready.');
  check(new Set(jobs.map(j=>j.outputRelativePath)).size===2,'Outputs not distinct.');
  if(resident)write(path.join(lab,w.workerId,'host-acceptance.json'),{workerId:w.workerId,revision:w.revision,jobs:jobs.map(j=>({jobId:j.jobId,sha256:j.sha256}))});
  console.log(JSON.stringify({status:project?(plans.every(p=>p.schemaVersion===5)?'McpCalibratedHingedSectionsVerified':jobs.every(j=>j.attachmentVerified===true&&j.physicalMeshVerified===false)?'McpCalibratedSectionJointsVerified':jobs.every(j=>j.attachmentVerified===false)?'McpSectionDraftGeometryVerified':jobs.some(j=>j.geometryQuality)?'McpCalibratedProjectVerified':'McpMixedProjectVerified'):w.templateDepthMm!==undefined?(w.minWidthMm===w.maxWidthMm?'McpHingedSeedDepthVerified':'McpHingedSeedWidthDepthVerified'):family==='hinged'?'McpHingedProductWorkerVerified':'McpNumberedProductWorkerVerified',...(project?{mode:'project'}:{family}),verifiedJobs:jobs.length,fixtureFree:true,positionsVerified:true,worker:after,...(jobs.every(j=>j.frontAttachmentVerified===true&&j.motionClearanceVerified===false)?{frontAttachmentVerified:true,motionClearanceVerified:false}:{}),...(jobs.every(j=>j.attachmentVerified===true&&j.physicalMeshVerified===false)?{attachmentVerified:true,physicalMeshVerified:false}:jobs.every(j=>j.attachmentVerified===false)?{attachmentVerified:false}:{}),engineeringApproved:false,manufacturingBlankSizesVerified:false}));
}finally{
  try{
    if(resident&&authorized){
      const state=await tool('bazis_product_worker');
      if(state.workerId===process.argv[2]&&['idle','faulted','expired'].includes(state.state))await tool('bazis_shutdown_product_worker');
    }
  }finally{clearTimeout(watchdog);child.kill();await exited;}
}
