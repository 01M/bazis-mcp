import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {verifyWorkerSession,verifyWorkerArtifact} from '../scripts/worker-artifact-evidence.mjs';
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
