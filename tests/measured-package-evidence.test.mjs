import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {MEASURED_IDENTITY_KEY,measuredVerdict} from '../scripts/measured-draft-plan.mjs';
import {parseMeasuredGrant,verifyPackagePolicy,verifyDraftReceipt,
  verifyResidentChain,verifyUnusedPackage} from '../scripts/measured-package-evidence.mjs';

const flags={engineeringApproved:false,productionApproved:false,
  manufacturingBlankSizesVerified:false,attachmentVerified:false};
const id='measured-'+'a'.repeat(32);
test('only an exact data grant matching the package route and recipe is reconstructed',()=>{
  const recipe={projectId:id};
  const paths={runDirectory:'run',startModelPath:'start',outputPath:'output',fixture:{bytes:10},expiresAt:200};
  const grant={schemaVersion:1,mode:'measured-carcass-draft',identityKey:MEASURED_IDENTITY_KEY,...paths,recipe};
  const parse=text=>parseMeasuredGrant(text,paths,recipe);
  assert.deepEqual(parse(JSON.stringify(grant,null,2)),grant);
  assert.throws(()=>parse(JSON.stringify({...grant,resident:true})));
  assert.throws(()=>parse('{"x":Math.max(1,2)}'));
  property('bound-grant-data',24,({pick,int})=>{
    const resident=pick([true,false]);
    const expected=resident?{...grant,resident:true}:grant;
    const read=g=>parseMeasuredGrant(JSON.stringify(g,null,int(0,6)),{...paths,resident},recipe);
    assert.deepEqual(read(expected),expected);
    assert.throws(()=>read({...expected,[pick([...Object.keys(expected),'allowActiveBridge'])]:null}));
  });
});

test('missing partial admission and inconsistent compliance never qualify for dispatch',()=>{
  const bounds={width:500,height:600,depth:400};
  const plan={...bounds,source:'s',zones:[{id:'one',status:'planned'},{id:'two',status:'previewOnly'}]};
  const report={ok:true,gostIssues:[],shopIssues:[]};
  const verdict=measuredVerdict(plan,report,{ok:true});
  const recipe={source:'s',projectBoundsMm:bounds,unresolved:[],totals:{panels:1},verdict};
  const m={totals:recipe.totals,unresolved:[],ok:false,partialAccepted:true,verdict,
    complianceOk:true,complianceOverride:false,gostIssueCount:0,shopIssueCount:0};
  const check=(manifest=m,compliance=report)=>verifyPackagePolicy(manifest,recipe,plan,compliance);
  check();
  assert.throws(()=>check({...m,partialAccepted:false}));
  assert.throws(()=>check({...m,complianceOk:false}));
  assert.throws(()=>check(m,{...report,gostIssues:[{}]}));
  assert.throws(()=>check({...m,kinematicsOk:true}));
  assert.throws(()=>check({...m,materialCatalogOk:true}));
  property('measured-package-sidecars',24,({pick})=>{
    const copy=structuredClone(m);
    delete copy[pick(['totals','ok','complianceOverride','gostIssueCount','shopIssueCount','verdict','partialAccepted'])];
    assert.throws(()=>check(copy));
  });
});

test('receipt requires all four numbering phases and the exact totals and round transition',()=>{
  const recipe={projectId:id,totals:{panels:2},assemblies:[]};
  const receipt={schemaVersion:1,status:'MeasuredDraftReopened',projectId:id,outputPath:'file',
    anchorRestored:true,...flags,totals:recipe.totals,
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published'].map(
      (phase,i)=>({phase,mode:i?'check':'allObjects',verified:true}))};
  const check=r=>verifyDraftReceipt(r,{recipe,outputPath:'file'});
  check(receipt);
  assert.throws(()=>check({...receipt,numberingEvidence:undefined}));
  const missingFinal=structuredClone(receipt);
  missingFinal.numberingEvidence[3].verified=false;
  assert.throws(()=>check(missingFinal));
  assert.throws(()=>check({...receipt,totals:{panels:1}}));
  assert.throws(()=>check({...receipt,roundCommit:{before:{},after:{}}}));
  for(const key of Object.keys(flags))assert.throws(()=>check({...receipt,[key]:true}));
  property('measured-package-numbering',32,({int,pick})=>{
    const bad=structuredClone(receipt);
    bad.numberingEvidence[int(0,3)][pick(['verified','phase','mode'])]=false;
    assert.throws(()=>check(bad));
  });
});

test('resident markers block admission and both host receipts must match the independent publication',()=>{
  const identity={measuredId:id,revision:'b'.repeat(40),grantSha256:'c'.repeat(64),receiptSha256:'d'.repeat(64)};
  const file={bytes:15,sha256:'e'.repeat(64)};
  const evidence={...identity,candidateFile:file,outputFile:file};
  const native={...evidence,anchorRestored:true};
  const acknowledgment={...identity,candidateSha256:file.sha256,outputSha256:file.sha256,
    independentReadbackVerified:true,...flags};
  const terminal={status:'ResidentMeasuredDraftVerified',measuredId:id,anchorRestored:true,
    independentReadbackVerified:true,...flags};
  const pending={'host-claimed':1,'host-native-complete.json':native};
  const all={...pending,'host-measured-acceptance.json':acknowledgment,
    'host-complete.json':native,'resident-result.json':terminal};
  const verify=(records,final=true)=>verifyResidentChain(Object.keys(records),
    name=>JSON.stringify(records[name]),evidence,final?'complete':'native');
  assert.equal(verifyUnusedPackage([],3100,true,100),3000);
  assert.throws(()=>verifyUnusedPackage([],3600101,true,100));
  verify(pending,false);
  assert.throws(()=>verify({...pending,'host-native-complete.json':{...native,anchorRestored:false}},false));
  assert.throws(()=>verify({...pending,'host-measured-acceptance.pending':acknowledgment},false));
  assert.throws(()=>verify(pending));
  verify(all);
  const {'resident-result.json':_terminal,...accepted}=all;
  const beforeResult=records=>verifyResidentChain(Object.keys(records),
    name=>JSON.stringify(records[name]),evidence,'accepted');
  beforeResult(accepted);
  assert.throws(()=>beforeResult(all));
  assert.throws(()=>beforeResult({...accepted,'host-complete.json':{...native,receiptSha256:'wrong'}}));
  assert.throws(()=>verify({...all,'host-claimed':'cancelled'}));
  assert.throws(()=>verify({...all,'host-complete.json':{...native,anchorRestored:false}}));
  assert.throws(()=>verify({...all,'host-measured-acceptance.json':{...acknowledgment,outputSha256:'stale'}}));
  assert.throws(()=>verify({...all,'resident-result.json':{...terminal,anchorRestored:false}}));
  assert.throws(()=>verify({...all,'resident-result.json':{...terminal,status:'ResidentSessionFailedOrUncertain'}}));
  for(const marker of ['host-claimed','host-request.json','host-measured-acceptance.pending','host-failure.json',
    'host-measured-rejected.json','resident-result.json','batch-stopped.json','failure.json']){
    assert.throws(()=>verifyUnusedPackage([marker],3100,true,100));
    if(!(marker in all))assert.throws(()=>verify({...all,[marker]:{}}));
  }
  property('resident-acceptance-bindings',48,({pick})=>{
    const key=pick(Object.keys(all).slice(1)),record=all[key];
    const copy={...record,[pick(Object.keys(record))]:null};
    assert.throws(()=>verify({...all,[key]:copy}));
  });
});
