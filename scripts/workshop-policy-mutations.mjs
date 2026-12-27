const machining='H04 manual dowels and through connectors enforce machining without a finish preset';
const gaps='H07 replay compares installed seams and separate reveals to the declared maximum';
const saved='H08 M12 package binds pulls, obstacles, movers, unverified questions and the entire sweep';
const table='S03 the motion table also selects per-leaf load and overlay arithmetic';
const warnings='S05 imported recipe retains commissioning and door warnings through compact review';
const accessories='L01 drill operations never become accessories while real SKUs remain valid';
const source='L02 equal purchased articles preserve provenance through the independent workshop check';
const plan='measured-draft-plan',policy='measured-package-evidence',stock='craft-defaults';

export const workshopPolicyMutations=[
  ['M12-handle',saved,policy,'motion?.handleProjectionMm>=pull','true'],
  ['corner-handle',saved,policy,'equal(plan.corner?.handleMm,recipe.corner?.handleMm)','true'],
  ['manual',machining,plan,'craft || machining || fittings.length || recipe.doorHardware','craft || machining || recipe.doorHardware'],
  ['policy',machining,stock,'profile:options.shopProfile??{}','profile:{}'],
  ['replay',machining,plan,'evaluateCraftEngineering(recipe,recipe.craft.engineering)','evaluateCraftEngineering(recipe,{})'],
  ['gap',gaps,plan,'openingGaps.push(...gaps);',''],
  ['gap-native',gaps,plan,'!native && recipe.verdict?.complianceOk','recipe.verdict?.complianceOk'],
  ['obstacle',saved,policy,'entries.every(row=>equal(row,actual.get(row.id)))','true'],
  ['limit',saved,policy,'motion?.doorLimiters?.[id]<=max','true'],
  ['survey',saved,policy,'equal(survey,recipe.motionSurvey)','true'],
  ['questions',saved,policy,'equal(recipe.unverified,compliance.unverified)','true'],
  ['sweep',saved,policy,'equal(kinematics,JSON.parse(JSON.stringify(analyzeMeasuredMotion(recipe,motion??{}))))','true'],
  ['load',table,'craft-engineering',"options.hingeTable??family??'clip-110'","options.hingeTable??'clip-110'"],
  ['warn',warnings,plan,'gostWarnings:gaps.gostWarnings','gostWarnings:[]'],
  ['hardware',warnings,plan,'if (review) review.craftEngineering=report;',''],
  ['diameter',accessories,stock,'[Ø⌀∅]','[⌀∅]'],
  ['hole',accessories,stock,'holes?','holes'],
  ['drill',accessories,stock,'[dtдт]','[tдт]'],
  ['source',source,'drawing-workshop',"kind==='accessory'?'accessory':scope","scope"],
  ['source-replay',source,'drawing-inventory',"assemblyId?'accessory':'calculated'","'calculated'"]
].map(([id,title,file,from,to])=>['workshop-policy-'+id,'scripts/'+file+'.mjs',
  'tests/workshop-policy-audit.test.mjs',title,[[from,to]]]);
