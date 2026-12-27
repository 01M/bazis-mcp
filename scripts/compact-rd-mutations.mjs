const levels='compact levels use the body datum on both supports and keep reserves out of purchases';
const reveal='compact assembly prints finite reveal depths and reconciles actual, required and residual F';
const model='scripts/measured-drawings-model.mjs',verify='scripts/measured-drawings-verify.mjs';
const file='tests/compact-levels.test.mjs';
const ink='S06 compact assembly checks every opening hatch witness section and niche stroke';
const cuts='H09 horizontal sections subtract each through aperture in both depth frames';
const walls='H10 blocked walls propagate coordinates residuals and minimums to the diagnostic ink';
const tier='S04 L03 one actuator selects the correct tier and repeated door numbers keep both hands';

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
  ['wall',model,levels,'[q.webMm,q.minWebMm]','[q.minWebMm,q.webMm]'],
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
].map(([key,path,test,from,to])=>['compact-rows-'+key,path,file,test,[[from,to]]]).concat([
  ['M13-header',model,ink,'headers,colWidths,rows:chunk,rowH,headerH,fontMm','headers,colWidths,rows:chunk,rowH,headerH:3,fontMm'],
  ['M14-niche',model,ink,"if(n) s.primitives.rects.push({view:'niche'","if(false) s.primitives.rects.push({view:'niche'"],
  ['M15-niche-span',model,ink,"view:'niche',layer:'HIDDEN',x,y:top,w:W*sc,h:H*sc","view:'niche',layer:'HIDDEN',x,y:top,w:H*sc,h:W*sc"],
  ['M16-hatching',model,ink,'if(section) hatchSection(s,r,false);',''],
  ['M17-opening',model,ink,"const left=p.hingeSide==='left';\n      if(p.hingeSide==='top')","const left=p.hingeSide==='right';\n      if(p.hingeSide==='top')"],
  ['M18-guide',verify,ink,'l.x1!==156 || l.x2!==182 ||',''],
  ['M19-station',verify,ink,'Y!==s.sourceCoverage.Y ||',''],
  ['M20-ejector',verify,ink,'!near(marks[0].cx,cut+sc*(plus?axis.point[2]:D-axis.point[2])) ||',''],
  ['axis-x',verify,ink,'A?.x2!==A?.x1 ||',''],
  ['axis-origin',verify,ink,'A?.x1!==x+X*sc ||',''],
  ['axis-y',verify,ink,'!near(marks[0].cy,bottom-sc*axis.point[1]) ||',''],
  ['header-check',verify,ink,'t.headerH!==8 ||',''],
  ['hinge-check',verify,ink,'!near(l.x2,x+hinge*sc) ||',''],
  ['no-opening',model,ink,'else for(const y of [b,B]) s.primitives.lines.push({doorId:p.identity','else for(const y of []) s.primitives.lines.push({doorId:p.identity'],
  ['dim-check',verify,ink,"if(i===-1) issue('RD_DIMENSION_INK');","if(i===-1) return;"],
  ['no-void',model,cuts,'sectionRuns(p,Y,D,plus,1)','[[z,Z,a,A]]'],
  ['strip-joint',model,cuts,'if(edges) cell.segments=edges;',''],
  ['strip-check',verify,cuts,'if(cells.length) verifyHorizontalOutline(cells,horizontal,plan,sc,issue);',''],
  ['void-check',verify,cuts,"if(rects.length) issue('RD_GEOMETRY');",''],
  ['hatch-check',verify,cuts,"if([...hatch.values()].some(lines=>lines.length)) issue('RD_HATCH');",''],
  ['wall-source','scripts/craft-engineering.mjs',walls,'{atMm:b.at,remainingMm:wall.remainingMm??wall.nominalMm','{atMm:b.at,remainingMm:wall.nominalMm'],
  ['wall-print',model,walls,'[q.remainingMm,q.minWallMm]','[q.minWallMm,q.remainingMm]'],
  ['status',verify,walls,"status[0].text!==(recipe.verdict?.ok===false?","false && status[0].text!==(recipe.verdict?.ok===false?"],
  ['tier-owner',model,tier,'(!target || p.identity===target.identity)','true'],
  ['tier-verify',verify,tier,'const leaf=axis?expected.get(axis.id):panels.find','const leaf=false?expected.get(axis.id):panels.find'],
  ['door-print',model,tier,"'Поз. '+pos+suffix","'Поз. '+pos"],
  ['door-verify',verify,tier,"'Поз. '+artPos+tag","'Поз. '+artPos"]
].map(([key,path,test,from,to])=>['compact-audit-'+key,path,'tests/compact-audit.test.mjs',test,[[from,to]]]));
