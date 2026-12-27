const rules='scripts/gost-rules.mjs', measured='scripts/measured-compliance.mjs';
const opening='inset drawer reveals use the four installed edges of the individual opening';
const tiers='GOST table tiers and boundary reviews use whole micrometres after dimension sums';
const sheet='sheet limits see the clipped blank on either axis and never mix partial pairs';
const shelf='shelf span limits canonicalize thickness keys and reject contradictory aliases';
const kitchen='the highest shelf and shared boards are measured for their installed kitchen module';

export const complianceAuditMutations=[
  ['inset-bottom',measured,opening,"add('bottom', dimension(lo[1], lower))","add('bottom', dr.front.perimeterGapMm ?? 1.5)"],
  ['inset-top',measured,opening,"add('top', dimension(upper, hi[1]))","add('top', dr.front.perimeterGapMm ?? 1.5)"],
  ['inset-left',measured,opening,'dimension(lo[0], left.worldMaxMm[0])','dr.front.perimeterGapMm'],
  ['inset-right',measured,opening,'dimension(right.worldMinMm[0], hi[0])','dr.front.perimeterGapMm'],
  ['inset-setback',measured,opening,'p.worldMinMm[2] < hi[2]','true'],
  ['inset-open',measured,opening,"unverified.add('INSET_DRAWER_VERTICAL_GAPS_UNVERIFIED')","void 0"],
  ['inset-missing',measured,opening,"unverified.add('INSET_DRAWER_OPENING_UNVERIFIED')","void 0"],
  ['inset-report',measured,opening,'openingGaps: [...drawerGaps,','openingGaps: ['],
  ['float-dimension',rules,tiers,'const value = toUm(nominalMm);','const value = nominalMm * 1000;'],
  ['float-warpage-length',rules,tiers,'const l = toUm(lengthMm);','const l = lengthMm * 1000;'],
  ['float-warpage-width',rules,tiers,'const w = toUm(widthMm);','const w = widthMm * 1000;'],
  ['float-warpage-review',rules,tiers,'toUm(w.lengthMm) === 600000 || toUm(w.widthMm) === 600000','w.lengthMm === 600 || w.widthMm === 600'],
  ['float-glass',rules,tiers,'const span = toUm(spanMm);','const span = spanMm * 1000;'],
  ['float-glass-high',rules,tiers,'if (span > 900000)','if (spanMm > 900)'],
  ['sheet-face',rules,sheet,'const [x, y] = blankSizeUm(p);\n      if (Math.max(x, y)','const x=toUm(p.lengthMm), y=toUm(p.widthMm);\n      if (Math.max(x, y)'],
  ['sheet-mixed',rules,sheet,'p.cutLengthMm !== undefined || p.cutWidthMm !== undefined','p.cutLengthMm !== undefined && p.cutWidthMm !== undefined'],
  ['sheet-back',rules,sheet,'Math.min(x, y) > maxShort','false'],
  ['shelf-string',rules,shelf,'limits.get(toUm(s.coreMm))','shopProfile.maxUnsupportedShelfSpanMm[String(s.coreMm)] * 1000'],
  ['shelf-conflict',rules,shelf,'limits.has(thickness) && limits.get(thickness) !== limit','false'],
  ['shelf-equal',rules,shelf,'limits.has(thickness) && limits.get(thickness) !== limit','limits.has(thickness)'],
  ['M03-high-shelf',measured,kitchen,'Math.max(...shelves.map(p => p.worldMaxMm[1]))','Math.min(...shelves.map(p => p.worldMaxMm[1]))'],
  ['M04-shared',measured,kitchen,'[...layout.placements,...shared]','[...layout.placements]']
].map(([id,file,name,from,to])=>['gost-audit-'+id,file,'tests/compliance-audit.test.mjs',name,[[from,to]]]);
