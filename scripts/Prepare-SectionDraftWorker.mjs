// Explicit local geometry-only construction scope, using the old pinned
// synthetic fixture solely as a private initial document; never a customer B3D.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {check,canonical,read,fileEvidence,newRun,prepareSession} from './local-preparation.mjs';
import {compileSectionDraft} from './sectioned-worker-plan.mjs';
import {equivalent} from './reference-plan.mjs';
const [a,b,filename,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&a==='--authorize'&&b==='--authorize-save'&&filename&&rest.length===0,
  'Usage: Prepare-SectionDraftWorker.mjs --authorize --authorize-save <local definition JSON>');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const definition=JSON.parse(read(path.resolve(filename),16384,{singleLink:true}).toString('utf8').replace(/^\uFEFF/,''));
check(definition&&Object.keys(definition).sort().join(',')==='schemaVersion,specs'&&definition.schemaVersion===1&&
  Array.isArray(definition.specs)&&definition.specs.length===2,'Expected two explicitly defined section drafts.');
const compiled=definition.specs.map(spec=>compileSectionDraft(spec,'layout-'+crypto.randomUUID().replaceAll('-','')));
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
console.log(JSON.stringify(prepareSession(dir,data,grant,{Mode:'project',Construction:grant.construction,
  ProjectIds:projectPlans.map(p=>p.projectId),Layouts:projectPlans,MaxJobs:2,ExpiresInMinutes:60},
  {'projects.json':projectPlans})));
