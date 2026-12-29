// Pure API 9 readback oracle. Embedded in the disposable script as well as
// used on disk. It never calls the builder or accepts a count as a joint.
function requireEvidence(ok, message) {
  if (!ok) throw Error('Joinery: ' + message);
}
const textField = v => typeof v === 'string' && v.length > 0 && v.trim() === v && !/[\x00-\x1f]/.test(v);
const near = (v,w) => Number.isFinite(v) && Number.isFinite(w) && Math.abs(v-w) < .001;
const point = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const samePoint = (v,w) => point(v) && point(w) && v.every((n,i) => near(n,w[i]));
const difference = (a,b) => a.map((v,i) => v-b[i]);
const sameList = (a,b) => JSON.stringify(a) === JSON.stringify(b);

export function dowelEndDepth(cards) {
  const {dowel} = cards;
  const depth = Object.hasOwn(dowel,'endDepthMm') ? dowel.endDepthMm : 22;
  requireEvidence(depth === 20 || depth === 22, 'unsupported dowel end depth');
  return depth;
}

export function dowelClearance(cards) {
  return dowelEndDepth(cards) - (30 - 10);
}

export function checkCards(cards) {
  dowelEndDepth(cards);
  for (const kind of ['connector','dowel']) {
    const c = cards[kind], screw = kind === 'connector';
    const names = [c.name,c.name+'\r'+c.code,c.name+' (Артикул '+c.code+')'];
    // The dialog may also have a separate plain label. A coded label must
    // use the exact declared name and code. Never fold observed API strings.
    const plain = v => textField(v) && !/\(\s*артикул/i.test(v);
    requireEvidence((screw ? ['KON 7x50 IB','7x50'].includes(c.article) : c.article === '8x30') &&
      c.witnessed === true && c.unit === 'шт' && textField(c.source) && plain(c.name) && plain(c.code) &&
      (plain(c.label) || names.includes(c.label)) && names.includes(c.nativeName),
      'incomplete or inconsistent card ' + kind);
    const printed = [c.name,plain(c.label) ? c.label : c.name,c.code].map(s => s.replace(/[х×]/gi,'x')
      .replace(/[,.]0(?!\d)/g,'').replace(/\s/g,''));
    const article = !screw ? /(?<!\d)8x30(?![\d.,])/i :
      c.article === '7x50' ? /(?<!\d)7x50(?![\d.,])/i : /KON7x50IB(?![a-z0-9])/i;
    requireEvidence(printed.some(s => article.test(s)) && !printed.some(s =>
      /rastex|9059487|79467|J10/i.test(s) || (s.match(/\d+(?:[.,]\d+)?(?:x\d+(?:[.,]\d+)?)+/gi) ?? [])
        .some(v => v.toLowerCase() !== (screw ? '7x50' : '8x30'))), 'contradictory article ' + kind);
  }
  requireEvidence(cards.connector.code !== cards.dowel.code && cards.connector.label !== cards.dowel.label &&
    cards.connector.nativeName !== cards.dowel.nativeName, 'ambiguous articles');
  return true;
}

function inspectFrame(row) {
  const {id,frame,localFrame,lo,hi,vertices,triangles} = row;
  requireEvidence(frame.length === 4 && frame.every(point) && localFrame.length === 4 &&
    frame.every((p,i) => samePoint(p,localFrame[i])), 'flat frame ' + id);
  const basis = frame.slice(1).map(v => difference(v,frame[0]));
  const [x,y,z] = basis;
  requireEvidence(basis.every(v => near(Math.hypot(...v),1)) &&
    near(x.reduce((n,v,i) => n + v*y[i],0),0) &&
    samePoint(z,[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]]), 'orientation ' + id);
  const world = (v,direction=false) => frame[0].map((n,i) =>
    (direction ? 0 : n) + basis.reduce((sum,axis,j) => sum + axis[i]*v[j],0));
  requireEvidence(point(lo) && point(hi) && lo.every((v,i) => v <= hi[i]) &&
    Number.isSafeInteger(triangles) && triangles >= 0 && Array.isArray(vertices) &&
    vertices.length === triangles*3 && vertices.every(point), 'mesh inventory ' + id);
  // Native TriLists may be local or global. All vertices must admit one
  // consistent interpretation. Bounds alone do not prove head geometry.
  const inside = p => p.every((n,i) => n >= lo[i]-.001 && n <= hi[i]+.001);
  requireEvidence(vertices.every(inside) || vertices.every(v => inside(world(v))), 'mesh bounds ' + id);
  return world;
}

function checkPanel(row,p,stock) {
  const {identity:id,panelOriginMm:origin,faceSizeMm:[w,h]} = p;
  requireEvidence(row.kind === 'panel' && row.name === id && row.designation === id &&
    row.material === stock.material+'\r'+stock.code && row.thickness === 16 &&
    row.cuts === 0 && row.bands === 0 && row.plastics === 0 && row.bent === false &&
    samePoint(row.lo,p.worldMinMm) && samePoint(row.hi,p.worldMaxMm), 'panel stock ' + id);
  requireEvidence(samePoint(row.frame[0],origin) && [p.localX,p.localY,p.localZ].every((basis,i) =>
    samePoint(difference(row.frame[i+1],origin),basis)), 'panel frame ' + id);
  const corners = [[0,0],[w,0],[w,h],[0,h]];
  const segment = edge => edge.map(v => JSON.stringify(v)).sort().join('|');
  const rectangle = corners.map((a,i) => segment([a,corners[(i+1)%4]])).sort();
  requireEvidence(sameList(row.contour.map(segment).sort(),rectangle), 'panel contour ' + id);
}

export function checkSnapshot(bench,snap,cards,empty=false) {
  const {tree,links,bores,pilots,countersinks} = snap;
  const byId = new Map(tree.map(r => [r.id,r]));
  requireEvidence(tree.length === (empty ? 8 : 24) && byId.size === tree.length &&
    new Set(tree.map(r => r.uid)).size === tree.length &&
    tree.every(r => textField(r.uid) && !['null','undefined'].includes(r.uid) && r.parentUid === null),
    'unexpected hierarchy or duplicate identity');
  for (const p of bench.panels) {
    const r = byId.get(p.identity);
    inspectFrame(r);
    checkPanel(r,p,bench.stock);
  }
  const sides = new Set(bench.sites.map(s => s.panelIds[0]));
  requireEvidence(links.length === sides.size, 'link count');
  for (const side of sides) {
    const sites = bench.sites.filter(s => s.panelIds[0] === side);
    const link = links.find(l => sameList(l.pair,sites[0].panelIds));
    const expected = empty ? [] : sites.map(s => byId.get(s.id).uid);
    requireEvidence(link && sameList([...link.carriers].sort(),expected.sort()), 'carrier links ' + side);
  }
  requireEvidence(sameList(pilots,bores.filter(h => near(h.d,5))) &&
    sameList(countersinks,bores.filter(h => near(h.d,10))), 'pilot or countersink observations');
  const explicit = countersinks.length === 8;
  requireEvidence((explicit || countersinks.length === 0) && bores.length ===
    (empty ? 0 : explicit ? 40 : 32), 'unexpected drilling inventory');
  if (empty) return true;
  for (const site of bench.sites) {
    const row = byId.get(site.id), world = inspectFrame(row);
    requireEvidence(site.article === cards[site.kind].article &&
      (site.kind !== 'dowel' || site.bores[1].t === dowelEndDepth(cards)), 'plan differs from card ' + site.id);
    requireEvidence(row.kind === 'fastener' && row.name === cards[site.kind].nativeName &&
      (row.datum === 3 || row.datum === null || (site.kind === 'dowel' && row.datum === 0)),
      'mounted article or datum ' + site.id);
    const expected = [...site.bores];
    if (explicit && site.kind === 'connector') expected.push({...site.bores[0],d:10,t:1.5,drillMode:2});
    const calculated = bores.filter(h => h.carrier === row.uid);
    requireEvidence(calculated.length === expected.length && row.definitions.length === expected.length,
      'carrier inventory ' + site.id);
    for (const b of expected) {
      const matches = h => samePoint(h.at,b.at) && samePoint(h.axis,b.axis) && near(h.d,b.d) && near(h.t,b.t);
      // Definitions are local, calculated bores are clipped world-space observations.
      requireEvidence(row.definitions.some(h => point(h.at) && point(h.axis) &&
        (h.drillMode === b.drillMode || h.drillMode === 0) &&
        matches({...h,at:world(h.at),axis:world(h.axis,true)})), 'local definition ' + site.id);
      requireEvidence(calculated.some(h => h.panelId === b.panelId && h.body === byId.get(b.panelId).uid &&
        h.drillMode === b.drillMode && matches(h)), 'calculated bore ' + site.id + ' ' + b.panelId);
    }
  }
  return true;
}

// Compare two independently checked snapshots. Native IDs are scoped to one
// document load. A manual edit may translate just one carrier and both bores.
export function compareSnapshots(original,reopened,edited=false) {
  const moved = 'D219L/dowel/2';
  const shift = ([x,y,z]) => [x,y,z+32];
  const byUid = snap => new Map(snap.tree.map(r => [r.uid,r.id]));
  const current = new Map(reopened.tree.map(({uid,...r}) => [r.id,r]));
  requireEvidence(current.size === original.tree.length, 'reloaded tree size');
  for (const {uid,...r} of original.tree) {
    const other = current.get(r.id);
    if (edited && r.id === moved) {
      r.lo = shift(r.lo);
      r.hi = shift(r.hi);
      for (const field of ['frame','localFrame']) r[field] = r[field].map(shift);
      // Local vertices remain fixed. World vertices move with the placement.
      if (!sameList(r.vertices,other.vertices)) r.vertices = r.vertices.map(shift);
    }
    requireEvidence(sameList(r,other), 'changed native object ' + r.id);
  }
  function associations(snap,translate) {
    const id = byUid(snap);
    const bores = snap.bores.map(({carrier,body,at,...h}) => JSON.stringify([id.get(carrier),id.get(body),
      translate && id.get(carrier) === moved ? shift(at) : at,h])).sort();
    const links = snap.links.map(l => JSON.stringify([l.pair,l.carriers.map(u => id.get(u)).sort()])).sort();
    return {bores,links};
  }
  requireEvidence(sameList(associations(original,edited),associations(reopened,false)), 'changed drilling or links');
  return true;
}
