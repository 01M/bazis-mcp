const web='partition web uses both tips, radial overlap and signed entry planes';
const crossed='crossed finite barrels include end rims and reject a false box intersection';
const slots='slots use the actual circular barrel and the web between every cut';
const connector='a communicating connector is not a general exemption for crossing bores';
const measured='single blind tips and observed residual walls cannot pass through a planned clearance';
const beam='beam loads use core depth and thickness and separate the two service limits';
const basis='reference moduli never certify an unspecified board or a missing load';
const installed='compiled spans preserve restraint per shelf and carry the block into compact and replay';
const cup='H01 cup, carrier and both screw datums follow the signed hand and plate article';
const returns='H02 physical names, prefixed articles and buffer returns cannot contradict the mounted door';
const supports='H03 support housings cannot acquire fivefold stiffness by relabelling a connector';
const net='M11 a groove alone makes the nominal full shelf section unverified';
const layers='M02 H10 asymmetric coatings shift the face depth and identify every blocked wall';
const single='S01 observed single walls include the actual entry, tip, tilt, drift and barrel depth';
const tilt='M01 measured axis tilt consumes the web between two nominally tangent clearance envelopes';
export const machiningWebMutations=[
  ...[
    ['M01-tilt-pad',tilt,'(actual.t+(tipMm??0)+actual.d/2)*tilt','0','machining-web'],
    ['M02-face-finish',layers,'plan.axis[k]>0?lowLayer:mm(span(p,k)-coreThicknessMm-lowLayer)','0','craft-engineering'],
    ['M11-net-groove',net,'p.grooves?.length || p.mitreCuts?.length','p.mitreCuts?.length','shelf-deflection'],
    ['H01-cup-face',cup,'b.panelId===door.identity && (b.axis[2]!==sign','false && (b.axis[2]!==sign'],
    ['H01-plate-face',cup,'if (holes.some(b=>b.axis[0] !== (left?-1:1)','if (false && holes.some(b=>b.axis[0] !== (left?-1:1)'],
    ['H01-straight',cup,'!pair(z,[[0,20],[0,52]])','false'],
    ['H01-cross',cup,'!pair(z,[[-16,37],[16,37]])','false'],
    ['H01-overlay',cup,'hingeDrillingError(f,g.carrier,door,front)','null','craft-engineering'],
    ['H01-blind-cup',cup,'!cups.every(blind)','false'],
    ['H01-blind-plate',cup,'!holes.every(blind)','false'],
    ['H01-member-plate',returns,'hingeDrillingError(local,carrier,door,plus,item)','hingeDrillingError(local,carrier,door,plus)'],
    ['H02-prefixed',returns,'split(/[^A-Z0-9.]+|[.](?=[0-9]{2,3}[A-Z][0-9]|955[.]1008)/)',"split(' ')"],
    ['H02-dotted',returns,'|[.](?=[0-9]{2,3}[A-Z][0-9]|955[.]1008)',''],
    ['H02-buffer',returns,'if (bufferDoors.has(f.panelIds[1]))','if (false)'],
    ['H02-observed',returns,'validateHardwareCompatibility(fittings,panels,new Map(actual.map(item=>[item.id,item])));',''],
    ['H02-engineering',returns,"(buffer || kind==='buffer')","kind==='buffer'",'craft-engineering'],
    ['H03-pins',supports,'2574[\\s._/-]*(?:20|36|50)','2574[\\s._/-]*(?:36|50)'],
    ['H03-kind',supports,"f.kind==='shelfSupport' || !shelfBearing(f,observed.get(f.id))","true"],
    ['H03-beam',supports,'!shelfBearing(site)',"site.kind!=='shelfSupport'",'shelf-deflection'],
    ['H10-wall-location',layers,'{atMm:b.at,remainingMm:wall.remainingMm','{remainingMm:wall.remainingMm','craft-engineering'],
    ['S01-actual-wall',single,'audit.issues.push(...observedBoreIssues(recipe,observedBores,snapshot));','','measured-draft-plan'],
    ['S01-core',single,'observedBores?actual.coreThicknessMm:p.coreThicknessMm','p.coreThicknessMm','craft-engineering'],
    ['S01-edge-tip',single,'n*(b.t+(options.tipMm??0))','n*b.t','craft-engineering'],
    ['S01-through-edge',single,'face && (plan.calculatedDrillMode??plan.drillMode)===1','(plan.calculatedDrillMode??plan.drillMode)===1','craft-engineering'],
    ['S01-tilted-rim',single,'b.d/2*Math.sqrt(Math.max(0,1-n*n))','0','craft-engineering'],
    ['S01-face-entry',single,'(plan.axis[k]>0?axisMm:coreThicknessMm-axisMm)','0','craft-engineering']
  ].map(([name,title,before,after,file='measured-fittings'])=>['drilling-audit-'+name,'scripts/'+file+'.mjs',
    'tests/workshop-drilling-audit.test.mjs',title,[[before,after]]]),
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
