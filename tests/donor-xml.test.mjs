import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {donorAccess,donorFrameInspection,donorJoinery,donorNumberingReceipt,donorReloadReceipt} from '../fixtures/measured-donors.mjs';
import {fittingSite} from '../fixtures/measured-fittings.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {readSpecificationRows as read, specificationObject as object, specificationPiece as piece} from '../fixtures/specification-xml.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {verifyReceiptRecord} from '../scripts/measured-package-evidence.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';

const identity = id => ['ПользовательскиеСвойства',
  ['Свойство',['Имя','bazis-mcp.measured.identity'],['Значение',id]]];
const block = (...children) => object('Блок',1,identity('assembly:a/b'),['Наименование','Модуль 1'],['СписокЭлементов',...children]);
function article(id, n=8) {
  const screw=id.startsWith('screw');
  const name=screw?'Test screw 7x50':'Test pin 8x30';
  return object('Фурнитура',n,identity(id),['Код',screw?'SCREW-S':'PIN-S'],['Наименование',name],
    ['Позиция',screw?'5':'6'],['ОсновнойМатериал',['Код',screw?'M-SCREW':'M-PIN'],
      ['Наименование',name],['Количество',n],['ЕдИзм','шт'],['ЕдИзмСМодели','шт']]);
}

// A synthetic 600 x 800 frame. Keep the local XML coordinates independent
// of the recipe's world-space projection and its drilling definitions.
function panelHoles(i,extra) {
  const holes=[];
  for (const z of i===4?[]:[150,54,118,86]) {
    const screw=z===150 || z===54;
    if (i<2) {
      const outside=(i===0)===screw;
      for (const y of [8,792])
        holes.push({x:z,y,z:outside?16:0,dx:0,dy:0,dz:outside?-1:1,d:8,
          type:screw?'Сквозное':'Глухое',t:screw?undefined:10});
    } else {
      for (const x of [0,568])
        holes.push({x,y:187-z,z:8,dx:x?-1:1,dy:0,dz:0,d:screw?5:8,
          type:'Глухое',t:screw?35:20});
    }
  }
  if (extra && i===0) holes.push({x:147,y:400,z:0,dx:0,dy:0,dz:1,d:6,t:8,type:'Глухое'});
  if (extra && i===4) holes.push({x:0,y:40,z:8,dx:1,dy:0,dz:0,d:6,t:8,type:'Глухое'});
  return holes;
}

function sample(extra=false,assemblyAccess=donorAccess()) {
  const joint=fittingSite('dowel');
  joint.panelIds=['a/b/side-left','a/b/shelf-1'];
  joint.position[1]=400;
  joint.bores.forEach((b,i)=>{ b.at[1]=400; b.panelId=joint.panelIds[i]; });
  const {recipe}=compileMeasuredDraftRecipe({source:'synthetic',width:600,height:800,depth:187,
    transfer:[makeAssemblyTransfer({id:'a/b',depthMm:187,clearHeights:extra?[376,376]:null})],
    ...(extra?{orderScope:'calibration',shelfRoles:[{panelId:'a/b/shelf-1',role:'fixed'}]}:{}),
    joinery:donorJoinery(),
    assemblyAccess,fittings:extra?[joint]:[]},
    {frontFacing:'+Z',displayNames:'ru',frontEdgeBand:false});
  const receipt={schemaVersion:1,status:'MeasuredDraftReopened',anchorRestored:true,projectId:recipe.projectId,
    inspection:donorFrameInspection(recipe,extra),totals:recipe.totals,
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published']
      .map((phase,i)=>({phase,mode:i?'check':'allObjects',verified:true})),
    engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false};
  const xml=read(article('screw_s1_1'),article('pin_s2_1'),
    ...(extra?[piece('Фурнитура','AUX',1,'auxiliary',identity('mount'))]:[]));
  xml.panels=recipe.assemblies[0].panels.map((p,i)=>({
    name:p.displayName,identity:p.identity,designation:p.designation,position:String(i+1),quantity:1,
    material:'МДФ тестовый 16 мм',materialCode:'LAB-MDF16',rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
    finishedLengthMm:i<2?187:568,cutLengthMm:i<2?187:568,finishedWidthMm:i<2?800:187,
    cutWidthMm:i<2?800:187,holes:panelHoles(i,extra),bands:[]}));
  const run=(doc=xml,proof=receipt,plan=recipe)=>verify(plan,doc,{receipt:proof,failOnZeroWidthProfiles:true});
  return {recipe,receipt,xml,run};
}

test('donor reload receipt replays every phase before verifying numbering',()=>{
  const {recipe,receipt,run,xml}=sample();
  const check=record=>verifyReceiptRecord(record,recipe);
  const reject=record=>assert.throws(()=>check(record),/donor (reload|numbering)/i);
  const beforeT=15.999999999999996, full=16.000000000000096, short=16.000000000000004;
  const item=receipt.inspection.fittings[0],id=item.id;
  item.rawDefinitions[0].t=item.definitions[0].t=receipt.inspection.bores[0].t=full;
  const numbered=donorNumberingReceipt(receipt,[{id,index:0,beforeT,afterT:full,deltaMm:full-beforeT,
    beforeBoreT:full,afterBoreT:full}]);
  const proof=depths=>donorReloadReceipt(numbered,id,depths);
  const a=proof([short,short,short,short]), b=proof([short,full,short,full]);
  for(const valid of [a,b]){
    check(valid);
    assert.deepEqual(run(xml,valid).issues,[]);
  }
  const entries=b.donorReloadTransitions;
  for(const invalid of [null,{},[],[null],[...entries,entries[0]],entries.toReversed(),
    [entries[0],entries[0]],...entries.map((_,i)=>entries.toSpliced(i,1))])
    reject({...b,donorReloadTransitions:invalid});
  for(const invalid of [
    [short,full,full,full],[short,short,short,full],[short,full,short,short],
    [short,full,16,full],[16+2e-9,full,16+2e-9,full]
  ]) reject(proof(invalid));
  // Even a perfectly replayable reload must lead back to the numbered snapshot.
  reject({...a,donorNumberingBeforeSha256:'0'.repeat(64)});
  for(const edit of [
    e=>{e.beforeSha256='0'.repeat(64);},e=>{e.step='other';},e=>{e.stage='commit';},
    e=>{e.extra=1;},e=>{e.changes=[];},e=>{e.changes.push(e.changes[0]);},
    e=>{e.changes[0].index=1;},e=>{e.changes[0].afterT=full;},e=>{e.changes[0].deltaMm=0;}
  ]){
    const bad=structuredClone(a);
    edit(bad.donorReloadTransitions[0]);
    reject(bad);
  }
  const invalid=structuredClone(numbered);
  delete invalid.inspection.fittings[0].articlePosition;
  reject(donorReloadReceipt(invalid,id,[short,full,short,full]));
  property('reverse reload chain',12,({int,pick})=>{
    const t=16+pick([-1,1])*int(1,800)*1e-12, c=pick([t,full]);
    const record=proof([t,c,t,c]);
    check(record);
    const entry=pick(record.donorReloadTransitions);
    delete entry.changes[0][pick(Object.keys(entry.changes[0]))];
    reject(record);
  });
});

test('donor numbering receipt binds the refined depth to the inspected hole',()=>{
  const {recipe,receipt,run,xml}=sample();
  const check=record=>verifyReceiptRecord(record,recipe);
  check(receipt);
  const row=(id,beforeT,afterT=16,beforeBoreT=afterT)=>({
    id,index:0,beforeT,afterT,deltaMm:afterT-beforeT,beforeBoreT,afterBoreT:afterT
  });
  const proof=rows=>donorNumberingReceipt(receipt,rows);
  const before=15.999999999999996;
  const a=row('screw_s1_1',before),b=row('screw_s2_1',16+1e-13,16,16+1e-13);
  const both=proof([a,b]),one=proof([a]);
  check(both);
  assert.deepEqual(run(xml,both).issues,[]);
  assert.throws(()=>check({...receipt,donorNumberingTransition:[a]}),/donor numbering/i);
  assert.throws(()=>check({...receipt,donorNumberingBeforeSha256:one.donorNumberingBeforeSha256}),/donor numbering/i);
  assert.throws(()=>check({...both,donorNumberingTransition:[a]}),/donor numbering/i);
  const unnumbered=structuredClone(one);
  delete unnumbered.inspection.fittings[0].articlePosition;
  assert.throws(()=>check(unnumbered),/donor numbering/i);
  for (const invalid of [
    null,{},[],[a,a],[{...a,index:1}],[{...a,id:'pin_s1_1'}],[{...a,deltaMm:0}],
    [row(a.id,16-1e-13)],[row(a.id,before,16+1e-13)],[{...a,afterBoreT:16+1e-13}],[{...a,unknown:true}]
  ]) assert.throws(()=>check({...one,donorNumberingTransition:invalid}),/donor numbering/i,JSON.stringify(invalid));
  // Even with a matching digest, the recorded change itself must be justified.
  for(const invalid of [row(a.id,16),row(a.id,16-1e-6),row(a.id,before,16,16+1e-6)])
    assert.throws(()=>check(proof([invalid])),/donor numbering/i);
  assert.equal(run(xml,proof([{...a,deltaMm:0}])).ok,false);
  for (const target of ['rawDefinitions','definitions','bores']) {
    const bad=structuredClone(one);
    const item=target==='bores'?bad.inspection.bores[0]:bad.inspection.fittings[0][target][0];
    item.t+=1e-13;
    assert.throws(()=>check(bad),/donor numbering/i);
  }
  property('donor numbering receipt fields',16,({int,pick})=>{
    const id=pick(recipe.fittings.filter(f=>f.kind==='connector')).id;
    const t=16+pick([-1,1])*int(1,900)*1e-12;
    const valid=row(id,t,16,pick([16,t]));
    const record=proof([valid]);
    check(record);
    delete record.donorNumberingTransition[0][pick(Object.keys(valid))];
    assert.throws(()=>check(record),/donor numbering/i);
  });
});

test('donor XML checks each leaf and both accounting records against the installed article',()=>{
  const {run,xml}=sample();
  const result=run();
  assert.deepEqual(result.issues,[]);
  assert.equal(result.totals.rigidHardware,16);
  assert.equal(result.totals.xmlBores,32);
  assert.equal(result.hardwareIdentityStatus,'by-pattern');
  assert.deepEqual(result.hardwarePatterns.map(p=>[p.pattern,p.materialCode,p.observedCount]),
    [['SCREW-S','M-SCREW',8],['PIN-S','M-PIN',8]]);
  for (const patch of [
    {objectCode:'M-SCREW',code:'M-SCREW'}, {materialCode:'SCREW-S'}, {objectCode:undefined},
    {code:'other'}, {name:'other'}, {materialName:'other'}, {materialQuantity:1}, {ownQuantity:7,materialQuantity:7},
    {unit:'м'}, {materialUnit:undefined}, {materialModelUnit:'м'}, {hasMainMaterial:false},
    {type:'Сборка'}, {containerTag:true}, {hasChildren:true}, {hasPanelOperations:true}, {position:'6'}, {position:''},
    {identity:'pin_s1_1'}, {identity:'D187L/connector/1'}, {identity:undefined}, {identity:'unknown'},
    {path:[0,0,1]}, {parentMultiplier:2,materialQuantity:4,ownQuantity:4}
  ]) {
    const bad=structuredClone(xml);
    Object.assign(bad.hardware[0],patch);
    const rejected=run(bad);
    assert.equal(rejected.ok,false,JSON.stringify(patch));
    assert.equal(rejected.hardwareInventory.unexpected.length,1,JSON.stringify(patch));
  }
});

test('donor XML groups consume all installed sites exactly once under their numbered module',()=>{
  const {recipe,run,xml}=sample();
  const all=recipe.fittings.map(f=>article(f.id,1));
  const wrap=(...rows)=>({...xml,hardware:read(block(...rows)).hardware});
  const singles=wrap(...all);
  assert.deepEqual(run(singles).issues,[]);
  const repeated=structuredClone(singles);
  repeated.hardware[2].identity=repeated.hardware[1].identity;
  assert.equal(run(repeated).ok,false);
  const duplicate=wrap(article('screw_s1_1'),article('screw_s2_2'),article('pin_s1_1'));
  assert.equal(run(duplicate).ok,false);
  const split=wrap(article('screw_s1_1',4),article('screw_s2_2',4),article('pin_s1_1'));
  assert.equal(run(split).hardwareInventory.unexpected.length,2);
  const wrongOwner=wrap(article('screw_s4_1'),article('pin_s2_2'));
  wrongOwner.hardware[0].identity='assembly:c/d';
  assert.equal(run(wrongOwner).ok,false);
  assert.equal(run(wrongOwner).hardwareInventory.unexpected.length,2);
  const missing=wrap(article('pin_s2_2'));
  assert.equal(run(missing).issues.some(i=>i.code==='DONOR_COUNT_MISMATCH'),true);
  property('numbered donor representatives and two parallel quantities',12,({pick,shuffle})=>{
    const representative=kind=>pick(recipe.fittings.filter(f=>f.kind===kind)).id;
    const doc=wrap(article(representative('connector')),article(representative('dowel')));
    doc.hardware=shuffle(doc.hardware);
    const result=run(doc);
    assert.deepEqual(result.issues,[]);
    assert.equal(new Set(result.hardwareInventory.expected.flatMap(r=>r.sites)).size,16);
    const row=pick(doc.hardware.filter(r=>r.type==='Фурнитура'));
    row[pick(['materialQuantity','quantity','ownQuantity','parentMultiplier'])]++;
    assert.equal(run(doc).ok,false);
  });
});

test('donor XML rejects foreign articles even with anonymous or drilling allowances',()=>{
  const {run,xml}=sample(true);
  assert.deepEqual(run().issues,[]);
  for (const patch of [{identity:'foreign'}, {materialCode:'M-SCREW'}, {identity:'screw_s1_2'}]) {
    const bad=structuredClone(xml);
    Object.assign(bad.hardware[2],patch);
    assert.equal(run(bad).ok,false);
  }
  for (const patch of [{identity:'screw_s1_2'},{name:'Test pin 8x30'},{materialName:'Test pin 8x30'},
    {materialCode:'M-SCREW'}]) {
    const bad=structuredClone(xml);
    bad.hardware.push({...read(object('Фурнитура',1,['Код','-Отв.'])).hardware[0],path:[0,3],...patch});
    assert.equal(run(bad).ok,false,JSON.stringify(patch));
  }
});

test('donor XML requires native drilling, links, numbering and the matching receipt',()=>{
  const {run,recipe,xml,receipt}=sample();
  assert.deepEqual(run().issues,[]);
  assert.equal(run(xml,null).ok,false);
  for (const edit of [
    r=>r.numberingEvidence[3].verified=false, r=>r.inspection.fittings[3].articlePosition='6',
    r=>r.inspection.fittings[7].name='other', r=>r.inspection.fittings[5].connectedPanelIds.pop(),
    r=>r.inspection.fittings[0].rawDefinitions[1].t++, r=>r.inspection.bores[1].axis[0]*=-1
  ]) {
    const bad=structuredClone(receipt);
    edit(bad);
    assert.equal(run(xml,bad).ok,false,String(edit));
  }
  const forged=structuredClone(xml);
  forged.panels[0].holes[0].d++;
  assert.equal(run(forged).ok,false);
  const relabelled=structuredClone(recipe);
  relabelled.fittings[5].donor.materialCode='other';
  assert.equal(run(xml,receipt,relabelled).ok,false);
  const stripped=structuredClone(recipe);
  delete stripped.donorJoinery;
  for (const f of stripped.fittings) delete f.donor;
  const downgraded=run(xml,receipt,stripped);
  assert.equal(downgraded.ok,false);
  assert.ok(downgraded.issues.some(i=>i.code==='DONOR_PROFILE_MISMATCH'));
  const access=donorAccess();
  access.surfaces[0].toolAccess=false;
  assert.equal(sample(false,access).run().ok,false);
});
