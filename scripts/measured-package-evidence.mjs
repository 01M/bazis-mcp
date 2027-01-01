// External evidence shared by resident admission and offline package review.
// The native builder neither imports these predicates nor vouches for host reuse.
import {isDeepStrictEqual as equal} from 'node:util';
import {check,hash} from './local-preparation.mjs';
import {isRoundCommitTransition,donorNumberingTransition,donorReloadTransition,unnumberedSnapshot,verifyMeasuredDraftReadback,
  measuredVerdict,installationRequirements,verifyInstallationReports,analyzeMeasuredMotion,MEASURED_IDENTITY_KEY} from './measured-draft-plan.mjs';
import {isVerifiedResidentReceipt} from './resident-batch.mjs';

export const noApproval=Object.freeze({engineeringApproved:false,productionApproved:false,
  manufacturingBlankSizesVerified:false,attachmentVerified:false});
export const draftOnly=o=>Object.keys(noApproval).every(k=>o?.[k]===false);

export function parseMeasuredGrant(text,manifest,recipe){
  const supplied=JSON.parse(text);
  const {resident,runDirectory,startModelPath,outputPath,fixture,emptySeed,revision,expiresAt}=manifest;
  const empty=Object.hasOwn(manifest,'emptySeed');
  check(empty!==Object.hasOwn(manifest,'fixture'),'Ambiguous start document.');
  const grant={schemaVersion:1,mode:'measured-carcass-draft',...(resident?{resident:true}:{}),
    ...(recipe.fittings?{catalog:supplied.catalog}:{}),identityKey:MEASURED_IDENTITY_KEY,
    runDirectory,startModelPath,outputPath,...(empty?{emptySeed,revision}:{fixture}),expiresAt,recipe};
  check(equal(supplied,grant),'Measured draft grant, recipe or identity differs.');
  return grant;
}

export function verifyPackagePolicy(m,recipe,plan,compliance,kinematics,materials){
  check(recipe.ceilingSourcesYMm?.site===plan.ceilingYMm &&
    recipe.ceilingSourcesYMm?.measured===plan.kinematics?.ceilingYMm,'Installation ceiling sources differ.');
  for (const key of ['roomEnvelope','deliveryAndErection']) {
    check(equal(plan[key],recipe[key]?.survey),
      'Installation survey differs.');
  }
  const survey=plan.kinematics;
  check(equal(plan.corner?.handleMm,recipe.corner?.handleMm),'Corner handle projections differ.');
  const motion=recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion??recipe.hingeMotion??recipe.openingMotion;
  if (plan.roomEnvelope || plan.deliveryAndErection || survey || motion || recipe.hingeClearances) {
    verifyInstallationReports(recipe);
    const pull=survey?.handleProjectionMm??0;
    check((!plan.kinematics?.hingeKinematics || equal(plan.kinematics.hingeKinematics,motion?.hingeKinematics)) &&
      equal(kinematics?.hingeClearances,recipe.hingeClearances),'Hinge kinematics evidence differs.');
    check((survey?.handleProjectionMm===undefined || motion?.handleProjectionMm>=pull) &&
      (!plan.deliveryAndErection || (recipe.deliveryAndErection.handleProjectionMm??0)>=pull),
      'Installation handle projections differ.');
    for (const key of ['obstacles','extraDoors','drawers']) {
      const entries=survey?.[key]??[];
      const actual=new Map((motion?.[key]??[]).map(row=>[row.id,row]));
      check(new Set(entries.map(row=>row.id)).size===entries.length &&
        entries.every(row=>equal(row,actual.get(row.id))),'Installation motion inputs differ.');
    }
    check((survey?.doorMaxAngleDeg===undefined || motion?.doorMaxAngleDeg<=survey.doorMaxAngleDeg) &&
      Object.entries(survey?.doorLimiters??{}).every(([id,max])=>motion?.doorLimiters?.[id]<=max) &&
      (!survey?.nativeAnimation || motion?.animated) && (!survey?.enforce || motion?.enforce),
      'Installation motion limits differ.');
  }
  if (plan.roomEnvelope) check(equal(plan.transfer.map(a=>[a.id,installationRequirements(a)]),
    recipe.assemblies.map(a=>[a.id,installationRequirements(a)])),'Installation requirements differ.');
  check(equal(survey,recipe.motionSurvey),'Installation motion survey differs.');
  check(equal(m.totals,recipe.totals)&&equal(m.unresolved,recipe.unresolved)&&
    plan.source===recipe.source&&equal(plan.unresolved??[],recipe.unresolved)&&
    equal({width:plan.width,height:plan.height,depth:plan.depth},recipe.projectBoundsMm),
    'Measured plan or inventory differs.');
  check(typeof compliance.ok==='boolean'&&Array.isArray(compliance.gostIssues)&&Array.isArray(compliance.shopIssues)&&
    m.complianceOk===compliance.ok&&typeof m.complianceOverride==='boolean'&&
    (compliance.ok||m.complianceOverride===true)&&m.gostIssueCount===compliance.gostIssues.length&&
    m.shopIssueCount===compliance.shopIssues.length&&compliance.ok===(m.gostIssueCount+m.shopIssueCount===0),
    'Compliance evidence mismatch.');
  check(equal(recipe.unverified,compliance.unverified) && (!recipe.hingeClearances ||
    (compliance.unverified?.includes('HINGE_TRAJECTORY_UNVERIFIED') &&
     (!recipe.hingeClearances.some(h=>h.minGapMm===null || h.gapMm===null) ||
       compliance.unverified.includes('HINGE_GAP_UNVERIFIED')))), 'Unverified compliance evidence differs.');
  if(motion||survey||kinematics!==undefined||Object.hasOwn(m,'kinematicsOk')){
    check(kinematics?.ok===true&&m.kinematicsOk===true&&Array.isArray(kinematics.conflicts)&&
      kinematics.conflicts.length===0&&m.kinematicsConflictCount===0 &&
      kinematics.nativeKinematicsVerified===false &&
      equal(kinematics,JSON.parse(JSON.stringify(analyzeMeasuredMotion(recipe,motion??{})))),
      'Kinematics evidence differs.');
  }
  if(materials!==undefined||Object.hasOwn(m,'materialCatalogOk')){
    check(materials?.ok===true&&m.materialCatalogOk===true&&
      m.materialCatalogVerified===(materials.materialCatalogVerified===true)&&
      m.materialMatchLevel===materials.matchLevel&&m.materialCatalogSourceMode===materials.sourceMode,
      'Material catalog evidence differs.');
  }
  const v=recipe.verdict;
  check(equal(m.verdict,v),'Verdict differs.');
  if(v){
    check(equal(v,measuredVerdict(plan,compliance,kinematics??{ok:v.kinematicsOk},recipe))&&
      !v.issues.length&&v.kinematicsOk!==false&&m.ok===(v.ok&&compliance.ok)&&
      m.partialAccepted===v.partial,'Measured verdict or explicit partial acceptance differs.');
  }
}

// Reverse only the claimed depth edits. The digest covers the complete
// unnumbered first readback, including rows omitted from a tampered witness.
function verifyDonorNumbering(receipt,recipe,after){
  const rows=receipt.donorNumberingTransition;
  const message='Unverified donor numbering transition.';
  check(Array.isArray(rows) && rows.length>0 && rows.length<=recipe.fittings?.length &&
    verifyMeasuredDraftReadback(recipe,after).ok,message);
  const before=structuredClone(after);
  for(const row of rows){
    check(row && Number.isSafeInteger(row.index) && row.index>=0,message);
    const {id,index,beforeT,beforeBoreT}=row;
    const item=before.fittings.find(f=>f.id===id);
    const bore=before.bores.find(b=>b.fittingId===id && b.drillMode===1);
    check(item?.rawDefinitions?.[index] && item.definitions[index] && bore,message);
    item.rawDefinitions[index].t=item.definitions[index].t=beforeT;
    bore.t=beforeBoreT;
  }
  check(hash(JSON.stringify(unnumberedSnapshot(before)))===receipt.donorNumberingBeforeSha256 &&
    verifyMeasuredDraftReadback(recipe,before,{requirePositions:false}).ok &&
    equal(donorNumberingTransition(recipe,before,after),rows),message);
}

// Walk every observation, including unchanged steps with no witness. Otherwise
// a missing step could hide a difference between the two native reloads.
function committedBeforeReload(receipt,recipe){
  const entries=receipt.donorReloadTransitions, message='Unverified donor reload transition.';
  let current=receipt.inspection;
  check(Array.isArray(entries) && entries.length>0 && entries.length<=4 &&
    verifyMeasuredDraftReadback(recipe,current).ok,message);
  let remaining=entries.length;
  const published={};
  for(const stage of ['reload-published','reload-candidate']){
    for(const step of ['check','load']){
      if(stage==='reload-published') published[step]=JSON.stringify(current);
      else check(published[step]===JSON.stringify(current),message);
      const entry=entries[remaining-1];
      if(entry?.stage!==stage || entry.step!==step) continue;
      remaining--;
      const {changes,beforeSha256}=entry;
      check(Object.keys(entry).length===4 && Array.isArray(changes) && changes.length>0 &&
        changes.length<=recipe.fittings?.length,message);
      const previous=structuredClone(current);
      for(const row of changes){
        check(row && Number.isSafeInteger(row.index) && row.index>=0 && Number.isFinite(row.beforeT),message);
        const item=previous.fittings.find(f=>f.id===row.id);
        check(item?.rawDefinitions?.[row.index] && item.definitions[row.index],message);
        item.rawDefinitions[row.index].t=item.definitions[row.index].t=row.beforeT;
      }
      check(hash(JSON.stringify(previous))===beforeSha256 &&
        verifyMeasuredDraftReadback(recipe,previous).ok &&
        equal(donorReloadTransition(recipe,previous,current),changes),message);
      current=previous;
    }
  }
  check(remaining===0,message);
  return current;
}

const phases=['numbering','numbering-check','reload-candidate','reload-published'];
export function verifyDraftReceipt(receipt,grant){
  check(receipt.outputPath===grant.outputPath,'Measured draft output path differs.');
  check(equal(receipt.emptySeed,grant.emptySeed)&&!Object.hasOwn(receipt,'fixture'),'Draft recovery pin differs.');
  if(grant.emptySeed)check(receipt.revision===grant.revision&&receipt.grantSha256===hash(JSON.stringify(grant)),
    'Draft receipt belongs to a different grant or revision.');
  verifyReceiptRecord(receipt,grant.recipe);
}

// Offline review can check the native record without seeing the local grant.
// Only package review checks the authorized path, markers and actual bytes.
export function verifyReceiptRecord(receipt,recipe){
  check(receipt.schemaVersion===1&&receipt.status==='MeasuredDraftReopened'&&
    receipt.projectId===recipe.projectId&&
    receipt.anchorRestored===true&&draftOnly(receipt),
    'Measured draft receipt status or approval boundary invalid.');
  const evidence=receipt.numberingEvidence;
  check(equal(receipt.totals,recipe.totals)&&Array.isArray(evidence)&&evidence.length===phases.length&&
    phases.every((phase,i)=>evidence[i]?.phase===phase&&
      evidence[i].mode===(i?'check':'allObjects')&&evidence[i].verified===true),
    'Measured draft totals or numbering evidence differs.');
  const committed=Object.hasOwn(receipt,'donorReloadTransitions') ?
    committedBeforeReload(receipt,recipe) : receipt.inspection;
  if(Object.hasOwn(receipt,'roundCommit')){
    const {before,after}=receipt.roundCommit;
    check(isRoundCommitTransition(recipe,before,after)&&JSON.stringify(after)===JSON.stringify(committed),
      'Unverified fillet transition.');
  }
  if(Object.hasOwn(receipt,'donorNumberingTransition') || Object.hasOwn(receipt,'donorNumberingBeforeSha256'))
    verifyDonorNumbering(receipt,recipe,receipt.roundCommit?.before??committed);
}

export const isResidentMarker=name=>name.startsWith('host-')||name==='resident-result.json'||
  name==='batch-stopped.json'||name==='worker-attempted';
export function verifyUnusedPackage(names,expiresAt,resident,now){
  const remaining=expiresAt-now;
  check(!names.some(name=>isResidentMarker(name)||name.endsWith('.xml')||
    ['draft-attempted','receipt.json','failure.json','candidate.b3d','export'].includes(name)),
    'Measured draft expired or consumed.');
  check(remaining<=(resident?60:480)*60000,'Excessive grant duration.');
  return remaining;
}

export function checkResidentMarkers(names,phase){
  check(['native','accepted','complete'].includes(phase),'Unknown resident phase.');
  const permitted=['host-claimed','host-native-complete.json'];
  if(phase!=='native')permitted.push('host-measured-acceptance.json','host-complete.json');
  if(phase==='complete')permitted.push('resident-result.json');
  check(permitted.every(name=>names.includes(name))&&
    !names.some(name=>name==='failure.json'||(isResidentMarker(name)&&!permitted.includes(name))),
    'Resident evidence has a missing, failed, pending or conflicting marker.');
}

// At independent acceptance only the native receipt exists. A subsequent
// offline review must also prove the controller accepted it and the host
// acknowledged that exact receipt before the terminal status was issued.
export function verifyResidentChain(names,readText,evidence,phase){
  checkResidentMarkers(names,phase);
  const {measuredId,revision,grantSha256,receiptSha256,candidateFile,outputFile}=evidence;
  const identity={measuredId,revision,grantSha256,receiptSha256};
  const expected={...identity,candidateFile,outputFile,anchorRestored:true};
  const json=name=>JSON.parse(readText(name));
  check(readText('host-claimed')==='1'&&equal(json('host-native-complete.json'),expected),
    'Resident claim or native anchor receipt differs.');
  if(phase!=='native'){
    const acceptance={...identity,candidateSha256:candidateFile.sha256,outputSha256:outputFile.sha256,
      independentReadbackVerified:true,...noApproval};
    check(equal(json('host-measured-acceptance.json'),acceptance)&&equal(json('host-complete.json'),expected)&&
      (phase==='accepted'||isVerifiedResidentReceipt(measuredId,json('resident-result.json'))),
      'Resident final acceptance or host restoration differs.');
  }
}
