// Local read-only adapter for the existing native XML comparator.
// Explicit verified job only; never choose the "latest" result implicitly.
import path from 'node:path';
import {check,read,fileEvidence} from './local-preparation.mjs';
import {readVerifiedSectionTarget} from './verified-section-target.mjs';
import {sectionedDraftLayout} from './cabinet-probe-layout.mjs';
import {projectSectionProduction} from './section-production-projection.mjs';
import {compileHingedSection} from './hinged-section-plan.mjs';
import {readCalibratedDowelSource} from './joined-section-plan.mjs';
import {equivalent} from './reference-plan.mjs';
import {compileSectionProductionPacket} from './section-production-packet.mjs';
const [workerId,jobId,...rest]=process.argv.slice(2),packet=rest.length===1&&rest[0]==='--packet';
check(process.platform==='win32'&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&
 /^[a-z0-9][a-z0-9_-]{0,47}$/.test(jobId??'')&&(!rest.length||packet),'Specify an exact local verified section worker and job, optionally --packet.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),{wd,dir,model,session,plan,reportBytes,verified,inspection:readback}=readVerifiedSectionTarget(lab,workerId,jobId);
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
const inspection=projectSectionProduction(plan,layout,readback);
check(fileEvidence(read(model,64*1024*1024,{singleLink:true})).sha256===verified.file.sha256,'Section source changed.');
const result=packet?compileSectionProductionPacket({revision:session.Revision,planVersion:plan.schemaVersion,
 modelSha256:verified.file.sha256,readbackSha256:fileEvidence(reportBytes).sha256},inspection,readback):
 {schemaVersion:1,kind:'joined-section',directory:dir,model,file:verified.file,carcassWidthMm:plan.spec.widthMm,inspection};
console.log(JSON.stringify(result));
