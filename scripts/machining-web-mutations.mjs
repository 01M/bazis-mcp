const web='partition web uses both tips, radial overlap and signed entry planes';
const crossed='crossed finite barrels include end rims and reject a false box intersection';
const slots='slots use the actual circular barrel and the web between every cut';
const connector='a communicating connector is not a general exemption for crossing bores';
const measured='single blind tips and observed residual walls cannot pass through a planned clearance';
const beam='beam loads use core depth and thickness and separate the two service limits';
const basis='reference moduli never certify an unspecified board or a missing load';
const installed='compiled spans preserve restraint per shelf and carry the block into compact and replay';
export const machiningWebMutations=[
  ...[
    ['tip',web,'through?0:tip','0'],
    ['through',slots,'through?0:tip','tip'],
    ['both-sources',web,'...(recipe.fittings??[]),...sites','...sites'],
    ['end-wall',measured,'if (webMm<=0)','if (false)'],
    ['actual',measured,'at:actual.at,t:actual.t','at:b.at,t:actual.t'],
    ['panel',web,'const part=parts.get(b.panelId);','const part=parts.values().next().value;'],
    ['radius',web,'r=d/2','r=d/4'],
    ['opposed',web,'rangeGap(a,b,i),Math.max','0,Math.max'],
    ['limit',web,'if (webMm>=limit)','if (webMm>limit)'],
    ['precision',web,'webMm=mm(clearance(a,b))','webMm=Math.round(clearance(a,b))'],
    ['blind',web,'tipMm===undefined && cuts.some','false && cuts.some'],
    ['relation',web,"?'parallel':'opposed'","?'parallel':'parallel'"],
    ['endcap',crossed,'gap(a.lo[i],a.hi[i],b.at[i])','0'],
    ['axis',crossed,'Math.abs(a.at[k]-b.at[k])','0'],
    ['rim',crossed,'(d-u)*height(r,u)>s*u','(d-u)*height(r,u)>0'],
    ['asymmetric',crossed,'b.r,a.r);','a.r,b.r);'],
    ['normal',crossed,'s+height(rx,horizontal','height(rx,horizontal'],
    ['groove',slots,'(p.grooves??[]).entries()','[].entries()'],
    ['floor',slots,'a.box || b.box?Math.max(4,minWebMm):minWebMm','minWebMm'],
    ['groove-pair',slots,'if (a.box && b.box) return Math.hypot','if (a.box && b.box) return 50+Math.hypot'],
    ['barrel',slots,'b.box?gap(b.lo[k],b.hi[k],x)','b.box?0'],
    ['connection',connector,'if (communicating(a,b))','if (false)'],
    ['pinned',connector,"a.site.requiredMemberPatterns?.some(p=>(p.pattern??p)==='TARGETJ10/P16/M6')",'true'],
    ['centre',connector,'x+20*u.axis[k]','x+21*u.axis[k]'],
    ['kind',connector,"a.site.kind!=='connector' || ",''],
    ['extra',connector,'a.site.bores.length!==3','false']
  ].map(([name,title,before,after])=>['barrel-'+name,'scripts/machining-web.mjs',
    'tests/machining-web.test.mjs',title,[[before,after]]]),
  ...[
    ['load',beam,'9.80665','9.81'],
    ['inertia',beam,'b*t**3/12','b*t**2/12'],
    ['span',beam,'factor*coefficient*L**4','factor*coefficient*L**3'],
    ['support',beam,"support==='fixed'?1:5",'5'],
    ['warn',beam,'warningMm:L/300','warningMm:L/250'],
    ['limit',beam,'blockMm:L/250','blockMm:L/300'],
    ['critical',beam,'250*factor*coefficient','300*factor*coefficient'],
    ['basis',basis,"basis!=='shop-profile'","false"],
    ['mdf',basis,'t<=19?2200:2100','t<=19?2100:2200'],
    ['p2',basis,'t<=20?1600:1500','1600'],
    ['range',basis,'t>13 && t<=25','t>0'],
    ['missing',basis,'deflectionMm:null','deflectionMm:0'],
    ['policy',basis,'!materials.includes(m)||!valid(v)','!valid(v)'],
    ['restrained',installed,'fixed.delete(id)','false'],
    ['unknown',installed,'if (fixed.size)','if (false)'],
    ['gate',installed,"status==='block'?report.issues:report.warnings","report.warnings"],
    ['measured',installed,'!craft?.profile.shelfPolicy?.beam?.fixedShelfIds?.includes(identity)','true','measured-draft-plan'],
    ['world','a rotated board frame cannot exchange support span and shelf depth','spanMm:extent(axis)','spanMm:p.faceSizeMm[0]'],
    ['replay',installed,'...report.issues,...wetZoneIssues','...wetZoneIssues','measured-draft-plan'],
    ['compact',installed,"'criticalSpanMm','deflectionMm'","'deflectionMm'",'measured-compact']
  ].map(([name,title,before,after,file='shelf-deflection'])=>['shelf-beam-'+name,'scripts/'+file+'.mjs',
    'tests/shelf-deflection.test.mjs',title,[[before,after]]])
];
