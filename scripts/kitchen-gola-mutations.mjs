const geometry='scripts/kitchen-gola.mjs';
const source='tests/kitchen-gola.test.mjs';
const planning='Gola grip, rear web, partition head and inter-notch ligament follow actual faces';
const admission='Gola admission binds each signed cutter and remaining web to the unturned stock';
const motion='Gola webs and lips follow both quarter turns and block a moving neighbour';
const hardware='Gola rejects MOVENTO, hinge, connector, mesh and sink intrusions independently';
const mouth='open Gola and plinth notches reject caps, sealed mouths, missing and duplicate walls';
const xml='Gola XML rejects a displaced groove even with matching stale recipe and export labels';
export const golaMutations=[
  ['top-grip',planning,'if (drop!==undefined)','if (false)'],
  ['middle-grip',planning,'const lo=centerYmm-frontGapMm/2','const lo=centerYmm-frontGapMm'],
  ['rail',planning,'check(!intrusion,','check(true,'],
  ['partition-head',planning,'cutEnd=top?end:hi','cutEnd=hi'],
  ['machining-depth',planning,'mm(Math.min(s.z,back?.originMm.z??s.z)-d)>=gola.minWebMm','true'],
  ['between-notches',planning,'other.panelId===part.id','false'],
  ['missing-web',admission,'mm(rearLimit-d)>=g.minWebMm','true'],
  ['wrong-trajectory',admission,'eq(c.centerMm,(lo+hi)/2-y0)','true'],
  ['wrong-transfer',admission,'same(c.worldMinMm,[x0,lo,z0+a])','true'],
  ['wrong-end',admission,'eq(c.endMm,b)','true'],
  ['wrong-label',admission,'c.sign===sign','true'],
  ['wrong-face',admission,'c.highFace===true','true'],
  ['wrong-orientation',admission,'eq(p.frontPlaneZ,front)','true'],
  ['wrong-width',admission,'eq(c.widthMm,hi-lo)','true'],
  ['blind-inventory',admission,"rear.length===Number(p.role==='side' && back?.mode==='grooved')",'true'],
  ['waive-undeclared',admission,'!carriers.some(p=>through(p).length)','true'],
  ['excess-channel',admission,'p.notchDepthMm>=p.depthMm','true'],
  ['finger-clearance',admission,'mm(p.frontGapMm+2*p.wallMm)<=p.heightMm','true'],
  ['turn',motion,'asm.quarterTurn===1?-w:w','w'],
  ['flange',motion,'lo,lo+t,0,d-t','lo,lo+t,0,d'],
  ['neighbour',motion,'asm===q.owner && host(p)','host(p)'],
  ['motion',motion,'of golaObstacles(asm)','of []','scripts/measured-draft-plan.mjs'],
  ['sink',hardware,'!overlaps(min,max)','true'],
  ['runner',hardware,"if (f.kind==='runner')","if (false)",'scripts/kitchen-carcass.mjs'],
  ['mesh',hardware,'=>({id,min,max})),actualFittings);','=>({id,min,max})),actualFittings?[]:undefined);'],
  ['lip',mouth,"return 'SEALED_NOTCH';",'continue;','scripts/panel-finish-geometry.mjs'],
  ['open-edges',mouth,'if (open) continue;','', 'scripts/panel-finish-geometry.mjs'],
  ['xml-datum',xml,'verifyGola(local,frontPlusZ);','','scripts/measured-draft-plan.mjs']
].map(([id,name,from,to,file=geometry])=>['gola-'+id,file,source,name,[[from,to]]]);
