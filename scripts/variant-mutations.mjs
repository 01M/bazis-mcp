const stock='physical metrics use box interiors, every blank, explicit sheet parameters and both Gola cuts';
const volume='storage uses clear openings and excludes appliance space, bad shape and ambiguous bowl volumes';
const fixed='one survey fixes the reserve location and both walls while allowing panel changes';
const checks='installation blockers and structured questions survive compact output and package admission';
const plan='scripts/measured-draft-plan.mjs',evidence='scripts/measured-package-evidence.mjs',compact='scripts/measured-compact.mjs';
export const variantMutations=[
  ['drawer',stock,'d-2*dr.frontBackThicknessMm','d-dr.frontBackThicknessMm'],
  ['shelf-bay',volume,'if (!occupied)','if (false)'],
  ['drawer-void',volume,'if (!occupied)','if (true)'],
  ['stock',stock,'Number.isFinite(profile.kerfMm)','true'],
  ['trim',stock,'Number.isFinite(profile.trimMm)','true'],
  ['area',stock,'sum+p.cutLengthMm*p.cutWidthMm','sum+p.finishedLengthMm*p.finishedWidthMm'],
  ['count',stock,'total.partCount!==recipe.totals.panels','false'],
  ['edge',stock,'recipe.totals.totalBandLengthMm/1000','recipe.totals.totalBandLengthMm/100'],
  ['profile',stock,'gola:golaProfiles.map','gola:golaProfiles.slice(1).map'],
  ['inset',volume,"back?.mode==='inset'","false"],
  ['groove',volume,'back.grooveWidthMm??back.thicknessMm','back.thicknessMm'],
  ['shelf',volume,'part.shelfCount*(s.shelfThicknessMm??t)','part.shelfCount*t'],
  ['plinth',volume,'s.plinth?.heightMm??0','0'],
  ['section',volume,'part.openingWidthMm??s.widthMm-2*t','s.widthMm-2*t'],
  ['setback',volume,'part.shelfFrontInsetMm??0','0'],
  ['appliance',volume,"bay.kind==='open'","true"],
  ['shaft',volume,'s.depthMm-stack.shaftDepthMm','s.depthMm'],
  ['bowl',volume,'s.countertop?.cutouts?.length','false'],
  ['height',fixed,'p.width,p.height,p.depth','p.width,p.depth'],
  ['wing',fixed,'p.corner?.B.depthMm,',''],
  ['reserve',fixed,"box.role!=='panel'","false"],
  ['niche',fixed,'niches(p),p.boxes','p.boxes'],
  ['origin',fixed,'-leftGapMm;',';'],
  ['room',fixed,'p.roomEnvelope,p.deliveryAndErection','p.deliveryAndErection'],
  ['logistics',fixed,'p.deliveryAndErection,p.ceilingYMm','p.ceilingYMm'],
  ['question',checks,'questions.has(issue.code)','false',compact],
  ['unit',checks,"'cabinet.liftOffClearanceMm','mm'","'cabinet.liftOffClearanceMm','cm'",compact],
  ['site',checks,'equal(plan[key],recipe[key]?.survey)','true',evidence],
  ['gap',checks,'plan.transfer.map(a=>[a.id,installationRequirements(a)])','recipe.assemblies.map(a=>[a.id,installationRequirements(a)])',evidence],
  ['ceiling',checks,'plan.ceilingYMm,plan.kinematics?.ceilingYMm','plan.ceilingYMm',plan],
  ['admit',checks,'sameRecordValue(verdict?.installation,installationSummary(recipe))','true',plan],
  ['zone',checks,'issue.id===zone.id || issue.id?.startsWith','issue.id?.startsWith',plan],
  ['replay',checks,'verifyDelivery(recipe,sameRecordValue);','void 0;',plan]
].map(([id,name,from,to,file='scripts/variant-metrics.mjs'])=>['variant-'+id,file,'tests/variant-metrics.test.mjs',name,[[from,to]]]);
