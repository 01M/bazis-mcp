// P1 evidence only. No CAD access, output files, or export generation.
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {readBoundXmlEvidence} from './xml-export-intake.mjs';
import {reconcileVerifiedP1Faces,P1_FACE_XML_SCOPE} from './p1-xml-face-evidence.mjs';
const pins=/^[a-f0-9]{64}$/;
export function compareBoundP1Xml(admission,admissionSha,xmlSha,witness){
 if(!pins.test(xmlSha))throw Error('Trusted XML SHA-256 required');
 const {binding,reopen,xmlBytes}=readBoundXmlEvidence(admission,admissionSha,witness);
 if(xmlBytes.length>32*1024*1024)throw Error('XML exceeds P1 parser cap');
 if(binding.xmlFile.sha256!==xmlSha)throw Error('Trusted XML SHA-256 differs');
 const script=fileURLToPath(new URL('./Read-P1XmlRows.ps1',import.meta.url));
 const result=spawnSync('pwsh',['-NoLogo','-NoProfile','-NonInteractive','-File',script],{
  input:xmlBytes,encoding:'utf8',timeout:15000,maxBuffer:32*1024*1024,windowsHide:true});
 if(result.error||result.status!==0)throw Error('P1 XML parser rejected the pinned bytes'+
  (result.stderr?': '+result.stderr.trim().slice(0,512):''));
 const rows=JSON.parse(result.stdout);
 const compared=reconcileVerifiedP1Faces(reopen,r=>r===reopen,rows,{mapping:P1_FACE_XML_SCOPE});
 return {status:compared.ok?'P1BoundXmlFieldsMatched':'P1BoundXmlNeedsReview',binding,compared,
  pinnedXmlFieldsMatched:compared.ok,activeModelMachineVerified:false,nativeFormatAccepted:false,
  engineeringApproved:false,manufacturingApproved:false,productionApproved:false};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  const args=process.argv.slice(2);
  if(![3,4].includes(args.length))throw Error('Usage: compare-bound-p1-xml <admission.json> <trusted-admission-sha256> <trusted-xml-sha256> [operator-witness.json]');
  const r=compareBoundP1Xml(...args);
  process.stdout.write(JSON.stringify(r)+'\n');
  if(!r.pinnedXmlFieldsMatched)process.exitCode=2;
 }catch(e){process.stderr.write(String(e.message)+'\n');process.exitCode=1;}
}
