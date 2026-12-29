import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {readSpecificationRows} from '../fixtures/specification-xml.mjs';
import {sample} from './helpers/joinery-review.mjs';
import {checkSnapshot,checkCards,compareSnapshots} from '../scripts/joinery-evidence.mjs';
import {specimen,hash} from '../scripts/joinery-probe.mjs';
import {reviewProbe} from '../scripts/joinery-review.mjs';

const parse = text => readSpecificationRows(...JSON.parse(text));
const run = (attempt,ref,edit=false,parser=parse) => reviewProbe(attempt.grant.probeId,edit,
  id => id === attempt.grant.probeId ? attempt : ref,parser);
const snapshots = r => [r.mounted,r.candidate,r.published];
function reject(input,verify,changes) {
  for (const change of changes) {
    const copy = structuredClone(input);
    change(copy);
    assert.throws(() => verify(copy),String(change));
  }
}

test('joinery cards and observations bind both dialog choices to their native articles', () => {
  const a = sample(), {cards,receipt} = a;
  assert.equal(run(a).bores,32);
  reject(cards,checkCards,[
    c=>c.dowel.nativeName+='\rwrong',c=>c.connector.witnessed=false,c=>c.connector.unit='м',
    c=>c.connector.source='',c=>c.dowel.label='8x35',c=>c.connector.label='KON 7x70 IB',
    c=>c.dowel.article='8x35',c=>c.connector.label='Rastex',
    c=>{c.dowel.code=c.connector.code;c.dowel.nativeName=c.dowel.name;}
  ]);
  reject(receipt,r=>run({...a,receipt:r}),[
    r=>r.selections.dowel.Params.Name='8x35',r=>r.selections.connector.datum=5,
    r=>r.selections.dowel.FindDatumMode=4,r=>r.selections.connector.Params.DatumMode=2,
    r=>r.selections.connector.Params.FastType=null,r=>r.selections.dowel.accepted=false,
    r=>r.selections.dowel.errors.push('failed read'),r=>r.dialogs=0,r=>r.selections.connector.Params=null,
    r=>r.mounts.pop(),r=>r.mounts[2].position[0]++,r=>r.before.tree[1].uid='replaced',
    r=>r.before.tree[4].thickness=25,r=>r.candidate.tree[6].designation='foreign',
    r=>r.published.links[0].carriers.pop(),r=>r.mounted.bores.pop(),
    r=>r.candidate.tree[8].datum=null,r=>r.published.tree[8].vertices[0][0]=.1
  ]);
});

test('joinery snapshots enforce tree, local definitions, mesh, drilling and pair ownership', () => {
  const {receipt,cards} = sample(), snap=receipt.published, b=specimen();
  const verify = s=>checkSnapshot(b,s,cards);
  assert.equal(verify(snap),true);
  reject(snap,verify,[
    s=>s.tree.push(s.tree[0]),s=>s.tree[1].uid=s.tree[0].uid,s=>s.tree[4].parentUid='folder',
    s=>s.tree[0].material='other',s=>s.tree[0].cuts=1,s=>s.tree[0].contour[0][0][0]++,
    s=>s.tree[0].lo[0]--,s=>s.tree[0].frame[0][0]++,s=>s.tree[0].localFrame[0][0]++,
    s=>s.tree[8].vertices.pop(),s=>s.tree[8].vertices[0][0]=Infinity,s=>s.tree[8].vertices[2][1]=900,
    s=>s.tree[9].datum=2,s=>s.tree[10].name='holes only',s=>s.tree[10].definitions.pop(),
    s=>s.tree[9].definitions[0].at[1]++,s=>s.tree[9].definitions[0].axis[0]=0,
    s=>s.tree[9].definitions[0].t++,s=>s.tree[9].definitions[0].drillMode=2,
    s=>s.links[0].carriers[1]=s.links[1].carriers[1],s=>s.links.push(s.links[0]),
    s=>s.bores[0].body='foreign',s=>s.bores[0].carrier=s.bores[1].carrier,
    s=>s.bores[0].panelId='foreign',s=>s.bores[0].axis[0]*=-1,s=>s.bores[0].drillMode=2,
    s=>s.bores[0].at[2]++,s=>s.bores[0].d=7,s=>s.bores[0].t=15,
    s=>s.bores.push(s.bores[0]),s=>s.pilots[0].t=36,s=>s.countersinks.push(s.bores[0])
  ]);
  for (const depth of [36,37]) {
    const bad=structuredClone(snap);
    bad.pilots[0].t=depth;
    bad.bores.find(h=>h.d===5).t=depth;
    assert.throws(()=>verify(bad),/calculated bore/);
  }
  for (const row of snap.tree.filter(r=>r.id.includes('/connector/'))) {
    row.definitions.push({...row.definitions[0],d:10,t:1.5,drillMode:2});
    const sink={...snap.bores.find(h=>h.carrier===row.uid && h.d===8),d:10,t:1.5,drillMode:2};
    snap.bores.push(sink);
    snap.countersinks.push(sink);
  }
  assert.equal(verify(snap),true);
  snap.bores.at(-1).t=2;
  assert.throws(()=>verify(snap),/calculated bore/);
});

test('joinery XML retains eight physical articles per kind without adding material rows', () => {
  const a=sample(), doc=parse(a.files['export.xml']);
  const verify=xml=>run(a,null,false,()=>xml);
  assert.equal(verify(doc).dowels,8);
  for (const patch of [
    {type:'Блок'}, {containerTag:true}, {hasChildren:true}, {identity:'D187L/connector/2'},
    {name:'holes'}, {objectCode:'other'}, {materialCode:'other'}, {materialName:'other'},
    {unit:'м'}, {materialUnit:'м'}, {materialModelUnit:'м'}, {materialQuantity:16},
    {quantity:7}, {quantity:16,ownQuantity:16,materialQuantity:16}, {parentMultiplier:2}
  ]) {
    const bad=structuredClone(doc);
    Object.assign(bad.hardware[1],patch);
    assert.throws(()=>verify(bad),JSON.stringify(patch));
  }
  reject(doc,verify,[
    x=>x.hardware.pop(),x=>x.hardware.push(x.hardware[1]),x=>x.hardware.push({...x.hardware[0],identity:'extra'}),
    x=>x.panels[0].identity='other',x=>x.panels[0].designation='other',x=>x.panels[0].quantity=2,
    x=>x.panels[0].materialCode='other',x=>x.panels[0].cutWidthMm++,x=>x.panels[0].thicknessMm++,
    x=>x.panels[0].holes[0].x++,x=>x.panels[0].holes[0].dz=0,x=>x.panels[0].holes[0].type='Глухое',
    x=>x.panels[1].holes[0].t=36,x=>x.panels[1].holes.push(x.panels[1].holes[0]),
    x=>x.panels[1].holes.pop(),x=>x.panels.push(x.panels[0]),x=>x.audit.zeroWidth.push({})
  ]);
  const individual = specimen().sites.map(s=>({...doc.hardware[s.kind==='connector'?0:1],
    identity:s.id,quantity:1,materialQuantity:1,ownQuantity:1}));
  assert.equal(verify({...doc,hardware:individual}).connectors,8);
  individual[2].identity=individual[3].identity;
  assert.throws(()=>verify({...doc,hardware:individual}),/repeated/);
});

test('joinery witnesses cover closed files, independent countersinks and every approval flag', () => {
  const a=sample();
  reject(a.files['witness.json'],w=>run({...a,read:n=>n==='witness.json'?Buffer.from(JSON.stringify(w)):a.read(n)}),[
    w=>w.probeId+='a',w=>w.revision+='a',w=>w.route='edited',w=>w.exportWarnings=1,w=>w.exportWitnessed=false,
    w=>w.xmlSha256=hash('other'),w=>w.modelBeforeExportSha256='',w=>w.modelAfterExportSha256='',
    w=>w.noInsideCups=false,w=>w.countersinks.pop(),w=>w.countersinks[0].at[0]++,
    w=>w.countersinks[3].axis[0]*=-1,w=>w.countersinks[4].panelId='other',w=>w.countersinks[0].flush=false,
    w=>w.countersinks[1].t=2,w=>w.countersinks[6].observation='',w=>w.engineeringApproved=true,
    w=>delete w.productionApproved,w=>w.attachmentVerified=true,w=>w.manufacturingBlankSizesVerified=true
  ]);
});

test('joinery transfer rechecks its reference and the shifted copy in native and XML evidence', () => {
  const ref=sample(), a=sample('f3d',ref.grant.probeId);
  assert.equal(run(a,ref,true).editCompared,true);
  assert.throws(()=>run(ref,null,true));
  assert.throws(()=>run(a,a,true));
  reject(a.receipt,r=>run({...a,receipt:r},ref),[
    r=>r.dialogs=2,r=>r.selections.dowel.FileName='foreign.f3d',
    r=>snapshots(r).forEach(s=>s.tree[8].vertices[0][0]=.25)
  ]);
  reject(ref.grant,g=>run(a,{...ref,grant:g,receipt:{...ref.receipt,route:g.mode}}),[
    g=>g.revision='other',g=>g.seedSha256='other',g=>g.cardsSha256='other',g=>g.probeId='other'
  ]);
  const witness='edited/witness.json',receipt='edited/receipt.json';
  reject(a.files,f=>run({...a,read:n=>Buffer.from(typeof f[n]==='string'?f[n]:JSON.stringify(f[n]))},ref,true),[
    f=>f[receipt].published=a.receipt.published,f=>f[receipt].inputSha256='other',
    f=>f[receipt].grantSha256='other',f=>f[receipt].cleanStop=false,f=>f['edited/result.b3d']+='other',
    f=>f[receipt].published.tree[19].vertices[0][0]=.25,f=>f[witness].propertiesEditable=false,
    f=>f[witness].inputSha256='other',f=>f[witness].savedAndReopened=false,f=>f[witness].editedOnSeparateCopy=false,
    f=>{f['edited/export.xml']=f['export.xml'];f[witness].xmlSha256=hash(f['export.xml']);}
  ]);
  const moved=parse(a.files['edited/export.xml']), original=parse(a.files['export.xml']);
  for (const panel of [4,5]) {
    const wrong=structuredClone(moved);
    wrong.panels[panel]=original.panels[panel];
    assert.throws(()=>run(a,ref,true,text=>text===a.files['edited/export.xml']?wrong:parse(text)),/XML local/);
  }
  ref.files['export.xml']+=' ';
  assert.throws(()=>run(a,ref),/witness/);
});

test('property: changed native UIDs and order preserve seats but a substituted carrier never does', () => {
  const a=sample(), original=a.receipt.published, b=specimen();
  property('joinery ownership',16,({pick,shuffle,int})=>{
    const s=structuredClone(original), remap=u=>'next-'+u;
    s.tree=shuffle(s.tree);
    for (const r of s.tree) r.uid=remap(r.uid);
    for (const h of [...s.bores,...s.pilots]) {
      h.carrier=remap(h.carrier);
      h.body=remap(h.body);
    }
    for (const l of s.links) l.carriers=shuffle(l.carriers.map(remap));
    checkSnapshot(b,s,a.cards);
    compareSnapshots(original,s);
    const bore=pick(s.bores.filter(h=>h.d===8));
    const others=s.tree.filter(r=>r.kind==='fastener' && r.uid!==bore.carrier);
    bore.carrier=others[int(0,others.length-1)].uid;
    assert.throws(()=>checkSnapshot(b,s,a.cards));
    assert.throws(()=>compareSnapshots(original,s));
  });
});
