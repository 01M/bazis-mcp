// Explicitly selected private host and workers, no GUI automation or retry.
import fs from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {check,canonical,read,hash,fileEvidence,same,write,workerSources,verifyAnchorBinding} from './local-preparation.mjs';
import {localLabPath} from './local-files.mjs';
import {currentCleanRevision,prepareWorkerBundle} from './product-worker-bundle.mjs';
import {verifyResidentSource} from './resident-source-evidence.mjs';
import {equivalent,projectBaseIndex} from './reference-plan.mjs';
import {executeResidentBatch,validateBatchIds,isVerifiedResidentReceipt} from './resident-batch.mjs';
import {checkResidentMarkers} from './measured-package-evidence.mjs';
const [hostArg,...ids]=process.argv.slice(2);
check(process.platform==='win32'&&typeof hostArg==='string'&&path.isAbsolute(hostArg),'Usage: Run-ResidentBatch.mjs <host directory> <prepared measured, worker or extension ID> [additional IDs, up to 8 total]');
validateBatchIds(ids);
const lab=localLabPath(),host=path.resolve(hostArg),revision=currentCleanRevision();
check(same(path.dirname(host),lab)&&/^host-[a-f0-9]{32}$/.test(path.basename(host)),'Wrong private host.');
canonical(lab);canonical(host);
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const hm=json(path.join(host,'host.json'));
const completed=[];let active=null,phase='preflight';
const controller=fileURLToPath(new URL('./Run-ResidentSession.mjs',import.meta.url));
async function preflight(id){
 if(hm.AnchorMode==='empty-seed')check(currentCleanRevision({includeUntracked:true})===revision,'Changed batch checkout.');
 const dir=path.join(lab,id);canonical(dir);
 const ready=json(path.join(host,'host-ready.json'));
 check(ready.revision===revision&&ready.anchorMode===hm.AnchorMode&&ready.sourceVerificationRequired===true&&
  ready.scriptSha256===verifyResidentSource(host,hm,revision)&&
  !['request.json','stop.json','host-stopped.json','batch-stopped.json'].some(n=>fs.existsSync(path.join(host,n))),
  'Host not eligible for next request.');
 check(!['worker-attempted','draft-attempted','host-claimed','host-request.json','host-started.json','host-complete.json','resident-result.json','host-failure.json']
   .some(n=>fs.existsSync(path.join(dir,n))), 'Prepared worker consumed or uncertain.');
 check(hm.AnchorMode!=='empty-seed'||id.startsWith('measured-'),'Empty host accepts measured drafts only.');
 if(id.startsWith('extension-probe-')){
  const {verifyPreparedExtension}=await import('./section-extension-artifact.mjs');verifyPreparedExtension(lab,dir,revision,{unconsumed:true});return;
 }
 if(id.startsWith('measured-')){
  const {verifyPreparedMeasuredDraft}=await import('./measured-resident-artifact.mjs');
  verifyAnchorBinding(hm,verifyPreparedMeasuredDraft(lab,dir,revision,{unconsumed:true}).manifest);return;
 }
 const s=json(path.join(dir,'session.json')),grantBytes=read(path.join(dir,'grant.json'),128*1024*1024,{singleLink:true}),
  grant=JSON.parse(grantBytes.toString('utf8'));
 check(s.Revision===revision&&grant.provenance?.revision===revision&&s.ImplementationSha256===grant.provenance.implementationSha256&&
  hash(grantBytes)===s.GrantSha256&&same(s.RunDirectory,dir)&&same(grant.directory,dir)&&
  same(s.ModelPath,path.join(dir,'model.b3d'))&&same(grant.initialModel,s.ModelPath)&&same(s.ScriptPath,path.join(dir,'worker.js'))&&
  s.ScriptSha256===hash(read(s.ScriptPath,16*1024*1024,{singleLink:true}))&&
  Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+3600000&&
  Number.isInteger(grant.maxJobs)&&grant.maxJobs>=2,'Invalid prepared grant.');
 const rebuilt=prepareWorkerBundle({...workerSources(grant),grant},revision);
 check(rebuilt.session.ImplementationSha256===s.ImplementationSha256&&rebuilt.session.ScriptSha256===s.ScriptSha256&&
  equivalent(rebuilt.grant,grant),'Prepared worker not reconstructed from trusted source.');
 const modelFile=grant.mode==='project'&&grant.construction===undefined?grant.sources[projectBaseIndex(grant.sources)].file:grant.file;
 check(equivalent(fileEvidence(read(s.ModelPath,64*1024*1024,{singleLink:true})),modelFile),'Prepared initial model bytes differ.');
 if(grant.mode==='project'){
  const plans=json(path.join(dir,'projects.json'));
  check(Array.isArray(grant.projectPlans)&&grant.projectPlans.length===2&&equivalent(plans,grant.projectPlans)&&
    equivalent(s.ProjectIds,plans.map(p=>p.projectId)),'Prepared project route differs.');
  if(grant.construction==='shared-carcass-open-sections'){
   check(s.Construction===grant.construction&&equivalent(s.Layouts,plans)&&
    plans.every(p=>p.schemaVersion===(grant.hingeCatalog?5:grant.calibration?4:3)),'Wrong prepared section route.');
   if(grant.calibration){
    const c=grant.calibration;
    check(same(c.path,path.join(dir,'calibration.b3d'))&&
     equivalent(fileEvidence(read(c.path,64*1024*1024,{singleLink:true})),c.file)&&
     equivalent(fileEvidence(read(path.join(dir,'calibration-report.json'),16*1024*1024,{singleLink:true})),c.reportFile),
     'Prepared calibration bytes differ.');
   }
   if(grant.hingeCatalog){
    const c=grant.hingeCatalog;
    check(same(c.reportPath,path.join(dir,'hinge-calibration-report.json'))&&
     equivalent(fileEvidence(read(c.filename,64*1024*1024,{singleLink:true})),c.file)&&
     equivalent(fileEvidence(read(c.reportPath,4*1024*1024,{singleLink:true})),c.reportFile),'Prepared hinge catalog differs.');
   }
  }
 }
 check(fs.readdirSync(path.join(dir,'jobs')).length===0,'Worker job directory is not empty.');
}
async function run(id){
 active=id;phase='native';
 const dir=path.join(lab,id);
 const result=await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[controller,host,dir],{stdio:'inherit'});
  child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));
 });
 check(result.code===0&&!result.signal,'Resident session failed or uncertain; stop batch.');
 const receipt=json(path.join(dir,'resident-result.json')),native=json(path.join(dir,'host-complete.json'));
 const extension=id.startsWith('extension-probe-'),measured=id.startsWith('measured-');
 // The controller checked the chain before publishing its terminal record.
 // Recheck the marker inventory after exit, while this request is still active.
 if(measured)checkResidentMarkers(fs.readdirSync(dir).map(n=>n.toLowerCase()),'complete');
 check(isVerifiedResidentReceipt(id,receipt)&&
  (extension?native.extensionId:measured?native.measuredId:native.workerId)===id&&native.revision===revision&&native.anchorRestored===true&&
  (!measured||isDeepStrictEqual(native,json(path.join(dir,'host-native-complete.json'))))&&
  !fs.existsSync(path.join(host,'request.json')),'Incomplete native anchor restoration.');
 completed.push(id);active=null;phase='preflight';
 return receipt;
}
try{
 const result=await executeResidentBatch(ids,{preflight,run});
 console.log(JSON.stringify(result));
}catch(error){
 if(active)try{write(path.join(host,'batch-stopped.json'),{workerId:active,revision,retryAllowed:false});}catch{}
 console.error(JSON.stringify({status:'ResidentBatchStopped',stage:phase,completed,active,
  message:String(error.message).slice(0,500),retryAllowed:false}));
 process.exitCode=1;
}
