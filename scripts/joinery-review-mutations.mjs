const cards = 'joinery cards and observations bind both dialog choices to their native articles';
const choice = 'joinery review requires the exact screw or pin type and resolved faceButt for both choices';
const snap = 'joinery snapshots enforce tree, local definitions, mesh, drilling and pair ownership';
const xml = 'joinery XML retains eight physical articles per kind without adding material rows';
const witness = 'joinery witnesses cover closed files, independent countersinks and every approval flag';
const edit = 'joinery transfer rechecks its reference and the shifted copy in native and XML evidence';
const ownership = 'property: changed native UIDs and order preserve seats but a substituted carrier never does';
const dimensions = 'parametric cards bind exact sizes, codes and permitted end depths';
const depth = 'parametric review binds zero clearance, card depth and explicit absence of a separate sink';
const actual = 'property: a changed dowel depth or foreign size never matches a witnessed pair';

export const joineryReviewMutations = [
  [cards,'unwitnessed','c.witnessed === true','true'],
  [cards,'contradictory-size','!printed.some(s =>','true || !printed.some(s =>'],
  [cards,'native-code','names.includes(c.nativeName)','true'],
  [dimensions,'foreign-label-code','names.includes(c.label)','true'],
  [dimensions,'other-screw',"['KON 7x50 IB','7x50'].includes(c.article)",'true'],
  [dimensions,'other-dowel',"c.article === '8x30'",'true'],
  [dimensions,'unconfirmed-size','printed.some(s => article.test(s))','true'],
  [dimensions,'foreign-mechanism','/rastex|9059487|79467|J10/i.test(s)','false'],
  [dimensions,'chained-size','(?:x\\d+(?:[.,]\\d+)?)+','x\\d+(?:[.,]\\d+)?'],
  [dimensions,'arbitrary-depth','depth === 20 || depth === 22','true'],
  [dimensions,'null-default',"Object.hasOwn(dowel,'endDepthMm')",'dowel.endDepthMm != null'],
  [depth,'stale-end-plan','site.bores[1].t === dowelEndDepth(cards)','true'],
  [depth,'invent-clearance','dowelEndDepth(cards) - (30 - 10)','2'],
  [actual,'interchangeable-depth','near(h.t,b.t)','(near(h.t,b.t) || [20,22].includes(h.t))'],
  [snap,'nested','r.parentUid === null','true'],
  [snap,'local-frame','samePoint(p,localFrame[i])','true'],
  [snap,'contour','sameList(row.contour.map(segment).sort(),rectangle)','true'],
  [snap,'stock','row.material === stock.material+\'\\r\'+stock.code','true'],
  [snap,'mesh-size','vertices.length === triangles*3','true'],
  [snap,'mesh-bounds','vertices.every(inside)','true'],
  [snap,'wrong-article','row.name === cards[site.kind].nativeName','true'],
  [snap,'lost-datum','row.datum === 3','true'],
  [snap,'wrong-link','sameList([...link.carriers].sort(),expected.sort())','true'],
  [snap,'pilot-report','sameList(pilots,bores.filter(h => near(h.d,5)))','true'],
  [snap,'ignore-definition','matches({...h,at:world(h.at),axis:world(h.axis,true)})','true'],
  [snap,'body','h.body === byId.get(b.panelId).uid','true'],
  [snap,'drill-mode','h.drillMode === b.drillMode && matches(h)','matches(h)'],
  [snap,'clipped-depth','near(h.t,b.t)','true'],
  [snap,'clipped-direction','samePoint(h.axis,b.axis)','true'],
  [ownership,'lost-carrier','id.get(carrier),id.get(body)','null,id.get(body)'],
  [edit,'omit-shift','[x,y,z+32]','[x,y,z]'],
].map(([title,id,from,to]) => ['joinery-oracle-'+id,'scripts/joinery-evidence.mjs',
  'tests/joinery-review.test.mjs',title,[[from,to]]]);

for (const [id,to] of [
  ['zero-screw','row.datum === 0'],
  ['reject-zero-dowel','false'],
  ['any-dowel-datum',"site.kind === 'dowel'"]
]) joineryReviewMutations.push(['joinery-oracle-'+id,'scripts/joinery-evidence.mjs',
  'tests/joinery-evidence.test.mjs','mounted zero datum is specific to dowels',
  [["site.kind === 'dowel' && row.datum === 0",to]]]);

for (const [title,id,from,to] of [
  [depth,'clearance-report','r.dowelBottomClearanceMm === dowelClearance(cards)','true'],
  [depth,'clearance-summary','dowelBottomClearanceMm:dowelClearance(attempt.cards)','dowelBottomClearanceMm:2'],
  [depth,'omit-edit-card','specimen(true,attempt.cards)','specimen(true)'],
  [depth,'unwitnessed-absence','w.noSeparateCountersink === true','w.countersinks.length === 0'],
  [depth,'hidden-sinks','!explicit && w.countersinks.length === 0','w.countersinks.length === 0'],
  [depth,'contradictory-seats','!explicit && w.countersinks.length === 0','!explicit'],
  [actual,'waive-xml-depth','matchBores(expected,row.holes).ok',
    'matchBores(expected,row.holes).ok || row.holes.some(h => h.d===8 && [20,22].includes(h.t))'],
  [cards,'selection-label','p?.Name === cards[kind].label','true'],
  [cards,'choice-datum','s.FindDatumMode === 3','true'],
  [cards,'choice-errors','same(s.errors,[])','true'],
  [choice,'truthy-acceptance','s.accepted === true','s.accepted'],
  [choice,'ignore-selection-datum','s.datum === 3','true'],
  [choice,'missing-reference-params','replay && p === null','p === null'],
  [choice,'screw-type','p.FastType === 1','Number.isInteger(p.FastType)'],
  [choice,'pin-type','p.FastType === 3','Number.isInteger(p.FastType)'],
  [choice,'zero-screw-datum','p.FastType === 1 && p.DatumMode === 3',
    'p.FastType === 1 && (p.DatumMode === 3 || p.DatumMode === 0)'],
  [choice,'reject-zero-pin-datum','p.DatumMode === 0 || p.DatumMode === 3','p.DatumMode === 3'],
  [choice,'reject-face-butt-pin-datum','p.DatumMode === 0 || p.DatumMode === 3','p.DatumMode === 0'],
  [choice,'foreign-pin-datum','p.DatumMode === 0 || p.DatumMode === 3','Number.isInteger(p.DatumMode)'],
  [choice,'coerce-zero-pin-datum','p.DatumMode === 0','!p.DatumMode'],
  [cards,'mounts','r.mounts.some(m =>','true || r.mounts.some(m =>'],
  [cards,'replace-panel','mounted.get(t.id) === t.uid','true'],
  [cards,'skip-reloads','compareSnapshots(r.mounted,snap);','void snap;'],
  [xml,'panel-id','row.identity === p.identity','true'],
  [xml,'local-bore','matchBores(expected,row.holes).ok','true'],
  [xml,'object-code','row.objectCode === card.code','true'],
  [xml,'material-code','row.materialCode === expectedMaterialCode','true'],
  [xml,'object-name','row.name === card.name','true'],
  [xml,'material-name','row.materialName === card.name','true'],
  [xml,'material-count','row.materialQuantity === row.ownQuantity','true'],
  [xml,'piece-count','same(counts,[8])','counts.length === 1'],
  [xml,'drop-dowel','Object.values(groups)','[groups.connector]'],
  [xml,'repeat-representative','!seen.has(row.identity)','true'],
  [xml,'double-count','groups[site.kind].push(row.quantity)','groups[site.kind].push(row.quantity+row.materialQuantity)'],
  [witness,'changed-model','w.modelAfterExportSha256 === r.modelSha256','true'],
  [witness,'changed-xml','w.xmlSha256 === hash(xml)','true'],
  [witness,'export-warning','w.exportWarnings === 0','true'],
  [witness,'sink-depth','a.t === 1.5','true'],
  [witness,'sink-axis','same(a.axis,b.axis)','true'],
  [witness,'inside-cup','w.noInsideCups === true','true'],
  [witness,'approval','w[k] === false','true'],
  [edit,'dialog-replay','replay ? 0 : 2','replay ? 2 : 2'],
  [edit,'source-path',"s.FileName === join(dir,kind+'.f3d')",'true'],
  [edit,'reference-export','verifyAttempt(ref,parse);',''],
  [edit,'transfer-geometry','compareSnapshots(ref.receipt.published,receipt.published);',''],
  [edit,'edit-source','r.inputSha256 === receipt.modelSha256','true'],
  [edit,'edit-copy','w.editedOnSeparateCopy === true','true'],
  [edit,'edit-properties','w.propertiesEditable === true','true'],
  [edit,'edit-geometry','compareSnapshots(receipt.published,r.published,true);',''],
  [edit,'edit-xml','verifyExport(attempt,r,bench,parse,true);','']
]) joineryReviewMutations.push(['joinery-review-'+id,'scripts/joinery-review.mjs',
  'tests/joinery-review.test.mjs',title,[[from,to]]]);
