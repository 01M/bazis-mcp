// Diagnostic API 9 inventory for arbitrary orders. Run each independent strict
// check on its own evidence. A failed read must never become an empty operation.
import {inspectReferencePanel, inspectReferenceBores, inspectReferenceCarrier, referenceContour,
  reviewMechanisms, referenceSource} from './reference-audit.mjs';
import {reviewHardware} from './reference-hardware.mjs';

const text = x => typeof x === 'string' && x.trim() !== '';
const count = a => Array.isArray(a) ? a.length : null;
const identify = ({uid, name, parentUid}) => ({
  uid, parentUid:text(parentUid) ? parentUid : null, name:text(name) ? name : null
});
const reason = error => error instanceof TypeError ? 'Malformed evidence' : error.message;

function duplicates(records, uid, code, findings) {
  const first = new Map();
  records.forEach(({position,direction,diameterMm,depthMm,drillMode}, index) => {
    const key = JSON.stringify([position,direction,diameterMm,depthMm,drillMode]);
    if (first.has(key)) findings.push({code,uid,index,duplicateOf:first.get(key)});
    else first.set(key,index);
  });
}

function present(summary, panels, joints, findings, compact) {
  const result = {summary, engineeringApproved:false, productionApproved:false,
    manufacturingBlankSizesVerified:false, attachmentVerified:false};
  for (const [key, list] of Object.entries(findings)) summary[key] = list.length;
  result.ok = Object.values(findings).every(list => !list.length);
  if (!compact) return {...result, panels, joints, ...findings};
  const omitted = {};
  for (const [key,list] of Object.entries(findings)) {
    result[key] = list.slice(0,8).map((item,index) => {
      const path = key+'['+index+']';
      return Buffer.byteLength(JSON.stringify(item)) <= 512 ? {path,...item} :
        {path,code:item.code,truncated:true};
    });
    omitted[key] = list.length - result[key].length;
  }
  return {...result, compact:true, omitted};
}

export function auditOrderReference(r, {bindings=[], compact=false}={}) {
  if (r?.purpose !== 'read-only-order-reference' || r.schemaVersion !== 1 ||
      r.apiVersion !== 9 || r.units !== 'mm' || !Array.isArray(r.rows) || !Array.isArray(bindings))
    throw Error('Expected API 9 read-only-order-reference v1 in mm and an array of bindings');
  const defects=[], ambiguities=[], missingData=[], panels=[], joints=[];
  const rows=new Map(), semantic=new Map(), unreadable=new Map(), drilling=new Map();
  const sourceValid = referenceSource(r);
  if (!sourceValid) missingData.push({code:'UNVERIFIED_SOURCE'});
  const readsValid = Array.isArray(r.readIssues) && r.readIssues.length === r.summary?.readIssues &&
    r.readIssues.every(i=>text(i?.field) && (i.uid===null || text(i.uid)));
  if (!readsValid) missingData.push({code:'INCOMPLETE_READ_LOG'});
  for (const issue of Array.isArray(r.readIssues) ? r.readIssues : []) {
    const uid = text(issue?.uid) ? issue.uid : null;
    const field = text(issue?.field) ? issue.field : null;
    missingData.push({code:'READ_ISSUE',uid,field});
    if (!unreadable.has(uid)) unreadable.set(uid,new Set());
    unreadable.get(uid).add(field?.split('.')[0]);
  }
  const stable = sourceValid && readsValid;
  // Only contradictions of measured values or explicitly bound clearances
  // are defects. Article labels and empirical joint patterns are hypotheses.
  function classify(item) {
    if (['NO_DEFINITIONS','BEND_TRAJECTORY_REQUIRED','VERIFY_UNSPRUNG_HINGE'].includes(item.code))
      missingData.push(item);
    else if (stable && ['LAYER_STACK_MISMATCH','TIP_ON_GAP','MOVENTO_FINISHED_SIDE',
      'MOVENTO_WIDTH','MOVENTO_LENGTH'].includes(item.code)) defects.push(item);
    else ambiguities.push(item);
  }

  r.rows.forEach((row,index) => {
    if (!text(row?.uid) || !text(row.kind)) return missingData.push({code:'MISSING_IDENTITY',index});
    const {uid,semanticId}=row;
    if (rows.has(uid)) {
      rows.set(uid,null);
      return ambiguities.push({code:'DUPLICATE_UID',uid,index});
    }
    if (text(semanticId)) {
      if (semantic.has(semanticId)) ambiguities.push({code:'DUPLICATE_SEMANTIC_ID',uid,otherUid:semantic.get(semanticId)});
      else semantic.set(semanticId,uid);
    }
    const data={...row};
    for (const field of unreadable.get(uid) ?? [])
      if (field!=='uid' && field!=='kind') delete data[field];
    rows.set(uid,data);
  });
  const objects=[...rows.values()].filter(Boolean);
  const bodies=objects.filter(x=>x.kind==='panel'), carriers=objects.filter(x=>x.kind==='fastener');
  if (!bodies.length) missingData.push({code:'NO_PANELS'});
  const byCarrier=new Map(carriers.map(f=>[f.uid,[]])), audited=[], boundRows=new Map(rows);
  let complete = stable && bodies.length>0 && objects.length===r.rows.length &&
    Array.isArray(r.calculatedDrilling) && !unreadable.has(null);
  if (!Array.isArray(r.calculatedDrilling)) missingData.push({code:'MISSING_DRILLING'});
  else for (const entry of r.calculatedDrilling) {
    const uid=entry?.panelUid;
    if (rows.get(uid)?.kind!=='panel') {
      ambiguities.push({code:'UNKNOWN_DRILLING_BODY',uid:text(uid)?uid:null});
      complete=false;
    } else if (drilling.has(uid)) {
      drilling.set(uid,null);
      ambiguities.push({code:'DUPLICATE_DRILLING_BODY',uid});
      complete=false;
    } else drilling.set(uid,entry?.holes);
  }

  let holeCount=0;
  for (const p of bodies) {
    const {uid}=p, issues=[];
    const row={...identify(p),material:text(p.material)?p.material:null,
      localSizeMm:count(p.localSize)===3 && p.localSize.every(Number.isFinite) ? p.localSize : null,
      bands:count(p.bands),cuts:count(p.cuts),layers:count(p.plastics),bores:null};
    panels.push(row);
    try {
      const evidence=inspectReferencePanel(p,issues);
      if (!Number.isFinite(evidence.layerSumMm)) throw Error('Invalid layer sum');
      if (!referenceContour(p.contour)) throw Error('Invalid panel contour');
      if (p.bands.some(b=>!Number.isInteger(b.ElemIndex))) throw Error('Missing band edge');
      if (p.cuts.some(c=>!Number.isInteger(c?.attributes?.CutType) ||
          !referenceContour(c.contour) || !referenceContour(c.trajectory))) throw Error('Invalid cut evidence');
      for (const issue of issues) {
        if (issue.code==='LAYER_STACK_MISMATCH') Object.assign(issue,
          {layerSumMm:evidence.layerSumMm,finishedMm:p.localSize[2]});
        if (issue.code==='BEND_SPAN_MISMATCH') Object.assign(issue,
          {spanMm:evidence.bendMetrics.contourSpanMm,lengthMm:evidence.bendMetrics.lengthMm});
        classify(issue);
      }
    } catch (error) {
      boundRows.delete(uid);
      missingData.push({code:'INCOMPLETE_PANEL',uid,reason:reason(error)});
    }
    const holes=drilling.get(uid);
    if (!Array.isArray(holes) || unreadable.get(uid)?.has('calculatedHoles') || unreadable.has(null)) {
      complete=false;
      missingData.push({code:'MISSING_PANEL_DRILLING',uid});
      continue;
    }
    try {
      const bores=inspectReferenceBores(p,holes,rows);
      duplicates(bores,uid,'DUPLICATE_BORE',ambiguities);
      for (const h of bores) byCarrier.get(h.fastenerUid).push({...h,panel:uid});
      audited.push({uid,bores});
      row.bores=bores.length;
      holeCount+=bores.length;
    } catch (error) {
      complete=false;
      missingData.push({code:'UNVERIFIED_PANEL_DRILLING',uid,reason:reason(error)});
    }
  }

  const total = key => panels.every(p=>p[key]!==null) ? panels.reduce((s,p)=>s+p[key],0) : null;
  for (const [field,observed] of Object.entries({objects:r.rows.length,panels:bodies.length,
    fasteners:carriers.length,purchasedAssemblies:objects.filter(x=>x.kind==='purchasedAssembly').length,
    bands:total('bands'),cuts:total('cuts'),calculatedHoles:complete?holeCount:null})) {
    if (observed===null || (!['panels','calculatedHoles'].includes(field) && r.summary?.[field]===undefined)) continue;
    const declared=r.summary?.[field];
    if (declared===observed) continue;
    if (field!=='bands' && field!=='cuts') complete=false;
    if (!Number.isSafeInteger(declared) || declared<0) missingData.push({code:'MISSING_TOTAL',field});
    else ambiguities.push({code:'SUMMARY_MISMATCH',field,declared,observed});
  }

  // Even one missing body could contain the other half of any joint.
  // Keep the panel evidence but withhold negative inferences from absence.
  for (const f of carriers) {
    const {uid}=f, holes=byCarrier.get(uid), issues=[];
    joints.push({...identify(f),definitions:count(f.holeDefinitions),bores:complete?holes.length:null,
      panels:complete?[...new Set(holes.map(h=>h.panel))]:null});
    try {
      if (!text(f.name)) throw Error('Missing carrier name');
      inspectReferenceCarrier(f,holes,issues);
      duplicates(f.holeDefinitions,uid,'DUPLICATE_DEFINITION',ambiguities);
      if (complete) for (const issue of issues) {
        const {code,hole,origin,axis,diameterMm,depthMm}=issue;
        classify(hole ? {code,uid,panelUid:hole.panel,entryMm:hole.localEntry} :
          origin ? {code,uid,origin,axis,diameterMm,depthMm} : {code,uid});
      }
    } catch (error) {
      missingData.push({code:'INCOMPLETE_CARRIER',uid,reason:reason(error)});
    }
  }
  if (complete) {
    const hardware=reviewHardware(carriers.filter(x=>text(x.name)),audited);
    const lookup=new Map(joints.map(x=>[x.uid,x]));
    for (const {type,matchedObservedLayout,carriers:uids} of hardware.checks)
      for (const uid of uids) Object.assign(lookup.get(uid),{type,matchedObservedLayout});
    for (const uid of hardware.unclassified) missingData.push({code:'UNCLASSIFIED_HARDWARE',uid});
    for (const issue of hardware.issues) classify(issue);
  }
  let mechanismsReviewed=0;
  bindings.forEach((binding,index)=>{
    const issues=[];
    try {
      reviewMechanisms(boundRows,[binding],issues);
      for (const issue of issues) classify({...issue,binding:index});
      mechanismsReviewed++;
    } catch (error) {
      missingData.push({code:'UNVERIFIED_BINDING',index,reason:reason(error)});
    }
  });
  return present({panels:panels.length,joints:joints.length,mechanismsReviewed,
    calculatedHoles:complete?holeCount:null},panels,joints,{defects,ambiguities,missingData},compact);
}
