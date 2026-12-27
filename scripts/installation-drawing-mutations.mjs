const model='scripts/measured-drawings-model.mjs',verify='scripts/measured-drawings-verify.mjs';
const render='scripts/measured-drawings-render.mjs';
const printed='installation maps preserve the two scribe faces, protected zones and erection instructions';
const blocked='blocked parts, failed scribe and opening into a service zone cannot lose the stop rows';
const continued='property: wall and route continuations preserve every measurement and decision across formats';
const notes='installation labels exclude foreign instructions and preserve readable note widths';
const grid='installation tables reject numeric strings and non-finite computed coordinates before rendering';
const vector='printed installation cells retain table row and column in SVG and ASCII DXF';
export const installationDrawingMutations=[
  ['foreign-label',verify,notes,'!installationFrameLabels(sheet,title,titleBlock) ||',''],
  ['compressed-note',verify,notes,'l.w<textWidthMm(l.text,l.fontMm)','false'],
  ['numeric-grid',verify,grid,'t.x,t.y,t.w,t.h,t.headerH,t.rowH,t.fontMm','t.x,t.y,t.w,t.h,t.fontMm'],
  ['coerced-grid',render,grid,'for(const t of sheet.tables) check(t.x',
    'for(const t of sheet.tables) { t.headerH=Number(t.headerH); t.rowH=Number(t.rowH); } for(const t of sheet.tables) check(t.x'],
  ['overflow',render,grid,' || !Number.isFinite(scaled)',''],
  ['zones-z',verify,printed,'pair(a[2],b[2])','pair(a[0],b[0])'],
  ['lift-verdict',verify,printed,'verdict(m.verdict)',"'Можно поднять'"],
  ['door-stop',model,blocked,"['drawer-vs-obstacle','door-vs-obstacle']","['drawer-vs-obstacle']"],
  ['door-oracle',verify,blocked,"code==='door-vs-obstacle' || code==='drawer-vs-obstacle'","code==='drawer-vs-obstacle'"],
  ['svg-lift',render,vector,'out.push(svgText(c));',
    "out.push(svgText(t.id.startsWith('site-lift-') && c.text==='Сборка стоя'?{...c,text:'Можно поднять'}:c));"],
  ['dxf-lift',render,vector,"addText(cell,'TABLE');",
    "addText(t.id.startsWith('site-lift-') && cell.text==='Сборка стоя'?{...cell,text:'Можно поднять'}:cell,'TABLE');"],
  ...[['scribe',5,6],['clearance',2,3],['survey',3,1],['zones',4,3]].map(([key,a,b])=>
    ['swapped-'+key,render,vector,"const text = String(value ?? '');",
      "const text = String(i && t.id.startsWith('site-"+key+"-') && (j==="+a+" || j==="+b+") ? row["+(a+b)+"-j] : value ?? '');"]),
  ['rounding',model,'an exact decimal lift peak never acquires one micron when printed',
    'shown+Number(up)','Math.ceil(value*1000)'],
  ['scribe-oracle',verify,printed,'rear=zero+slope*back','rear=zero+slope*front'],
  ['socket-oracle',verify,printed,'b[i]+=z.plugProjectionMm','b[i]+=0'],
  ['stock-reference','scripts/drawing-workshop.mjs',printed,'structuredClone(recipe.roomEnvelope)','recipe.roomEnvelope'],
  ['export-delivery','scripts/drawing-workshop.mjs',printed,'deliveryAndErection:structuredClone(recipe.deliveryAndErection)','deliveryAndErection:null'],
  ['export-check','scripts/drawing-inventory.mjs',printed,'schedule[key]=recipe[key]','schedule[key]=pack.workshop[key]'],
  ['discard',model,printed,'...buildInstallationSheets(workshop, bom, recipe.verdict, paper, titleBlockCfg),',''],
  ['slope',model,printed,'pair(room.leftDriftMm,room.rightDriftMm)','pair(-room.leftDriftMm,room.rightDriftMm)'],
  ['plug',model,printed,'pair(z.minMm[i],z.maxMm[i])','pair(z.minMm[i],input.maxMm[i])'],
  ['rail',model,printed,'fmtMm(c.availableMm)','fmtMm(c.shadowGap)'],
  ['scribe',model,printed,'pair(p.trimMm,p.rearTrimMm)','pair(p.trimMm,p.trimMm)'],
  ['lift',model,printed,'diagonal(m.depthDiagonalMm,m.depthLiftOk,','diagonal(m.widthDiagonalMm,m.depthLiftOk,'],
  ['upright',model,printed,"'assemble-upright-required':'Сборка стоя'","'assemble-upright-required':'Можно поднять'"],
  ['turn',model,printed,'g.entryWidthMm,g.exitWidthMm','g.entryWidthMm,g.entryWidthMm'],
  ['missing-parts',model,blocked,'[...d.modules,...failed]','d.modules'],
  ['drawer-stop',model,blocked,"['drawer-vs-obstacle','door-vs-obstacle']","['door-vs-obstacle']"],
  ['site-break',model,continued,'const chunk=rows.slice(i,i+count);','const chunk=rows.slice(i,i+count+1);'],
  ['source',verify,printed,'try { verifyInstallationReports(recipe); }','try {}'],
  ['layout',verify,printed,'t.fontMm<2.7 ||',''],
  ['missing-page',verify,printed,'if(!same(groups,[...new Set(site.map(s=>s.sourceCoverage?.group))]))','if(false)'],
  ['lost-warning',verify,printed,'!same(labels.map(l=>l.text),notes) ||',''],
  ['tampered-row',verify,printed,'!same(printed,values)','false'],
  ['tampered-header',verify,printed,'!same(headers,t.headers) || t.title!==title','t.title!==title'],
  ['extra',verify,printed,"if(rows.length) issue('INSTALLATION_EXTRA');",''],
  ['continuation',verify,continued,'t.id!==prefix+(++part) ||','']
].map(([id,file,name,before,after])=>['installation-drawing-'+id,file,'tests/installation-drawings.test.mjs',name,[[before,after]]]);
