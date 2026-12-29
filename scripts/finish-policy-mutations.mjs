const spacing='hinge spacing uses the same shop limits for placement and receipt review';
const lift='enamel lift requires four painted edges with zero tape deduction in recipe and XML';
const glass='glass support binds real glass stock independently of carcass finish';
const defaults='craft-defaults',plan='measured-draft-plan',xml='measured-xml-verify';
export const finishPolicyMutations=[
  ['hinge-min',defaults,spacing,'interval(50,60)','interval(49,60)'],
  ['drawer-max',defaults,spacing,'interval(80,100)','interval(80,101)'],
  ['hinge-override',defaults,spacing,'value===undefined?min:value','min'],
  ['hinge-placement',plan,spacing,'shelfClearanceMm:spacing.shelfClearanceMm','shelfClearanceMm:50'],
  ['hinge-review','craft-engineering',spacing,'value===undefined || accepts(value)','true'],
  ['lift-demand-pvc',plan,lift," && recipe.craft?.policies?.[asm.id]?.door!=='enamel'",''],
  ['lift-missing-paint',defaults,lift,'expected.length===actual.size && expected.every(id=>actual.has(id))',
    "expected.every(id=>actual.has(id) || id.endsWith('/door-top'))"],
  ['lift-xml-count',xml,lift,'paint.length===1','paint.length>0'],
  ['lift-xml-edges',xml,lift,`JSON.stringify(paint[0].edges)==='["L","R","B","T"]'`,'true'],
  ['glass-stock',plan,glass,"defaultMaterial:'Стекло '","defaultMaterial:'ЛДСП '"],
  ['glass-modulus','shelf-deflection',glass,'glass?undefined:options.bodyMaterial','options.bodyMaterial'],
  ['glass-support',defaults,glass,'glass===glassShelves.has(p.identity)','true'],
  ['glass-thickness',defaults,glass,"Number(gauge[1].replace(',','.'))===p.coreThicknessMm",'true'],
  ['glass-paint',defaults,glass,'if (glassShelves.has(p.identity)) continue;',''],
  ['glass-retention','hardware-layout',glass,"unverified(shelf,'GLASS_PAD_AND_RETENTION_UNVERIFIED');",'']
].map(([id,file,title,from,to])=>['finish-policy-'+id,'scripts/'+file+'.mjs','tests/finish-policy.test.mjs',title,[[from,to]]]);
