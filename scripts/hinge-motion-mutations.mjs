const chart='H1 factory F binds thickness, family, cup distance and finished edge without interpolation';
const jamb='H2 a flush jamb clears the front and a deeper reveal or projecting pull blocks it';
const pins='H3 four-bar motion closes both link equations in both hands and rejects internal toggles';
const sill='H4 finite lintel and sill clip the rotating leaf without overriding an external ceiling';
const stock='H5 finite survey clips stationary parts, moving depth and tolerance in signed coordinates';
const room='scripts/room-envelope.mjs';
const endFace='S02 terminal faces of finite reveals bound F on either X-facing wing';
const cells='M10 every factory F cell binds plate family, thickness and cup distance to the micron';

export const hingeMotionMutations=[
  ['M10-clip-cell',cells,'21:[1.5,1.4,1.4,1.3,1.3]','21:[1.5,1.4,1.3,1.3,1.3]'],
  ['M10-sensys-cell',cells,'21:[1.4,1.3,1.3,1.3,1.2,1.2]','21:[1.4,1.3,1.2,1.3,1.2,1.2]'],
  ['end-axis',endFace,'stop?.sign!==hand','true'],
  ['end-hand',endFace,'stop?.sign!==hand','!stop'],
  ['end-overlap',endFace,'slope*stop.zMm>=span','slope*stop.zMm>span'],
  ['end-slope',endFace,'Math.min(stop.zMm,span/slope)','stop.zMm'],
  ['end-tolerance',endFace,'end+allowanceMm-','end-',room],
  ['radius',chart,'h.edgeRadiusMm===1','true'],
  ['family',chart,'hingeGapTables[h.table]',"hingeGapTables['clip-110']"],
  ['thickness',chart,'rows[thicknessMm]?.','rows[18]?.'],
  ['drilling',chart,'tb.indexOf(h.tbMm)','0'],
  ['extrapolate',chart,'tb.indexOf(h.tbMm)','Math.max(0,tb.indexOf(h.tbMm))'],
  ['micron',chart,'if (clearanceMm<0)','if (clearanceMm<-.001)'],
  ['contact',chart,'if (clearanceMm<0)','if (clearanceMm<=0)'],
  ['proximate-edge',chart,'if (g>=0) consider(g,other.id);',''],
  ['front-origin',jamb,"'catalog-envelope'?hinge.spec.thicknessMm:0","'catalog-envelope'?0:0"],
  ['jamb-clip',jamb,'if (stop) {','if (false) {'],
  ['clip-corners',jamb,'if (span.door) for (const n of planeAxes(span))','if (false) for (const n of planeAxes(span))'],
  ['link-branch',pins,'height=branch*Math.sqrt','height=-branch*Math.sqrt'],
  ['link-reach',pins,'...[ext,ext+Math.PI].filter(v=>v>0 && v<end)',''],
  ['link-shift',pins,'u*si-v*co','u*si+v*co'],
  ['lift-cap',sill,"reveals.some(r=>r.id==='wall/top')?siteCeilingYMm:ceilingYMm",'ceilingYMm'],
  ['site-cap',sill,"reveals.some(r=>r.id==='wall/top')?siteCeilingYMm:ceilingYMm",'undefined'],
  ['sill',sill,"const s=reveal.id==='wall/top'?1:-1;","const s=1;"],
  ['clip-height',sill,'s*(p[1]-reveal.yMm)>OVERLAP_EPS','false'],
  ['positive',stock,'distance(d) && d>0','distance(d)',room],
  ['signed',stock,'sign:plus?1:-1','sign:-1',room],
  ['tolerance',stock,'end+allowanceMm-','end-',room],
  ['static-depth',stock,'[k,mm(v+t)]','[k,v]',room],
  ['drawer',stock,'if (!span.door) return true;','if (!span.door) return false;']
].map(([key,title,from,to,file='scripts/opening-kinematics.mjs'])=>
  ['hinge-motion-'+key,file,'tests/hinge-motion.test.mjs',title,[[from,to]]]);
