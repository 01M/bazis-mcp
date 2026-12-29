import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {readSpecificationRows} from '../fixtures/specification-xml.mjs';
import {pairedRows,parametric,sample,withoutSink} from './helpers/joinery-review.mjs';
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

test('joinery review requires the exact screw or pin type and resolved faceButt for both choices', () => {
  const a=sample(), {selections}=a.receipt;
  for (const DatumMode of [0,3]) {
    selections.dowel.Params.DatumMode=DatumMode;
    assert.equal(run(a).errors,0);
  }
  for (const kind of ['connector','dowel']) {
    const s=selections[kind], screw=kind==='connector';
    const refuse=patch=>{
      const changed={...selections,[kind]:{...s,...patch}};
      assert.throws(()=>run({...a,receipt:{...a.receipt,selections:changed}}),new RegExp('selection '+kind));
    };
    for (const DatumMode of screw?[3]:[0,3]) {
      for (const FastType of [screw?3:1,0,2,4,5,6,7,'scheme',String(s.Params.FastType),true,null,undefined])
        refuse({Params:{...s.Params,FastType,DatumMode}});
    }
    for (const DatumMode of [1,2,4,5,6,7,'3','0',false,null,undefined,NaN])
      refuse({Params:{...s.Params,DatumMode}});
    if (screw) refuse({Params:{...s.Params,DatumMode:0}});
    for (const patch of [{accepted:1},{errors:''},{Params:null},{datum:0},{FindDatumMode:0},{FindDatumMode:'3'}])
      refuse(patch);
  }
});

test('property: independent article type and datum edits preserve only witnessed selection combinations', () => {
  const a=sample(), allowed={connector:[[1,3]],dowel:[[3,0],[3,3]]};
  property('joinery review selection pairs',32,({pick,int})=>{
    const kind=pick(Object.keys(allowed)), selections=structuredClone(a.receipt.selections);
    const type=pick([1,3,int(-8,12)]), mode=pick([0,3,int(-8,12)]);
    Object.assign(selections[kind].Params,{FastType:type,DatumMode:mode});
    const verify=()=>run({...a,receipt:{...a.receipt,selections}});
    if (allowed[kind].some(([t,d])=>t===type && d===mode)) assert.equal(verify().errors,0);
    else assert.throws(verify,/selection/);
  });
});

test('parametric cards bind exact sizes, codes and permitted end depths', () => {
  const c=parametric(20);
  for (const field of ['label','nativeName']) {
    for (const suffix of ['','\r123',' (Артикул 123)'])
      assert.equal(checkCards({...c,connector:{...c.connector,[field]:c.connector.name+suffix}}),true);
    for (const suffix of ['\r124','\n123','\r\n123',' (Артикул 124)',' (Артикул 123) extra'])
      assert.throws(()=>checkCards({...c,connector:{...c.connector,[field]:c.connector.name+suffix}}));
  }
  for (const kind of ['connector','dowel']) {
    for (const bad of ['7x70','8x40','8x35','Rastex','9059487','79467','J10',kind==='dowel'?'7x50':'8x30']) {
      for (const field of ['article','label','code']) {
        const card={...c[kind],nativeName:c[kind].name,label:c[kind].name,[field]:bad};
        assert.throws(()=>checkCards({...c,[kind]:card}),kind+' '+field+' '+bad);
      }
    }
  }
  for (const bad of ['7x50x70','7x50.1','17х50','7×500','7x50 8x35','7.5x50'])
    assert.throws(()=>checkCards({...c,connector:{...c.connector,label:bad}}));
  for (const endDepthMm of [0,19,21,23,'20',null,false,undefined,NaN,Infinity])
    assert.throws(()=>checkCards(parametric(endDepthMm)),/end depth/);
  assert.throws(()=>checkCards({...c,connector:{...c.connector,article:'KON 7x50 IB'}}));
  const legacy=sample().cards;
  legacy.connector.article='7x70';
  assert.throws(()=>checkCards(legacy));
  assert.throws(()=>checkCards({...c,connector:{...c.connector,name:'plain',nativeName:'plain',label:'plain'}}));
});

test('parametric review binds zero clearance, card depth and explicit absence of a separate sink', () => {
  assert.equal(run(sample()).dowelBottomClearanceMm,2);
  for (const depth of [20,22]) {
    const c=parametric(depth), other=depth===20?22:20;
    const ref=withoutSink(sample('reference',null,JSON.stringify,c));
    const replay=withoutSink(sample('f3d',ref.grant.probeId,JSON.stringify,c));
    for (const report of [run(ref),run(replay,ref,true)]) {
      assert.deepEqual([report.bores,report.explicitCountersinks,report.dowelEndDepthMm],[32,0,depth]);
      assert.equal(report.dowelBottomClearanceMm,depth===20?0:2);
      assert.equal(report.productionApproved,false);
    }
    const wrong=parametric(other);
    assert.throws(()=>checkSnapshot(specimen(false,wrong),ref.receipt.published,wrong),/local definition/);
    assert.throws(()=>checkSnapshot(specimen(false,c),ref.receipt.published,wrong),/plan differs/);
    reject(ref.receipt,r=>run({...ref,receipt:r}),[
      r=>delete r.dowelBottomClearanceMm,r=>r.dowelBottomClearanceMm=other-20,
      r=>r.selections.connector.Params.Name=c.connector.nativeName,
      r=>r.published.tree[8].name=c.connector.label
    ]);
    const w=ref.files['witness.json'];
    for (const value of [undefined,false,'true']) {
      w.noSeparateCountersink=value;
      assert.throws(()=>run(ref),/countersink inventory/);
    }
    w.noSeparateCountersink=true;
    w.countersinks=sample().files['witness.json'].countersinks;
    assert.throws(()=>run(ref),/countersink inventory/);
    w.countersinks=[];
    const doc=parse(ref.files['export.xml']);
    const check=()=>run(ref,null,false,()=>doc);
    for (const snap of snapshots(ref.receipt)) addSinks(snap);
    assert.throws(check,/countersink inventory/);
    w.noSeparateCountersink=false;
    w.countersinks=sample().files['witness.json'].countersinks;
    assert.throws(check,/XML local/);
    for (const p of doc.panels.filter(p=>p.identity.includes('/side-'))) {
      for (const h of p.holes.filter(h=>h.type==='Сквозное')) p.holes.push({...h,d:10,t:1.5,type:'Глухое'});
    }
    assert.equal(check().bores,40);
  }
});

test('property: a changed dowel depth or foreign size never matches a witnessed pair', () => {
  const pairs=[20,22].map(d=>withoutSink(sample('reference',null,JSON.stringify,parametric(d))));
  property('parametric dowel drilling',16,({pick,int})=>{
    const a=pick(pairs), {cards}=a, wrong=cards.dowel.endDepthMm===20?22:20;
    const snap=structuredClone(pick(snapshots(a.receipt)));
    const end=pick(snap.bores.filter(h=>h.d===8 && !h.panelId.includes('/side-')));
    end.t=wrong;
    assert.throws(()=>checkSnapshot(specimen(false,cards),snap,cards),/calculated bore/);
    const doc=parse(a.files['export.xml']);
    const p=pick(doc.panels.filter(p=>!p.identity.includes('/side-')));
    pick(p.holes.filter(h=>h.d===8)).t=wrong;
    assert.throws(()=>run(a,null,false,()=>doc),/XML local/);
    const bad=structuredClone(cards);
    bad[pick(['connector','dowel'])].label=int(5,10)+pick(['x','х','×'])+int(51,90);
    assert.throws(()=>checkCards(bad),/contradictory/);
  });
});

function addSinks(snap) {
  for (const row of snap.tree.filter(r=>r.id.includes('/connector/'))) {
    row.definitions.push({...row.definitions[0],d:10,t:1.5,drillMode:2});
    const sink={...snap.bores.find(h=>h.carrier===row.uid && h.d===8),d:10,t:1.5,drillMode:2};
    snap.bores.push(sink);
    snap.countersinks.push(sink);
  }
}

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
  addSinks(snap);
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

test('paired articles require separate exact material pins and one row per split code', () => {
  const codes={connector:'STOCK-S',dowel:'STOCK-D'};
  const a=withoutSink(sample('reference',null,rows=>JSON.stringify(pairedRows(rows,codes)),parametric(20)));
  const w=a.files['witness.json'],doc=parse(a.files['export.xml']);
  const verify=xml=>run(a,null,false,()=>xml);
  assert.throws(()=>run(a),/XML article/);
  w.materialCodes=codes;
  assert.equal(run(a).errors,0);
  for (const [i,kind] of ['connector','dowel'].entries()) {
    w.materialCodes=codes;
    const item=doc.hardware[i], other=doc.hardware[1-i];
    for (const patch of [
      {objectCode:codes[kind]},{materialCode:item.objectCode},{materialCode:other.materialCode},
      {hasMainMaterial:false},{hasPanelOperations:true},
      {name:other.name},{materialName:other.materialName},{materialUnit:undefined},{materialUnit:'м'},
      {materialModelUnit:'компл'},{unit:'м'},{materialQuantity:1}
    ]) assert.throws(()=>verify({...doc,hardware:[{...item,...patch},other]}),/XML article/);
    const split=specimen().sites.filter(s=>s.kind===kind).map(s=>({...item,
      identity:s.id,quantity:1,ownQuantity:1,materialQuantity:1}));
    assert.throws(()=>verify({...doc,hardware:[...split,other]}),/XML article/);
    for (const invalid of ['',null,[],false,3,'test\x00bad',' ends','ends ',other.materialCode]) {
      w.materialCodes={...codes,[kind]:invalid};
      assert.throws(()=>verify({...doc,hardware:[{...item,materialCode:invalid},other]}),/material code/);
    }
  }
  for (const invalid of [null,false,[],{connector:codes.connector},{...codes,extra:'unexpected'}]) {
    w.materialCodes=invalid;
    assert.throws(()=>run(a),/incomplete material codes/);
  }
  for (const kind of Object.keys(codes)) a.cards[kind].materialCode=codes[kind];
  delete w.materialCodes;
  assert.equal(run(a).errors,0);
  w.materialCodes=codes;
  assert.equal(run(a).errors,0);
  a.cards.connector.materialCode='different';
  assert.throws(()=>run(a),/contradictory material codes/);

  const legacy=sample(), original=parse(legacy.files['export.xml']);
  const pieces=specimen().sites.map(s=>({...original.hardware[s.kind==='connector'?0:1],
    identity:s.id,quantity:1,materialQuantity:1,ownQuantity:1}));
  const check=()=>run(legacy,null,false,()=>({...original,hardware:pieces}));
  assert.equal(check().connectors,8);
  legacy.files['witness.json'].materialCodes={connector:legacy.cards.connector.code,dowel:legacy.cards.dowel.code};
  assert.throws(check,/XML article/);
  delete legacy.files['witness.json'].materialCodes;
  legacy.cards.connector.materialCode=legacy.cards.connector.code;
  assert.throws(check,/XML article/);
});

test('four paired blanks preserve each local bore and every stock field for both sink inventories', () => {
  const a=sample('reference',null,rows=>JSON.stringify(pairedRows(rows)));
  const doc=parse(a.files['export.xml']), verify=xml=>run(a,null,false,()=>xml);
  assert.equal(verify(doc).bores,32);
  reject(doc,verify,[
    x=>x.panels[0].designation=x.panels[0].identity,x=>x.panels[0].hasDesignation=false,
    x=>x.panels[0].name='',x=>x.panels[0].identity='other',x=>x.panels[0].objectCode='foreign',
    x=>x.panels[0].containerTag=true,x=>x.panels[0].hasChildren=true,x=>x.panels[0].parentMultiplier=2,
    x=>x.panels[0].ownQuantity=1,x=>x.panels[0].material='other',x=>x.panels[0].materialCode='other',
    x=>x.panels[1].thicknessMm++,x=>x.panels[0].rawLengthMm++,x=>x.panels[0].rawWidthMm++,
    x=>x.panels[0].rectangular='N',x=>x.panels[1].rawThicknessMm++,x=>x.panels[0].materialThicknessMm=19,
    x=>x.panels[0].cutLengthMm++,x=>x.panels[0].finishedLengthMm++,x=>x.panels[1].bands.push({}),
    x=>x.panels[1].grooves.push({}),x=>x.panels[0].plastics.push({}),x=>x.panels[2]=x.panels[0],
    x=>x.panels[1].holes.pop(),x=>x.panels[1].holes[0].t++,x=>x.panels[1].holes[0].dx*=-1,
    x=>x.panels[0].holes[0].t=15,x=>x.panels[0].holes[1]=x.panels[0].holes[0],
    x=>x.panels[0].holes[0].z=0,x=>x.panels[0].holes[0].dz=1,
    x=>x.panels[0].holes.push(x.panels[1].holes.pop()),
    x=>{for (const i of [0,1]) x.panels[i].quantity=x.panels[i].ownQuantity=1+2*i;}
  ]);
  for (const snap of snapshots(a.receipt)) addSinks(snap);
  for (const p of doc.panels.filter(p=>p.identity.includes('/side-'))) {
    for (const h of p.holes.filter(h=>h.type==='Сквозное')) p.holes.push({...h,d:10,t:1.5,type:'Глухое'});
  }
  assert.equal(verify(doc).bores,40);
  doc.panels[0].holes.pop();
  assert.throws(()=>verify(doc),/XML local/);
});

test('an edit on either member of a blank pair prevents merging both hands', () => {
  const ref=sample(), a=sample('f3d',ref.grant.probeId);
  const rows=JSON.parse(a.files['edited/export.xml']);
  for (const reps of [[0,1,4,5],[2,3,6,7]]) {
    const xml=JSON.stringify(pairedRows(rows,null,reps));
    a.files['edited/export.xml']=xml;
    a.files['edited/witness.json'].xmlSha256=hash(xml);
    assert.throws(()=>run(a,ref,true),/noncongruent XML pair/);
  }
});

test('paired XML source distinguishes absent labels and nested contradictions before projection', () => {
  const a=sample(), rows=pairedRows(JSON.parse(a.files['export.xml']));
  const verify=data=>run(a,null,false,()=>readSpecificationRows(...data));
  assert.equal(verify(rows).bores,32);
  reject(rows,verify,[
    r=>r[0]=r[0].filter(f=>f[0]!=='Обозначение'),
    r=>r[0][0]='Блок',r=>r[0].push(['Код','other']),r=>r[0].push(['Прямоугольная','N']),
    r=>r[0].find(f=>f[0]==='ОсновнойМатериал').push(['Толщина',19]),
    r=>r[0].push(['ОбщаяТолщина',16],['Толщина',16]),
    r=>r[4].push(['Отверстия',['Отверстие']]),r=>r[5].push(['СписокПазов',['Паз']])
  ]);
  for (const [label,value] of [['Длина',187],['Ширина',128],['Толщина',16]]) {
    const bad=structuredClone(rows);
    bad[0].find(f=>f[0]===label)[1]++;
    if (label==='Толщина') bad[0].push(['ОбщаяТолщина',value]);
    else bad[0].push([label+'_готовой_детали',value],[label+'_детали_без_облицовки',value]);
    assert.throws(()=>verify(bad),/XML stock/);
  }
});

test('property: either representative preserves a full blank pair but isolated drill or article changes fail', () => {
  const a=withoutSink(sample('reference',null,JSON.stringify,parametric(20)));
  const rows=JSON.parse(a.files['export.xml']), witness=a.files['witness.json'];
  property('unarranged XML pairs',20,({int,pick,shuffle})=>{
    const codes={connector:'S-'+int(0,1000),dowel:'D-'+int(0,1000)};
    const reps=[0,1,4,5].map(i=>i+pick([0,2]));
    const doc=readSpecificationRows(...shuffle(pairedRows(rows,codes,reps)));
    witness.materialCodes=codes;
    const check=()=>run(a,null,false,()=>doc);
    for (const p of doc.panels) p.holes=shuffle(p.holes);
    assert.equal(check().bores,32);
    const article=pick(doc.hardware),field=pick(['materialCode','objectCode']),original=article[field];
    article[field]+='!';
    assert.throws(check,/XML article/);
    article[field]=original;
    const p=pick(doc.panels),bore=pick(p.holes);
    bore[pick(['x','y','z','dx','dy','dz','d'])]+=pick([-1,1])*int(1,3);
    assert.throws(check,/XML local/);
  });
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
    r=>r.selections.dowel.Params={...ref.receipt.selections.dowel.Params,FastType:1},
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
