const input='room samples require a shared datum, ordered sections, distinct stations and explicit socket geometry';
const scribe='scribed faces use both signed wall slopes, actual setbacks and interpolated panel endpoints';
const stock='scribe stock needs reserve on both faces and positive width at every height';
const wall='side and worktop collision use panel depth and intermediate wall extrema';
const datum='exact micron wall contact and reserve pass while one micron of intrusion or shortage blocks';
const lift='removal clearance uses the low ceiling, fixed rail, shelf footprint and stricter site cap';
const zone='plug projections expand only toward the user and zones transform once for motion';
const motion='room constraints survive compiler overrides and tampering in an installed drawer recipe';
const compiler='scripts/measured-draft-plan.mjs';

export const roomEnvelopeMutations=[
  ['datum',input,'room.commonDatum===true','true'],
  ['order',input,'s.yMm>last','s.yMm>=last'],
  ['height',input,'list(room.sections,3)','list(room.sections,2)'],
  ['stations',input,'locations.size===room.levels.length','true'],
  ['unknown-plug',input,'distance(z.plugProjectionMm)','true'],
  ['duplicate-zone',input,'!ids.has(z.id)','true'],
  ['right-angle',scribe,'room.rightAngleDeg-90','90-room.rightAngleDeg'],
  ['left-angle',scribe,'room.leftAngleDeg-90','90-room.leftAngleDeg'],
  ['setback',scribe,'frontDepthMm*slope[side]','600*slope[side]'],
  ['lean',scribe,'start+delta/(um(b.yMm)-um(a.yMm))','start'],
  ['width',scribe,'right?um(s.widthMm):0','right?um(sections[0].widthMm):0'],
  ['rear',scribe,'rearDepthMm*slope[side]','frontDepthMm*slope[side]'],
  ['orientation',scribe,'projectBoundsMm.depth-hi[2]','projectBoundsMm.depth-lo[2]'],
  ['report',scribe,'check(same(report,expected)','check(true'],
  ['min-width',stock,'Math.min(...widths)<=t','Math.min(...widths)<t'],
  ['rear-stock',stock,'[p.keepMm,p.rearKeepMm]','[p.keepMm]'],
  ['reserve',stock,'-um(t)-um(room.scribeReserveMm)','-um(t)'],
  ['allowance',stock,'-um(t)-um(room.scribeReserveMm)','-um(room.scribeReserveMm)'],
  ['top-survey',stock,'hi[1]>sections[sections.length-1].yMm','false'],
  ['return-survey',stock,"p?.role==='filler' && wing==='B'",'false'],
  ['overhang',wall,'front*slope[side]','depthMm*slope[side]'],
  ['intermediate',wall,'...sections.filter(s=>s.yMm>lo[1] && s.yMm<hi[1]).map(s=>s.yMm),',''],
  ['corner',wall,"room[corner.turn+'AngleDeg']!==90","room[corner.turn+'AngleDeg']<90"],
  ['micron-wall',datum,'(gapUm-um(t))/1000+drift','(gapUm-um(t)+1)/1000+drift'],
  ['micron-reserve',datum,'Math.max(...widths)>limit','Math.max(...widths)>=limit'],
  ['floor',lift,'Math.max(...floors)+t','Math.max(...floors)'],
  ['ceiling',lift,'Math.min(...ceilings)-t','Math.max(...ceilings)-t'],
  ['site',lift,'Math.min(limits.ceilingYMm,siteCeilingYMm)','limits.ceilingYMm'],
  ['rail',lift,'for (const z of zones) stop','for (const z of []) stop'],
  ['stack',lift,'if (q.owner!==id) stop','if (false) stop'],
  ['footprint',lift,'lo[k]<max[k] && hi[k]>min[k]','lo[k]<max[k]'],
  ['shadow',lift,'availableMm<shadowGap','false'],
  ['clearance',lift,'availableMm<liftOffClearanceMm','availableMm+0.001<liftOffClearanceMm'],
  ['missing',lift,'if (liftOffClearanceMm===undefined) issues','if (false) issues'],
  ['plug-positive',zone,'hi[i]+plugProjectionMm','hi[i]'],
  ['plug-negative',zone,'lo[i]-plugProjectionMm','lo[i]'],
  ['motion-transform',zone,"!isCorner && frontFacing==='+Z'","frontFacing==='+Z'"],
  ['zone-tolerance',zone,'n=>mm(n+t)','n=>mm(n)'],
  ['touch',zone,'n<z.maxMm[k]','n<=z.maxMm[k]'],
  ['override',motion,'[measured,cfg,room]','[measured,cfg]',compiler],
  ['motion-admission',motion,'bounds.obstacles.every(box=>','bounds.obstacles.every(box=>true || ',compiler],
  ['verdict',motion,'sameRecordValue(verdict.issues.filter(i=>i.check),issues)','true',compiler]
].map(([id,title,from,to,file='scripts/room-envelope.mjs'])=>['room-'+id,file,
  'tests/room-envelope.test.mjs',title,[[from,to]]]);
