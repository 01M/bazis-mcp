import {isDeepStrictEqual as equal} from 'node:util';
import {verifyReceiptRecord} from './measured-package-evidence.mjs';
import {validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from './measured-draft-plan.mjs';
import {doorGaps,doorSpecFor,panelSemantics} from './measured-panel-semantics.mjs';
import {orderEvidence} from './order-revision.mjs';
import {resolvePanelBandSide} from './panel-finish-geometry.mjs';
import {readOrderSnapshot} from './order-snapshot.mjs';

// The intact published package must be reviewed separately. This check also
// works on a redacted receipt (without outputPath) passed through stdio.
export function checkOrderBaseline(recipe,receipt) {
  verifyReceiptRecord(receipt,recipe);
  if (!Number.isSafeInteger(receipt.file?.bytes) || receipt.file.bytes<5 ||
      typeof receipt.file.sha256!=='string'|| !/^[a-f0-9]{64}$/.test(receipt.file.sha256) ||
      (receipt.inspection?.bores??[]).length!==recipe.totals.calculatedHoles) {
    throw Error('Invalid receipt file or drilling inventory.');
  }
  const result=verifyMeasuredDraftReadback(recipe,receipt.inspection);
  if (!result.ok) throw Error('Unverified receipt readback: '+result.issues[0].code);
  for (const a of receipt.inspection.assemblies) for (const p of a.panels) {
    if (!Array.isArray(p.bands)||!Array.isArray(p.veneers)||
        p.bands.some(b=>!Number.isSafeInteger(b.elemIndex)||b.elemIndex<0||b.elemIndex>=p.contourSegments)) {
      throw Error('Incomplete receipt finish inventory.');
    }
  }
}

const subtract=(a,b)=>a.map((x,i)=>x-b[i]);
const sorted=values=>values.sort((a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0);
function holes(bores,origin,axes) {
  // A translated panel with translated holes has the same machining. Keep
  // direction, mode, carrier and multiplicity even when entries coincide.
  const local=v=>axes.map(axis=>axis.reduce((s,x,i)=>s+x*v[i],0));
  return sorted(bores.map(b=>({fittingId:b.fittingId,entry:local(subtract(b.at,origin)),
    axis:local(b.axis),diameter:b.d,depth:b.t,mode:b.calculatedDrillMode??b.drillMode})));
}

function planned(recipe) {
  const index=new Map(), drilling=new Map(), hardware=new Map();
  for (const f of recipe.fittings??[]) {
    for (const b of f.bores) {
      if (!drilling.has(b.panelId)) drilling.set(b.panelId,[]);
      drilling.get(b.panelId).push({...b,fittingId:f.id});
    }
    for (const id of f.panelIds) {
      if (!hardware.has(id)) hardware.set(id,[]);
      hardware.get(id).push(f);
    }
  }
  for (const a of recipe.assemblies) for (const p of a.panels) {
    const origin=p.panelOriginMm.map((x,i)=>x+a.blockOriginMm[i]);
    const axes=[p.localX,p.localY,p.localZ];
    const {role,sectionId}=panelSemantics(p);
    const ordinal=role==='shelf'||role==='partition';
    const group=ordinal?JSON.stringify([a.id,role,sectionId]):null;
    const ordinalNumber=Number(p.panelId.split('-').at(-1));
    const neighbors=role==='partition'&&a.spec?.sections
      ? a.spec.sections.slice(ordinalNumber-1,ordinalNumber+1).map(s=>s.id)
      : null;
    const axis=role==='partition'?(a.quarterTurn?2:0):1;
    index.set(p.identity,{group,axis,neighbors,fields:{
      owner:a.id,position:origin,orientation:axes,size:p.faceSizeMm,material:p.material,
      core:p.coreThicknessMm,face:p.frontFace,grain:p.textureOrientation,finish:p.plastics,
      edges:p.bands.map(b=>({...b,resolvedSide:resolvePanelBandSide(p,a.blockOriginMm,b.edge)})),
      contour:p.curve??null,grooves:p.grooves??[],mitres:p.mitreCuts??[],
      holes:holes(drilling.get(p.identity)??[],origin,axes),hardware:sorted(hardware.get(p.identity)??[]),
      name:p.displayName??p.name,opening:p.openingAngleDeg??null,
      installation:role==='door'?doorGaps(doorSpecFor(a,p)):null
    }});
  }
  return index;
}

function nativeFields(p,owner,bores) {
  const [origin,...endpoints]=p.frameMm??[];
  const axes=origin?endpoints.map(end=>subtract(end,origin).map(x=>x/100)):null;
  return {owner,position:origin,orientation:axes,localPosition:p.positionMm,size:p.finishedSizeMm,
    bounds:[p.boundsMinMm,p.boundsMaxMm],material:p.material,core:p.coreThicknessMm,face:p.frontFace,
    grain:p.textureOrientation,finish:p.veneers,name:p.name,designation:p.designation,
    edges:p.bands&&sorted(p.bands.map(b=>[b.elemIndex,b.cutIndex,b.material,b.widthMm,b.thicknessMm,b.clipPanel,b.sign])),
    contour:p.curveEvidence??p.outlineMm,bent:p.bent,curveMesh:p.curveVertices??null,
    grooves:p.cutDetails??[],cutMesh:p.bevelVertices??null,
    holes:axes&&bores?holes(bores,origin,axes):null};
}

// Compare the two native observations to each other, and the two plans to
// each other. Never confuse a declared edge name with a native contour index.
function delta(before,after) {
  if (!before||!after) return before||after?[{field:'presence',before:!!before,after:!!after}]:[];
  const result=[];
  for (const field of Object.keys(before)) {
    const a=before[field],b=after[field];
    if (equal(a,b)) continue;
    if (field.endsWith('Mesh')) {
      const i=a?.findIndex((v,j)=>!equal(v,b?.[j]))??-1;
      result.push({field,verticesBefore:a?.length??0,verticesAfter:b?.length??0,
        firstDifference:i<0?Math.min(a?.length??0,b?.length??0):i});
    } else if (field==='hardware') {
      result.push({field,before:a.map(f=>f.id),after:b.map(f=>f.id)});
    } else result.push({field,before:a,after:b});
  }
  return result;
}

function ordinalRisks(base,live,next) {
  const groups=new Map(), risks=new Set();
  for (const [id,p] of base) if (p.group) {
    if (!groups.has(p.group)) groups.set(p.group,[]);
    groups.get(p.group).push(id);
  }
  for (const [group,ids] of groups) {
    const coordinate=(source,id)=>source.get(id)?.fields.position?.[base.get(id).axis];
    for (const source of [live,next]) {
      if (!source) continue;
      const common=ids.filter(id=>Number.isFinite(coordinate(source,id)));
      common.sort((a,b)=>coordinate(base,a)-coordinate(base,b));
      for (let i=1;i<common.length;i++) {
        if (coordinate(source,common[i-1])>=coordinate(source,common[i])) {
          // All members may have shifted, including intermediate ordinals.
          common.forEach(id=>risks.add(id));
          break;
        }
      }
    }
    if (next) {
      const members=[...next.keys()].filter(id=>next.get(id).group===group);
      for (const id of ids) if (next.has(id) && (
        next.get(id).group!==group || !equal(base.get(id).neighbors,next.get(id).neighbors) ||
        (members.length!==ids.length && coordinate(base,id)!==coordinate(next,id))
      )) risks.add(id);
    }
  }
  return risks;
}

const location=new Set(['position','localPosition','orientation','bounds','owner','installation']);
const shape=new Set(['size','core','contour','bent','curveMesh']);
const processing=new Set(['edges','grooves','mitres','cutMesh','holes','hardware','finish','face','grain']);
function coupled(a,b) {
  return a===b || a==='presence'||b==='presence' ||
    (location.has(a)&&location.has(b)) || (shape.has(a)&&shape.has(b)) ||
    ((shape.has(a)||location.has(a))&&processing.has(b)) ||
    ((shape.has(b)||location.has(b))&&processing.has(a)) ||
    (['holes','grooves','cutMesh','mitres','hardware'].includes(a)&&
     ['holes','grooves','cutMesh','mitres','hardware'].includes(b));
}

function classify(manual,intent,issues) {
  if (issues.length) return 'ambiguous';
  if (!manual.length) return intent.length?'intent':'unchanged';
  if (!intent.length) return 'manual';
  // A common deletion is conclusive. A common addition has no verified
  // ancestor, so the coinciding key alone cannot prove it is the same part.
  const matches=(a,b)=>a.field===b.field && Object.hasOwn(a,'after') &&
    equal(a.after,b.after) && !(a.field==='presence'&&a.after);
  const unmatched=manual.filter(a=>!intent.some(b=>matches(a,b)));
  const remaining=intent.filter(b=>!manual.some(a=>matches(a,b)));
  if (!unmatched.length&&!remaining.length) return 'converged';
  return unmatched.some(a=>remaining.some(b=>coupled(a.field,b.field)))?'conflict':'independent';
}

function affectedOutputs(row) {
  const fields=new Set([...row.manual,...row.intent].map(d=>d.field));
  const all=fields.has('presence') || row.issues.length>0;
  const touches=group=>all || [...fields].some(k=>group.has(k));
  const geometry=touches(shape),placement=touches(location);
  const outputs=['album'];
  if (geometry || placement || fields.has('opening')) outputs.push('installation');
  if (geometry || fields.has('material') || fields.has('edges') || fields.has('finish') || fields.has('grain'))
    outputs.push('cutting');
  if (geometry || placement || touches(processing) || fields.has('material')) outputs.push('machining');
  if (all || fields.has('hardware') || fields.has('material') || fields.has('finish') || fields.has('edges') || row.numbering)
    outputs.push('specification');
  return outputs;
}

export function reconcileOrder({recipe,receipt,snapshot,nextRecipe,compact=false}) {
  checkOrderBaseline(recipe,receipt);
  if (nextRecipe!==undefined) validateMeasuredDraftRecipe(nextRecipe);
  const base=planned(recipe), next=nextRecipe?planned(nextRecipe):null;
  const original=new Map(), current=new Map(), live=new Map(), unkeyed=[];
  const {inspection}=receipt;
  for (const a of inspection.assemblies) for (const p of a.panels) {
    const bores=(inspection.bores??[]).filter(b=>b.panelId===p.identity);
    original.set(p.identity,{articlePosition:p.articlePosition,fields:nativeFields(p,a.id,bores)});
  }
  for (const p of readOrderSnapshot(snapshot)) {
    const id=p.semanticId;
    if (!id) { unkeyed.push(p); continue; }
    if (!current.has(id)) current.set(id,[]);
    current.get(id).push(p);
  }
  const duplicates=[...current.values()].some(items=>items.length>1);
  const unidentified=duplicates||unkeyed.length>0;
  for (const [id,items] of current) if (items.length===1) {
    const p=items[0];
    if (p.missing.every(code=>code==='fittingId')) live.set(id,{fields:nativeFields(p,p.ownerId,p.bores)});
  }
  const risks=ordinalRisks(base,live,next);
  const rows=[];
  for (const id of [...new Set([...base.keys(),...current.keys(),...(next?.keys()??[])])].sort()) {
    const items=current.get(id)??[], p=items.length===1?items[0]:null;
    const before=original.get(id), after=live.get(id);
    const issues=[];
    if (items.length>1) issues.push('DUPLICATE_SEMANTIC_ID');
    if (before&&!items.length&&unidentified) issues.push('POSSIBLE_IDENTITY_LOSS');
    if (risks.has(id)) issues.push('ORDINAL_REASSIGNMENT');
    if (p) {
      if (before&&p.ownerId!==before.fields.owner) issues.push('OWNER_CHANGED');
      issues.push(...p.missing);
    }
    const manual=items.length>1||(!items.length&&unidentified)||(p&&!after)
      ? [] : delta(before?.fields,after?.fields);
    const intent=next?delta(base.get(id)?.fields,next.get(id)?.fields):[];
    const numbering=before&&p&&p.articlePosition!==before.articlePosition?
      {before:before.articlePosition,after:p.articlePosition}:null;
    rows.push({semanticId:id,uids:items.map(x=>x.uid),state:classify(manual,intent,issues),
      manual,intent,numbering,issues});
  }
  const allAccountedFor=[...base.keys()].every(id=>current.has(id));
  for (const p of unkeyed) rows.push({semanticId:null,uids:[p.uid],state:'ambiguous',
    manual:allAccountedFor?delta(null,{}):[],intent:[],numbering:null,
    issues:['MISSING_SEMANTIC_ID',...p.missing]});
  const summary={unchanged:0,manual:0,intent:0,independent:0,converged:0,conflict:0,ambiguous:0,
    renumbered:0,manualAdded:0,manualRemoved:0,intentAdded:0,intentRemoved:0};
  for (const row of rows) {
    summary[row.state]++;
    if (row.numbering) summary.renumbered++;
    for (const key of ['manual','intent']) if (row[key][0]?.field==='presence') {
      summary[key+(row[key][0].after?'Added':'Removed')]++;
    }
  }
  const changed=rows.filter(r=>r.state!=='unchanged'||r.numbering);
  for (const row of changed) row.affectedOutputs=affectedOutputs(row);
  const draft=nextRecipe??recipe;
  const siteChanged=!!next && (!equal(recipe.roomEnvelope?.survey,draft.roomEnvelope?.survey) ||
    !equal(recipe.deliveryAndErection?.survey,draft.deliveryAndErection?.survey));
  const reviewRequired=changed.length>0||siteChanged;
  const reasons=[];
  if (summary.conflict) reasons.push('conflict');
  if (summary.ambiguous) reasons.push('ambiguous');
  if (draft.verdict?.ok===false || draft.unresolved?.length) reasons.push('draft');
  if ((draft.roomEnvelope || draft.assemblies.some(a=>a.spec?.niche)) &&
      draft.roomEnvelope?.survey.measurementStage!=='finished') reasons.push('finishedSurvey');
  const checked=!reviewRequired && draft.verdict?.status==='complete' && draft.verdict?.ok===true &&
    draft.unverified?.length===0 && draft.unresolved?.length===0;
  const result={ok:!summary.conflict&&!summary.ambiguous,reviewRequired,
    hasNextIntent:!!next,summary,siteChanged,
    ...orderEvidence('not-assessed','draft',reasons,checked)};
  if (!compact) return {...result,rows};
  const priority={conflict:0,ambiguous:1};
  changed.sort((a,b)=>(priority[a.state]??2)-(priority[b.state]??2));
  return {...result,compact:true,omitted:Math.max(0,changed.length-12),
    rows:changed.slice(0,12).map(r=>({semanticId:r.semanticId?.slice(0,180)??null,state:r.state,
      manual:r.manual.map(d=>d.field),intent:r.intent.map(d=>d.field),renumbered:!!r.numbering,
      affectedOutputs:r.affectedOutputs,
      issues:r.issues.slice(0,8).map(code=>code.slice(0,80))}))};
}
