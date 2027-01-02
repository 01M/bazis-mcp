import {workshopFiller} from './room-envelope.mjs';
import {validateBeamPolicy} from './shelf-deflection.mjs';
import {doorGaps} from './measured-panel-semantics.mjs';
// Preferences fill missing design inputs. They never authorize hardware or
// alter a catalogue, a measured dimension or a physical limit.
const oneOf = (...values) => x => values.includes(x);
const mm = x => Number.isFinite(x) && x >= 0 && x <= 10000 && Math.round(x*1000)/1000 === x;
const positive = x => mm(x) && x > 0;
const allowance = x => Number.isInteger(x) && x >= 0 && x <= 3000;
const material = oneOf('mdf','particleboard');
const finish = oneOf('ldsp','enamel','mdf');
const grain = oneOf('x','y','none');
const thicknesses = x => Array.isArray(x) && x.length > 0 && x.length <= 128 && x.every(positive);
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const spans = x => record(x) && Object.keys(x).length > 0 &&
  Object.entries(x).every(([key,v]) => /^\d+(\.\d{1,3})?$/.test(key) && positive(+key) && positive(v));
function requireValue(ok, field) {
  if (!ok) throw Error('Invalid craft ' + field);
}
function fields(group, value, rules) {
  requireValue(record(value), group);
  for (const [k,v] of Object.entries(value)) {
    requireValue(Object.hasOwn(rules,k) && rules[k](v), group+'.'+k);
  }
  return true;
}
const group = (name,rules) => v => fields(name,v,rules);
// The lower bounds are defaults only for the opt-in workshop presets.
const interval=(min,max)=>Object.freeze({min,accepts:n=>mm(n)&&n>=min&&n<=max});
export const hingeLimits=Object.freeze({
  shelfClearanceMm:interval(50,60),drawerSetbackMm:interval(80,100)
});
export function hingeSpacing(profile,preset) {
  const defaults=preset==='workshop-v1' || preset==='italian-2-4';
  const spacing={};
  for (const [key,{min}] of Object.entries(hingeLimits)) {
    const value=profile?.hingePreferences?.[key];
    if (value!==undefined || defaults) spacing[key]=value===undefined?min:value;
  }
  return spacing;
}
const profileRules = {
  preset:oneOf('standard-rf','workshop-v1','italian-2-4'),
  sheetSizeMm:v => Array.isArray(v) ? v.length===2 && v.every(positive)
    : record(v) && Object.keys(v).length===2 && positive(v.lengthMm) && positive(v.widthMm),
  kerfMm:mm, trimMm:mm, minEdgeBandablePartMm:positive,
  stockPolicy:group('stockPolicy',{allowedCoreThicknessesMm:thicknesses,bodyMaterial:material,doorMaterial:material,
    densityKgM3:positive,extraMassKg:mm,bodyFinish:finish,doorFinish:finish}),
  reveals:group('reveals',{nicheGapMm:allowance,nicheWidthDeductionMm:allowance,centerGapMm:positive,perimeterGapMm:mm,
    centerSpecMaxMm:positive,openingSpecMaxMm:group('openingSpecMaxMm',{left:positive,right:positive,top:positive,bottom:positive})}),
  edgePolicy:group('edgePolicy',{bodyBandMm:positive,doorBandMm:positive,wetZone:oneOf(true,false)}),
  machiningPolicy:group('machiningPolicy',{minWebMm:positive,driftMm:mm,tipMm:mm,
    minWallMm:group('minWallMm',{mdf:positive,particleboard:positive})}),
  shelfPolicy:group('shelfPolicy',{sideGapMm:mm,totalDeductionMm:mm,minRemovableShelfSideGapMm:mm,maxUnsupportedShelfSpanMm:spans,
    beam:validateBeamPolicy}),
  jointPreferences:group('jointPreferences',{kind:oneOf('concealed','through','demountable')}),
  hingePreferences:group('hingePreferences',{table:oneOf('clip-110','sensys-110','thick-door-95'),
    ...Object.fromEntries(Object.entries(hingeLimits).map(([key,{accepts}])=>[key,accepts]))}),
  openingPreferences:group('openingPreferences',{kind:oneOf('handle','magnet-adhesive','magnet-screw','buffer'),
    gapMm:positive,modelGapMm:oneOf(0,2,3),workingGapMm:positive}),
  // Original flat production options stay valid.
  minWebMm:positive,allowedCoreThicknessesMm:thicknesses,minRemovableShelfSideGapMm:mm,
  maxUnsupportedShelfSpanMm:spans,maxSheetLengthMm:positive,maxSheetWidthMm:positive,
  grain,grainByMaterial:x=>record(x) && Object.entries(x).every(([k,g])=>k.trim() && grain(g))
};

export function craftProfile(input) {
  fields('shopProfile',input,profileRules);
  const out={...input};
  const {sideGapMm,totalDeductionMm}=out.shelfPolicy??{};
  requireValue(totalDeductionMm===undefined || totalDeductionMm===2*sideGapMm,'shelf width deduction');
  if (out.openingPreferences) doorGaps(out.openingPreferences);
  const {nicheGapMm:side,nicheWidthDeductionMm:total}=out.reveals??{};
  requireValue(side===undefined || total===undefined || total===2*side,'niche width deduction');
  for (const [policy,k] of [['stockPolicy','allowedCoreThicknessesMm'],['machiningPolicy','minWebMm'],
    ['shelfPolicy','maxUnsupportedShelfSpanMm'],['shelfPolicy','minRemovableShelfSideGapMm']]) {
    const next=input[policy]?.[k];
    if (next===undefined) continue;
    if (out[k]!==undefined && JSON.stringify(out[k])!==JSON.stringify(next)) throw Error('Conflicting shop profile '+k);
    out[k]=next;
  }
  return out;
}

function decision(log,subject,parameter,value,fromShop,pending) {
  log.push({subject,parameter,value,basis:fromShop?'shop-profile':'standard-rf',revision:1,pending});
  return value;
}

export function defaultNicheGap(body,profile) {
  if (!profile || !body.niche || body.fillers || body.countertop) return undefined;
  const total=body.niche.widthDeductionMm??profile.reveals?.nicheWidthDeductionMm;
  return profile.reveals?.nicheGapMm??(total===undefined?3:total/2);
}

function doorsFor(doors,id,profile,log,preset) {
  if (!doors || doors==='overlay-double16') return doors;
  const d={...doors}, r=profile.reveals??{}, air=profile.openingPreferences?.gapMm;
  const use=(field,shop,base,pending)=>{
    if (d[field]===undefined) d[field]=decision(log,id,field,shop??base,shop!==undefined,pending);
  };
  const canon=preset!=='standard-rf', italian=preset==='italian-2-4';
  if (d.gapMm===undefined && d.modelGapMm===undefined && d.workingGapMm===undefined &&
      profile.openingPreferences?.modelGapMm!==undefined) {
    for (const key of ['modelGapMm','workingGapMm'])
      use(key,profile.openingPreferences[key],undefined,['openingTravel','mountCalibration']);
  }
  if (d.modelGapMm===undefined && d.workingGapMm===undefined) use('gapMm',air,2,['openingTravel','mountCalibration']);
  doorGaps(d);
  use('perimeterGapMm',r.perimeterGapMm,canon?2:1,['overlay','swing','finishTolerance']);
  if (d.mode==='overlay-double') {
    use('centerGapMm',r.centerGapMm,italian?4:3,['hingeCalibration','finishTolerance']);
    if (canon) requireValue([2,3,4].includes(d.centerGapMm),'free seam');
    const limit=r.centerSpecMaxMm??r.centerGapMm??(canon?d.centerGapMm:undefined);
    use('centerSpec',limit===undefined?undefined:{basis:'shop-profile',customSpecMaxMm:limit},
      {basis:'standard-rf',customSpecMaxMm:3},['drawingTolerance']);
  }
  for (const [side,customSpecMaxMm] of Object.entries(r.openingSpecMaxMm??{})) {
    if (d.openingSpec?.[side]===undefined) {
      d.openingSpec={...d.openingSpec,[side]:decision(log,id,'openingSpec.'+side,
        {basis:'shop-profile',customSpecMaxMm},true,['drawingTolerance'])};
    }
  }
  return d;
}

export function resolveCraftDefaults(input,options={}) {
  const shop=options.shopProfile;
  const preset=[input?.preset,options.preset,shop?.preset].filter(v=>v!==undefined);
  if (!preset.length) return {input};
  requireValue(preset.every(v=>v===preset[0] && profileRules.preset(v)),'preset');
  const profile=craftProfile(structuredClone(shop??{})), appliedDefaults=[];
  const design=structuredClone(input);
  delete design.preset;
  const policies={};
  const {stockPolicy:stock={},edgePolicy:edge={},reveals={}}=profile;
  function apply(unit,id) {
    const body=unit.cabinet;
    if (!body) return;
    if (preset[0]!=='standard-rf') {
      if (body.niche && body.fillers) body.fillers=body.fillers.map(f=>{
        const strip=workshopFiller(f);
        decision(appliedDefaults,id,'filler.'+strip.side,strip.widthMm,false,['scribe','finishedSurvey']);
        if (f.justification) decision(appliedDefaults,id,'fillerException.'+strip.side,f.justification,false,['shopReview']);
        return strip;
      });
      const mounting=body.mounting??(body.kitchenUse==='base'?{kind:'floor'}:
        body.kitchenUse==='wall'?{kind:'wall-upper'}:undefined);
      if (mounting!==undefined) {
        requireValue(record(mounting) && !Object.hasOwn(mounting,'assemblyId'),'mounting');
        delete body.mounting;
        const hardware=design.workshopHardware??={};
        const mounts=hardware.mounts??=[];
        const row={assemblyId:id,...mounting};
        if (row.kind!=='floor') {
          if (row.hanger===undefined) row.hanger='LIBRA';
          if (row.backMaterial===undefined) row.backMaterial='MDF';
          const back=body.back??{};
          requireValue(record(back) && back.rearAligned!==false,'grooved hanger back');
          body.back={mode:'grooved',thicknessMm:4,grooveWidthMm:5,grooveDepthMm:8,rearOffsetMm:16,
            ...back,rearAligned:true};
        }
        mounts.push(row);
        decision(appliedDefaults,id,'mounting',row,false,['catalogCalibrationRequired']);
      }
    }
    const gap=defaultNicheGap(body,profile);
    if (gap!==undefined) {
      if (body.niche.widthDeductionMm===undefined && reveals.nicheWidthDeductionMm!==undefined)
        body.niche.widthDeductionMm=decision(appliedDefaults,id,'niche.widthDeductionMm',reveals.nicheWidthDeductionMm,
          true,['finishedSurvey','insertion']);
      for (const key of ['leftGapMm','rightGapMm']) {
        if (body.niche[key]===undefined) body.niche[key]=decision(appliedDefaults,id,'niche.'+key,
          gap,reveals.nicheGapMm!==undefined || reveals.nicheWidthDeductionMm!==undefined,['finishedSurvey','insertion','tolerances']);
      }
      const {widthDeductionMm,leftGapMm,rightGapMm}=body.niche;
      requireValue(widthDeductionMm===undefined || widthDeductionMm===leftGapMm+rightGapMm,'niche width deduction');
    }
    if (body.doors) body.doors=doorsFor(body.doors,id,profile,appliedDefaults,preset[0]);
    for (const section of body.sections??[]) if (section.doors)
      section.doors=doorsFor(section.doors,id+'/section/'+section.id,profile,appliedDefaults,preset[0]);
    const declared=body.finish===undefined?{}:body.finish;
    fields('finish',declared,{body:finish,door:finish,wetZone:oneOf(true,false),moistureRated:oneOf(true,false),
      sealedCuts:oneOf(true,false),steamProtected:oneOf(true,false)});
    delete body.finish;
    const policy={...declared};
    for (const role of ['body','door']) {
      const core=stock[role+'Material'];
      const shopFinish=stock[role+'Finish']??(core==='mdf'?'mdf':undefined);
      if (policy[role]===undefined) policy[role]=decision(appliedDefaults,id,role+'Finish',shopFinish??'ldsp',
        shopFinish!==undefined,['materialBinding','edgeProtection']);
      requireValue(!core || core===(policy[role]==='ldsp'?'particleboard':'mdf'),role+' material and finish');
    }
    if (edge.wetZone && policy.wetZone===false) throw Error('Conflicting wet zone');
    if (edge.wetZone && policy.wetZone===undefined)
      policy.wetZone=decision(appliedDefaults,id,'wetZone',true,true,['moistureRated','sealedCuts','steamProtected']);
    if (policy.wetZone) decision(appliedDefaults,id,'wetProtection','seal-cuts-and-protect-underside',false,
      ['serviceAccess','leakTray','finishContinuity']);
    policies[id]=policy;
  }
  for (const wall of [design,design.corner]) for (const run of wall?.runs??[]) for (const level of run.levels) {
    const id=run.id+'/'+level.id;
    if (level.modules) for (const unit of level.modules) apply(unit,id+'/unit/'+unit.id);
    else apply(level,id);
  }
  for (const d of appliedDefaults) if (d.basis==='standard-rf') d.basis=preset[0];
  return {input:design,craft:{profile,policies,preset:preset[0]},appliedDefaults};
}

const finishRole=role=>['door','drawer-facade','dishwasher-facade'].includes(role)?'door':'body';

export function glassShelfIds(project) {
  return new Set(project.workshopHardware?.shelves?.filter(s=>s.article==='glass').map(s=>s.identity));
}

export function craftPanel(craft,id,part,raw,coreMm,options,log) {
  const {profile,policies}=craft;
  const role=finishRole(part.role);
  const enamel=policies[id][role]==='enamel', identity=id+'/'+raw.panelId;
  const override=profile.edgePolicy?.[role+'BandMm'];
  if (enamel && override!==undefined) throw Error('Conflicting enamel and tape on '+identity);
  let band=options.frontEdgeBand;
  if (enamel) band=null;
  else if (policies[id][role]==='mdf' && override===undefined && band===undefined) band=null;
  else if (band===undefined) band={thicknessMm:override??1,material:'ПВХ '+(override??1)+' мм'};
  const vertical=['side','partition','door','back','filler','stack-back'].includes(part.role);
  const axis=vertical?1:0;
  const local=Math.abs(raw.localX[axis])===1?'x':Math.abs(raw.localY[axis])===1?'y':'none';
  const defaultMaterial=({enamel:'МДФ под эмаль ',ldsp:'ЛДСП ',mdf:'МДФ '})[policies[id][role]]+coreMm+' мм';
  const materialName=options.materialByPanel?.[identity]?.material??options.materialName??defaultMaterial;
  const overrideGrain=Object.hasOwn(profile.grainByMaterial??{},materialName)
    ? profile.grainByMaterial[materialName] : profile.grain;
  const orientation=decision(log,identity,'grain',overrideGrain??(enamel?'none':local),overrideGrain!==undefined,
    ['stockGrain','nativeReadback']);
  return {defaultMaterial,band,textureOrientation:['y','x','none'].indexOf(orientation)};
}

export function wetZoneIssues(assemblies,policies,missing=new Set()) {
  const issues=[];
  if (policies===null) return issues; // Explicit engineering without any finish defaults.
  for (const {id} of assemblies) {
    const policy=policies[id];
    if (policy.wetZone) for (const key of ['moistureRated','sealedCuts','steamProtected']) {
      if (policy[key]===false) issues.push({code:'WET_ZONE_PROTECTION_MISSING',id,field:key});
      if (policy[key]===undefined) missing.add('WET_ZONE_'+key.replace(/[A-Z]/g,'_$&').toUpperCase()+'_UNVERIFIED');
    }
  }
  return issues;
}

export function craftEvidence(recipe,craft,options,log,spacing,glassShelves) {
  const paintedEdges=[], missing=new Set();
  const details=new Map(recipe.shelfDetails?.map(d=>[d.identity,d]));
  const {profile,policies}=craft??{profile:options.shopProfile??{}};
  const issues=craft?wetZoneIssues(recipe.assemblies,policies,missing):[];
  if (!Object.keys(profile).some(key=>key!=='preset')) missing.add('SHOP_PROFILE_NOT_CONFIGURED');
  for (const {id,panels} of craft?recipe.assemblies:[]) {
    const policy=policies[id];
    for (const p of panels) {
      if (glassShelves.has(p.identity)) continue;
      const role=finishRole(p.role);
      if (policy[role]==='mdf') missing.add('MDF_FINISH_UNVERIFIED');
      if (policy[role]==='enamel') {
        paintedEdges.push({identity:p.identity,edges:['L','R','B','T']});
        decision(log,p.identity,'paintedEdgeDeductionMm',0,false,['paintAllowance','edgeRadius']);
      } else if (options.frontEdgeBand===undefined && p.bands.length && !details.get(p.identity)?.edgesMm) {
        decision(log,p.identity,'edgeBandMm',p.bands[0].thicknessMm,profile.edgePolicy?.[role+'BandMm']!==undefined,
          ['glue','hiddenEdges']);
      }
    }
  }
  if (paintedEdges.length) recipe.paintedEdges=paintedEdges;
  if (recipe.accessories || recipe.doorHardware) missing.add('PURCHASE_LIST_UNVERIFIED');
  if (recipe.doorHardware) missing.add('DOOR_HARDWARE_NOT_MOUNTED');
  if (craft) for (const [key,what] of [['jointPreferences','joint'],['openingPreferences','opening']]) {
    const kind=profile[key]?.kind;
    if (kind) decision(log,'project',what+'Preference',kind,true,['article','calibration','compatibility']);
  }
  if (craft && options.removableShelfSideGapMm===undefined &&
      recipe.assemblies.some(a=>a.panels.some(p=>p.role==='shelf' && !details.has(p.identity)))) {
    const side=profile.shelfPolicy?.sideGapMm;
    decision(log,'project','removableShelfSideGapMm',side??0,side!==undefined,['supportContact']);
  }
  const {densityKgM3,extraMassKg,doorMaterial,bodyMaterial}=profile.stockPolicy??{};
  const {minWallMm,driftMm,tipMm}=profile.machiningPolicy??{};
  const hingeTable=profile.hingePreferences?.table;
  if (craft) {
    const motion=recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion??recipe.hingeMotion;
    const families=new Map(motion?.hingeKinematics?.map(h=>[h.identity,h.table]));
    const doors=recipe.assemblies.flatMap(a=>a.panels).filter(p=>p.role==='door' && p.hingeSide!=='top');
    const pending=['finishedWeight','exactArticle'];
    const thick=doors.filter(p=>[32,33].includes(p.finishedThicknessMm));
    if (thick.length) {
      for (const p of doors) decision(log,p.identity,'hingeTable',
        [32,33].includes(p.finishedThicknessMm)?'thick-door-95':families.get(p.identity)??hingeTable??'clip-110',
        hingeTable!==undefined,pending);
    } else if (doors.length && (hingeTable || !families.size))
      decision(log,'project','hingeTable',hingeTable??'clip-110',hingeTable!==undefined,pending);
    else for (const p of doors) if (!families.has(p.identity))
      decision(log,p.identity,'hingeTable','clip-110',false,pending);
  }
  const canon=craft?.preset && craft.preset!=='standard-rf';
  const prefs=profile.hingePreferences;
  const engineering={densityKgM3,extraMassKg,doorMaterial,bodyMaterial,minWallMm,driftMm,tipMm,hingeTable,
    ...spacing,
    openingKind:profile.openingPreferences?.kind,shelfBeam:profile.shelfPolicy?.beam};
  if (canon) {
    for (const key of Object.keys(spacing))
      decision(log,'project',key,engineering[key],prefs?.[key]!==undefined,['hingeEnvelope','openingTravel']);
    for (const d of log) if (d.basis==='standard-rf') d.basis=craft.preset;
  }
  return {issues,missing:[...missing],engineering:Object.fromEntries(Object.entries(engineering).filter(([,v])=>v!==undefined))};
}

export function validateCraftInventory(recipe) {
  const {assemblies,accessories,paintedEdges}=recipe;
  const glassShelves=glassShelfIds(recipe);
  for (const a of assemblies) for (const p of a.panels??[]) if (p.role==='shelf') {
    const name=p.material.split('\r')[0].trim();
    const glass=/^(?:Стекло|Glass)(?:\s|$)/iu.test(name);
    requireValue(glass===glassShelves.has(p.identity),'glass shelf material and support on '+p.identity);
    if (glass) {
      const gauge=name.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:мм|mm)(?:\s|$)/iu);
      requireValue(gauge && Number(gauge[1].replace(',','.'))===p.coreThicknessMm,
        'glass shelf thickness on '+p.identity);
    }
  }
  if (accessories!==undefined) {
    requireValue(Array.isArray(accessories) && accessories.length>0 && accessories.length<=512,'accessories');
    const label=v=>typeof v==='string' && v.trim().length>0 && v.length<=96 && !/[\x00-\x1f]/.test(v);
    for (const item of accessories) {
      fields('accessory',item,{assemblyId:label,name:label,article:label,qty:Number.isSafeInteger,scope:oneOf('door','body')});
      requireValue(assemblies.some(a=>a.id===item.assemblyId) && label(item.name) && label(item.article) &&
        !/сверл|присадк|отверсти|drill|bore|\bholes?(?![a-z])|[Ø⌀∅]\s*\d|(?:^|[^\p{L}\d])[dtдт]\s*[=:]?\s*\d/iu.test(
          (item.name+' '+item.article).normalize('NFKC').replaceAll('_',' ')) &&
        item.scope!==undefined && item.qty>0 && item.qty<=100000,'accessory');
    }
  }
  if (paintedEdges!==undefined) {
    const panels=new Map(assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
    requireValue(Array.isArray(paintedEdges) && paintedEdges.length>0,'paintedEdges');
    for (const e of paintedEdges) {
      const p=panels.get(e?.identity);
      requireValue(p && !p.bands.length && JSON.stringify(e.edges)==='["L","R","B","T"]','painted edges');
      panels.delete(e.identity);
    }
  }
  if (recipe.craft?.policies===null) requireValue(paintedEdges===undefined,'painted edges without finish policy');
  else if (recipe.craft!==undefined) {
    const expected=assemblies.flatMap(a=>a.panels.filter(p=>{
      const role=finishRole(p.role);
      const surface=recipe.craft?.policies?.[a.id]?.[role];
      requireValue(finish(surface),'panel finish');
      return surface==='enamel' && !glassShelves.has(p.identity);
    }).map(p=>p.identity));
    const actual=new Set(paintedEdges?.map(e=>e.identity));
    requireValue(expected.length===actual.size && expected.every(id=>actual.has(id)),'incomplete enamel inventory');
  }
}
