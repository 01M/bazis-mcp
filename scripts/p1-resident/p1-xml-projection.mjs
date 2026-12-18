import {p1FaceProfile} from '../p1-face-profile.mjs';
import {reconcileP1XmlRows} from '../section-xml-match.mjs';
// Experimental pure projection. The caller must independently verify native reopen evidence; this is not a production or CLI entry point.
const nonempty = s => typeof s === 'string' && s.trim() !== '';
const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
const close = (a,b) => Math.abs(a-b) < .001;
const digest = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);

// Call only after independent verification of the on-disk reopen report and its
// bound intake. A receipt label, build-time snapshot, or expected plan is not authentication.
export function projectVerifiedP1(receipt, verifyIntake) {
  const block = (code, id = null) => ({eligible:false, code, id, productionApproved:false});
  if (typeof verifyIntake !== 'function' || receipt?.status !== 'P1ReadOnlyReopened' ||
    receipt.stage !== 'complete' || receipt.productionApproved !== false ||
    !digest(receipt.candidateFile?.sha256) || !Number.isSafeInteger(receipt.candidateFile.bytes) ||
    receipt.candidateFile.bytes <= 0 || !digest(receipt.payloadSha256) ||
    !digest(receipt.identity?.reportSha256) || !digest(receipt.identity?.manifestSha256) ||
    !digest(receipt.identity?.payloadSha256) ||
    receipt.identity.candidate?.sha256 !== receipt.candidateFile.sha256 ||
    receipt.identity.candidate.bytes !== receipt.candidateFile.bytes)
    return block('UNVERIFIED_P1_SOURCE');
  try { if (verifyIntake(receipt) !== true) return block('UNVERIFIED_P1_SOURCE'); }
  catch { return block('UNVERIFIED_P1_SOURCE'); }
  const s = receipt.snapshot;
  if (s?.panels !== 14 || !Array.isArray(s.rows) || s.rows.length > 50000 ||
    !Array.isArray(s.bores) || s.bores.length !== 160)
    return block('WRONG_P1_INVENTORY');
  const native = new Map(), panelByRow = new Map(), ids = new Set(), panels = [];
  for (const r of s.rows) {
    if (!nonempty(r?.id) || native.has(r.id)) return block('INVALID_P1_ROW_ID');
    native.set(r.id,r);
  }
  for (const r of s.rows) {
    if (r.kind !== 'panel') continue;
    const id = r.sectionId, p = r.panel, size = r.size, num = r.numbering;
    if (!nonempty(id) || ids.has(id) || !nonempty(r.name) || !nonempty(num?.ArtPos) ||
      typeof num.Designation !== 'string' || !vec(size,3) || size.some(v=>v<=0) ||
      !Number.isFinite(p?.thickness) || p.thickness<=0)
      return block('INVALID_P1_PANEL', r.id);
    const material = p.material, fields = typeof material === 'string' ? material.split('\r') : [];
    if (fields.length !== 2 || !fields.every(nonempty)) return block('UNSUPPORTED_P1_MATERIAL', id);
    const veneerDetails=p1FaceProfile(p.plastics,p.thickness,size[2]);
    if (!veneerDetails) return block('UNSUPPORTED_P1_VENEER', id);
    if (p.bent !== false || !Array.isArray(p.cuts) || p.cuts.length || !Number.isInteger(p.texture) ||
      !Number.isInteger(p.face) || !Array.isArray(p.contour) || p.contour.length !== 4 ||
      !p.contour.every(e=>e?.type==='line' && vec(e.start,2) && vec(e.end,2) &&
        Math.hypot(e.end[0]-e.start[0], e.end[1]-e.start[1]) > .001))
      return block('UNSUPPORTED_P1_CONTOUR', id);
    const contour = p.contour.map((e,index)=>({index,a:e.start.slice(),b:e.end.slice()}));
    if (!Array.isArray(p.bands) || !p.bands.every(e=>Number.isSafeInteger(e?.ElemIndex) &&
      contour[e.ElemIndex] && e.CutIndex===-1 && nonempty(e.Material) &&
      [e.Thickness,e.Width].every(x=>Number.isFinite(x)&&x>0) && typeof e.ClipPanel==='boolean' &&
      [e.Allowance,e.Overhung].every(Number.isFinite) && typeof e.Sign==='string') ||
      new Set(p.bands.map(e=>e.ElemIndex)).size !== p.bands.length)
      return block('UNSUPPORTED_P1_EDGE', id);
    const edges = p.bands.map(e=>{
      const {a,b} = contour[e.ElemIndex];
      return {elemIndex:e.ElemIndex, cutIndex:e.CutIndex, material:e.Material, thickness:e.Thickness,
        width:e.Width, clipPanel:e.ClipPanel, allowance:e.Allowance, overhung:e.Overhung, sign:e.Sign,
        lengthMm:Math.hypot(b[0]-a[0],b[1]-a[1])};
    });
    panels.push({id,name:r.name,articlePosition:num.ArtPos,designation:num.Designation,size:[...size],
      thickness:p.thickness,material,bands:edges.length,veneers:veneerDetails.length,manufacturingProfile:{
        size:[...size], thickness:p.thickness,material,texture:p.texture,face:p.face,contour,edges,veneers:veneerDetails.length,veneerDetails}});
    ids.add(id); panelByRow.set(r.id,id);
  }
  if (panels.length !== 14) return block('WRONG_P1_INVENTORY');
  const holes = [], seen = new Set(), counts = {base:0,pilots:0,drawer:0};
  const runners = s.rows.filter(r=>r.sectionId==='p1-runner');
  if (runners.length !== 1) return block('INVALID_P1_RUNNER_SCOPE');
  for (const h of s.bores) {
    const panelId = panelByRow.get(h?.panel), carrier = native.get(h?.fitting);
    if (!panelId || carrier?.kind !== 'fastener') return block('INVALID_P1_BORE_OWNER');
    if (h.drillMode !== 2 || !vec(h.localEntry,3) || !vec(h.localDirection,3) ||
        !close(Math.hypot(...h.localDirection),1) ||
        ![h.depthMm,h.diameterMm].every(x=>Number.isFinite(x)&&x>0))
      return block('UNSUPPORTED_P1_BORE', panelId);
    // The intake also verifies exact carrier-to-body mapping and local-frame
    // reconstruction against the admitted recipe and independently captured readback.
    const runner = carrier.id.startsWith(runners[0].id+'/');
    const drawer = carrier.sectionId?.startsWith('p1-fitting:') === true;
    if (runner && drawer || runner && !['partition-1','side-right'].includes(panelId) ||
      drawer !== panelId.startsWith('p1-wall:')) return block('INVALID_P1_BORE_OWNER', panelId);
    counts[runner?'pilots':drawer?'drawer':'base']++;
    const key = JSON.stringify([h.panel,h.fitting,h.localEntry,h.localDirection,h.diameterMm,h.depthMm]);
    if (seen.has(key)) return block('DUPLICATE_P1_BORE', panelId);
    seen.add(key);
    holes.push({panelId,carrierRowId:carrier.id,localEntry:[...h.localEntry],localDirection:[...h.localDirection],
      diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:2});
  }
  if (counts.base!==58 || counts.pilots!==4 || counts.drawer!==98) return block('WRONG_P1_BORE_SPLIT');
  return {eligible:true,modelSha256:receipt.candidateFile.sha256,panels,holes,counts,
    nativeSpecificationCompared:false,productionApproved:false};
}

export function reconcileVerifiedP1(receipt, verifyIntake, parsedRows) {
 const projection=projectVerifiedP1(receipt,verifyIntake);
 const scope={nativeSpecificationCompared:false,xmlFinishPlacementVerified:false,
  xmlFinishMaterialVerified:false,manufacturingBlankSizesVerified:false,productionApproved:false};
 if(!projection.eligible)return {...projection,...scope,ok:false,rows:[]};
 const result=reconcileP1XmlRows(projection.panels,projection.holes,parsedRows);
 // Parsed rows may come from a synthetic fixture. This entry point does not
 // authenticate an actual on-disk XML export or claim native comparison.
 return {...result,...scope,eligible:true,modelSha256:projection.modelSha256};
}
