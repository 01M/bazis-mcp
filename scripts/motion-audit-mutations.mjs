const bay='the dishwasher floor behind the toe stays clear in installed coordinates';
const identity='a bottom pivot alone identifies neither a dishwasher nor a lift';
const ceiling='a static rail and both sides stay below the surveyed ceiling without lift doors';
const grip='both Gola finger approaches stay open from the outer facade plane on every front';
const overlap='a Gola facade must overlap its installed drawer front wall by a positive height';
const handles='global kitchen pulls constrain the lower and upper filler independently';
const swing='a narrow post at 31 degrees blocks a swinging door at every grid step';
const dw='dishwasher', gola='kitchen-gola', plan='measured-draft-plan', kin='opening-kinematics';
const corner='measured-corner', runtime='measured-draft-runtime';

export const motionAuditMutations=[
  ['floor',dw,dw,bay,'if (setback<s.depthMm)','if (false)'],
  ['toe-rear',dw,dw,bay,'s.plinth.frontInsetMm+(s.plinth.thicknessMm??s.panelThicknessMm)','s.plinth.frontInsetMm'],
  ['toe-positive',dw,dw,bay,'max[k]-setback','max[k]-setback-1'],
  ['toe-negative',dw,dw,bay,'min[k]+setback','min[k]+setback+1'],
  ['static-ceiling',plan,gola,ceiling,'recipe.liftMotion || !unknown','recipe.liftMotion'],
  ['ceiling-micron',plan,gola,ceiling,'p.worldMaxMm[1]>kCfg.ceilingYMm','p.worldMaxMm[1]>kCfg.ceilingYMm+0.001'],
  ['upper-clearance',corner,runtime,handles,'pull=Math.max(c.handleMm[other],globalPull)','pull=c.handleMm[other]'],
  ['base-clearance',corner,runtime,handles,'handle=Math.max(c.handleMm[other],globalPull)','handle=c.handleMm[other]'],
  ['fixed-arc',kin,'audit-motion',swing,'possibleContact(arc(d,0,deg), o','possibleContact(arc(d,deg,deg), o'],
  ['plain-grid',kin,'audit-motion',swing,'witness && !d.limitAgainstFixed ? {first:witness.value}',
    '!d.limitAgainstFixed ? (witness ? {first:witness.value} : null)'],
  ['grid-only',kin,'audit-motion',swing,'const witness = d.samples.find(a => overlapsBox(a.poly, o));',
    'const witness = d.samples.find(a => overlapsBox(a.poly, o)); if (!witness) continue;'],
  ['outer-grip',gola,gola,grip,'if (outside<0)','if (false)'],
  ['grip-l',gola,gola,grip,'top?p.frontDropMm:p.frontGapMm','top?0:p.frontGapMm'],
  ['grip-c',gola,gola,grip,'top?p.frontDropMm:p.frontGapMm','top?p.frontDropMm:0'],
  ['grip-depth',gola,gola,grip,'mouth,outside,0','mouth,outside+1,0'],
  ['bearing',gola,gola,overlap,
    'mm(Math.min(wall.worldMaxMm[1],p.worldMaxMm[1])-Math.max(wall.worldMinMm[1],p.worldMinMm[1]))>0',
    'mm(Math.min(wall.worldMaxMm[1],p.worldMaxMm[1])-Math.max(wall.worldMinMm[1],p.worldMinMm[1]))>=0'],
  ['wall-height',gola,gola,overlap,'eq(wall.worldMaxMm[1],by+dr.boxBottomYmm+dr.boxHeightMm)','true'],
  ['washer-marker',dw,dw,identity,"hingeSide:'bottom',dishwasher:true","hingeSide:'bottom'"],
  ['oven-as-washer',kin,dw,identity,'dishwasher:door.dishwasher===true','dishwasher:true'],
  ['oven-as-lift','measured-compact',dw,identity,"s.hingeSide!=='bottom' && !s.dishwasher",'!s.dishwasher'],
  ['imported-oven','measured-compact',dw,identity,'??unverifiedApplianceDoors(installed)','??[]'],
  ['imported-washer','measured-compact',dw,identity,'??installed.filter(a=>a.spec?.dishwasher).length','??0'],
  ['bay-question','measured-compact',dw,identity,"if (unverified?.length)\n    add(openQuestions",
    "if (false)\n    add(openQuestions"]
].map(([id,file,target,title,from,to])=>['motion-audit-'+id,'scripts/'+file+'.mjs','tests/'+target+'.test.mjs',title,[[from,to]]]);
