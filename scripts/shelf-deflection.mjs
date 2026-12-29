import {shelfBearing} from './measured-fittings.mjs';
// Instantaneous Euler-Bernoulli estimate, rectangular core only. The
// supplied service load includes self weight. No load or fixity is inferred
// from door density, a matching finish name or the absence of a side gap.
const valid=x=>Number.isFinite(x) && x>0 && x<=100000;
const materials=['particleboard','mdf'];
export function validateBeamPolicy(policy) {
  const {loadKgM2,modulusMPa,fixedShelfIds}=policy??{};
  if (!policy || typeof policy!=='object' || Array.isArray(policy) ||
      Object.keys(policy).some(k=>!['loadKgM2','modulusMPa','fixedShelfIds'].includes(k)) ||
      (loadKgM2!==undefined && !valid(loadKgM2)) ||
      (modulusMPa!==undefined && (!modulusMPa || typeof modulusMPa!=='object' || Array.isArray(modulusMPa) ||
        !Object.keys(modulusMPa).length || Object.entries(modulusMPa).some(([m,v])=>!materials.includes(m)||!valid(v)))) ||
      (fixedShelfIds!==undefined && (!Array.isArray(fixedShelfIds) || fixedShelfIds.length>1024 ||
        new Set(fixedShelfIds).size!==fixedShelfIds.length ||
        fixedShelfIds.some(id=>typeof id!=='string'||!id.trim()))))
    throw Error('Invalid shelf deflection policy');
  return true;
}

function reference(material,t) {
  if (material==='particleboard' && t>13 && t<=25)
    return {modulusMPa:t<=20?1600:1500,basis:'EN 310 / P2 (EN 312) / TD-181'};
  if (material==='mdf' && t>12 && t<=30)
    return {modulusMPa:t<=19?2200:2100,basis:'EN 310 / MDF L (EN 622-5) / TD-522'};
  return {modulusMPa:null,basis:'unknown'};
}

export function shelfDeflection({spanMm:L,depthMm:b,coreThicknessMm:t,material,loadKgM2,
  modulusMPa:E,support='simple'}) {
  if (![L,b,t].every(valid) || !['simple','fixed'].includes(support) ||
      (material!==undefined && !materials.includes(material)) ||
      [loadKgM2,E].some(v=>v!==undefined && !valid(v))) throw Error('Invalid shelf beam inputs');
  const {modulusMPa,basis}=E===undefined || !material?reference(material,t):
    {modulusMPa:E,basis:'shop-profile'};
  const row={spanMm:L,depthMm:b,coreThicknessMm:t,support,material:material??null,
    loadKgM2:loadKgM2??null,modulusMPa,basis,warningMm:L/300,blockMm:L/250,
    unverified:basis!=='shop-profile' || loadKgM2===undefined || support==='fixed'};
  if (!modulusMPa || loadKgM2===undefined)
    return {...row,status:'unverified',deflectionMm:null,criticalSpanMm:null};
  const inertiaMm4=b*t**3/12;
  const lineLoadNmm=loadKgM2*9.80665*b/1e6;
  const coefficient=lineLoadNmm/(384*modulusMPa*inertiaMm4);
  const factor=support==='fixed'?1:5;
  const deflectionMm=factor*coefficient*L**4;
  const criticalSpanMm=Math.cbrt(1/(250*factor*coefficient));
  if (![deflectionMm,criticalSpanMm].every(Number.isFinite)) throw Error('Invalid shelf beam result');
  const status=deflectionMm>row.blockMm?'block':deflectionMm>row.warningMm?'warning':'ok';
  return {...row,inertiaMm4,lineLoadNmm,deflectionMm,criticalSpanMm,status,
    simplySupportedMm:5*coefficient*L**4};
}

export function assessShelves(recipe,options,report) {
  const policy=options.shelfBeam??{};
  validateBeamPolicy(policy);
  const {loadKgM2,modulusMPa,fixedShelfIds}=policy;
  const fixed=new Set(fixedShelfIds);
  const shelfIds=new Set(recipe.assemblies.flatMap(a=>a.panels.filter(p=>p.role==='shelf').map(p=>p.identity)));
  const removable=new Set();
  for (const site of [...(recipe.fittings??[]),...(report.layout?.sites??[])]) {
    if (site.kind==='reserve' || !shelfBearing(site)) continue;
    for (const id of site.panelIds) if (shelfIds.has(id)) {
      removable.add(id);
      if (site.kind!=='shelfSupport') report.issues.push({id,code:'SHELF_SUPPORT_KIND_CONFLICT',site:site.id});
    }
  }
  const shelves=[];
  for (const a of recipe.assemblies) for (const p of a.panels) {
    if (p.role!=='shelf') continue;
    const id=p.identity;
    const legacyFixed=fixed.delete(id);
    const restrained=p.shelfRole===undefined?legacyFixed:p.shelfRole==='fixed';
    const contradiction=restrained && (removable.has(id) || p.appliedSideGapMm!==0);
    if (contradiction) report.issues.push({id,code:'SHELF_FIXITY_CONFLICT'});
    const glass=recipe.workshopHardware?.shelves?.some(s=>s.identity===id && s.article==='glass');
    const material=glass?undefined:options.bodyMaterial;
    const extent=k=>Math.round((p.worldMaxMm[k]-p.worldMinMm[k])*1000)/1000;
    const axis=a.quarterTurn?2:0;
    const result=shelfDeflection({spanMm:extent(axis),depthMm:extent(2-axis),
      coreThicknessMm:p.coreThicknessMm,material,loadKgM2,modulusMPa:modulusMPa?.[material],
      support:restrained && !contradiction?'fixed':'simple'});
    if (p.grooves?.length || p.mitreCuts?.length || p.curve) {
      result.unverified=true;
      report.unverified.push({id,code:'SHELF_NET_SECTION_UNVERIFIED'});
    }
    if (result.unverified) report.unverified.push({id,code:'SHELF_DEFLECTION_UNVERIFIED'});
    if (result.support==='fixed') report.unverified.push({id,code:'SHELF_RESTRAINT_UNVERIFIED'});
    const {status,spanMm,deflectionMm,criticalSpanMm}=result;
    if (status==='block' || status==='warning')
      (status==='block'?report.issues:report.warnings).push({id,code:'SHELF_DEFLECTION_'+status.toUpperCase(),
        spanMm,deflectionMm,criticalSpanMm,limitMm:status==='block'?result.blockMm:result.warningMm});
    shelves.push({id,...result});
  }
  if (fixed.size) throw Error('Unknown fixed shelf identity');
  return shelves;
}
