import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {before,after} from '../scripts/p1-resident/xml-export-intake.mjs';
const root=fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()),'bazis-p1-xml-fixtures-'));
test.after(()=>fs.rmSync(root,{recursive:true,force:true}));
const digest=x=>createHash('sha256').update(x).digest('hex');
const pin=x=>({bytes:Buffer.byteLength(x),sha256:digest(x)});
const json=x=>JSON.stringify(x)+'\n';
function setup(patch={}){
 const run=fs.mkdtempSync(path.join(root,'case-')), dir=path.join(run,'export');
 fs.mkdirSync(dir);
 const candidate=path.join(run,'candidate.b3d'), report=path.join(run,'reopen.json'), copy=path.join(dir,'export-copy.b3d'), xml=path.join(dir,'export.xml'), admission=path.join(run,'admission.json');
 const bytes='exact independently reopened candidate';fs.writeFileSync(candidate,bytes);fs.copyFileSync(candidate,copy);
 const p=pin(bytes), raw=json({schemaVersion:1,status:'P1ReadOnlyReopened',stage:'complete',payloadSha256:'2'.repeat(64),identity:{reportSha256:'b'.repeat(64),manifestSha256:'a'.repeat(64),payloadSha256:'3'.repeat(64),candidate:p},candidateFile:p,finalCandidateFile:p,engineeringApproved:false,productionApproved:false,mechanicalTravelVerified:false,historicalMeshVerified:false,...patch});
 fs.writeFileSync(report,raw);
 return {run,dir,candidate,report,copy,xml,admission,open(expected=digest(raw)){return before(candidate,report,expected,dir)},seal(){
  const a=this.open();fs.writeFileSync(admission,json(a.admission),{flag:'wx'});return a;
 }};
}
test('byte binding by itself does not attest UI origin or production',()=>{
 const f=setup(), a=f.seal(), xml='<manifest/>';fs.writeFileSync(f.xml,xml);
 const r=after(f.admission,a.admissionSha256);assert.deepEqual(r.xmlFile,pin(xml));assert.equal(r.operatorWitness,null);
 for(const key of ['activeModelMachineVerified','xmlContentsVerified','engineeringApproved','manufacturingApproved','productionApproved'])assert.equal(r[key],false);
});
test('existing XML and a wrong name fail exact before/after inventories',()=>{
 const f=setup(), old=path.join(f.dir,'old.xml');fs.writeFileSync(old,'<old/>');assert.throws(()=>f.open(),/fresh export workspace/);
 const g=setup(), a=g.seal();fs.writeFileSync(path.join(g.dir,'Export.xml'),'<x/>');assert.throws(()=>after(g.admission,a.admissionSha256),/inventory/);
});
test('failed or unrelated independent reopen is rejected even when raw report pinned',()=>{
 assert.throws(()=>setup({status:'P1ReadOnlyFailed'}).open(),/does not verify/);
 assert.throws(()=>setup({finalCandidateFile:pin('other')}).open(),/does not verify/);
 assert.throws(()=>setup().open('c'.repeat(64)),/report SHA/);
});
test('edited copy and replaced report fail after export',()=>{
 for(const item of ['copy','report','candidate']){
  const f=setup(), a=f.seal();fs.writeFileSync(f.xml,'<x/>');fs.writeFileSync(f[item],item==='report'?'{}':'other');
  assert.throws(()=>after(f.admission,a.admissionSha256),/differs|does not verify/);
 }
});
test('hard-linked final XML or model copy is not accepted',()=>{
 const f=setup(), a=f.seal(), external=path.join(f.run,'external.xml');fs.writeFileSync(external,'<x/>');fs.linkSync(external,f.xml);
 assert.throws(()=>after(f.admission,a.admissionSha256),/single-link/);
 const g=setup();fs.linkSync(g.copy,path.join(g.run,'copy-link.b3d'));assert.throws(()=>g.open(),/single-link/);
});
test('admission must match externally retained pin',()=>{
 const f=setup(), a=f.seal();fs.appendFileSync(f.admission,' ');fs.writeFileSync(f.xml,'<x/>');assert.throws(()=>after(f.admission,a.admissionSha256),/admission SHA/);
});
test('optional operator witness binds paths and XML bytes but remains attestation',()=>{
 const f=setup(), a=f.seal(), xml='<x/>', w=path.join(f.run,'witness.json');fs.writeFileSync(f.xml,xml);
 const s={schemaVersion:1,kind:'P1OperatorUiXmlWitness',admissionSha256:a.admissionSha256,activeModelPath:f.copy,xmlPath:f.xml,xmlFile:pin(xml),originalUiExport:true,noEditsOrSave:true};
 fs.writeFileSync(w,json(s));const out=after(f.admission,a.admissionSha256,w);assert.equal(out.operatorWitness.kind,'OperatorAttestationNotMachineVerified');assert.equal(out.activeModelMachineVerified,false);
 fs.writeFileSync(w,json({...s,activeModelPath:f.candidate}));assert.throws(()=>after(f.admission,a.admissionSha256,w),/does not attest/);
});

test('Windows path and handle device namespaces stay independently pinned',{skip:process.platform!=='win32'},t=>{
 const original=fs.fstatSync;
 let seed=883,change=false,count=0;
 t.mock.method(fs,'fstatSync',(fd,opts)=>{
  const stat=original(fd,opts);
  if(opts?.bigint)stat.dev+=BigInt(seed)+(change&&++count===2?1n:0n);
  return stat;
 });
 for(let i=0;i<12;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const fixture=setup();
  change=false;
  fixture.open();
  count=0;change=true;
  assert.throws(()=>fixture.open(),/Unstable/);
 }
});
