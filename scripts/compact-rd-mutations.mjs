const levels='compact levels use the body datum on both supports and keep reserves out of purchases';
const reveal='compact assembly prints finite reveal depths and reconciles actual, required and residual F';
const model='scripts/measured-drawings-model.mjs',verify='scripts/measured-drawings-verify.mjs';
const file='tests/compact-levels.test.mjs';

export const compactRdMutations=[
  ['height',model,levels,'py=bot-(level-y0)*sc','py=bot-level*sc'],
  ['carrier',model,levels,'((i?p.worldMinMm:p.worldMaxMm)[0]-x0)','(p.worldMaxMm[0]-x0)'],
  ['level',model,levels,"style:level===row.yMm?'tick':'dashed'","style:'tick'"],
  ['table-base',model,levels,'const y=level=>fmtMm(level-y0);','const y=level=>fmtMm(level);'],
  ['pitch',model,levels,'sign+fmtMm(row.pitchMm)','sign+fmtMm(32)'],
  ['depth-axis',model,levels,'?b.at[2]-z0:z0+d-b.at[2]','?b.at[2]-z0:b.at[2]-z0'],
  ['depth-pair',verify,levels,'zs.some(z=>!bores.some','false && zs.some(z=>!bores.some'],
  ['calculation',model,levels,'n+site.bores.length,0','n+1,0'],
  ['legend',model,levels,"if(rows.length) s.addLabel('Пунктиром","if(false) s.addLabel('Пунктиром"],
  ['conflict',model,levels,'cx=x+(a-x0)*sc,cy=bot-(b-y0)*sc','cx=x+a*sc,cy=bot-(b-y0)*sc'],
  ['depth',model,levels,'?z-z0:z0+d-z','?z-z0:z-z0'],
  ['wall',model,levels,'[q.webMm,q.minWebMm].map','[q.minWebMm,q.webMm].map'],
  ['level-check',verify,levels,'l.y1!==l.y2 || !near(l.y1,bot-sc*(h-min[1]))','false'],
  ['style-check',verify,levels,"l.style!==(index===below?'tick':'dashed')","false"],
  ['carrier-check',verify,levels,'l.carrier!==id ||',''],
  ['legend-check',verify,levels,"legend[0].text!=='Пунктиром","false && legend[0].text!=='Пунктиром"],
  ['conflict-check',verify,levels,'!near(l.x1,u-2) ||',''],
  ['stop-check',verify,levels,"stop[0].layer!=='CALLOUT' ||",""],
  ['table-check',verify,levels,'if(title!==undefined && t.title!==title)','if(false)'],
  ['count-check',verify,levels,"counts[0].text!=='Расчётных","false && counts[0].text!=='Расчётных"],
  ['stop-z',model,reveal,'h:length*ratio','h:depth*ratio'],
  ['reveal-length',model,reveal,'lengths.map(v=>v===undefined?', 'lengths.reverse().map(v=>v===undefined?'],
  ['guide',model,reveal,'for(const d of [0,depth])','for(const d of [0,longest])'],
  ['gap',model,reveal,'dim([q.gapMm,q.minGapMm,q.clearanceMm])','dim([q.minGapMm,q.gapMm,q.clearanceMm])'],
  ['unknown',model,reveal,'q.gapMm,q.minGapMm,q.clearanceMm','q.gapMm,q.minGapMm,q.clearanceMm??0'],
  ['reveal-check',verify,reveal,'!(Math.abs(r.h*scale-values[index])<0.0005)','false'],
  ['guide-check',verify,reveal,'l.y1!==l.y2 || !(Math.abs(l.y1-y)<0.0005)','false'],
  ['scale-check',verify,reveal,'tags[i].text!==text ||',''],
  ['gap-check',verify,reveal,'!same(ink.map(l=>l.text),extra) ||','']
].map(([key,path,test,from,to])=>['compact-rows-'+key,path,file,test,[[from,to]]]);
