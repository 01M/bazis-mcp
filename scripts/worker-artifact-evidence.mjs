// Independent operator-side artifact and provenance checks. Never trusts a
// successful RPC status alone; no native writes, no retry and no private data upload.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as exact} from 'node:util';
import {equivalent} from './reference-plan.mjs';
const check=(ok,message)=>{if(!ok)throw Error(message);};
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase();
const read=f=>{
  const st=fs.lstatSync(f);check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size>0&&st.size<=128*1024*1024,'Invalid evidence file.');
  const b=fs.readFileSync(f);check(b.length===st.size,'Evidence size changed.');return b;
};
const json=f=>JSON.parse(read(f).toString('utf8'));
const hash=f=>{const b=read(f);return {bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};};
export function verifyWorkerSession(lab,worker,expectedWorkerId,revision){
  check(/^movento-worker-[a-f0-9]{32}$/.test(expectedWorkerId??'')&&worker.workerId===expectedWorkerId,'Wrong prepared worker.');
  const dir=path.join(lab,worker.workerId),session=json(path.join(dir,'session.json'));
  check(same(session.RunDirectory,dir)&&same(session.ScriptPath,path.join(dir,'worker.js')),'Wrong prepared session paths.');
  check(session.Revision===revision&&worker.revision===revision&&/^[a-f0-9]{40}$/.test(revision)&&
    /^[a-f0-9]{64}$/.test(session.ImplementationSha256)&&worker.implementationSha256===session.ImplementationSha256&&
    hash(session.ScriptPath).sha256===session.ScriptSha256,'Prepared script, implementation or checkout provenance differs.');
  if(worker.mode==='project')check(exact(worker.projectIds,session.ProjectIds),'Prepared project IDs differ.');
  return session;
}
function inventory(ins){
  return {panels:Array.isArray(ins.panels)?ins.panels.length:ins.panels,
    calculatedHoles:Array.isArray(ins.joineryHoles)?ins.joineryHoles.length+ins.runnerHoles.length:ins.calculatedHoles};
}
export function verifyWorkerArtifact(lab,worker,job,plan){
  const family=worker.mode==='project'?'project':worker.family??'movento';
  check(job.state==='verified'&&job.fixtureFree===true&&job.positionsVerified===true&&
    /^[a-z0-9][a-z0-9_-]{0,47}$/.test(job.jobId)&&
    new RegExp('^'+family+'-[a-f0-9]{32}/export/result[.]b3d$').test(job.outputRelativePath??''),'Invalid verified job identity.');
  const dir=path.join(lab,job.outputRelativePath.split('/')[0]),output=path.join(dir,'export','result.b3d'),
    records=path.join(lab,worker.workerId,'jobs');
  check(same(json(path.join(records,job.jobId+'.location.json')).directory,dir),'Job location evidence differs.');
  check(exact(json(path.join(records,job.jobId+'.verified.json')),job),'Durable verified job differs from RPC status.');
  for(const state of ['queued','running']){
    const r=json(path.join(records,job.jobId+'.'+state+'.json'));
    check(r.jobId===job.jobId&&r.state===state&&r.projectId===job.projectId&&r.widthMm===job.widthMm&&r.depthMm===job.depthMm,'Durable job intent differs.');
  }
  check(!fs.existsSync(path.join(records,job.jobId+'.failed.json')),'Failed job cannot be accepted.');
  const localPlan=json(path.join(dir,'plan.json'));
  if(family==='project')check(exact(localPlan,plan)&&job.projectId===plan.projectId,'Prepared project plan differs.');
  else{
    check(equivalent(localPlan.carcassSizeMm[0],job.widthMm)&&equivalent(localPlan.openingWidthMm,plan.openingWidthMm)&&
      (job.depthMm===undefined||equivalent(localPlan.carcassSizeMm[2],job.depthMm)),'Artifact dimensions differ from requested plan.');
    const counts=family==='hinged'?{panels:localPlan.rows.filter(r=>r.kind==='panel').length,calculatedHoles:localPlan.bores.length}:
      {panels:localPlan.walls.length+localPlan.drawer.panels.length,calculatedHoles:localPlan.expectedJoineryHoles.length+localPlan.expectedRunnerHoles.length};
    check(counts.panels===plan.panels&&counts.calculatedHoles===plan.calculatedHoles,'Local plan inventory differs.');
  }
  const saved=json(path.join(dir,'build-result.json')),reopened=json(path.join(dir,'reopen-result.json')),
    file={bytes:job.bytes,sha256:job.sha256};
  check(exact(hash(output),file)&&exact(saved.file,file)&&exact(reopened.file,file),'Independent output hash mismatch.');
  check(saved.status==='saved-draft'&&reopened.status==='reopened-draft'&&reopened.method==='native-reload'&&
    reopened.inspection.fixtureFree===true&&reopened.inspection.positionsVerified===true,'Missing verified native reports.');
  check(!['composition-failure.json','hinged-failure.json','build-failure.json','reopen-failure.json'].some(n=>fs.existsSync(path.join(dir,n))),'Failure evidence exists.');
  const ins=reopened.inspection,counts=inventory(ins);
  check(counts.panels===plan.panels&&counts.calculatedHoles===plan.calculatedHoles,'Artifact inventory differs from MCP plan.');
  if(family==='project'){
    check(equivalent(saved.inspection,reopened.components)&&ins.components===2&&reopened.components.length===2,'Project readback component evidence differs.');
    const [a,b]=reopened.components;
    check(a.rows.filter(r=>r.kind==='panel').length===a.panels&&b.rows.filter(r=>r.kind==='panel').length===b.panels&&
      a.panels+b.panels===plan.panels&&a.bores.length+b.bores.length===plan.calculatedHoles&&
      equivalent(b.envelope.min[0]-a.envelope.max[0],plan.gapMm),'Project placement or detailed inventory differs.');
  }else{
    check(equivalent(saved.inspection,reopened.inspection),'Saved and reopened product evidence differs.');
    if(family==='hinged')check(equivalent(ins.carcassSizeMm,localPlan.carcassSizeMm),'Reopened hinged dimensions differ.');
  }
  return {file,panels:counts.panels,calculatedHoles:counts.calculatedHoles};
}
