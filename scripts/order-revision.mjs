// Pure revision comparison. The local CLI obtains byte observations. No path
// from a passport or an MCP request is ever used to open a file.
import {hash} from './local-preparation.mjs';
import {draftOnly,noApproval} from './measured-package-evidence.mjs';

export const MAX_FITTING_PINS=1024;
const artifacts=['recipe','receipt','b3d','xml','album'];
const metadata=['orderId','revisionId','parentRevisionId','codeRevision','measurements','openQuestions','intent'];
const sources=['catalog','shopProfile'];
const required=(ok,field)=>{if (!ok) throw Error('Invalid order revision: '+field);};
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function keys(x,expected,label) {
  required(record(x)&&Object.keys(x).length===expected.length&&expected.every(k=>Object.hasOwn(x,k)),label);
}

// A corruption check on a trusted, locally issued record, not a signature.
// JSON keys are unordered, array order (layers, datums, etc.) is significant.
function canonical(x,depth=0) {
  required(depth<64,'nesting depth');
  if (Array.isArray(x)) return '['+x.map(v=>canonical(v,depth+1)).join(',')+']';
  if (record(x)) return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k],depth+1)).join(',')+'}';
  required(x===null||typeof x==='boolean'||typeof x==='string'||Number.isFinite(x),'non-JSON value');
  return JSON.stringify(x);
}

export function validateObservation(state,issued=false) {
  keys(state,[...metadata,...sources,...artifacts],'observation fields');
  const {orderId,revisionId,parentRevisionId,measurements,openQuestions,intent,codeRevision}=state;
  required(text(orderId)&&text(revisionId)&&(parentRevisionId===null||
    (text(parentRevisionId)&&revisionId!==parentRevisionId)),'lineage');
  required(typeof codeRevision==='string'&&/^[0-9a-f]{40}$/.test(codeRevision),'code SHA');
  required(record(measurements)&&Object.keys(measurements).length>0,'measurements');
  required(Array.isArray(openQuestions)&&openQuestions.every(q=>typeof q==='string'&&q.trim()&&q.length<=2048),'open questions');
  required(record(intent)&&record(intent.measured)&&Object.keys(intent.measured).length>0,'intent');
  for (const key of [...sources,...artifacts]) {
    const pin=state[key];
    if (pin===null&&(!issued||key==='xml'||key==='album')) continue;
    const versioned=sources.includes(key);
    const fields=versioned?['bytes','sha256','version']:['bytes','sha256'];
    if (key==='catalog'&&record(pin?.fittings)) {
      fields.push('fittings');
      const entries=Object.entries(pin.fittings);
      required(entries.length>0&&entries.length<=MAX_FITTING_PINS&&entries.every(([id,digest])=>text(id)&&
        typeof digest==='string'&&/^[0-9a-f]{64}$/.test(digest)),'fitting pins');
    }
    keys(pin,fields,key);
    required(Number.isSafeInteger(pin.bytes)&&pin.bytes>0&&typeof pin.sha256==='string'&&
      /^[0-9a-f]{64}$/.test(pin.sha256)&&(!versioned||text(pin.version)),key);
  }
  required(Buffer.byteLength(canonical(state))<=16*1024*1024,'size');
}

function fingerprint(record) {
  required(record.schemaVersion===1&&record.purpose==='order-revision'&&draftOnly(record),'version or approvals');
  required(typeof record.projectId==='string'&&/^measured-[0-9a-f]{32}$/.test(record.projectId),'project');
  validateObservation(record.issued,true);
  return hash(canonical(record));
}

export function issueOrderRevision(state,projectId) {
  const body={schemaVersion:1,purpose:'order-revision',projectId,issued:structuredClone(state),...noApproval};
  return {...body,fingerprint:fingerprint(body)};
}

// Neither a byte match nor an unambiguous three-way comparison can sign a
// drawing. Completeness is limited to the evidence available to this check.
export function orderEvidence(freshness,scope,reasons,verified) {
  const status=reasons.length?'incomplete':verified?'complete':'unverified';
  return {freshness,technicalCompleteness:{scope,status,reasons},signatureStatus:'unsigned',...noApproval};
}

export function checkOrderRevision({passport,current,compact=false}) {
  keys(passport,['schemaVersion','purpose','projectId','issued','fingerprint',...Object.keys(noApproval)],'passport fields');
  const {fingerprint:expected,...body}=passport;
  required(expected===fingerprint(body),'passport fingerprint');
  validateObservation(current);
  const {issued}=body;
  required(issued.orderId===current.orderId,'different order');
  const changes=[...metadata,...sources,...artifacts].filter(key=>canonical(issued[key])!==canonical(current[key]));
  const changed=key=>changes.includes(key);
  const inputs=['revisionId','parentRevisionId','measurements','intent',...sources].filter(changed);
  const results={};
  for (const key of artifacts) {
    const reasons=[];
    const dependency=k=>reasons.push(k+(current[k]===null?'.missing':issued[k]===null?'.unrecorded':'.changed'));
    if (!issued[key]) reasons.push(key+(current[key]?'.unrecorded':'.unissued'));
    else if (!current[key]||changed(key)) dependency(key);
    if (issued[key]) {
      inputs.forEach(dependency);
      if (key!=='recipe'&&changed('recipe')) dependency('recipe');
      if (['receipt','xml','album'].includes(key)&&changed('b3d')) dependency('b3d');
      if (['xml','album'].includes(key)&&changed('receipt')) dependency('receipt');
    }
    const status=!issued[key]?'unissued':!current[key]?'missing':changed(key)?'modified':
      reasons.length?'stale':'current';
    results[key]={status,reasons};
  }
  const stale=artifacts.filter(k=>results[k].status!=='current');
  const survey=current.intent.measured.roomEnvelope;
  const reasons=[...sources,...artifacts].filter(key=>current[key]===null).map(key=>key+'.missing');
  if (current.openQuestions.length) reasons.push('openQuestions');
  if (survey && survey.measurementStage!=='finished') reasons.push('finishedSurvey');
  const reviewRequired=stale.length>0||current.openQuestions.length>0||changes.length>0||reasons.includes('finishedSurvey');
  const result={ok:stale.length===0,reviewRequired,changes,artifacts:results,
    summary:{outOfDate:stale,openQuestions:current.openQuestions.length},
    ...orderEvidence(stale.length?'stale':'current','order',reasons,false)};
  if (compact) return {...result,compact:true};
  return {...result,orderId:current.orderId,revisionId:current.revisionId,parentRevisionId:current.parentRevisionId,
    issuedRevisionId:issued.revisionId,codeRevision:current.codeRevision,issuedCodeRevision:issued.codeRevision,
    openQuestions:current.openQuestions};
}
