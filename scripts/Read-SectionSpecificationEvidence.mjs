// Local read-only adapter for the existing native XML comparator.
// Explicit verified job only; never choose the "latest" result implicitly.
import path from 'node:path';
import {check,canonical,read,fileEvidence} from './local-preparation.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {sectionedDraftLayout} from './cabinet-probe-layout.mjs';
import {projectSectionProduction} from './section-production-projection.mjs';
import {compileHingedSection} from './hinged-section-plan.mjs';
import {readCalibratedDowelSource} from './joined-section-plan.mjs';
import {equivalent} from './reference-plan.mjs';
import {compileSectionProductionPacket} from './section-production-packet.mjs';
const [workerId,jobId,...rest]=process.argv.slice(2),packet=rest.length===1&&rest[0]==='--packet';
check(process.platform==='win32'&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&
 /^[a-z0-9][a-z0-9_-]{0,47}$/.test(jobId??'')&&(!rest.length||packet),'Specify an exact local verified section worker and job, optionally --packet.');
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
check([4,5].includes(plan.schemaVersion),'Only calibrated joined sections supported by this XML projection.');
const reportPath=path.join(dir,'reopen-result.json'),reportBytes=read(reportPath,128*1024*1024,{singleLink:true});
const verified=verifyWorkerArtifact(lab,worker,job,plan),reopened=JSON.parse(reportBytes.toString('utf8'));
check(read(reportPath,128*1024*1024,{singleLink:true}).equals(reportBytes),'Section readback report changed during verification.');
const layout=sectionedDraftLayout(plan.spec);
if(plan.schemaVersion===5){
 const grantFile=path.join(wd,'grant.json'),grantBytes=read(grantFile,128*1024*1024,{singleLink:true}),grant=JSON.parse(grantBytes.toString('utf8'));
 check(fileEvidence(grantBytes).sha256===session.GrantSha256,'Prepared grant changed.');
 const reportBytes=read(path.join(wd,'calibration-report.json'),16*1024*1024,{singleLink:true});
 check(equivalent(fileEvidence(reportBytes),grant.calibration.reportFile),'Calibrated source changed.');
 const c=compileHingedSection(plan.spec,plan.projectId,readCalibratedDowelSource(JSON.parse(reportBytes.toString('utf8'))),plan.frontSides,grant.hingeCatalog.file);
 check(equivalent(c.plan,plan),'Hinged specification plan differs.');
 layout.placements.push(...c.frontRecipe.placements);
}
const inspection=projectSectionProduction(plan,layout,reopened.inspection);
check(fileEvidence(read(model,64*1024*1024,{singleLink:true})).sha256===verified.file.sha256,'Section source changed.');
const result=packet?compileSectionProductionPacket({revision:session.Revision,planVersion:plan.schemaVersion,
 modelSha256:verified.file.sha256,readbackSha256:fileEvidence(reportBytes).sha256},inspection,reopened.inspection):
 {schemaVersion:1,kind:'joined-section',directory:dir,model,file:verified.file,carcassWidthMm:plan.spec.widthMm,inspection};
console.log(JSON.stringify(result));
