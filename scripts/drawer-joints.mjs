// Independent projected-bore diagnostic. Does not create or move native objects.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const check = (ok, message) => { if (!ok) throw Error(message); };
const positive = n => Number.isFinite(n) && n > 0;
const vector = v => Array.isArray(v) && v.length === 3 && [0,1,2].every(i => Number.isFinite(v[i]));
const same = (a,b) => a.every((x,i) => x === b[i]);
const one = (items,label) => {
  check(items.length === 1, label + ': expected one match, got ' + items.length);
  return items[0];
};

function inspect(panel, hole) {
  const {localEntry:p, localDirection:d, diameterMm, depthMm} = hole;
  check(vector(p) && vector(d) && d.filter(x=>x!==0).length === 1 &&
    d.some(x=>Math.abs(x)===1), 'Expected cardinal local bore');
  check(hole.drillMode === 2 && positive(diameterMm) && positive(depthMm), 'Expected blind bore');
  const i = d.findIndex(x=>x!==0);
  const lo = [0,0,panel.lowZ], hi = [panel.length,panel.height,panel.highZ];
  check(p[i] === (d[i]>0 ? lo[i] : hi[i]), 'Entry off physical plane');
  check(p.every((x,j)=>j===i || (x-diameterMm/2>=lo[j] && x+diameterMm/2<=hi[j])),
    'Bore crosses lateral boundary');
  const remaining = hi[i]-lo[i]-depthMm;
  check(positive(remaining), 'No blind residual');
  return {p,d,diameterMm,depthMm,remaining};
}

export function inspectDrawer(input) {
  check(input.frame === 'flush-top-opposed-sides-v1', 'Unsupported orientation');
  const {low,high,front,back,bottom} = input.panels;
  const roles = {low,high,front,back,bottom};
  const ids = new Set(), rows = {};
  check(Object.keys(input.panels).length === 5, 'Unexpected panel');
  for (const [key,p] of Object.entries(roles)) {
    check(p && typeof p.id==='string' && p.id.trim() && !ids.has(p.id), 'Missing or repeated panel');
    ids.add(p.id);
    check(positive(p.length) && positive(p.height) && Number.isFinite(p.lowZ) &&
      Number.isFinite(p.highZ) && positive(p.highZ-p.lowZ), 'Invalid physical size');
    check(Array.isArray(p.bores) && p.bores.length>0, 'Missing joint bores');
    rows[key] = p.bores.map(h=>inspect(p,h));
  }
  const width = bottom.length, depth = bottom.height;
  const rise = low.height-front.height;
  const recess = rise-(bottom.highZ-bottom.lowZ);
  check(low.length===depth && high.length===depth && low.height===high.height &&
    front.length===width && back.length===width && front.height===back.height &&
    recess>=0 && front.highZ-front.lowZ+back.highZ-back.lowZ < depth, 'Incompatible drawer frame');

  const contacts = [];
  for (const key of ['front','back','bottom']) {
    contacts.push([key,'low',0,1],[key,'high',0,-1]);
    if (key!=='bottom') contacts.push([key,'bottom',1,1]);
  }
  const used = new Set(), joints = [];
  function take(h) {
    check(!used.has(h), 'Reused bore');
    used.add(h);
  }
  check(Array.isArray(input.rules) && input.rules.length>0, 'Missing joint rules');
  for (const r of input.rules) {
    check([r.edgeDiameter,r.edgeDepth,r.faceDiameter,r.faceDepth].every(positive) &&
      (r.cup===null || (positive(r.cup?.diameter) && positive(r.cup?.depth) &&
        ['front','back','bottom'].every(k=>[1,-1].includes(r.cup?.direction?.[k])))), 'Invalid joint rule');
  }
  for (const [part,mate,axis,sign] of contacts) {
    const seam = part+'-'+mate;
    const expected = input.counts[seam];
    const edges = rows[part].filter(h=>h.d[axis]===sign);
    check(Number.isSafeInteger(expected) && expected>0 && edges.length===expected, 'Edge count '+seam);
    for (const edge of edges) {
      take(edge);
      const [x,y,z] = edge.p;
      const along = part==='front' ? front.highZ-z : depth-(z-back.lowZ);
      const entry = mate==='bottom' ? [x,along,bottom.highZ] :
        [depth-(part==='bottom'?y:along),part==='bottom'?rise+z-bottom.highZ:rise+y,
         mate==='low'?low.highZ:high.lowZ];
      const face = one(rows[mate].filter(h=>same(h.p,entry) &&
        h.d[2]===(mate==='high'?1:-1)), 'Opposing face '+seam);
      take(face);
      const rule = one(input.rules.filter(r=>r.edgeDiameter===edge.diameterMm &&
        r.edgeDepth===edge.depthMm && r.faceDiameter===face.diameterMm &&
        r.faceDepth===face.depthMm), 'Joint recipe '+seam);
      if (rule.cup) {
        const end = edge.p.map((v,i)=>v+edge.d[i]*edge.depthMm);
        const cup = one(rows[part].filter(h=>h.d[2]===rule.cup.direction[part] &&
          h.p[0]===end[0] && h.p[1]===end[1] && h.diameterMm===rule.cup.diameter &&
          h.depthMm===rule.cup.depth && (end[2]-h.p[2])*h.d[2]>0 &&
          (end[2]-h.p[2])*h.d[2]<h.depthMm), 'Cup axis '+seam);
        take(cup);
      }
      joints.push({seam,cup:!!rule.cup,faceResidualMm:face.remaining});
    }
  }
  check(used.size===Object.values(rows).flat().length, 'Unallocated joint bore');
  return {diagnosticOnly:true, jointBores:used.size, recessMm:recess,
    minSideResidualMm:Math.min(...joints.filter(j=>!j.seam.endsWith('-bottom')).map(j=>j.faceResidualMm)),
    joints};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    check(process.argv.length===3,'Expected one projection file');
    const data = JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
    console.log(JSON.stringify(inspectDrawer(data)));
  } catch (e) {
    console.error(e instanceof SyntaxError || e.code || e instanceof TypeError ?
      'Unreadable or malformed drawer projection' : e.message);
    process.exitCode = 1;
  }
}
