// One grouped local diagnostic, reusing verified v3 worker output and an
// immutable numbered native hinged donor. No new customer export or host.
import fs from 'node:fs';
import path from 'node:path';
import {canonical,check,read,same,newRun,write,fileEvidence,hash} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
import {compileDowelCalibration} from './dowel-calibration-plan.mjs';
import {bundleDowelProbe} from './dowel-probe-bundle.mjs';
import {equivalent} from './reference-plan.mjs';
const [workerId,jobId,auth,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&
 /^accept-[a-f0-9]{32}$/.test(jobId??'')&&auth==='--authorize-private-save'&&!rest.length,
 'Usage: Prepare-DowelCalibration.mjs <verified-worker> <verified-job> --authorize-private-save');
const revision=currentCleanRevision(),lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),wd=path.join(lab,workerId);
canonical(wd);const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const session=json(path.join(wd,'session.json')),worker={mode:'project',workerId,revision:session.Revision,
 implementationSha256:session.ImplementationSha256,projectIds:session.ProjectIds};
check(session.Revision==='1cfab6eb079f7991fd8906a4c76d72eb878b81e5','Expected exact accepted clean geometry checkpoint.');
verifyWorkerSession(lab,worker,workerId,session.Revision);
const job=json(path.join(wd,'jobs',jobId+'.verified.json')),loc=json(path.join(wd,'jobs',jobId+'.location.json'));
check(job.jobId===jobId&&same(path.dirname(loc.directory),lab)&&/^project-[a-f0-9]{32}$/.test(path.basename(loc.directory)),'Wrong verified draft location.');
const plan=json(path.join(loc.directory,'plan.json')),inspection=json(path.join(loc.directory,'reopen-result.json')).inspection;
verifyWorkerArtifact(lab,worker,job,plan);
const baseData=read(path.join(loc.directory,'export','result.b3d'),64*1024*1024,{singleLink:true});
check(equivalent(fileEvidence(baseData),{bytes:job.bytes,sha256:job.sha256}),'Accepted base changed.');
const donor=localProjectLibrary(lab).select('hinged'),donorData=read(donor.path,64*1024*1024,{singleLink:true});
check(equivalent(fileEvidence(donorData),donor.file),'Donor changed.');
const recipe=compileDowelCalibration(plan,inspection,donor),directory=newRun(lab,'joint-probe-');
const base={path:path.join(directory,'base.b3d'),file:fileEvidence(baseData)},source={path:path.join(directory,'donor.b3d'),file:donor.file};
fs.writeFileSync(base.path,baseData,{flag:'wx'});fs.writeFileSync(source.path,donorData,{flag:'wx'});
const code=bundleDowelProbe({directory,base,donor:source,recipe,expiresAt:Date.now()+3600000});
const ScriptPath=path.join(directory,'probe.js');fs.writeFileSync(ScriptPath,code,{flag:'wx'});
const manifest={Mode:'bare-mdf16-dowel-calibration',Revision:revision,RunDirectory:directory,ModelPath:base.path,
 ScriptPath,ReportPath:path.join(directory,'report.json'),ScriptSha256:hash(code),Contacts:recipe.contacts.length,
 PlannedFittings:recipe.recipes.length,PlannedHoles:recipe.bores.length};
write(path.join(directory,'probe.json'),manifest);console.log(JSON.stringify(manifest));
