import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const model='export-copy.b3d', xml='export.xml';
const cap=128*1024*1024, small=32768;
const sha=b=>createHash('sha256').update(b).digest('hex');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const eq=(a,b)=>a?.bytes===b?.bytes&&a?.sha256===b?.sha256;
const need=(v,msg)=>{if(!v)throw new Error(msg);};
const fp=b=>({bytes:b.length,sha256:sha(b)});
const key=s=>process.platform==='win32'?s.toLowerCase():s;
const same=(a,b)=>key(a)===key(b);
const encode=o=>Buffer.from(JSON.stringify(o)+'\n');
function canonical(p,dir){
 need(typeof p==='string'&&path.isAbsolute(p)&&path.normalize(p)===p,'Expected canonical absolute path');
 for(let d=p;;d=path.dirname(d)){
  const s=fs.lstatSync(d,{bigint:true});
  need(!s.isSymbolicLink()&&same(fs.realpathSync.native(d),d),'Linked or aliased evidence path');
  need(d===p&&!dir?s.isFile()&&s.nlink===1n:s.isDirectory(),'Expected ordinary directory or single-link regular file');
  if(path.dirname(d)===d)return;
 }
}
function read(p,max=cap){
 canonical(p,false);
 const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));
 const sameMetadata=(a,b)=>a.isFile()&&b.isFile()&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs&&a.nlink===1n&&b.nlink===1n;
 const sameFile=(a,b)=>a.dev===b.dev&&sameMetadata(a,b);
 // Windows Node 22.14 reports different dev identifiers via path and handle.
 // Compare devices within each API and reopen the path to verify volume + inode.
 function matchesPath(stat,initial){
  const current=fs.lstatSync(p,{bigint:true});
  if(!sameFile(initial,current)||!sameMetadata(stat,current))return false;
  if(process.platform!=='win32')return sameFile(stat,current);
  const probe=fs.openSync(p,fs.constants.O_RDONLY);
  try{return sameFile(stat,fs.fstatSync(probe,{bigint:true}));}
  finally{fs.closeSync(probe);}
 }
 try {
  const stat=fs.fstatSync(fd,{bigint:true});
  const initial=fs.lstatSync(p,{bigint:true});
  need(stat.isFile()&&stat.ino!==0n&&stat.size>0n&&stat.size<=BigInt(max)&&matchesPath(stat,initial),'Unstable, empty or oversized evidence');
  const buf=Buffer.alloc(Number(stat.size));let off=0;
  while(off<buf.length){const got=fs.readSync(fd,buf,off,buf.length-off,null);need(got>0,'Evidence truncated');off+=got;}
  canonical(p,false);
  need(sameFile(stat,fs.fstatSync(fd,{bigint:true}))&&matchesPath(stat,initial),'Evidence changed while reading');
  return buf;
 }finally{fs.closeSync(fd);}
}
function inventory(dir,expected){
 canonical(dir,true);
 const names=fs.readdirSync(dir).sort();
 need(JSON.stringify(names)===JSON.stringify(expected.slice().sort()),'Expected fresh export workspace with fixed inventory');
}
function sourceEvidence(candidate,report,trustedReportSha256,exportDir){
 need(hex(trustedReportSha256),'Trusted independent reopen report SHA-256 required');
 for(const name of [candidate,report])need(!key(name).startsWith(key(exportDir+path.sep))&&!same(name,exportDir),'Source evidence must remain outside export workspace');
 const data=read(candidate), raw=read(report);
 need(sha(raw)===trustedReportSha256,'Independent reopen report SHA differs');
 const r=JSON.parse(raw.toString('utf8')), f=fp(data);
 need(r.schemaVersion===1&&r.status==='P1ReadOnlyReopened'&&r.stage==='complete'&&
  r.engineeringApproved===false&&r.productionApproved===false&&r.mechanicalTravelVerified===false&&r.historicalMeshVerified===false&&
  hex(r.payloadSha256)&&['reportSha256','manifestSha256','payloadSha256'].every(k=>hex(r.identity?.[k]))&&
  [r.identity?.candidate,r.candidateFile,r.finalCandidateFile].every(x=>eq(x,f)),'Reopen report does not verify exact candidate');
 return {fingerprint:f,reopen:r};
}
export function before(candidate,report,trustedReportSha256,exportDir){
 inventory(exportDir,[model]);
 const {fingerprint:f}=sourceEvidence(candidate,report,trustedReportSha256,exportDir);
 const copy=path.join(exportDir,model), expectedXml=path.join(exportDir,xml);
 need(eq(f,fp(read(copy))),'Disposable copy differs from reopened candidate');
 inventory(exportDir,[model]);
 const admission={schemaVersion:1,kind:'P1UiXmlExportAdmission',nonce:randomUUID(),candidate,report,trustedReportSha256,exportDir,copy,expectedXml,candidateFile:f};
 return {admission,admissionSha256:sha(encode(admission))};
}
export function readBoundXmlEvidence(admissionPath,trustedAdmissionSha256,witnessPath){
 const raw=read(admissionPath,small), a=JSON.parse(raw.toString('utf8'));
 need(hex(trustedAdmissionSha256)&&sha(raw)===trustedAdmissionSha256&&raw.equals(encode(a)),'Independent admission SHA differs');
 need(a.schemaVersion===1&&a.kind==='P1UiXmlExportAdmission'&&a.copy===path.join(a.exportDir,model)&&a.expectedXml===path.join(a.exportDir,xml),'Invalid export admission');
 inventory(a.exportDir,[model,xml]);
 const {fingerprint:f,reopen}=sourceEvidence(a.candidate,a.report,a.trustedReportSha256,a.exportDir);
 need(eq(f,a.candidateFile)&&eq(f,fp(read(a.copy))),'Candidate or disposable copy differs since admission');
 const xmlBytes=read(a.expectedXml), x=fp(xmlBytes);
 let operatorWitness=null;
 if(witnessPath){
  const w=read(witnessPath,small), s=JSON.parse(w.toString('utf8'));
  need(s.kind==='P1OperatorUiXmlWitness'&&s.schemaVersion===1&&s.admissionSha256===trustedAdmissionSha256&&
   s.activeModelPath===a.copy&&s.xmlPath===a.expectedXml&&s.originalUiExport===true&&s.noEditsOrSave===true&&eq(s.xmlFile,x),'Operator record does not attest exact paths and XML bytes');
  operatorWitness={kind:'OperatorAttestationNotMachineVerified',file:fp(w)};
 }
 inventory(a.exportDir,[model,xml]);
 const binding={status:'P1UiXmlBytesBound',admissionSha256:trustedAdmissionSha256,independentReopenReportSha256:a.trustedReportSha256,candidateFile:f,xmlFile:x,operatorWitness,activeModelMachineVerified:false,xmlContentsVerified:false,engineeringApproved:false,manufacturingApproved:false,productionApproved:false};
 return {binding,reopen,xmlBytes};
}
export function after(...args){return readBoundXmlEvidence(...args).binding;}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  const [mode,...args]=process.argv.slice(2);
  if(mode==='before'&&args.length===4){
   const b=before(...args);
   process.stdout.write(encode(b.admission));process.stderr.write('Admission SHA-256: '+b.admissionSha256+'\n');
  }else if(mode==='after'&&(args.length===2||args.length===3))process.stdout.write(encode(after(...args)));
  else throw Error('Usage: before <candidate.b3d> <trusted-reopen-report.json> <trusted-report-sha256> <fresh-export-dir> | after <saved-admission.json> <trusted-admission-sha256> [operator-witness.json]');
 }catch(e){process.stderr.write(String(e.message)+'\n');process.exitCode=1;}
}
