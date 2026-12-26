// Local, read-only inspection. Neither dispatch nor retry a native session.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as equal} from 'node:util';
import {canonical,check,fileEvidence,hash,read} from './local-preparation.mjs';
import {verifyFormatting} from './resident-source-evidence.mjs';
import {bundleMeasuredDraftScript,loadMeasuredDraftSources,pinMeasuredCatalog} from './measured-draft-bundle.mjs';
import {MEASURED_IDENTITY_KEY,PINNED_SYNTHETIC_FIXTURE,validateMeasuredDraftRecipe,
  isRoundCommitTransition,verifyMeasuredDraftReadback} from './measured-draft-plan.mjs';
import {parseMeasuredBazisXml} from './Verify-MeasuredXml.mjs';
import {verifyMeasuredXmlAgainstRecipe} from './measured-xml-verify.mjs';

const bytes=(file,limit=16*1024*1024)=>read(file,limit,{singleLink:true});
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const noApproval={engineeringApproved:false,productionApproved:false,
  manufacturingBlankSizesVerified:false,attachmentVerified:false};
const draftOnly=o=>Object.keys(noApproval).every(k=>o[k]===false);
const phases=['numbering','numbering-check','reload-candidate','reload-published'];

// Reports stay private. Expose only ordinal positions and known field names.
function failedReview(json){
  const result={state:'failed'};
  try{
    const {before,after}=json('failure.json').snapshotMismatch;
    check(Array.isArray(before.assemblies)&&Array.isArray(after.assemblies),'Invalid assemblies');
    const fields=['identity','name','designation','articlePosition','material','coreThicknessMm',
      'finishedSizeMm','positionMm','boundsMinMm','boundsMaxMm','bent','cuts','cutDetails',
      'bevelVertices','contourSegments','textureOrientation','frontFace','bands','veneers',
      'curveEvidence','curveVertices'];
    const changes=[];
    for(let i=0;i<Math.max(before.assemblies.length,after.assemblies.length);i++){
      const a=before.assemblies[i]?.panels??[],b=after.assemblies[i]?.panels??[];
      check(Array.isArray(a)&&Array.isArray(b),'Invalid panels');
      for(let j=0;j<Math.max(a.length,b.length);j++){
        if(JSON.stringify(a[j])===JSON.stringify(b[j]))continue;
        const changed=fields.filter(k=>JSON.stringify(a[j]?.[k])!==JSON.stringify(b[j]?.[k]));
        if(changes.length<32)changes.push({assembly:i+1,panel:j+1,fields:changed});
      }
    }
    result.panelChanges=changes;
  }catch{ /* A failure marker alone still blocks reuse. */ }
  return result;
}

function inspect(input,options,seen){
  let stage='directory';
  try{
    const dir=path.resolve(input);
    check(!/^[/\\]{2}/.test(dir)&&!dir.slice(2).includes(':'),'Local directories only');
    canonical(dir);
    const local=name=>path.join(dir,name);
    const json=(name,limit)=>JSON.parse(decode(bytes(local(name),limit)));
    const entries=fs.readdirSync(dir);
    const has=name=>entries.some(entry=>entry.toLowerCase()===name);
    if(has('failure.json'))return failedReview(json);
    if(has('draft-attempted')&&!has('receipt.json'))return {state:'uncertain'};
    stage='manifest';
    const m=json('manifest.json'),recipe=json('recipe.json');
    validateMeasuredDraftRecipe(recipe);
    const startModelPath=local('Start-MeasuredDraft.b3d'),outputPath=local('export/'+recipe.projectId+'.b3d');
    check(m.schemaVersion===1&&draftOnly(m)&&m.projectId===recipe.projectId&&
      m.runDirectory===dir&&m.startModelPath===startModelPath&&m.scriptPath===local('Build-MeasuredDraft.js')&&
      m.outputPath===outputPath&&equal(m.totals,recipe.totals)&&Number.isSafeInteger(m.expiresAt)&&
      !seen.has(m.projectId),'Invalid or duplicate package');
    seen.add(m.projectId);
    const compliance=json('compliance-report.json');
    check(typeof compliance.ok==='boolean'&&m.complianceOk===compliance.ok&&
      (m.complianceOk||m.complianceOverride===true)&&m.gostIssueCount===compliance.gostIssues.length&&
      m.shopIssueCount===compliance.shopIssues.length,'Compliance evidence mismatch');
    stage='fixture';
    check(equal(m.fixture,options.fixture)&&equal(fileEvidence(bytes(startModelPath)),m.fixture),'Fixture mismatch');
    stage='source';
    const actual=bytes(m.scriptPath);
    // Read JSON only. No evaluation of the operator's script. Reconstruct the
    // complete trusted bundle and check it before following local catalog paths.
    const match=/^\s*const measuredDraftGrant\s*=\s*(\{[^\n]*\});\s*\/\/ BAZIS_MEASURED_DRAFT_GRANT\s*$/m.exec(decode(actual));
    check(match,'Missing grant');
    const {catalog}=JSON.parse(match[1]);
    const grant={schemaVersion:1,mode:'measured-carcass-draft',...(catalog?{catalog}:{}),
      identityKey:MEASURED_IDENTITY_KEY,runDirectory:dir,startModelPath,outputPath,
      fixture:m.fixture,expiresAt:m.expiresAt,recipe};
    const expected=bundleMeasuredDraftScript({...options.sources,grant});
    check(m.scriptSha256===expected.scriptSha256&&m.implementationSha256===expected.implementationSha256,
      'Stale package');
    if(hash(actual)!==expected.scriptSha256)verifyFormatting(Buffer.from(expected.script),actual);
    stage='catalog';
    check(equal(pinMeasuredCatalog(recipe.fittings??[],catalog??[]),catalog??[]),'Catalog differs');
    stage='inventory';
    const xml=entries.filter(name=>/\.xml$/i.test(name));
    if(recipe.verdict)check(equal(m.verdict,recipe.verdict)&&(!recipe.verdict.partial||m.partialAccepted===true),'Verdict differs');
    const info={...(recipe.verdict?{verdict:recipe.verdict}:{}),complianceOverride:m.complianceOverride===true,panelLab:recipe.panelLab===true};
    if(info.panelLab&&(options.requireXml||xml.length))return {state:'blocked',stage:'lab-xml-unsupported'};
    check(equal(entries,fs.readdirSync(dir)),'Changed inventory during review');
    if(!has('draft-attempted')){
      check(!has('candidate.b3d')&&!has('receipt.json')&&!has('export')&&!xml.length,'Orphan artifacts');
      const remaining=m.expiresAt-Date.now();
      if(remaining<=0)return {state:'expired'};
      check(remaining<=480*60000,'Excessive grant duration');
      return {...info,state:'prepared',secondsRemaining:Math.floor(remaining/1000)};
    }
    stage='receipt';
    check(decode(bytes(local('draft-attempted'),1))==='1','Attempt marker differs');
    const receipt=json('receipt.json',256*1024*1024);
    check(receipt.schemaVersion===1&&receipt.status==='MeasuredDraftReopened'&&receipt.projectId===recipe.projectId&&
      receipt.outputPath===outputPath&&draftOnly(receipt)&&receipt.anchorRestored===true&&
      equal(receipt.totals,recipe.totals)&&receipt.numberingEvidence.length===phases.length&&
      phases.every((phase,i)=>{
        const n=receipt.numberingEvidence[i];
        return n.phase===phase&&n.mode===(i?'check':'allObjects')&&n.verified===true;
      }),'Receipt differs');
    stage='publication';
    canonical(local('export'));
    check(equal(fs.readdirSync(local('export')),[path.basename(outputPath)]),'Unexpected output inventory');
    for(const file of [local('candidate.b3d'),outputPath])
      check(equal(fileEvidence(bytes(file,512*1024*1024)),receipt.file),'Changed model');
    stage='readback';
    if(receipt.roundCommit){
      const {before,after}=receipt.roundCommit;
      check(isRoundCommitTransition(recipe,before,after)&&JSON.stringify(after)===JSON.stringify(receipt.inspection),
        'Unverified fillet transition');
    }
    const verdict=verifyMeasuredDraftReadback(recipe,receipt.inspection);
    if(!verdict.ok)return {state:'blocked',stage,issues:verdict.issues.length};
    if(!xml.length)return {...info,state:options.requireXml?'missing-xml':'reopened',xmlChecked:false};
    stage='xml';
    check(xml.length===1,'Ambiguous XML');
    const parsed=parseMeasuredBazisXml(decode(bytes(local(xml[0]),64*1024*1024)));
    const report=verifyMeasuredXmlAgainstRecipe(recipe,parsed,{receipt,failOnZeroWidthProfiles:options.strict});
    const xmlScope={edgeSideStatus:report.edgeSideStatus,hardwareIdentityStatus:report.hardwareIdentityStatus,
      unexpectedHardwareRows:report.hardwareInventory.unexpected.length};
    if(!report.ok)return {state:'blocked',stage,issues:report.issues.length,...xmlScope};
    return {...info,state:'reopened',xmlChecked:true,zeroWidthProfiles:report.totals.zeroWidthProfiles,...xmlScope};
  }catch{return {state:'blocked',stage};}
}

export function reviewMeasuredBatch(dirs,{fixture=PINNED_SYNTHETIC_FIXTURE,requireXml=false,strict=false}={}){
  check(Array.isArray(dirs)&&dirs.length>=1&&dirs.length<=32,'Provide 1 to 32 prepared directories');
  const options={fixture,requireXml:requireXml||strict,strict,sources:loadMeasuredDraftSources()},seen=new Set();
  const results=dirs.map((dir,i)=>({index:i+1,...inspect(dir,options,seen)}));
  const allReopened=results.every(r=>r.state==='reopened');
  const preflightOnly=!options.requireXml&&results.every(r=>r.state==='prepared');
  return {allReopened,preflightOnly,results,retryAllowed:false,...noApproval};
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2);
  const result=reviewMeasuredBatch(args.filter(a=>!['--require-xml','--strict-zero-width'].includes(a)),
    {requireXml:args.includes('--require-xml'),strict:args.includes('--strict-zero-width')});
  console.log(JSON.stringify(result,null,2));
  if(!result.allReopened&&!result.preflightOnly) process.exitCode=1;
}
