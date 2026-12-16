import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {verifyWorkerSession,verifyWorkerArtifact,describeWorkerFailure,verifyJoinedWorkerEvidence} from '../scripts/worker-artifact-evidence.mjs';
import {syntheticAcceptedCalibration} from '../fixtures/joined-native.mjs';
import {nativeSectionFixture,draftFixtureLayout} from '../fixtures/sectioned-native.mjs';
import {readCalibratedDowelSource,compileJoinedSection} from '../scripts/joined-section-plan.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
function setup(){
 const lab=fs.mkdtempSync(path.join(tmpdir(),'bazis-artifact-')),worker={workerId:'movento-worker-'+'a'.repeat(32),family:'hinged',
   revision:'a'.repeat(40),implementationSha256:'b'.repeat(64)},wd=path.join(lab,worker.workerId),rd=path.join(wd,'jobs'),
   dir=path.join(lab,'hinged-'+'c'.repeat(32)),output=path.join(dir,'export','result.b3d');
 fs.mkdirSync(rd,{recursive:true});fs.mkdirSync(path.dirname(output),{recursive:true});
 const script=path.join(wd,'worker.js'),scriptText='synthetic script';fs.writeFileSync(script,scriptText);
 const session={RunDirectory:wd,ScriptPath:script,Revision:worker.revision,ImplementationSha256:worker.implementationSha256,ScriptSha256:sha(scriptText)};
 const fileData=Buffer.from('synthetic B3D');fs.writeFileSync(output,fileData);const file={bytes:fileData.length,sha256:sha(fileData)};
 const job={jobId:'one',family:'hinged',widthMm:800,depthMm:360,state:'verified',outputRelativePath:path.basename(dir)+'/export/result.b3d',
   ...file,diagnostic:null,fixtureFree:true,positionsVerified:true};
 const plan={widthMm:800,depthMm:360,openingWidthMm:768,panels:1,calculatedHoles:1};
 const localPlan={family:'hinged',carcassSizeMm:[800,600,360],openingWidthMm:768,rows:[{kind:'panel'}],bores:[{}]};
 const inspection={fixtureFree:true,positionsVerified:true,carcassSizeMm:localPlan.carcassSizeMm,panels:1,calculatedHoles:1};
 const write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v));
 write(path.join(wd,'session.json'),session);write(path.join(rd,'one.location.json'),{directory:dir});
 for(const state of ['queued','running','verified'])write(path.join(rd,'one.'+state+'.json'),{...job,state});
 write(path.join(dir,'plan.json'),localPlan);write(path.join(dir,'build-result.json'),{status:'saved-draft',file,inspection});
 write(path.join(dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file,inspection});
 return {lab,worker,wd,rd,dir,output,script,session,job,plan,localPlan,inspection,file,write,close:()=>fs.rmSync(lab,{recursive:true,force:true})};
}
test('operator evidence independently binds exact script, plan, durable status and output bytes',()=>{
 const f=setup();try{
   assert.equal(verifyWorkerSession(f.lab,f.worker,f.worker.workerId,f.worker.revision).ScriptSha256,f.session.ScriptSha256);
   assert.deepEqual(verifyWorkerArtifact(f.lab,f.worker,f.job,f.plan),{file:f.file,panels:1,calculatedHoles:1});
 }finally{f.close();}
});
test('operator evidence rejects false verified responses and tampered artifacts or provenance',()=>{
 for(const change of [
   f=>fs.writeFileSync(f.output,'changed'),
   f=>f.write(path.join(f.rd,'one.verified.json'),{...f.job,widthMm:999}),
   f=>f.write(path.join(f.dir,'plan.json'),{...f.localPlan,carcassSizeMm:[800,600,340]}),
   f=>f.write(path.join(f.dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file:f.file,inspection:{...f.inspection,panels:2}}),
   f=>f.write(path.join(f.dir,'hinged-failure.json'),{}),
   f=>fs.unlinkSync(path.join(f.rd,'one.running.json'))
 ]){const f=setup();try{change(f);assert.throws(()=>verifyWorkerArtifact(f.lab,f.worker,f.job,f.plan));}finally{f.close();}}
 const f=setup();try{
   assert.throws(()=>verifyWorkerSession(f.lab,f.worker,f.worker.workerId,'c'.repeat(40)));
   fs.writeFileSync(f.script,'changed');assert.throws(()=>verifyWorkerSession(f.lab,f.worker,f.worker.workerId,f.worker.revision));
 }finally{f.close();}
});

test('operator artifact verification binds each repeated project section to its local registered source and exact gap',()=>{
 const f=setup();try{
   const sourceDir=path.join(f.lab,'hinged-'+'d'.repeat(32)),sourcePath=path.join(sourceDir,'export','result.b3d');
   fs.mkdirSync(path.dirname(sourcePath),{recursive:true});const sourceData=Buffer.from('synthetic source');
   fs.writeFileSync(sourcePath,sourceData);
   const source={family:'hinged',path:sourcePath,file:{bytes:sourceData.length,sha256:sha(sourceData)},panels:1,calculatedHoles:1};
   const projectId='layout-'+'e'.repeat(32),components=[1,2,3].map(i=>({id:'section-'+i,family:'hinged',componentId:source.file.sha256}));
   const plan={schemaVersion:2,projectId,gapMm:25,components,panels:3,calculatedHoles:3,interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
   const dir=path.join(f.lab,'project-'+'e'.repeat(32));fs.mkdirSync(path.join(dir,'export'),{recursive:true});
   fs.copyFileSync(f.output,path.join(dir,'export','result.b3d'));
   const worker={workerId:f.worker.workerId,mode:'project'},job={jobId:'project-one',projectId,state:'verified',
     outputRelativePath:path.basename(dir)+'/export/result.b3d',...f.file,diagnostic:null,fixtureFree:true,positionsVerified:true};
   f.write(path.join(f.wd,'projects.json'),[plan]);f.write(path.join(f.wd,'components.json'),{schemaVersion:1,components:[source]});
   f.write(path.join(f.rd,job.jobId+'.location.json'),{directory:dir});
   for(const state of ['queued','running','verified'])f.write(path.join(f.rd,job.jobId+'.'+state+'.json'),{...job,state});
   f.write(path.join(dir,'plan.json'),plan);
   const sections=components.map((c,i)=>({sectionId:c.id,componentId:c.componentId,panels:1,rows:[{kind:'panel'}],bores:[{}],
     envelope:{min:[125*i,0,0],max:[125*i+100,200,300]}}));
   const inspection={components:3,panels:3,calculatedHoles:3,sizeMm:[350,200,300],fixtureFree:true,positionsVerified:true};
   function reports(ss=sections,ins=inspection){
     f.write(path.join(dir,'build-result.json'),{status:'saved-draft',file:f.file,inspection:ss});
     f.write(path.join(dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file:f.file,inspection:ins,components:ss});
   }
   reports();assert.deepEqual(verifyWorkerArtifact(f.lab,worker,job,plan),{file:f.file,panels:3,calculatedHoles:3});
   for(const change of [
     ss=>{ss[1].sectionId='section-1';},ss=>{ss[1].componentId='f'.repeat(64);},
     ss=>{ss[1].envelope.min[0]++;},ss=>{ss[2].envelope.min[2]=1;},
     ss=>{ss[0].bores=[];ss[1].bores.push({});}
   ]){
     const bad=structuredClone(sections);change(bad);reports(bad);
     assert.throws(()=>verifyWorkerArtifact(f.lab,worker,job,plan));
   }
   reports(sections,{...inspection,sizeMm:[351,200,300]});
   assert.throws(()=>verifyWorkerArtifact(f.lab,worker,job,plan));
   reports();fs.writeFileSync(sourcePath,'tampered');
   assert.throws(()=>verifyWorkerArtifact(f.lab,worker,job,plan));
 }finally{f.close();}
});

test('unattended failure diagnostics preserve the original job, stage and recovery without following foreign directories',()=>{
 const f=setup();try{
   f.write(path.join(f.rd,'one.failed.json'),{...f.job,state:'failed',diagnostic:'Native failure'});
   f.write(path.join(f.dir,'hinged-failure.json'),{stage:'resize',message:'bad geometry',recovery:{status:'not-verified'},diagnostic:{field:'bounds'}});
   let r=describeWorkerFailure(f.lab,f.wd);
   assert.equal(r.jobs[0].jobId,'one');assert.equal(r.jobs[0].state,'failed');assert.equal(r.jobs[0].failure.stage,'resize');
   assert.equal(r.jobs[0].failure.recovery,'not-verified');
   f.write(path.join(f.rd,'one.location.json'),{directory:path.dirname(f.lab)});
   r=describeWorkerFailure(f.lab,f.wd);assert.equal(r.jobs[0].failure,undefined);
 }finally{f.close();}
});

test('property: artifact acceptance binds generated output bytes and every durable receipt',()=>{
  property('artifact-bytes',40,r=>{
    const f=setup();try{
      const data=Buffer.from(Array.from({length:r.int(8,256)},()=>r.int(0,255)));
      fs.writeFileSync(f.output,data);
      const file={bytes:data.length,sha256:sha(data)},job={...f.job,...file};
      for(const state of ['queued','running','verified'])f.write(path.join(f.rd,'one.'+state+'.json'),{...job,state});
      f.write(path.join(f.dir,'build-result.json'),{status:'saved-draft',file,inspection:f.inspection});
      f.write(path.join(f.dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file,inspection:f.inspection});
      assert.deepEqual(verifyWorkerArtifact(f.lab,f.worker,job,f.plan),{file,panels:1,calculatedHoles:1});
      const fault=r.int(0,3);
      if(fault===0){const corrupt=Buffer.from(data);corrupt[r.int(0,corrupt.length-1)]^=1;fs.writeFileSync(f.output,corrupt);}
      if(fault===1)f.write(path.join(f.rd,'one.verified.json'),{...job,widthMm:job.widthMm+r.int(1,20)});
      if(fault===2)f.write(path.join(f.dir,'plan.json'),{...f.localPlan,carcassSizeMm:[800,600,360-r.int(1,20)]});
      if(fault===3)f.write(path.join(f.dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file,
        inspection:{...f.inspection,calculatedHoles:1+r.int(1,20)}});
      assert.throws(()=>verifyWorkerArtifact(f.lab,f.worker,job,f.plan));
    }finally{f.close();}
  });
});

test('joined artifact verification binds the calibration report, private donor bytes, grant and full native readback',()=>{
 const f=setup();try{
   const report=syntheticAcceptedCalibration(),source=readCalibratedDowelSource(report),
    base=draftFixtureLayout(440,552,850,420,2,20),compiled=compileJoinedSection(base.plan.spec,base.plan.projectId,source),
    ins=JSON.parse(JSON.stringify(nativeSectionFixture({...compiled,jointRecipe:compiled.recipe}).run().inspection));
   const donorFile=path.join(f.wd,'calibration.b3d'),reportFile=path.join(f.wd,'calibration-report.json'),grantFile=path.join(f.wd,'grant.json'),
    reportText=JSON.stringify(report,null,2),data='BZ85 synthetic accepted dowel calibration';
   fs.writeFileSync(donorFile,data);fs.writeFileSync(reportFile,reportText);
   const grant={calibration:{path:donorFile,file:report.candidateFile,reportFile:{bytes:Buffer.byteLength(reportText),sha256:sha(reportText)}}},
    grantText=JSON.stringify(grant);
   fs.writeFileSync(grantFile,grantText);f.write(path.join(f.wd,'session.json'),{...f.session,GrantSha256:sha(grantText)});
   assert.equal(verifyJoinedWorkerEvidence(f.wd,compiled.plan,ins),true);
   for(const [file,original] of [[donorFile,data],[reportFile,reportText],[grantFile,grantText]]){
     fs.writeFileSync(file,original+' ');assert.throws(()=>verifyJoinedWorkerEvidence(f.wd,compiled.plan,ins));fs.writeFileSync(file,original);
   }
   const bad=structuredClone(ins);bad.bores[0].fittingId=bad.bores[2].fittingId;
   assert.throws(()=>verifyJoinedWorkerEvidence(f.wd,compiled.plan,bad));
 }finally{f.close();}
});


test('hinged section artifact binds exact calibrated catalog bytes and verifies the complete front readback',async()=>{
 const {compileHingedSection}=await import('../scripts/hinged-section-plan.mjs');
 const {fileEvidence}=await import('../scripts/local-preparation.mjs');
 const f=setup();try{
  const donorReport=syntheticAcceptedCalibration(),source=readCalibratedDowelSource(donorReport),base=draftFixtureLayout(440,552,850,420,2,20);
  const filename=path.join(f.wd,'calibrated.fr3d'),catalogData=Buffer.from('synthetic calibrated catalog'),
   hingeReport={status:'committed-in-memory',sourceUnchanged:true,newCalculatedHoles:20,oldCalculatedHoles:16,
    selected:{filename,datumMode:2},mounts:Array.from({length:4},()=>({transferGeometryPreserved:true,transferHolesPreserved:true,
     newObjects:[{name:'Blum 71B3550'},{name:'Blum 173L6100'}]}))},
   donorPath=path.join(f.wd,'calibration.b3d'),reportPath=path.join(f.wd,'calibration-report.json'),
   hingePath=path.join(f.wd,'hinge-calibration-report.json'),grantPath=path.join(f.wd,'grant.json');
  const donorText=JSON.stringify(donorReport,null,2),hingeText=JSON.stringify(hingeReport,null,2);
  const catalog={filename,file:fileEvidence(catalogData),datumMode:2,reportPath:hingePath,reportFile:fileEvidence(Buffer.from(hingeText))};
  const c=compileHingedSection(base.plan.spec,base.plan.projectId,source,['left','right'],catalog.file),
   ins=JSON.parse(JSON.stringify(nativeSectionFixture({...c,jointRecipe:c.recipe,hingeCatalog:catalog}).run().inspection));
  const grant={calibration:{path:donorPath,file:source.file,reportFile:fileEvidence(Buffer.from(donorText))},hingeCatalog:catalog},
   grantText=JSON.stringify(grant);
  for(const [file,data] of [[filename,catalogData],[donorPath,'BZ85 synthetic accepted dowel calibration'],[reportPath,donorText],[hingePath,hingeText],[grantPath,grantText]])fs.writeFileSync(file,data);
  f.write(path.join(f.wd,'session.json'),{...f.session,GrantSha256:sha(grantText)});
  assert.equal(verifyJoinedWorkerEvidence(f.wd,c.plan,ins),true);
  for(const [file,data] of [[filename,catalogData],[hingePath,hingeText],[grantPath,grantText]]){
   fs.appendFileSync(file,' ');assert.throws(()=>verifyJoinedWorkerEvidence(f.wd,c.plan,ins));fs.writeFileSync(file,data);
  }
  const bad=structuredClone(ins);bad.frontAttachmentVerified=false;
  assert.throws(()=>verifyJoinedWorkerEvidence(f.wd,c.plan,bad));
  const grouped=structuredClone(ins);grouped.panelEvidence.at(-1).articlePosition=grouped.panelEvidence[0].articlePosition;
  grouped.numberingTransition.after=structuredClone(grouped.panelEvidence);
  assert.throws(()=>verifyJoinedWorkerEvidence(f.wd,c.plan,grouped),/share article position/);
 }finally{f.close();}
});
