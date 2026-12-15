// One read-only entry to a historically accepted shared-carcass artifact.
// No newest-job fallback, inferred output directory or writes.
import path from 'node:path';
import {check,canonical,read,fileEvidence} from './local-preparation.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {equivalent} from './reference-plan.mjs';
export function readVerifiedSectionTarget(lab,workerId,jobId){
 check(/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&/^[a-z0-9][a-z0-9_-]{0,47}$/.test(jobId??''),'Invalid verified section identity.');
 canonical(lab);const wd=path.join(lab,workerId);canonical(wd);
 const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
 const session=json(path.join(wd,'session.json')),worker={mode:'project',workerId,revision:session.Revision,
  implementationSha256:session.ImplementationSha256,projectIds:session.ProjectIds};
 verifyWorkerSession(lab,worker,workerId,session.Revision);
 const job=json(path.join(wd,'jobs',jobId+'.verified.json'));
 check(job.jobId===jobId&&/^project-[a-f0-9]{32}\/export\/result[.]b3d$/.test(job.outputRelativePath??''),'Wrong verified section job.');
 const dir=path.join(lab,job.outputRelativePath.split('/')[0]),model=path.join(dir,'export','result.b3d');canonical(dir);canonical(model);
 const plan=json(path.join(dir,'plan.json'));check([4,5].includes(plan.schemaVersion),'Only accepted calibrated joined section artifacts supported.');
 const reportPath=path.join(dir,'reopen-result.json'),reportBytes=read(reportPath,128*1024*1024,{singleLink:true});
 const verified=verifyWorkerArtifact(lab,worker,job,plan),inspection=JSON.parse(reportBytes.toString('utf8')).inspection;
 check(read(reportPath,128*1024*1024,{singleLink:true}).equals(reportBytes),'Section readback changed.');
 const baseData=read(model,64*1024*1024,{singleLink:true});
 check(equivalent(fileEvidence(baseData),verified.file),'Accepted section model changed.');
 return {wd,dir,model,session,job,plan,inspection,reportBytes,verified,baseData};
}
