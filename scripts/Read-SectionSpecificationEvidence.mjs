// Local read-only adapter for the existing native XML comparator.
// Explicit verified job only; never choose the "latest" result implicitly.
import path from 'node:path';
import {check,canonical,read,fileEvidence} from './local-preparation.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {sectionedDraftLayout} from './cabinet-probe-layout.mjs';
import {projectSectionProduction} from './section-production-projection.mjs';
const [workerId,jobId,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&
 /^[a-z0-9][a-z0-9_-]{0,47}$/.test(jobId??'')&&!rest.length,'Specify an exact local verified section worker and job.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),wd=path.join(lab,workerId);canonical(wd);
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const session=json(path.join(wd,'session.json'));
const worker={workerId,mode:'project',revision:session.Revision,implementationSha256:session.ImplementationSha256,projectIds:session.ProjectIds};
verifyWorkerSession(lab,worker,workerId,session.Revision);
const job=json(path.join(wd,'jobs',jobId+'.verified.json'));
check(job.jobId===jobId&&/^project-[a-f0-9]{32}\/export\/result[.]b3d$/.test(job.outputRelativePath??''),
 'Wrong verified section job.');
const dir=path.join(lab,job.outputRelativePath.split('/')[0]),model=path.join(dir,'export','result.b3d');canonical(dir);canonical(model);
const plan=json(path.join(dir,'plan.json'));
check(plan.schemaVersion===4,'Only calibrated joined sections supported by this XML projection.');
const reportPath=path.join(dir,'reopen-result.json'),reportBytes=read(reportPath,128*1024*1024,{singleLink:true});
const verified=verifyWorkerArtifact(lab,worker,job,plan),reopened=JSON.parse(reportBytes.toString('utf8'));
check(read(reportPath,128*1024*1024,{singleLink:true}).equals(reportBytes),'Section readback report changed during verification.');
const inspection=projectSectionProduction(plan,sectionedDraftLayout(plan.spec),reopened.inspection);
check(fileEvidence(read(model,64*1024*1024,{singleLink:true})).sha256===verified.file.sha256,'Section source changed.');
console.log(JSON.stringify({schemaVersion:1,kind:'joined-section',directory:dir,model,file:verified.file,carcassWidthMm:plan.spec.widthMm,inspection}));
