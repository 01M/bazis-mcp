// Local controller, no UI automation and no automatic retry.
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {check,same,canonical,read,hash,write} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {describeWorkerFailure} from './worker-artifact-evidence.mjs';
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),host=path.resolve(process.argv[2]),dir=path.resolve(process.argv[3]);
const revision=currentCleanRevision(),id=path.basename(dir);
canonical(host);canonical(dir);
check(process.platform==='win32'&&same(path.dirname(host),lab)&&/^host-[a-f0-9]{32}$/.test(path.basename(host))&&
  same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/.test(id),'Invalid resident session paths.');
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const hm=json(path.join(host,'host.json')),session=json(path.join(dir,'session.json'));
const request=path.join(host,'request.json'),started=path.join(dir,'host-started.json'),complete=path.join(dir,'host-complete.json');
check(hm.Revision===revision&&json(path.join(host,'host-ready.json')).revision===revision&&
  session.Revision===revision&&same(hm.ScriptPath,path.join(host,'host.js'))&&
  Array.isArray(hm.EditorScriptSha256)&&hm.EditorScriptSha256.includes(hm.ScriptSha256)&&
  hm.EditorScriptSha256.includes(hash(read(hm.ScriptPath,16*1024*1024,{singleLink:true})))&&
  !fs.existsSync(path.join(host,'host-stopped.json'))&&!fs.existsSync(path.join(host,'stop.json'))&&
  !fs.existsSync(path.join(dir,'worker-attempted'))&&!fs.existsSync(path.join(dir,'host-claimed')),
  'Host or worker is stale, consumed or stopped.');
async function waitFor(f,ms){
  const end=Date.now()+ms;
  while(Date.now()<end){
    if(fs.existsSync(path.join(dir,'host-failure.json'))||fs.existsSync(path.join(host,'host-stopped.json')))throw Error('Resident host stopped; inspect private failure report.');
    if(fs.existsSync(f)){
      let r;try{r=json(f);}catch(error){if(!(error instanceof SyntaxError))throw error;}
      if(r){check(r.workerId===id&&r.revision===revision,'Wrong resident response.');return r;}
    }
    await delay(250);
  }
  throw Error('Resident outcome uncertain; inspect existing request. Do not resubmit.');
}
let stage='publish-request';
try{
  // Exclusive publication of a complete request: link a private temporary file,
  // then unlink its original name. The host never sees partially written JSON.
  const pending=path.join(dir,'host-request.json');
  write(pending,{workerId:id});fs.linkSync(pending,request);fs.unlinkSync(pending);
  stage='wait-native-ready';
  await waitFor(started,30000);
  stage='acceptance';
  const child=spawn(process.execPath,[fileURLToPath(new URL('./Run-ProductWorkerAcceptance.mjs',import.meta.url)),id,'--resident'],{stdio:'inherit'});
  const [code]=await once(child,'close');check(code===0,'Native acceptance failed or uncertain; inspect existing job records.');
  stage='restore-anchor';
  const result=await waitFor(complete,30000);
  check(result.anchorRestored===true,'Host anchor restoration unverified.');
  const end=Date.now()+5000;
  while(fs.existsSync(request)&&Date.now()<end)await delay(100);
  check(!fs.existsSync(request),'Host request cleanup uncertain.');
  const summary={status:'ResidentSessionVerified',workerId:id,anchorRestored:true};
  write(path.join(dir,'resident-result.json'),summary);
  console.log(JSON.stringify(summary));
}catch(error){
  const summary={status:'ResidentSessionFailedOrUncertain',workerId:id,stage,message:String(error.message).slice(0,500),
    evidence:describeWorkerFailure(lab,dir),retryAllowed:false};
  try{write(path.join(dir,'resident-result.json'),summary);}catch{}
  console.error(JSON.stringify(summary));process.exitCode=1;
}
