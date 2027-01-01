import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { fittingSite } from '../fixtures/measured-fittings.mjs';
import { supportSample } from '../fixtures/shelf-support-calibration.mjs';
import { readSpecificationRows as read, specificationObject as object, specificationPiece as piece } from '../fixtures/specification-xml.mjs';
import { verifyMeasuredXmlAgainstRecipe as verify } from '../scripts/measured-xml-verify.mjs';

const name = 'Полкодержатель D5 никель';
const identity = id => ['ПользовательскиеСвойства',
  ['Свойство', ['Значение', 'unused'], ['Имя', 'other']],
  ['Свойство', ['Значение', id], ['Имя', 'bazis-mcp.measured.identity']]];
const collar = (id='mount1-left-rear', q=4) => object('Фурнитура', q,
  ['Код','16'], ['Наименование', name], identity(id),
  ['ОсновнойМатериал', ['ID', 52], ['Код','16'], ['Наименование', name],
    ['Количество', q], ['ЕдИзм','шт'], ['ЕдИзмСМодели','шт']]);
const block = (n,row) => object('Блок', n, identity('assembly:a/b'), ['СписокЭлементов',row]);
const members = ['2574 20','2574 50'].map(code => piece('Фурнитура',code,4));

function replay(withDowel=false) {
  const joint = fittingSite('dowel');
  joint.panelIds = ['a/b/side-left','a/b/bottom'];
  joint.bores.forEach((b,i) => b.panelId = joint.panelIds[i]);
  const {r, snapshot, inspect} = supportSample(1,16,'+Z',0,withDowel?[joint]:[]);
  const receipt = {schemaVersion:1, status:'MeasuredDraftReopened', projectId:r.projectId,
    anchorRestored:true, totals:r.totals, inspection:{...snapshot,placement:inspect()},
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published']
      .map((phase,i) => ({phase, mode:i?'check':'allObjects', verified:true})),
    engineeringApproved:false, productionApproved:false, manufacturingBlankSizesVerified:false, attachmentVerified:false};
  if (withDowel) receipt.inspection.fittings.find(f=>f.id==='mount').name='dowel\rPIN';
  const xml = read(collar(), ...members, ...(withDowel?[piece('Фурнитура','PIN',1,'dowel',identity('mount'))]:[]));
  // Independent local stock and drilling for the synthetic 632 x 360 cabinet.
  const cuts = [[359,800],[359,800],[600,359],[600,359],[597.2,357.6],[595.9,358.4]];
  const hole = (x,y,z,d,t,dx=0,dz=1) => ({x,y,z,d,t,dx,dy:0,dz,type:'Глухое'});
  xml.panels = r.assemblies[0].panels.map((p,i) => {
    const holes = [];
    for (const x of [37,323]) {
      if (i<2) holes.push(hole(x,238,i*16,5,13,0,i?-1:1),hole(x,484.5,i*16,5,9,0,i?-1:1));
      if (i===4) holes.push(hole(5.5,x,0,15,12),hole(592.5,x,0,15,12));
    }
    if (withDowel && i===0) holes.push(hole(320,8,0,6,8));
    if (withDowel && i===2) holes.push(hole(0,40,8,6,8,1,0));
    return {name:p.name, quantity:1, position:String(i+1), material:'МДФ тестовый 16 мм', materialCode:'LAB-MDF16',
      finishedLengthMm:p.faceSizeMm[0], finishedWidthMm:p.faceSizeMm[1], rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
      cutLengthMm:cuts[i][0], cutWidthMm:cuts[i][1], holes,
      bands:p.bands.map((b,j) => ({...b,slot:'СписокКромок'+(i<2?2:i<4?4:[1,2,4,3][j])}))};
  });
  const run = (doc=xml,proof=receipt,recipe=r) => verify(recipe,doc,{receipt:proof,failOnZeroWidthProfiles:true});
  return {xml,receipt,r,run};
}

test('bound D5 checks both native accounting records before article matching', () => {
  const {xml,run} = replay();
  const result = run();
  assert.deepEqual(result.issues,[]);
  assert.equal(result.edgeSideStatus,'verified');
  assert.deepEqual(result.hardwarePatterns.map(p=>[p.pattern,p.observedCount]),[['2574 20',4],['2574 50',4],['D5',4]]);
  const [row] = xml.hardware;
  assert.deepEqual([row.path,row.type,row.objectCode,row.materialCode,row.name,row.materialName,
    row.ownQuantity,row.materialQuantity,row.parentMultiplier,row.materialUnit,row.materialModelUnit,row.identity],
    [[0,0],'Фурнитура','16','16',name,name,4,4,1,'шт','шт','mount1-left-rear']);
  for (const patch of [
    {objectCode:'D5',code:'D5'}, {code:'D5'}, {objectCode:undefined,code:undefined},
    {materialCode:'D5'}, {objectCode:'D5',code:'D5',materialCode:'D5'},
    {name:'D5'}, {name:name+' extra'}, {materialName:name.replace('D5','D50')}, {materialId:'53'},
    {unit:'м'}, {materialUnit:'м'}, {materialModelUnit:'пара'}, {materialQuantity:9},
    {ownQuantity:3,materialQuantity:3,quantity:3}, {ownQuantity:5,materialQuantity:5,quantity:5},
    {type:'Сборка'}, {containerTag:true}, {hasChildren:true}, {identity:'mount0-left-rear'}, {identity:undefined}
  ]) {
    const bad = structuredClone(xml);
    Object.assign(bad.hardware[0],patch);
    const report = run(bad);
    assert.equal(report.ok,false,JSON.stringify(patch));
    assert.equal(report.hardwarePatterns.find(p=>p.pattern==='D5').observedCount,0);
    assert.equal(report.hardwareInventory.unexpected.length,1);
  }
  const repeated = collar();
  repeated.find(([key]) => key==='ПользовательскиеСвойства').push(identity('other')[2]);
  assert.throws(()=>read(repeated),/Duplicate XML/);
  const parent = collar();
  parent.push(['СписокЭлементов',object('Фурнитура',1,['Код','-Отв.'])]);
  assert.equal(run({...xml,hardware:read(parent,...members).hardware}).ok,false);
  for (const [key,value] of [['Код','D5'],['Количество','4.00000000000000001']]) {
    const wrong = collar();
    wrong.find(([k])=>k==='ОсновнойМатериал').slice(1).find(([k])=>k===key)[1] = value;
    const {hardware}=read(wrong,...members);
    assert.equal(run({...xml,hardware}).ok,false);
  }
  const unbound={assemblies:[],fittings:[{requiredMemberPatterns:['D5']}]};
  assert.equal(verify(unbound,read(collar(undefined,1))).ok,false);
});

test('D5 representatives discharge one complete group and cannot consume an anonymous allowance', () => {
  const {xml,run} = replay(true);
  assert.deepEqual(run().issues,[]);
  for (const patch of [{objectCode:'16',code:'16',name:'other'}, {name:'D50'}, {identity:'foreign'},
    {code:'D50',objectCode:'D50'}, {materialCode:'16'}]) {
    const foreign=structuredClone(xml);
    Object.assign(foreign.hardware.at(-1),patch);
    const report=run(foreign);
    assert.equal(report.ok,false);
    assert.equal(report.hardwareInventory.expected.some(row=>row.reason==='quantity-only'),false);
  }
  for (const id of ['mount1-left-rear','mount1-right-front']) {
    const bad = structuredClone(xml);
    bad.hardware.push({...bad.hardware[0],path:[0,4],identity:id});
    const duplicate=run(bad);
    assert.equal(duplicate.ok,false);
    assert.equal(duplicate.hardwareInventory.expected.filter(r=>r.pattern==='D5').length,1);
    assert.equal(duplicate.hardwareInventory.unexpected.length,1);
  }
  const forged=structuredClone(xml);
  forged.panels[0].identity=forged.hardware[0].identity;
  assert.equal(run(forged).ok,false);
});

test('D5 XML needs a versioned binding and independent readback at all four seats', () => {
  const {r,xml,receipt,run}=replay();
  assert.deepEqual(run().issues,[]);
  assert.equal(run(xml,null).ok,false);
  for (const change of [
    s=>s.schemaVersion++, s=>s.numberingEvidence[3].verified=false, s=>s.anchorRestored=false,
    s=>s.inspection.fittings[4].name='other D5\r16',
    s=>s.inspection.fittings[7].resolvedDatumMode='faceEdge',
    s=>s.inspection.fittings[7].id=s.inspection.fittings[6].id,
    s=>s.inspection.fittings[6].vertices.pop(),
    s=>s.inspection.fittings[4].definitions[0].t=8,
    s=>s.inspection.bores.at(-1).panelId='a/b/side-left',
    s=>s.inspection.bores.at(-1).axis[0]*=-1
  ]) {
    const bad=structuredClone(receipt);
    change(bad);
    assert.equal(run(xml,bad).ok,false,String(change));
  }
  for (const change of [
    recipe=>recipe.hardwareBindings[1].sha256='9'.repeat(64),
    recipe=>recipe.hardwareBindings[1].catalogId='another',
    recipe=>recipe.hardwareBindings[1].profileVersion=2,
    recipe=>recipe.fittings[6].position[2]++,
    recipe=>recipe.fittings[6].bores[0].t=8
  ]) {
    const bad=structuredClone(r);
    change(bad);
    assert.equal(run(xml,receipt,bad).ok,false,String(change));
  }
  const bad=structuredClone(xml);
  bad.panels[1].holes[1].t=8;
  assert.equal(run(bad).ok,false);
  const downgraded=structuredClone(r), alias=structuredClone(xml);
  downgraded.hardwareBindings[1].article='other';
  Object.assign(alias.hardware[0],{code:'D5',objectCode:'D5',materialCode:'D5'});
  assert.equal(run(alias,receipt,downgraded).ok,false);
});

test('D5 groups multiply parent counts once and retain the owning module', () => {
  const {xml,run}=replay();
  const wrap=(n,q,id) => ({...xml, hardware:read(block(n,collar(id,q)), ...members).hardware});
  assert.deepEqual(run(wrap(2,2)).issues,[]);
  const other=wrap(2,2);
  other.hardware[0].identity='assembly:other';
  assert.equal(run(other).ok,false);
  assert.equal(run(wrap(3,2)).ok,false);
  property('nickel support representative and independent ancestor counts',12,({pick,shuffle})=>{
    const n=pick([1,2,4]),id='mount1-'+pick(['left','right'])+'-'+pick(['front','rear']);
    const doc=wrap(n,4/n,id);
    doc.hardware=shuffle(doc.hardware);
    const valid=run(doc);
    assert.deepEqual(valid.issues,[]);
    const group=valid.hardwareInventory.expected.find(row=>row.pattern==='D5');
    assert.equal(group.representative,id);
    assert.equal(new Set(group.sites).size,4);
    assert.equal(group.quantity,4);
    const row=doc.hardware.find(row=>row.identity===id);
    row[pick(['ownQuantity','materialQuantity','parentMultiplier'])]++;
    assert.equal(run(doc).ok,false);
  });
});
