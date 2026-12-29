const cards = 'joinery cards and observations bind both dialog choices to their native articles';
const snap = 'joinery snapshots enforce tree, local definitions, mesh, drilling and pair ownership';
const xml = 'joinery XML retains eight physical articles per kind without adding material rows';
const witness = 'joinery witnesses cover closed files, independent countersinks and every approval flag';
const edit = 'joinery transfer rechecks its reference and the shifted copy in native and XML evidence';
const ownership = 'property: changed native UIDs and order preserve seats but a substituted carrier never does';

export const joineryReviewMutations = [
  [cards,'unwitnessed','c.witnessed === true','true'],
  [cards,'contradictory-size','!printed.some(s =>','true || !printed.some(s =>'],
  [cards,'native-code','[c.name,c.name+\'\\r\'+c.code].includes(c.nativeName)','true'],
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

for (const [title,id,from,to] of [
  [cards,'selection-label','p?.Name === cards[kind].label','true'],
  [cards,'choice-datum','s.FindDatumMode === 3','true'],
  [cards,'choice-errors','same(s.errors,[])','true'],
  [cards,'mounts','r.mounts.some(m =>','true || r.mounts.some(m =>'],
  [cards,'replace-panel','mounted.get(t.id) === t.uid','true'],
  [cards,'skip-reloads','compareSnapshots(r.mounted,snap);','void snap;'],
  [xml,'panel-id','row.identity === p.identity','true'],
  [xml,'local-bore','matchBores(expected,row.holes).ok','true'],
  [xml,'object-code','row.objectCode === card.code','true'],
  [xml,'material-code','row.materialCode === card.code','true'],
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
