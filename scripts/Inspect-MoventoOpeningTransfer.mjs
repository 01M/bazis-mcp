// Explicit local read-only transfer admission for an already verified product.
import path from 'node:path';
import {planFurnitureIntent} from '../dist/furniture-plan.js';
import {check,canonical,read} from './local-preparation.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
import {compileMoventoOpeningTransfer} from './movento-opening-transfer.mjs';
const [workerId,jobId,openingId,componentId,...extra]=process.argv.slice(2);
check(process.platform==='win32'&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&
 /^[a-z0-9][a-z0-9_-]{0,47}$/.test(jobId??'')&&/^[a-z][a-z0-9-]{0,15}-opening-[1-9][0-9]?$/.test(openingId??'')&&
 /^[a-f0-9]{64}$/.test(componentId??'')&&!extra.length,'Usage: Inspect-MoventoOpeningTransfer.mjs <workerId> <jobId> <openingId> <componentId>');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),wd=path.join(lab,workerId);canonical(wd);
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8')),s=json(path.join(wd,'session.json'));
const worker={workerId,mode:'project',revision:s.Revision,implementationSha256:s.ImplementationSha256,projectIds:s.ProjectIds};
verifyWorkerSession(lab,worker,workerId,s.Revision);
const job=json(path.join(wd,'jobs',jobId+'.verified.json'));
check(job.jobId===jobId&&/^project-[a-f0-9]{32}\/export\/result[.]b3d$/.test(job.outputRelativePath??''),'Wrong target job.');
const dir=path.join(lab,job.outputRelativePath.split('/')[0]);canonical(dir);
const plan=json(path.join(dir,'plan.json'));check([4,5].includes(plan.schemaVersion),'Target is not a joined section.');
const reportPath=path.join(dir,'reopen-result.json'),reportBytes=read(reportPath,128*1024*1024,{singleLink:true});
verifyWorkerArtifact(lab,worker,job,plan);check(read(reportPath,128*1024*1024,{singleLink:true}).equals(reportBytes),'Target readback changed.');
const fronts=(plan.frontSides??[]).map(side=>({sectionId:plan.spec.sections[side==='left'?0:plan.spec.sections.length-1].id,hingeSide:side,policy:'outer-overlay-71B3550-candidate'}));
const intent=planFurnitureIntent({cabinet:plan.spec,fronts,drawers:[{openingId,family:'movento',componentId}],back:'open'});
const library=localProjectLibrary(lab),candidate=library.list().find(a=>a.family==='movento'&&a.componentId===componentId);
check(candidate,'Exact registered MOVENTO source is unavailable.');
const asset=library.register('movento',candidate.runDirectory),result=compileMoventoOpeningTransfer(intent.drawers[0],asset,{plan,inspection:JSON.parse(reportBytes.toString('utf8')).inspection});
console.log(JSON.stringify(result));
