// Read-only verification. The real XML parser and the file intake are wired
// in the CLI. The source-only tests use the same SAX event reducer.
import {join} from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
import {dowelClearance,dowelEndDepth,checkSnapshot,compareSnapshots} from './joinery-evidence.mjs';
import {specimen,flags,articles,hash,json} from './joinery-probe.mjs';
import {projectPanelBores,matchBores} from './measured-xml-verify.mjs';

function check(ok,message) {
  if (!ok) throw Error('Joinery review: '+message);
}

function verifyMount({grant,receipt:r,cards,dir},bench) {
  const replay = grant.mode === 'f3d';
  check(r.dialogs === (replay ? 0 : 2) && r.route === grant.mode, 'wrong dialog route');
  for (const kind of Object.keys(articles)) {
    const s = r.selections[kind], p = s.Params;
    check(s.accepted === true && same(s.errors,[]) && s.datum === 3 && s.FindDatumMode === 3 &&
      typeof s.FileName === 'string' && (!replay || s.FileName === join(dir,kind+'.f3d')), 'selection '+kind);
    if (replay && p === null) continue;
    check(p?.Name === cards[kind].label && (kind === 'connector'
      ? p.FastType === 1 && p.DatumMode === 3
      : p.FastType === 3 && (p.DatumMode === 0 || p.DatumMode === 3)), 'selection '+kind);
  }
  checkSnapshot(bench,r.before,cards,true);
  for (const snap of [r.mounted,r.candidate,r.published]) checkSnapshot(bench,snap,cards);
  for (const snap of [r.candidate,r.published]) compareSnapshots(r.mounted,snap);
  const mounted = new Map(r.mounted.tree.map(t => [t.id,t.uid]));
  check(r.before.tree.every(t => mounted.get(t.id) === t.uid), 'panel replaced during mount');
  check(r.mounts.length === bench.sites.length, 'mount count');
  for (const {id,panelIds,seam} of bench.sites) {
    check(r.mounts.some(m => same(m,{id,panelIds,position:seam,uid:mounted.get(id)})), 'mount '+id);
  }
}

function verifyXml(bench,cards,explicit,{audit,panels,hardware}) {
  check(same(audit,{zeroWidth:[],possibleDuplicates:[]}) && panels.length === 8, 'XML inventory');
  const bores = bench.sites.flatMap(s => explicit && s.kind === 'connector'
    ? [...s.bores,{...s.bores[0],d:10,t:1.5,drillMode:2}] : s.bores);
  for (const p of bench.panels) {
    const row = panels.find(r => r.designation === p.identity);
    check(row && row.identity === p.identity && (!row.name || row.name === p.identity) &&
      row.quantity === 1 && !row.hasChildren && row.material === bench.stock.material &&
      row.materialCode === bench.stock.code && row.thicknessMm === 16 &&
      same([row.finishedLengthMm,row.finishedWidthMm],p.faceSizeMm) &&
      same([row.cutLengthMm,row.cutWidthMm],p.faceSizeMm) &&
      !row.bands.length && !row.plastics.length && !row.grooves.length, 'XML stock '+p.identity);
    const expected = projectPanelBores(p,[0,0,0],bores.filter(h => h.panelId === p.identity));
    check(matchBores(expected,row.holes).ok, 'XML local drilling '+p.identity);
  }
  const seen = new Set(), groups = {connector:[],dowel:[]};
  for (const row of hardware) {
    const site = bench.sites.find(s => s.id === row.identity);
    check(site && !seen.has(row.identity), 'foreign or repeated XML representative');
    seen.add(row.identity);
    const card = cards[site.kind];
    // The main material is a parallel record of the same units. Never add it
    // as another procurement line, even if exactly one dowel code is present.
    check(row.type === 'Фурнитура' && !row.hasChildren && !row.containerTag &&
      row.objectCode === card.code && row.name === card.name &&
      row.materialCode === card.code && row.materialName === card.name &&
      row.materialUnit === card.unit && (row.unit === undefined || row.unit === card.unit) &&
      (row.materialModelUnit === undefined || row.materialModelUnit === card.unit) &&
      row.parentMultiplier === 1 && row.materialQuantity === row.ownQuantity &&
      row.ownQuantity === row.quantity, 'XML article '+site.id);
    groups[site.kind].push(row.quantity);
  }
  for (const counts of Object.values(groups)) {
    check(same(counts,[8]) || same(counts,Array(8).fill(1)), 'XML article quantities or grouping');
  }
}

function verifyExport({read,cards,grant,receipt},r,bench,parse,editing=false) {
  check(r.dowelBottomClearanceMm === dowelClearance(cards), 'dowel clearance differs from card');
  const prefix = editing ? 'edited/' : '';
  const xml = read(prefix+'export.xml'), w = json(read(prefix+'witness.json'));
  check(w.probeId === grant.probeId && w.revision === grant.revision && w.route === r.route &&
    w.modelBeforeExportSha256 === r.modelSha256 && w.modelAfterExportSha256 === r.modelSha256 &&
    w.xmlSha256 === hash(xml) && w.exportWitnessed === true && w.exportWarnings === 0,
    'missing witness or changed export');
  check(Object.keys(flags).every(k => w[k] === false && r[k] === false), 'approval forbidden');
  if (editing) {
    check(w.inputSha256 === receipt.modelSha256 && w.editedOnSeparateCopy === true &&
      w.propertiesEditable === true && w.savedAndReopened === true, 'missing edit witness');
  }
  const explicit = r.published.countersinks.length === 8;
  const absent = w.noSeparateCountersink === true;
  check(w.noInsideCups === true && Array.isArray(w.countersinks) &&
    (absent ? !explicit && w.countersinks.length === 0 :
      [undefined,false].includes(w.noSeparateCountersink) && w.countersinks.length === 8), 'countersink inventory');
  if (!absent) for (const site of bench.sites.filter(s => s.kind === 'connector')) {
    const a = w.countersinks.find(s => s.id === site.id), b = site.bores[0];
    check(a && a.panelId === b.panelId && same(a.at,b.at) && same(a.axis,b.axis) &&
      a.d === 10 && a.t === 1.5 && a.flush === true &&
      typeof a.observation === 'string' && a.observation.trim(), 'external countersink '+site.id);
  }
  const parsed = parse(new TextDecoder('utf-8',{fatal:true}).decode(xml),{measured:true});
  verifyXml(bench,cards,explicit,parsed);
}

function verifyAttempt(attempt,parse) {
  const bench = specimen(false,attempt.cards);
  verifyMount(attempt,bench);
  verifyExport(attempt,attempt.receipt,bench,parse);
}

export function reviewProbe(id,edited,load,parse) {
  const attempt = load(id), {grant,receipt,read} = attempt;
  const replay = grant.mode === 'f3d';
  check(grant.probeId === id && (replay || grant.mode === 'reference') && (!edited || replay), 'wrong attempt');
  verifyAttempt(attempt,parse);
  if (replay) {
    const ref = load(grant.referenceId);
    check(grant.referenceId !== id && ref.grant.probeId === grant.referenceId &&
      ref.grant.mode === 'reference' && ref.grant.revision === grant.revision &&
      ref.grant.cardsSha256 === grant.cardsSha256 && ref.grant.seedSha256 === grant.seedSha256,
      'reference scope');
    verifyAttempt(ref,parse);
    compareSnapshots(ref.receipt.published,receipt.published);
  }
  if (edited) {
    const r = json(read('edited/receipt.json')), model = read('edited/result.b3d'), bench = specimen(true,attempt.cards);
    check(r.route === 'edited' && r.api === 9 && r.cleanStop === true && r.probeId === id && r.revision === grant.revision &&
      r.grantSha256 === receipt.grantSha256 && r.inputSha256 === receipt.modelSha256 &&
      r.modelSha256 !== r.inputSha256 && model.subarray(0,4).toString() === 'BZ85' &&
      hash(model) === r.modelSha256, 'wrong edited copy');
    checkSnapshot(bench,r.published,attempt.cards);
    compareSnapshots(receipt.published,r.published,true);
    verifyExport(attempt,r,bench,parse,true);
  }
  return {probeId:id,revision:grant.revision,route:grant.mode,modelSha256:receipt.modelSha256,
    referenceCompared:replay,editCompared:edited,panels:8,connectors:8,dowels:8,
    bores:receipt.published.bores.length,explicitCountersinks:receipt.published.countersinks.length,
    dowelEndDepthMm:dowelEndDepth(attempt.cards),dowelBottomClearanceMm:dowelClearance(attempt.cards),
    fittingsWithoutMesh:receipt.published.tree.filter(r => r.kind === 'fastener' && !r.triangles).length,
    errors:0,...flags};
}
