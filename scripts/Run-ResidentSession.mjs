// Local controller, no UI automation and no automatic retry.
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {check,same,canonical,read,write,verifyAnchorBinding} from './local-preparation.mjs';
import {localLabPath} from './local-files.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {describeWorkerFailure} from './worker-diagnostics.mjs';
import {verifyResidentSource} from './resident-source-evidence.mjs';
const lab=localLabPath(),host=path.resolve(process.argv[2]),dir=path.resolve(process.argv[3]);
const revision=currentCleanRevision(),id=path.basename(dir),extension=/^extension-probe-[a-f0-9]{32}$/.test(id),measured=/^measured-[a-f0-9]{32}$/.test(id);
check(process.platform==='win32'&&same(path.dirname(host),lab)&&/^host-[a-f0-9]{32}$/.test(path.basename(host))&&
  same(path.dirname(dir),lab)&&(extension||measured||/^movento-worker-[a-f0-9]{32}$/.test(id)),'Invalid resident session paths.');
canonical(host);canonical(dir);
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const hm=json(path.join(host,'host.json')),session=json(path.join(dir,extension?'probe.json':measured?'manifest.json':'session.json'));
function checkCheckout(){
  if(hm.AnchorMode==='empty-seed')
    check(currentCleanRevision({includeUntracked:true})===revision,'Changed measured checkout.');
}
const request=path.join(host,'request.json'),started=path.join(dir,'host-started.json'),complete=path.join(dir,'host-complete.json');
check(hm.Revision===revision&&json(path.join(host,'host-ready.json')).revision===revision&&
  (measured?session.revision:session.Revision)===revision&&same(hm.ScriptPath,path.join(host,'host.js'))&&
  !fs.existsSync(path.join(host,'host-stopped.json'))&&!fs.existsSync(path.join(host,'stop.json'))&&
  !fs.existsSync(path.join(host,'batch-stopped.json'))&&
  !fs.existsSync(path.join(dir,'worker-attempted'))&&!fs.existsSync(path.join(dir,'draft-attempted'))&&!fs.existsSync(path.join(dir,'host-claimed')),
  'Host or worker is stale, consumed or stopped.');
async function waitFor(f,ms,absoluteDeadline=Date.now()+ms){
  const end=absoluteDeadline;
  while(Date.now()<end){
    if(fs.existsSync(path.join(dir,'host-failure.json'))||fs.existsSync(path.join(host,'host-stopped.json')))throw Error('Resident host stopped; inspect private failure report.');
    if(fs.existsSync(f)){
      let r;try{r=json(f);}catch(error){if(!(error instanceof SyntaxError))throw error;}
      if(r){check((extension?r.extensionId:measured?r.measuredId:r.workerId)===id&&r.revision===revision,'Wrong resident response.');return r;}
    }
    await delay(250);
  }
  throw Error('Resident outcome uncertain; inspect existing request. Do not resubmit.');
}
let stage='verify-host-source',submitted=false;
try{
  const hostScriptSha256=verifyResidentSource(host,hm,revision),ready=json(path.join(host,'host-ready.json'));
  check(ready.sourceVerificationRequired===true&&ready.anchorMode===hm.AnchorMode&&ready.scriptSha256===hostScriptSha256,'Host ready mode or digest differs from independently verified source.');
  check(hm.AnchorMode!=='empty-seed'||measured,'Empty host accepts measured drafts only.');
  const adapter=extension?await import('./section-extension-artifact.mjs'):measured?await import('./measured-resident-artifact.mjs'):null;
  const prepared=extension?adapter.verifyPreparedExtension(lab,dir,revision,{unconsumed:true}):
    measured?adapter.verifyPreparedMeasuredDraft(lab,dir,revision,{unconsumed:true}):null;
  if(measured)verifyAnchorBinding(hm,prepared.manifest);
  checkCheckout();
  stage='publish-request';
  // Exclusive publication of a complete request: link a private temporary file,
  // then unlink its original name. The host never sees partially written JSON.
  const pending=path.join(dir,'host-request.json');
  const startBefore=Date.now()+30000;
  write(pending,extension?{extensionId:id,hostScriptSha256,grantSha256:prepared.m.GrantSha256,startBefore}:
    measured?{measuredId:id,hostScriptSha256,grantSha256:prepared.grantSha256,startBefore}:
    {workerId:id,hostScriptSha256,startBefore});fs.linkSync(pending,request);submitted=true;fs.unlinkSync(pending);
  let measuredEvidence;
  if(extension){
    stage='wait-native-extension';
    const native=await waitFor(path.join(dir,'host-native-complete.json'),900000);
    stage='independent-extension-acceptance';
    const result=adapter.verifyExtensionArtifact(lab,dir,revision);
    check(native.anchorRestored===true&&native.grantSha256===result.grantSha256&&native.reportSha256===result.reportSha256&&native.candidateFile?.sha256===result.candidateSha256,
      'Native extension receipt differs from independent verification.');
    const receipt={extensionId:id,revision,grantSha256:result.grantSha256,reportSha256:result.reportSha256,
      candidateSha256:result.candidateSha256,privateEvidenceVerified:true,published:false};
    const tmp=path.join(dir,'host-extension-acceptance.pending'),final=path.join(dir,'host-extension-acceptance.json');
    write(tmp,receipt);fs.linkSync(tmp,final);fs.unlinkSync(tmp);
  }else if(measured){
    stage='wait-native-measured';
    const native=await waitFor(path.join(dir,'host-native-complete.json'),900000);
    stage='independent-measured-acceptance';
    const result=adapter.verifyMeasuredDraftArtifact(lab,dir,revision);
    checkCheckout();
    measuredEvidence=result.evidence;
    check(native.anchorRestored===true&&native.grantSha256===result.grantSha256&&native.receiptSha256===result.receiptSha256&&
      native.candidateFile?.sha256===result.candidateSha256&&native.outputFile?.sha256===result.outputSha256,
      'Native measured draft receipt differs from independent verification.');
    const receipt={measuredId:id,revision,grantSha256:result.grantSha256,receiptSha256:result.receiptSha256,
      candidateSha256:result.candidateSha256,outputSha256:result.outputSha256,independentReadbackVerified:true,
      engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false};
    const tmp=path.join(dir,'host-measured-acceptance.pending'),final=path.join(dir,'host-measured-acceptance.json');
    write(tmp,receipt);fs.linkSync(tmp,final);fs.unlinkSync(tmp);
  }else{
    stage='wait-native-ready';
    await waitFor(started,30000,startBefore);
    const acceptedAt=Date.now();
    check(acceptedAt<startBefore,'Resident bridge readiness deadline expired.');
    const ack=path.join(dir,'host-controller-ready.pending');
    write(ack,{workerId:id,revision,startBefore,acceptedAt});
    fs.linkSync(ack,path.join(dir,'host-controller-ready.json'));fs.unlinkSync(ack);
    check(Date.now()<startBefore,'Controller acknowledgement publication expired.');
    stage='acceptance';
    const child=spawn(process.execPath,[fileURLToPath(new URL('./Run-ProductWorkerAcceptance.mjs',import.meta.url)),id,'--resident'],{stdio:'inherit'});
    const [code]=await once(child,'close');check(code===0,'Native acceptance failed or uncertain; inspect existing job records.');
  }
  stage='restore-anchor';
  const result=await waitFor(complete,30000);
  check(result.anchorRestored===true,'Host anchor restoration unverified.');
  if(hm.AnchorMode==='empty-seed'){
    const restored=json(path.join(host,'host.json'));
    check(verifyResidentSource(host,restored,revision)===hostScriptSha256,'Restored host is not the admitted host.');
    if(measured)verifyAnchorBinding(restored,prepared.manifest);
  }
  const end=Date.now()+5000;
  while(fs.existsSync(request)&&Date.now()<end)await delay(100);
  check(!fs.existsSync(request),'Host request cleanup uncertain.');
  if(measured){
    const {verifyResidentChain}=await import('./measured-package-evidence.mjs');
    verifyResidentChain(fs.readdirSync(dir).map(n=>n.toLowerCase()),
      name=>read(path.join(dir,name),128*1024,{singleLink:true}).toString('utf8'),measuredEvidence,'accepted');
  }
  const summary=extension?{status:'ResidentPrivateExtensionVerified',extensionId:id,anchorRestored:true,privateEvidenceVerified:true,published:false}:
    measured?{status:'ResidentMeasuredDraftVerified',measuredId:id,anchorRestored:true,independentReadbackVerified:true,
      engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false}:
    {status:'ResidentSessionVerified',workerId:id,anchorRestored:true};
  checkCheckout();
  write(path.join(dir,'resident-result.json'),summary);
  console.log(JSON.stringify(summary));
}catch(error){
  if(submitted){
    // If native claim has already won, its outcome remains uncertain.
    // Preserve the request and prevent later claim or host reuse.
    try{fs.writeFileSync(path.join(dir,'host-claimed'),'cancelled',{flag:'wx'});}catch{}
    try{write(path.join(host,'batch-stopped.json'),{workerId:id,revision,retryAllowed:false});}catch{}
  }
  if(extension&&submitted)try{write(path.join(dir,'host-extension-rejected.json'),{extensionId:id,revision,retryAllowed:false});}catch{}
  if(measured&&submitted)try{write(path.join(dir,'host-measured-rejected.json'),{measuredId:id,revision,retryAllowed:false});}catch{}
  const summary={status:'ResidentSessionFailedOrUncertain',...(extension?{extensionId:id}:measured?{measuredId:id}:{workerId:id,evidence:describeWorkerFailure(lab,dir)}),stage,message:String(error.message).slice(0,500),retryAllowed:false};
  try{write(path.join(dir,'resident-result.json'),summary);}catch{}
  console.error(JSON.stringify(summary));process.exitCode=1;
}
