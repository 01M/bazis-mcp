import path from 'node:path';
import {planFurnitureIntent} from '../dist/furniture-plan.js';
import {check,canonical,read,same,fileEvidence,hash} from './local-preparation.mjs';
import {verifyWorkerSession,verifyWorkerArtifact} from './worker-artifact-evidence.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
import {readCalibratedDowelSource,compileJoinedSection} from './joined-section-plan.mjs';
import {compileHingedSection} from './hinged-section-plan.mjs';
import {compileRearSection,verifyCombinedBlindBores} from './rear-section-plan.mjs';
import {compileMoventoOpeningTransfer} from './movento-opening-transfer.mjs';
import {equivalent} from './reference-plan.mjs';
// Reconstruct from the exact historical accepted job and selected donor.
export function resolveSectionExtension(lab,workerId,jobId,definition){
check(/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&/^accept-[a-f0-9]{32}$/.test(jobId??''),'Invalid extension source identity.');
canonical(lab);const wd=path.join(lab,workerId);canonical(wd);
check(definition?.schemaVersion===1&&Object.keys(definition).sort().join(',')==='drawer,rear,schemaVersion'&&
 (definition.rear===null||definition.rear==='calibrated-rear-overlay16-v1')&&
 (definition.drawer===null||(Object.keys(definition.drawer).sort().join(',')==='componentId,openingId'&&
  /^[a-f0-9]{64}$/.test(definition.drawer.componentId??'')&&/^[a-z][a-z0-9-]{0,15}-opening-[1-9][0-9]?$/.test(definition.drawer.openingId??'')))&&
 (definition.rear||definition.drawer),'Wrong explicit extension definition.');
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const session=json(path.join(wd,'session.json')),worker={mode:'project',workerId,revision:session.Revision,
 implementationSha256:session.ImplementationSha256,projectIds:session.ProjectIds};
verifyWorkerSession(lab,worker,workerId,session.Revision);
const job=json(path.join(wd,'jobs',jobId+'.verified.json')),loc=json(path.join(wd,'jobs',jobId+'.location.json'));
check(job.jobId===jobId&&same(path.dirname(loc.directory),lab)&&/^project-[a-f0-9]{32}$/.test(path.basename(loc.directory)),'Wrong verified target location.');
canonical(loc.directory);
const plan=json(path.join(loc.directory,'plan.json')),reportPath=path.join(loc.directory,'reopen-result.json'),
 reportBytes=read(reportPath,128*1024*1024,{singleLink:true}),inspection=JSON.parse(reportBytes.toString('utf8')).inspection;
check([4,5].includes(plan.schemaVersion),'Only accepted joined section artifacts may be extended.');
verifyWorkerArtifact(lab,worker,job,plan);check(read(reportPath,128*1024*1024,{singleLink:true}).equals(reportBytes),'Target readback changed.');
const baseData=read(path.join(loc.directory,'export','result.b3d'),64*1024*1024,{singleLink:true});
check(equivalent(fileEvidence(baseData),{bytes:job.bytes,sha256:job.sha256}),'Accepted target changed.');
const grantBytes=read(path.join(wd,'grant.json'),128*1024*1024,{singleLink:true}),grant=JSON.parse(grantBytes.toString('utf8'));
check(hash(grantBytes)===session.GrantSha256,'Prepared grant changed.');
const dowelBytes=read(path.join(wd,'calibration.b3d'),64*1024*1024,{singleLink:true}),
 calibrationReport=read(path.join(wd,'calibration-report.json'),16*1024*1024,{singleLink:true});
check(equivalent(fileEvidence(dowelBytes),grant.calibration.file)&&equivalent(fileEvidence(calibrationReport),grant.calibration.reportFile),'Calibrated source changed.');
const calibration=readCalibratedDowelSource(JSON.parse(calibrationReport.toString('utf8')));
const compiled=plan.schemaVersion===5?compileHingedSection(plan.spec,plan.projectId,calibration,plan.frontSides,grant.hingeCatalog.file):
 compileJoinedSection(plan.spec,plan.projectId,calibration);
check(equivalent(compiled.plan,plan),'Accepted target plan differs.');
const rear=definition.rear?compileRearSection(plan,inspection,calibration):null;
let asset=null,transfer=null,moventoData=null;
if(definition.drawer){
 const fronts=(plan.frontSides??[]).map(side=>({sectionId:plan.spec.sections[side==='left'?0:plan.spec.sections.length-1].id,hingeSide:side,policy:'outer-overlay-71B3550-candidate'}));
 const intent=planFurnitureIntent({cabinet:plan.spec,fronts,drawers:[{...definition.drawer,family:'movento'}],back:'open'});
 const library=localProjectLibrary(lab),candidate=library.list().find(a=>a.family==='movento'&&a.componentId===definition.drawer.componentId);
 check(candidate,'Exact compatible MOVENTO source is not registered.');
 asset=library.register('movento',candidate.runDirectory);
 transfer=compileMoventoOpeningTransfer(intent.drawers[0],asset,{plan,inspection});
 moventoData=read(asset.path,64*1024*1024,{singleLink:true});check(equivalent(fileEvidence(moventoData),asset.file),'MOVENTO source changed.');
 if(rear){
  const panels=inspection.panelEvidence.map(p=>({id:p.panelId,bounds:{min:p.boundsMin,max:p.boundsMax}}));
  verifyCombinedBlindBores([...panels,rear.panel,...transfer.drawerPanels],inspection.bores,[...rear.bores,...transfer.bores]);
 }
}
return {baseData,dowelBytes,moventoData,calibration,recipe:{plan,inspection,layout:compiled.layout,
 frontRecipe:compiled.frontRecipe??null,baseBores:compiled.recipe.bores,rear,transfer,asset}};
}
export function extensionConfig(directory,expiresAt,resolved){
 const {baseData,dowelBytes,moventoData,calibration,recipe}=resolved;
 return {directory,base:{path:path.join(directory,'base.b3d'),file:fileEvidence(baseData)},expiresAt,recipe,
  ...(recipe.rear?{dowel:{path:path.join(directory,'dowel.b3d'),file:fileEvidence(dowelBytes)}}:{}),
  ...(recipe.transfer?{movento:{path:path.join(directory,'movento.b3d'),file:fileEvidence(moventoData)}}:{})};
}
