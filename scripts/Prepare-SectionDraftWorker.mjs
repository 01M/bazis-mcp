// Explicit local geometry, calibrated joinery or hinged section scope, using the old pinned
// synthetic fixture solely as a private initial document; never a customer B3D.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {check,canonical,read,fileEvidence,newRun,prepareSession} from './local-preparation.mjs';
import {compileSectionDraft} from './sectioned-worker-plan.mjs';
import {equivalent} from './reference-plan.mjs';
import {joinedPolicy,calibrationRevision,readCalibratedDowelSource,compileJoinedSection} from './joined-section-plan.mjs';
import {compileHingedSection} from './hinged-section-plan.mjs';
import {readHingeCatalog} from './hinge-catalog-evidence.mjs';
const [a,b,filename,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&a==='--authorize'&&b==='--authorize-save'&&filename&&rest.length===0,
  'Usage: Prepare-SectionDraftWorker.mjs --authorize --authorize-save <local definition JSON>');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const definitionBytes=read(path.resolve(filename),16384,{singleLink:true});
const definition=JSON.parse(definitionBytes.toString('utf8').replace(/^\uFEFF/,''));
const hinged=definition?.schemaVersion===3,joined=hinged||definition?.schemaVersion===2;
check(definition&&(joined?Object.keys(definition).sort().join(',')===(hinged?'calibrationDirectory,hingeCalibrationReport,jointPolicy,schemaVersion,specs':'calibrationDirectory,jointPolicy,schemaVersion,specs')&&
  definition.jointPolicy===joinedPolicy&&typeof definition.calibrationDirectory==='string'&&
  (!hinged||typeof definition.hingeCalibrationReport==='string'):
  Object.keys(definition).sort().join(',')==='schemaVersion,specs'&&definition.schemaVersion===1)&&
  Array.isArray(definition.specs)&&definition.specs.length===2,'Expected two explicitly defined section drafts.');
let calibration=null,report=null,donorData=null;
if(joined){
 const dir=path.resolve(definition.calibrationDirectory);
 check(path.dirname(dir).toLowerCase()===lab.toLowerCase()&&/^joint-probe-[a-f0-9]{32}$/.test(path.basename(dir)),'Wrong private calibration directory.');
 canonical(dir);
 const manifest=JSON.parse(read(path.join(dir,'probe.json'),65536,{singleLink:true}).toString('utf8'));
 check(manifest.Revision===calibrationRevision&&manifest.Mode==='bare-mdf16-dowel-calibration'&&
  manifest.RunDirectory===dir&&manifest.ReportPath===path.join(dir,'report.json')&&manifest.Contacts===12&&
  manifest.PlannedFittings===24&&manifest.PlannedHoles===48,'Wrong accepted calibration manifest.');
 report=JSON.parse(read(path.join(dir,'report.json'),16*1024*1024,{singleLink:true}).toString('utf8'));
 calibration=readCalibratedDowelSource(report);
 donorData=read(path.join(dir,'candidate.b3d'),64*1024*1024,{singleLink:true});
 check(donorData.subarray(0,4).toString('ascii')==='BZ85'&&equivalent(fileEvidence(donorData),calibration.file),'Calibrated native donor bytes differ.');
}
const catalog=hinged?readHingeCatalog(lab,definition.hingeCalibrationReport):null;
const compiled=definition.specs.map(spec=>{
 const id='layout-'+crypto.randomUUID().replaceAll('-','');
 if(hinged){
  check(spec&&Object.keys(spec).sort().join(',')==='cabinet,frontSides','Wrong hinged section definition.');
  return compileHingedSection(spec.cabinet,id,calibration,spec.frontSides,catalog.file);
 }
 return joined?compileJoinedSection(spec,id,calibration):compileSectionDraft(spec,id);
});
check(!equivalent(compiled[0].plan.spec,compiled[1].plan.spec),'Two distinct draft specs required.');
const expected={bytes:31158,sha256:'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'};
let data=null;
for(const entry of fs.readdirSync(lab,{withFileTypes:true})){
  if(!entry.isDirectory()||!/^cabinet-[a-f0-9]{32}$/.test(entry.name))continue;
  const f=path.join(lab,entry.name,'model.b3d');
  if(!fs.existsSync(f))continue;
  try{
    const candidate=read(f,31158,{singleLink:true}),e=fileEvidence(candidate);
    if(e.bytes===expected.bytes&&e.sha256===expected.sha256){data=candidate;break;}
  }catch{ /* no use of unsafe or unrelated fixture paths */ }
}
check(data,'No pinned synthetic cabinet fixture; do not substitute a customer model.');
const projectPlans=compiled.map(c=>c.plan),layouts=compiled.map(c=>c.layout),dir=newRun(lab,'movento-worker-');
const grant={mode:'project',construction:'shared-carcass-open-sections',file:expected,projectPlans,layouts,maxJobs:2,expiresAt:Date.now()+3600000};
const extras={'projects.json':projectPlans};
if(joined){
 grant.calibration={path:path.join(dir,'calibration.b3d'),file:calibration.file,reportFile:fileEvidence(Buffer.from(JSON.stringify(report,null,2)))};
 grant.jointRecipes=compiled.map(c=>c.recipe);
 fs.writeFileSync(grant.calibration.path,donorData,{flag:'wx'});
 extras['calibration-report.json']=report;
}
if(hinged){
 const {report,...pin}=catalog;
 grant.hingeCatalog={...pin,reportPath:path.join(dir,'hinge-calibration-report.json')};
 grant.frontRecipes=compiled.map(c=>c.frontRecipe);extras['hinge-calibration-report.json']=report;
}
console.log(JSON.stringify(prepareSession(dir,data,grant,{Mode:'project',Construction:grant.construction,
  ProjectIds:projectPlans.map(p=>p.projectId),Layouts:projectPlans,SectionDefinitionSha256:fileEvidence(definitionBytes).sha256,MaxJobs:2,ExpiresInMinutes:60},
  extras)));
