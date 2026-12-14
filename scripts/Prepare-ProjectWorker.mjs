// Register immutable accepted components and authorize two independent-section layouts.
import path from 'node:path';
import crypto from 'node:crypto';
import {equivalent,projectBaseIndex,resolveProjectPlan} from './reference-plan.mjs';
import {compileLocalProjectDefinition,localProjectLibrary} from './local-project-definition.mjs';
import {check,canonical,read,fileEvidence,newRun,prepareSession} from './local-preparation.mjs';
const [a,s,...args]=process.argv.slice(2);
const fine=args[0]==='--calibrated-fine';
if(fine)args.shift();
const [hingedDir='',moventoDir='']=args;
check(process.platform==='win32','Project preparation requires Windows.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const library=localProjectLibrary(lab);
if(a==='--list'&&s===undefined){
  console.log(JSON.stringify({schemaVersion:1,status:'LocalProjectAssets',assets:library.list()}));
  process.exit(0);
}
check(a==='--authorize'&&s==='--authorize-save','Explicit local project and save authorization required.');
const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
const nextId=()=> 'layout-'+crypto.randomUUID().replaceAll('-','');
let sources,projectPlans;
if(args[0]==='--definition'){
  check(args.length===2,'Supply one local project definition.');
  ({sources,projectPlans}=compileLocalProjectDefinition(json(path.resolve(args[1])),(family,dir)=>library.register(family,path.resolve(dir)),nextId));
}else{
  check(args.length<=2,'Unexpected project preparation arguments.');
  sources=[library.select('hinged',hingedDir),library.select('movento',moventoDir)];
  const components=sources.map(s=>({id:s.family,family:s.family,componentId:s.file.sha256}));
  projectPlans=[20,40].map(gapMm=>({schemaVersion:1,projectId:nextId(),gapMm,components,
    panels:sources.reduce((n,s)=>n+s.panels,0),calculatedHoles:sources.reduce((n,s)=>n+s.calculatedHoles,0),
    interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false}));
}
for(const plan of projectPlans){
  if(fine)plan.qualityPolicy='calibrated-fine-v1';
  resolveProjectPlan(plan,sources);
}
const base=sources[projectBaseIndex(sources)],first=read(base.path,64*1024*1024);
check(equivalent(fileEvidence(first),base.file),'Base component changed during preparation.');
const dir=newRun(lab,'movento-worker-');
const grant={mode:'project',sources,projectPlans,maxJobs:2,expiresAt:Date.now()+3600000};
const session=prepareSession(dir,first,grant,{Mode:'project',BaseFamily:base.family,ProjectIds:projectPlans.map(p=>p.projectId),
  ExpectedPanels:projectPlans[0].panels,ExpectedCalculatedHoles:projectPlans[0].calculatedHoles,
  Layouts:projectPlans.map(p=>({ProjectId:p.projectId,Sections:p.components.length,Panels:p.panels,CalculatedHoles:p.calculatedHoles,GapMm:p.gapMm})),
  ...(fine?{QualityPolicy:'calibrated-fine-v1'}:{}),ExpiresInMinutes:60,MaxJobs:2},
  {'components.json':{schemaVersion:1,components:sources},'projects.json':projectPlans});
console.log(JSON.stringify(session));
