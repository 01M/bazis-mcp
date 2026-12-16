// Independent operator-side artifact and provenance checks. Never trusts a
// successful RPC status alone; no native writes, no retry and no private data upload.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as exact} from 'node:util';
import {equivalent,resolveProjectPlan} from './reference-plan.mjs';
import {verifySectionDraftEvidence} from './sectioned-worker-plan.mjs';
import {readCalibratedDowelSource,compileJoinedSection,verifyJoinedSectionEvidence} from './joined-section-plan.mjs';
import {compileHingedSection,verifyHingedSectionEvidence} from './hinged-section-plan.mjs';
import {verifyHingeCalibrationReport} from './hinge-catalog-evidence.mjs';
import {projectSectionProduction} from './section-production-projection.mjs';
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
export function verifyJoinedWorkerEvidence(wd,plan,ins){
  const session=json(path.join(wd,'session.json')),grantFile=path.join(wd,'grant.json'),grant=json(grantFile);
  const reportFile=path.join(wd,'calibration-report.json'),donorFile=path.join(wd,'calibration.b3d');
  check(hash(grantFile).sha256===session.GrantSha256&&same(grant.calibration.path,donorFile)&&
    exact(hash(reportFile),grant.calibration.reportFile)&&exact(hash(donorFile),grant.calibration.file)&&
    plan.calibrationId===grant.calibration.file.sha256,'Calibrated donor authorization differs.');
  const source=readCalibratedDowelSource(json(reportFile));
  check(exact(source.file,grant.calibration.file),'Calibrated native source differs.');
  if(plan.schemaVersion===5){
    const c=grant.hingeCatalog,reportPath=path.join(wd,'hinge-calibration-report.json');
    check(c?.datumMode===2&&same(c.reportPath,reportPath)&&exact(hash(reportPath),c.reportFile)&&
      same(verifyHingeCalibrationReport(json(reportPath)),c.filename)&&exact(hash(c.filename),c.file)&&plan.hingeCatalogId===c.file.sha256,
      'Calibrated hinge catalog authorization differs.');
    verifyHingedSectionEvidence(plan,ins,source,c.file);
    const compiled=compileHingedSection(plan.spec,plan.projectId,source,plan.frontSides,c.file);
    projectSectionProduction(plan,{placements:[...compiled.layout.placements,...compiled.frontRecipe.placements]},ins);
  }else{
    verifyJoinedSectionEvidence(plan,ins,source);
    projectSectionProduction(plan,compileJoinedSection(plan.spec,plan.projectId,source).layout,ins);
  }
  return true;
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
  if(family==='project'&&[3,4,5].includes(plan.schemaVersion)){
    const hinged=plan.schemaVersion===5,joined=hinged||plan.schemaVersion===4;
    // Previously accepted v5 artifacts predate the public front fields. Only
    // these exact source revisions may omit both; full readback is mandatory.
    const legacyFront=hinged&&['d8659f653bf6f9fa64e0873526e7b6d0fbaa1c76','d953d364c6f86b48d07714ffcb9240693b83e8f4','218c61c05e08943d57f869ad00df09251dd746c7'].includes(worker.revision)&&
      job.frontAttachmentVerified===undefined&&job.motionClearanceVerified===undefined;
    check(hinged?(legacyFront||job.frontAttachmentVerified===true&&job.motionClearanceVerified===false&&ins.frontAttachmentVerified===true&&ins.motionClearanceVerified===false):
      job.frontAttachmentVerified===undefined&&job.motionClearanceVerified===undefined,'Public front attachment evidence differs.');
    const wd=path.join(lab,worker.workerId),plans=json(path.join(wd,'projects.json'));
    check(exact(plans.find(p=>p.projectId===plan.projectId),plan)&&job.attachmentVerified===joined&&job.geometryQuality===undefined&&
      job.physicalMeshVerified===(joined?false:undefined)&&
      saved.buildMethod===(hinged?'native-shared-carcass-hinges':joined?'native-shared-carcass-dowels':'native-shared-carcass-draft')&&equivalent(saved.inspection,reopened.inspection)&&
      !fs.existsSync(path.join(dir,'composition-quality.json')),'Draft authorization or readback differs.');
    const initial=hash(path.join(wd,'model.b3d')),copy=hash(path.join(dir,'model.b3d'));
    check(initial.bytes===31158&&initial.sha256==='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'&&exact(initial,copy),
      'Draft fixture copy changed.');
    if(joined){
      verifyJoinedWorkerEvidence(wd,plan,ins);
    }else verifySectionDraftEvidence(plan,ins);
  }else if(family==='project'){
    check(job.attachmentVerified===undefined&&job.physicalMeshVerified===undefined&&job.frontAttachmentVerified===undefined&&job.motionClearanceVerified===undefined,'Unexpected section evidence on composed project.');
    const wd=path.join(lab,worker.workerId);
    const plans=json(path.join(wd,'projects.json')),catalog=json(path.join(wd,'components.json'));
    check(catalog.schemaVersion===1&&exact(plans.find(p=>p.projectId===plan.projectId),plan),'Project was not locally registered.');
    const selected=resolveProjectPlan(plan,catalog.components),n=selected.length;
    const sections=reopened.components;
    if(plan.qualityPolicy==='calibrated-fine-v1'){
      const q=job.geometryQuality,quality=json(path.join(dir,'composition-quality.json'));
      check(q&&Object.keys(q).length===5&&q.policy===plan.qualityPolicy&&Number.isFinite(q.originalAccuracy)&&
        Math.abs(q.originalAccuracy-0.02711263857781887)<1e-8&&q.verificationAccuracy===0.00903754619260629&&
        q.originalAccuracyRestored===true&&q.originalAccuracyGeometryVerified===false&&
        exact(q,ins.geometryQuality)&&exact(q,saved.geometryQuality)&&exact(q,quality.geometryQuality)&&
        quality.schemaVersion===1&&quality.projectId===plan.projectId&&exact(quality.file,file)&&
        Array.isArray(quality.originalAccuracyReadback)&&quality.originalAccuracyReadback.length===n&&
        Array.isArray(quality.originalAccuracyDifferences)&&quality.originalAccuracyDifferences.length===n,
        'Missing or inconsistent calibrated geometry evidence.');
    }else check(job.geometryQuality===undefined&&ins.geometryQuality===undefined&&saved.geometryQuality===undefined&&
      !fs.existsSync(path.join(dir,'composition-quality.json')),'Unexpected calibrated geometry evidence.');
    check(equivalent(saved.inspection,sections)&&ins.components===n&&sections.length===n,'Project readback component evidence differs.');
    for(let i=0;i<n;i++){
      const a=sections[i],s=selected[i],b=a.envelope;
      const base=path.join(lab,path.basename(path.dirname(path.dirname(s.path))),'export','result.b3d');
      check(same(s.path,base)&&new RegExp('^'+s.family+'-[a-f0-9]{32}$').test(path.basename(path.dirname(path.dirname(base))))&&exact(hash(base),s.file),'Registered component file differs.');
      check(a.sectionId===s.id&&a.componentId===s.file.sha256&&a.panels===s.panels&&a.bores.length===s.calculatedHoles&&
        a.rows.filter(r=>r.kind==='panel').length===a.panels&&
        Array.isArray(b.min)&&Array.isArray(b.max)&&b.min.length===3&&b.max.length===3&&
        b.max.every((x,j)=>Number.isFinite(x)&&Number.isFinite(b.min[j])&&x>b.min[j])&&
        equivalent(b.min[1],0)&&equivalent(b.min[2],0)&&
        (i===0?equivalent(b.min[0],0):equivalent(b.min[0]-sections[i-1].envelope.max[0],plan.gapMm)),
        'Project section identity, placement or detailed inventory differs.');
    }
    check(equivalent(ins.sizeMm,[sections[n-1].envelope.max[0],Math.max(...sections.map(a=>a.envelope.max[1])),Math.max(...sections.map(a=>a.envelope.max[2]))]),
      'Project overall envelope differs.');
  }else{
    check(job.attachmentVerified===undefined&&job.physicalMeshVerified===undefined&&job.frontAttachmentVerified===undefined&&job.motionClearanceVerified===undefined,'Unexpected section evidence on product.');
    check(equivalent(saved.inspection,reopened.inspection),'Saved and reopened product evidence differs.');
    if(family==='hinged')check(equivalent(ins.carcassSizeMm,localPlan.carcassSizeMm),'Reopened hinged dimensions differ.');
  }
  return {file,panels:counts.panels,calculatedHoles:counts.calculatedHoles};
}


// Compact local diagnostics for the operator; never follow an arbitrary path
// or treat the absence of a terminal record as permission to resubmit.
export function describeWorkerFailure(lab,dir){
  try{
    check(same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/.test(path.basename(dir)),'Wrong diagnostic directory.');
    const rd=path.join(dir,'jobs'),result={jobs:[]};
    const safeText=v=>typeof v==='string'?v.slice(0,500):null;
    const host=path.join(dir,'host-failure.json');
    if(fs.existsSync(host)){const h=json(host);result.host={status:safeText(h.status),message:safeText(h.message)};}
    const files=fs.readdirSync(rd).filter(f=>/^[a-z0-9][a-z0-9_-]{0,47}\.(queued|running|failed|verified)\.json$/.test(f));
    for(const jobId of [...new Set(files.map(f=>f.split('.')[0]))].slice(0,8)){
      const state=['failed','verified','running','queued'].find(s=>files.includes(jobId+'.'+s+'.json'));
      const j=json(path.join(rd,jobId+'.'+state+'.json'));
      const item={jobId,state,diagnostic:safeText(j.diagnostic)};
      const loc=path.join(rd,jobId+'.location.json');
      if(fs.existsSync(loc)){
        const d=json(loc).directory;
        if(typeof d==='string'&&same(path.dirname(d),lab)&&/^(project|hinged|movento)-[a-f0-9]{32}$/.test(path.basename(d))){
          for(const name of ['composition-failure.json','hinged-failure.json','build-failure.json','reopen-failure.json']){
            const f=path.join(d,name);if(!fs.existsSync(f))continue;
            const report=json(f);
            item.failure={report:name,stage:safeText(report.stage),message:safeText(report.message),publication:safeText(report.publication),
              recovery:safeText(report.recovery?.status),field:safeText(report.diagnostic?.field),component:safeText(report.diagnostic?.component),
              sectionId:safeText(report.diagnostic?.sectionId)};
            break;
          }
        }
      }
      result.jobs.push(item);
    }
    return result;
  }catch(error){return {status:'diagnostic-unavailable',message:String(error.message).slice(0,500)};}
}
