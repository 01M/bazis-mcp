// Register immutable accepted components and authorize two independent-section layouts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {equivalent,projectBaseIndex,resolveProjectPlan} from './reference-plan.mjs';
import {compileLocalProjectDefinition} from './local-project-definition.mjs';
import {check,same,canonical,read,fileEvidence,newRun,prepareSession} from './local-preparation.mjs';
const [a,s,...args]=process.argv.slice(2);
const [hingedDir='',moventoDir='']=args;
check(process.platform==='win32'&&a==='--authorize'&&s==='--authorize-save','Explicit local project and save authorization required.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
function registered(family,d){
  canonical(d);check(same(path.dirname(d),lab)&&new RegExp('^'+family+'-[a-f0-9]{32}$','i').test(path.basename(d)),'Wrong component directory.');
  check(!['composition-failure.json','hinged-failure.json','build-failure.json','reopen-failure.json'].some(n=>fs.existsSync(path.join(d,n))),'Component has failure evidence.');
  const build=json(path.join(d,'build-result.json')),reopen=json(path.join(d,'reopen-result.json')),plan=json(path.join(d,'plan.json'));
  check(build.status==='saved-draft'&&reopen.status==='reopened-draft'&&reopen.method==='native-reload'&&
    equivalent(build.file,reopen.file)&&equivalent(build.inspection,reopen.inspection)&&
    reopen.inspection.fixtureFree===true&&reopen.inspection.positionsVerified===true,'Component lacks numbered native reload evidence.');
  check(family==='hinged'?['native-elastic-hinged','native-elastic-hinged-seed-depth','native-elastic-hinged-seed-width-depth'].includes(build.buildMethod):
    build.buildMethod==='native-elastic-template','Unsupported component build method.');
  const filename=path.join(d,'export','result.b3d'),file=fileEvidence(read(filename,64*1024*1024));
  check(equivalent(file,build.file),'Component file changed.');
  const panels=family==='hinged'?plan.summary.panels:plan.walls.length+plan.drawer.panels.length;
  const calculatedHoles=family==='hinged'?plan.summary.calculatedHoles:plan.expectedJoineryHoles.length+plan.expectedRunnerHoles.length;
  check(Number.isInteger(panels)&&panels>0&&Number.isInteger(calculatedHoles)&&calculatedHoles>0,'Missing component inventory.');
  const observedPanels=Array.isArray(reopen.inspection.panels)?reopen.inspection.panels.length:reopen.inspection.panels;
  const observedHoles=family==='hinged'?reopen.inspection.calculatedHoles:reopen.inspection.joineryHoles.length+reopen.inspection.runnerHoles.length;
  check(observedPanels===panels&&observedHoles===calculatedHoles,'Component plan and native evidence inventories differ.');
  return {family,path:filename,file,panels,calculatedHoles,roots:family==='hinged'?1:3};
}
function select(family,explicit){
  if(explicit)return registered(family,path.resolve(explicit));
  const candidates=fs.readdirSync(lab,{withFileTypes:true}).filter(e=>e.isDirectory()&&new RegExp('^'+family+'-[a-f0-9]{32}$','i').test(e.name))
    .map(e=>path.join(lab,e.name)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
  for(const d of candidates){try{return registered(family,d);}catch{/* Only complete verified runs qualify. */}}
  throw Error('No accepted numbered '+family+' component. Supply its existing run directory.');
}
const nextId=()=> 'layout-'+crypto.randomUUID().replaceAll('-','');
let sources,projectPlans;
if(args[0]==='--definition'){
  check(args.length===2,'Supply one local project definition.');
  ({sources,projectPlans}=compileLocalProjectDefinition(json(path.resolve(args[1])),(family,dir)=>registered(family,path.resolve(dir)),nextId));
}else{
  check(args.length<=2,'Unexpected project preparation arguments.');
  sources=[select('hinged',hingedDir),select('movento',moventoDir)];
  const components=sources.map(s=>({id:s.family,family:s.family,componentId:s.file.sha256}));
  projectPlans=[20,40].map(gapMm=>({schemaVersion:1,projectId:nextId(),gapMm,components,
    panels:sources.reduce((n,s)=>n+s.panels,0),calculatedHoles:sources.reduce((n,s)=>n+s.calculatedHoles,0),
    interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false}));
}
for(const plan of projectPlans)resolveProjectPlan(plan,sources);
const base=sources[projectBaseIndex(sources)],first=read(base.path,64*1024*1024);
check(equivalent(fileEvidence(first),base.file),'Base component changed during preparation.');
const dir=newRun(lab,'movento-worker-');
const grant={mode:'project',sources,projectPlans,maxJobs:2,expiresAt:Date.now()+3600000};
const session=prepareSession(dir,first,grant,{Mode:'project',BaseFamily:base.family,ProjectIds:projectPlans.map(p=>p.projectId),
  ExpectedPanels:projectPlans[0].panels,ExpectedCalculatedHoles:projectPlans[0].calculatedHoles,
  Layouts:projectPlans.map(p=>({ProjectId:p.projectId,Sections:p.components.length,Panels:p.panels,CalculatedHoles:p.calculatedHoles,GapMm:p.gapMm})),
  ExpiresInMinutes:60,MaxJobs:2},
  {'components.json':{schemaVersion:1,components:sources},'projects.json':projectPlans});
console.log(JSON.stringify(session));
