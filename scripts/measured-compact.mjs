// Presentation only. Decisions and counts come from the full offline checks.
// An imported recipe can carry arbitrary metadata. Never spread it into a reply.
import {unverifiedApplianceDoors} from './measured-draft-plan.mjs';
const numbers = (record, keys) => Object.fromEntries(keys
  .filter(k => Number.isFinite(record?.[k])).map(k => [k, record[k]]));
const flag = value => typeof value === 'boolean' ? value : null;
const noApprovals = {engineeringApproved:false,productionApproved:false,
  manufacturingBlankSizesVerified:false,attachmentVerified:false};

export function measuredToolErrorResult({code,message},compact) {
  const value=compact ? {
    compact:true,ok:false,code,message:message.slice(0,512),truncated:message.length>512,
    ...noApprovals
  } : {code,message};
  return {isError:true,content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value};
}
const zoneKinds = ['planned', 'reserved', 'unresolved', 'previewOnly'];
const optionalCounts = ['assemblies','panels','bands','totalBandLengthMm','veneers',
  'mitreCuts','grooves','curvedPanels','animatedBlocks','fittings','calculatedHoles'];

// Paths still address full evidence. A prompt identifies the input to
// remeasure, never a write or an implicit edit of the current draft.
const questions = new Map([
  ['MISSING_LIFT_OFF_CLEARANCE',['cabinet.liftOffClearanceMm','mm','Какой ход вверх нужен для снятия навеса?']],
  ['LIFT_CEILING_UNKNOWN',['kinematics.ceilingYMm','mm','На какой отметке находится нижняя точка потолка?']],
  ['ROOM_SECTION_COVERAGE',['roomEnvelope.sections','mm','Уточните сечение ниши на высоте детали.']],
  ['SCRIBE_RETURN_UNMEASURED',['corner','mm','Нужен отдельный обмер с торцом второго крыла у боковой стены.']],
  ['datumUnknown',['site.commonDatum','boolean','Высота помещения и проект измерены от одной отметки?']],
  ['assumed',['checks.terms','mm','Подтвердите предполагаемые длины в цепочке.']],
  ['frontUnknown',['cabinet.front','mm','Нужен ли фасад и каковы его толщина и зазор?']],
  ['ROUTE_NOT_MEASURED',['deliveryAndErection','mm','Каковы проёмы, лифт, повороты и высота для сборки?']],
  ['ROOM_NOT_MEASURED',['roomEnvelope','mm','Уточните сечения ниши, отметки пола и потолка, препятствия.']]
]);

// The diagnostic preview may end before a required site measurement.
// Preserve each affected module even when several need the same input.
export function compactVariantIssues(verdict,compliance,stock) {
  const missing=new Set(compliance.unverified), openQuestions=[];
  verdict.issues.forEach((issue,i)=>{
    const code=issue.code==='lift-ceiling-unknown'?'LIFT_CEILING_UNKNOWN':issue.code;
    const question=questions.get(code);
    if (!question) return;
    const id=issue.id??issue.ids?.[0];
    const moduleId=verdict.zones?.find(z=>id===z.id || id?.startsWith(z.id+'/'))?.id;
    const [inputField,unit,prompt]=question;
    missing.add(code);
    openQuestions.push({path:'verdict.issues['+i+']',code,id,...(moduleId?{moduleId}:{}),inputField,unit,prompt});
  });
  const all=[...verdict.issues,...compliance.gostIssues,...compliance.shopIssues,...(stock?.issues??[])];
  const issues=all.slice(0,16);
  return {issues,issueCount:all.length,omittedIssues:all.length-issues.length,missing:[...missing],openQuestions};
}

export function compactMeasuredResult(result) {
  const {recipe, verdict, compliance, materialCatalogReport: catalog, verification, diff} = result;
  const constraints = result.plan?.constraints ?? result.constraints ?? [];
  const zones = verdict?.zones ?? [];
  const issues = verdict?.issues ?? [];
  if (!Array.isArray(zones) || !Array.isArray(issues) || (verdict != null &&
      (typeof verdict.ok !== 'boolean' || !['complete','partial','blocked'].includes(verdict.status)))) {
    throw Error('Invalid design verdict for compact output');
  }

  const summary = {
    frontFacing: recipe?.frontFacing ?? result.plan?.frontFacing ?? null,
    boundsMm: numbers(recipe?.projectBoundsMm ?? result.plan, ['width','height','depth']),
    totals: recipe ? numbers(recipe.totals, optionalCounts) : null,
    zones: verdict ? Object.fromEntries(zoneKinds.map(kind => [kind, zones.filter(z => z.status === kind).length])) : null,
    catalog: catalog ? {ok:catalog.ok, matchLevel:catalog.matchLevel,
      materialCatalogVerified:catalog.materialCatalogVerified, provisional:catalog.provisionalMatches.length} : null
  };
  const sweeps=result.kinematics?.liftSweeps?.filter(s=>s.hingeSide!=='bottom' && !s.dishwasher);
  const room=recipe?.roomEnvelope, delivery=recipe?.deliveryAndErection;
  if (recipe?.carcass && Array.isArray(recipe.carcass.contacts) && Array.isArray(recipe.carcass.unresolved))
    summary.carcass={fullOrder:recipe.orderScope==='full-order',contacts:recipe.carcass.contacts.length,
      unresolved:recipe.carcass.unresolved.length};
  if (room) summary.roomEnvelope={ok:room.ok===true,scribeCount:room.scribes.length,
    ...numbers(room,['floorDeltaMm','ceilingDeltaMm','ceilingYMm','floorYMm','leftDriftMm','rightDriftMm'])};
  if (delivery) summary.deliveryAndErection={verdict:delivery.verdict,clearHeightMm:delivery.clearHeightMm,
    ...numbers(delivery,['ceilingYMm']),
    warnings:delivery.warnings.slice(0,8).map(({id,code})=>({id,code})),warningCount:delivery.warnings.length};
  const washers=result.kinematics?.liftSweeps?.filter(s=>s.dishwasher);
  // Imported drawing recipes have no sweep report. Keep the physical
  // inventory and open questions without inventing a floor clearance.
  const installed=recipe?.assemblies??[];
  if (recipe?.ledChannels?.length) summary.lighting={channels:recipe.ledChannels.length,
    drivers:recipe.ledDrivers.length,loadW:recipe.ledDrivers.reduce((w,d)=>w+d.loadW,0),verified:false};
  if (recipe?.wardrobeRails?.length) summary.wardrobe={rails:recipe.wardrobeRails.length,
    pantographs:recipe.wardrobeRails.filter(r=>r.hasPantograph).length,verified:false};
  const count=washers?.length??installed.filter(a=>a.spec?.dishwasher).length;
  const unverified=result.kinematics?.unverifiedApplianceDoors??unverifiedApplianceDoors(installed);
  if (unverified?.length) summary.unverifiedApplianceDoors=unverified.length;
  if (count || unverified.length || result.kinematics?.liftSweeps?.some(s=>s.hingeSide==='bottom'))
    summary.dishwashers={count,
      minFloorClearanceMm:washers?.length?Math.min(...washers.map(s=>s.minMm[1])):null};
  if (sweeps?.length) {
    const clearance=sweeps.map(s=>s.ceilingClearanceMm);
    summary.lifts={count:sweeps.length,minCeilingClearanceMm:clearance.every(Number.isFinite)
      ? Math.min(...clearance) : null};
  }
  if (diff) summary.diff = Object.fromEntries(['panels','holes','grooves','hardware',...(diff.construction?['construction']:[])].map(kind => [
    kind, Object.fromEntries(['added','removed','changed','unchanged'].map(action => [action, diff[kind][action].length]))
  ]));
  if (verification) {
    summary.paperFormat = result.paperFormat;
    summary.verification = {ok:verification.ok, ...numbers(verification, [
      'sheetCount','panelCount','uniquePanelSheets','expectedBoresTotal','expectedGroovesTotal',
      'labelOverlaps','outOfBounds','nonStandardScales'
    ])};
    summary.cutting = result.cutting ? numbers(result.cutting, ['sheetCount','wastePercent','kerfMm','trimMm']) : null;
  }

  const discrepancies = [], openQuestions = [];
  const omitted = {discrepancies:0, openQuestions:0};
  let truncated = false;
  function add(target, path, code, item = {}) {
    if (target.length === 8) {
      omitted[target === discrepancies ? 'discrepancies' : 'openQuestions']++;
      truncated = true;
      return;
    }
    const row = {path, code};
    for (const k of ['id','identity','targetId','assemblyId','field','axis','liftDoorId','zoneId']) {
      if (typeof item[k] === 'string') row[k] = item[k];
    }
    if (target===openQuestions && questions.has(code)) {
      const [inputField,unit,prompt]=questions.get(code);
      Object.assign(row,{inputField,unit,prompt});
    }
    for (const k of ['ids','reasons','sizeMm','sheetLimitMm','allowedCoreThicknessesMm']) {
      if (Array.isArray(item[k])) {
        row[k] = item[k].slice(0, 5).filter(x => typeof x === 'string' || Number.isFinite(x));
        if (row[k].length !== item[k].length) truncated = row.truncated = true;
      }
    }
    Object.assign(row, numbers(item, ['residualMm','gapMm','minGapMm','maxGapMm','actualMm','limitMm',
      'overhangMm','faMm','catalogFaMm','deltaMm','recommendedCount','count','minimumMm',
      'criticalSpanMm','deflectionMm','webMm','minWebMm',
      'coreMm','spanMm','maxSpanMm','recipeThicknessMm','catalogThicknessMm','sheetNumber','expectedCount','actualCount',
      'maxSafeDoorLimiterDeg','maxSafeSymmetricLimiterDeg']));
    // Keep an exact path rather than a potentially ambiguous prefix of a long identity.
    if (typeof code !== 'string' || Buffer.byteLength(JSON.stringify(row)) > 512) {
      target.push({path, code:typeof code === 'string' && code.length <= 64 ? code : 'SEE_FULL_RESULT', truncated:true});
      truncated = true;
    } else target.push(row);
  }

  const byId = new Map(constraints.map(c => [c.id, c]));
  if (summary.lighting) add(openQuestions,'recipe.ledChannels','LED_EQUIPMENT_UNVERIFIED');
  if (summary.wardrobe && !compliance?.unverified?.includes('WARDROBE_HARDWARE_NOT_VERIFIED'))
    add(openQuestions,'recipe.wardrobeRails','WARDROBE_HARDWARE_NOT_VERIFIED');
  if (recipe?.liftMotion && recipe.liftMotion.ceilingYMm===undefined)
    add(openQuestions,'recipe.liftMotion.ceilingYMm','LIFT_CEILING_UNKNOWN');
  if (unverified?.length)
    add(openQuestions,'kinematics.unverifiedApplianceDoors','APPLIANCE_DOOR_MOTION_UNVERIFIED',{ids:unverified});
  issues.forEach((issue, i) => {
    const target = questions.has(issue.code) ? openQuestions : discrepancies;
    add(target, 'verdict.issues[' + i + ']', issue.code, byId.get(issue.id) ?? issue);
  });
  if (room && !delivery) add(openQuestions,'recipe.deliveryAndErection','ROUTE_NOT_MEASURED');
  if (delivery && !room) add(openQuestions,'recipe.roomEnvelope','ROOM_NOT_MEASURED');
  zones.forEach((zone, i) => {
    if (zone.status === 'unresolved' || zone.status === 'previewOnly') {
      add(openQuestions, 'verdict.zones[' + i + ']', zone.status, zone);
    }
  });
  if (!verdict) add(openQuestions, 'verdict', 'MISSING_DESIGN_VERDICT');
  if (recipe === null) add(discrepancies, 'plan.transfer', 'NO_TRANSFER');
  else if (!compliance && verdict?.complianceOk === false) {
    add(discrepancies, 'verdict.complianceOk', 'COMPLIANCE_BLOCKED');
  }
  for (const [path, list] of [
    ['compliance.gostIssues', compliance?.gostIssues],
    ['compliance.shopIssues', compliance?.shopIssues],
    ['materialCatalogReport.issues', catalog?.issues],
    ['verification.issues', verification?.issues]
  ]) list?.forEach((issue, i) => add(discrepancies, path + '[' + i + ']', issue.code, issue));
  // Surface calibration and unmounted hardware before repeated per-bore
  // warnings exhaust the bounded preview. Keep original paths in both forms.
  const priority=new Set(['catalogCalibrationRequired','DOOR_HARDWARE_NOT_MOUNTED']);
  const pending=compliance?.unverified??recipe?.unverified??[];
  pending.forEach((code,i) => {
    if (priority.has(code)) add(openQuestions, 'compliance.unverified[' + i + ']', code);
  });
  compliance?.gostWarnings?.forEach((item,i) => add(openQuestions, 'compliance.gostWarnings[' + i + ']', item.code, item));
  compliance?.craftEngineering?.warnings.forEach((item,i) =>
    add(openQuestions,'compliance.craftEngineering.warnings['+i+']',item.code,item));
  pending.forEach((code,i) => {
    if (!priority.has(code)) add(openQuestions, 'compliance.unverified[' + i + ']', code);
  });
  catalog?.provisionalMatches.forEach((m,i) =>
    add(openQuestions, 'materialCatalogReport.provisionalMatches[' + i + ']', 'PROVISIONAL_MATERIAL', m));
  constraints.forEach((c,i) => {
    if (c.status === 'frontUnknown') add(openQuestions, (result.plan ? 'plan.' : '') + 'constraints[' + i + ']', c.status, c);
  });

  return {
    compact:true, ok:result.ok === true, projectId:result.projectId ?? recipe.projectId,
    ...(result.appliedDefaults?{appliedDefaults:result.appliedDefaults}:{}),
    verdict:verdict ? {ok:verdict.ok, status:verdict.status, partial:flag(verdict.partial),
      complianceOk:flag(verdict.complianceOk), kinematicsOk:flag(verdict.kinematicsOk), ...numbers(verdict,['ceilingYMm']),
      catalogOk:flag(catalog?.ok ?? verdict.catalogOk), issueCount:issues.length} : null,
    summary, openQuestions, discrepancies, omitted, truncated,
    ...noApprovals
  };
}
