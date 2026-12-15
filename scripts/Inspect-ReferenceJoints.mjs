// Read-only local command: reuses existing accepted component files/reports.
// No grant, new run directory, native session, writes or network.
import path from 'node:path';
import {localProjectLibrary} from './local-project-definition.mjs';
import {canonical} from './local-preparation.mjs';
import {summarizeReferenceJoints} from './reference-joints.mjs';
const args=process.argv.slice(2);
if(process.platform!=='win32'||args.length!==0)throw Error('Usage: node scripts/Inspect-ReferenceJoints.mjs (Windows, no arguments)');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const library=localProjectLibrary(lab),results=[];
for(const family of ['hinged','movento']){
  try{
    // One recent accepted donor of each family. No unrelated customer models.
    const asset=library.select(family);
    results.push(summarizeReferenceJoints(asset,16));
  }catch(error){results.push({family,status:'unavailable',message:String(error.message).slice(0,240)});}
}
console.log(JSON.stringify({schemaVersion:1,status:'LocalReferenceJointEvidence',requiredThicknessMm:16,
  results,nativeMountVerified:false,engineeringApproved:false},null,2));
