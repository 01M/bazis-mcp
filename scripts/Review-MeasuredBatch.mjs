// Packages stay read-only. Optional private XML reports never dispatch or retry a native session.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical,check,read} from './local-preparation.mjs';
import {loadMeasuredDraftSources} from './measured-draft-bundle.mjs';
import {PINNED_SYNTHETIC_FIXTURE} from './measured-draft-plan.mjs';
import {noApproval,isResidentMarker,verifyUnusedPackage,verifyResidentChain} from './measured-package-evidence.mjs';
import {readMeasuredPackage,verifyPackagePublication} from './measured-resident-artifact.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {parseMeasuredBazisXml} from './Verify-MeasuredXml.mjs';
import {verifyMeasuredXmlAgainstRecipe} from './measured-xml-verify.mjs';
import {xmlReportWriter} from './measured-xml-reports.mjs';
import {reviewCatalogGeometry} from './catalog-geometry.mjs';

const bytes=(file,limit=16*1024*1024)=>read(file,limit,{singleLink:true});
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

// Reports stay private. Expose only ordinal positions and known field names.
function failedReview(json){
  const result={state:'failed'};
  try{
    const {before,after}=json('failure.json').snapshotMismatch;
    check(Array.isArray(before.assemblies)&&Array.isArray(after.assemblies),'Invalid assemblies');
    const fields=['identity','name','designation','articlePosition','material','coreThicknessMm',
      'finishedSizeMm','positionMm','boundsMinMm','boundsMaxMm','bent','cuts','cutDetails',
      'bevelVertices','faceVertices','contourSegments','textureOrientation','frontFace','bands','veneers',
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

function inspect(input,options,seen,index){
  let stage='directory';
  const status={};
  try{
    const dir=path.resolve(input);
    check(!/^[/\\]{2}/.test(dir)&&!dir.slice(2).includes(':'),'Local directories only');
    canonical(dir);
    const local=name=>path.join(dir,name);
    const json=(name,limit)=>JSON.parse(decode(bytes(local(name),limit)));
    const entries=fs.readdirSync(dir);
    const names=entries.map(name=>name.toLowerCase());
    const has=name=>names.includes(name);
    if(has('measured-grant.json')||names.some(isResidentMarker)){
      const failed=has('host-failure.json')||has('host-measured-rejected.json')||has('batch-stopped.json');
      Object.assign(status,{artifactState:'uncertain',residentState:failed?'failed':'uncertain'});
    }
    if(has('failure.json'))return {...failedReview(json),...(status.residentState?{...status,artifactState:'failed'}:{})};
    if(has('draft-attempted')&&!has('receipt.json'))return {state:'uncertain',...status};
    const pkg=readMeasuredPackage(dir,{entries,sources:options.sources,expectedFixture:options.fixture,readRevision:options.readRevision,
      stage:value=>{stage=value;}});
    const {manifest:m,grant:{recipe}}=pkg;
    check(!seen.has(m.projectId),'Duplicate package');
    seen.add(m.projectId);
    const xml=entries.filter(name=>/\.xml$/i.test(name));
    const info={...(m.emptySeed?{startMode:'empty-seed',revision:m.revision}:{}),
      ...(recipe.verdict?{verdict:recipe.verdict}:{}),complianceOverride:m.complianceOverride===true,panelLab:recipe.panelLab===true};
    if(info.panelLab&&(options.requireXml||xml.length))return {state:'blocked',stage:'lab-xml-unsupported',...status};
    if(!has('draft-attempted')){
      if(m.resident&&names.some(isResidentMarker))return {state:status.residentState,stage:'resident',...status};
      pkg.stable();
      const remaining=verifyUnusedPackage(names,m.expiresAt,m.resident,Date.now());
      if(remaining<=0)return {state:'expired'};
      return {...info,state:'prepared',secondsRemaining:Math.floor(remaining/1000),
        ...(m.resident?{artifactState:'prepared',residentState:'prepared'}:{})};
    }
    const {receipt,evidence}=verifyPackagePublication(pkg);
    if(receipt.donorNumberingTransition) info.donorNumberingChanges=receipt.donorNumberingTransition.length;
    if(receipt.donorReloadTransitions) info.donorReloadChanges=receipt.donorReloadTransitions
      .reduce((count,entry)=>count+entry.changes.length,0);
    stage='catalog-geometry';
    const geometry=reviewCatalogGeometry(recipe,receipt.inspection.fittings,{calculatedBores:receipt.inspection.bores});
    if(geometry.status==='partial') info.catalogGeometry={
      status:geometry.status,physicalFitVerified:false,
      housingsWithoutPocketBody:geometry.supports.filter(s=>s.coveredDepthMm===0).length,
      strikes:geometry.strikes.length
    };
    if(m.resident){
      stage='resident';
      status.artifactState='reopened';
      try{verifyResidentChain(names,pkg.text,evidence,'complete');}
      catch{return {state:status.residentState,stage,...status};}
    }
    if(!xml.length){
      stage='inventory';
      pkg.stable();
      if(m.resident)status.residentState='verified';
      return {...info,...status,state:options.requireXml?'missing-xml':'reopened',xmlChecked:false};
    }
    stage='xml';
    check(xml.length===1,'Ambiguous XML');
    const parsed=parseMeasuredBazisXml(pkg.text(xml[0],64*1024*1024));
    const report=verifyMeasuredXmlAgainstRecipe(recipe,parsed,{receipt,failOnZeroWidthProfiles:options.strict});
    pkg.stable();
    if(m.resident)status.residentState='verified';
    const xmlScope={edgeSideStatus:report.edgeSideStatus,hardwareIdentityStatus:report.hardwareIdentityStatus,
      unexpectedHardwareRows:report.hardwareInventory.unexpected.length};
    if(options.writeReport){
      try{xmlScope.xmlReport=options.writeReport(index,report);}
      catch{return {state:'blocked',stage:'xml-report',issues:report.issues.length,...xmlScope,...status};}
    }
    if(!report.ok)return {state:'blocked',stage,issues:report.issues.length,...xmlScope,...status};
    return {...info,...status,state:'reopened',xmlChecked:true,zeroWidthProfiles:report.totals.zeroWidthProfiles,...xmlScope};
  }catch(error){return {state:'blocked',stage,...status,...(error.issueCount?{issues:error.issueCount}:{})};}
}

export function reviewMeasuredBatch(dirs,{fixture=PINNED_SYNTHETIC_FIXTURE,requireXml=false,strict=false,xmlReports,
  readRevision=currentCleanRevision}={}){
  check(Array.isArray(dirs)&&dirs.length>=1&&dirs.length<=32,'Provide 1 to 32 prepared directories');
  const writeReport=xmlReports===undefined?undefined:xmlReportWriter(dirs,xmlReports);
  let revision;
  const options={fixture,requireXml:requireXml||strict||!!writeReport,strict,writeReport,sources:loadMeasuredDraftSources(),
    readRevision:()=>revision??=readRevision({includeUntracked:true})},seen=new Set();
  const results=dirs.map((dir,i)=>({index:i+1,...inspect(dir,options,seen,i+1)}));
  if(revision)check(readRevision({includeUntracked:true})===revision,'Checkout changed during review.');
  const allReopened=results.every(r=>r.state==='reopened');
  const preflightOnly=!options.requireXml&&results.every(r=>r.state==='prepared');
  return {allReopened,preflightOnly,results,retryAllowed:false,...noApproval};
}

export function reviewMeasuredArgs(args){
  const dirs=[];
  let xmlReports,requireXml=false,strict=false;
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--require-xml')requireXml=true;
    else if(arg==='--strict-zero-width')strict=true;
    else if(arg==='--xml-reports'){
      check(xmlReports===undefined&&args[i+1]&&!args[i+1].startsWith('--'),'Choose one report directory.');
      xmlReports=args[++i];
    }else{
      check(!arg.startsWith('--'),'Unknown review option.');
      dirs.push(arg);
    }
  }
  return {dirs,options:{requireXml,strict,xmlReports:xmlReports??(requireXml?true:undefined)}};
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  try{
    const {dirs,options}=reviewMeasuredArgs(process.argv.slice(2));
    const result=reviewMeasuredBatch(dirs,options);
    console.log(JSON.stringify(result,null,2));
    if(!result.allReopened&&!result.preflightOnly)process.exitCode=1;
  }catch{
    console.error('Usage: Review-MeasuredBatch.mjs DIR [...] [--require-xml] [--strict-zero-width] [--xml-reports NEW_ABSOLUTE_DIR]');
    process.exitCode=1;
  }
}
