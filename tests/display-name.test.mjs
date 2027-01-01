import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAssemblyTransfer } from '../fixtures/measured-transfer.mjs';
import { exactSnapshotFromRecipe } from '../fixtures/measured-snapshot.mjs';
import { property } from '../fixtures/property.mjs';
import { compileMeasuredDraftRecipe, validateMeasuredDraftRecipe, verifyMeasuredDraftReadback } from '../scripts/measured-draft-plan.mjs';
import { verifyMeasuredXmlAgainstRecipe as verifyXml } from '../scripts/measured-xml-verify.mjs';
import { buildMeasuredDrawingPack } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from '../scripts/measured-drawings-verify.mjs';
import { parseMeasuredDraftArgs } from '../scripts/measured-draft-args.mjs';

const owner = 'a/b';
const repeated = {'a/b/side-left':'Деталь','a/b/side-right':'Деталь','a/b/bottom':'Деталь'};
function cabinet(options={}, width=600, fixed=false) {
  return compileMeasuredDraftRecipe({
    orderScope:'diagnostic',source:'Synthetic',width,height:800,depth:360,
    ...(fixed?{shelfRoles:[{panelId:'a/b/shelf-1',role:'fixed'}]}:{}),
    transfer:[makeAssemblyTransfer({id:owner,widthMm:width,clearHeights:[376,376]})]
  },{frontEdgeBand:null,materialName:'МДФ 16',...options}).recipe;
}

function inventory(recipe) {
  const receipt = {projectId:recipe.projectId,inspection:exactSnapshotFromRecipe(recipe)};
  const panels = receipt.inspection.assemblies[0].panels.map(p=>({
    name:p.name,identity:p.identity,designation:p.designation,position:p.articlePosition,
    material:'МДФ 16',quantity:1,finishedLengthMm:p.finishedSizeMm[0],finishedWidthMm:p.finishedSizeMm[1],
    cutLengthMm:p.finishedSizeMm[0],cutWidthMm:p.finishedSizeMm[1],rectangular:'Y',materialThicknessMm:16,thicknessMm:16
  }));
  return {receipt,xml:{panels,hardware:[]}};
}

test('Russian labels and exact overrides leave the semantic recipe intact', () => {
  const original = cabinet();
  assert.equal(original.assemblies[0].blockName,'Measured a/b');
  assert.ok(!Object.hasOwn(original.assemblies[0],'displayName'));
  const named = cabinet({displayNames:'ru',displayNameByAssembly:{'a/b':'Шкаф у окна'}});
  const [block] = named.assemblies;
  assert.equal(block.displayName,'Шкаф у окна');
  assert.deepEqual(block.panels.map(p=>p.displayName),
    ['Боковина левая','Боковина правая','Дно','Крыша','Полка съёмная 1']);
  delete block.displayName;
  for (const p of block.panels) delete p.displayName;
  assert.deepEqual(named,original);
  const fixed = cabinet({displayNames:'ru'},600,true).assemblies[0];
  assert.equal(fixed.displayName,'Модуль 1');
  assert.equal(fixed.panels.at(-1).displayName,'Полка 1');
  const partial = cabinet({displayNameByPanel:{'a/b/top':'Верх'}});
  assert.equal(partial.assemblies[0].panels[3].displayName,'Верх');
  assert.equal(partial.assemblies[0].panels[0].displayName,undefined);
  const args = parseMeasuredDraftArgs(['--input','example','--resident','--display-names','ru','--group-by-geometry']);
  assert.equal(args.displayNames,'ru');
  assert.ok(args.groupByGeometry);
  assert.throws(()=>parseMeasuredDraftArgs(['--display-names','other']),/display-names/);
});

test('display overrides reject unknown owners and broken native strings before use', () => {
  for (const options of [{displayNames:true},{displayNameByPanel:[]},{displayNameByAssembly:null},
    {displayNameByPanel:{top:'Верх'}},{displayNameByAssembly:{'other':'Шкаф'}}])
    assert.throws(()=>cabinet(options),/displayName/);
  for (const name of [false,undefined,null,'','  ','Стык\r123','А\u0000Б','А\u202eБ','X'.repeat(65)]) {
    assert.throws(()=>cabinet({displayNameByPanel:{'a/b/top':name}}),/displayName/);
    const copy=cabinet();
    copy.assemblies[0].displayName=name??'\n';
    assert.throws(()=>validateMeasuredDraftRecipe(copy),/displayName/);
  }
});

test('equal display names cannot replace native identity, designation or geometry', () => {
  const recipe=cabinet({displayNames:'ru',displayNameByPanel:repeated,comparePanelNames:false});
  const {inspection}=inventory(recipe).receipt;
  assert.ok(verifyMeasuredDraftReadback(recipe,inspection).ok);
  for (const [key,code] of [['identity','DUPLICATE_OR_INVALID_PANEL'],['designation','PANEL_DESIGNATION_MISMATCH'],
    ['positionMm','PANEL_POSITION_MISMATCH'],['name','PANEL_NAME_MISMATCH']]) {
    const copy=structuredClone(inspection);
    const [left,right]=copy.assemblies[0].panels;
    left[key]=key==='name'?'side-left':right[key];
    assert.ok(verifyMeasuredDraftReadback(recipe,copy).issues.some(i=>i.code===code),key);
  }
  inspection.assemblies[0].blockName='Measured a/b';
  assert.ok(verifyMeasuredDraftReadback(recipe,inspection).issues.some(i=>i.code==='BLOCK_NAME_MISMATCH'));
});

test('display XML rejects a namesake swap even when geometry grouping ignores labels', () => {
  for (const comparePanelNames of [true,false]) {
    const recipe=cabinet({displayNames:'ru',displayNameByPanel:repeated,comparePanelNames});
    const {xml,receipt}=inventory(recipe);
    assert.ok(verifyXml(recipe,xml,{receipt}).ok);
    const wrapped=structuredClone(xml);
    wrapped.panels[0].path=[0,0,0];
    wrapped.hardware.push({path:[0,0],type:'Блок',hasChildren:true,identity:'assembly:foreign',quantity:1});
    assert.ok(verifyXml(recipe,wrapped).issues.some(i=>i.code==='XML_PANEL_OWNER_MISMATCH'));
    wrapped.hardware[0].identity='assembly:a/b';
    assert.ok(!verifyXml(recipe,wrapped).issues.some(i=>i.code==='XML_PANEL_OWNER_MISMATCH'));
    for (const tamper of [
      ([a,b])=>{a.identity=b.identity;},
      ([a])=>{delete a.identity;},
      ([a,b])=>{a.designation=b.designation;},
      ([a,b,c])=>{delete a.designation;delete c.designation;[a.identity,c.identity]=[c.identity,a.identity];},
      ([a,b,c])=>{[a.finishedLengthMm,c.finishedLengthMm]=[c.finishedLengthMm,a.finishedLengthMm];}
    ]) {
      const copy=structuredClone(xml);
      tamper(copy.panels);
      assert.equal(verifyXml(recipe,copy).ok,false);
    }
    xml.panels[0].name='Иное имя';
    assert.equal(verifyXml(recipe,xml,{receipt}).ok,false);
    const [left,right]=receipt.inspection.assemblies[0].panels;
    left.designation=right.designation;
    assert.ok(verifyXml(recipe,xml,{receipt}).issues.some(i=>i.code==='RECEIPT_DISPLAY_BINDING_MISMATCH'));
  }
});

test('one display XML representative can cover only matching members at the same native position', () => {
  const recipe=cabinet({displayNames:'ru',comparePanelNames:false});
  const {xml,receipt}=inventory(recipe);
  const [left,right]=receipt.inspection.assemblies[0].panels;
  right.articlePosition=left.articlePosition;
  xml.panels[0].quantity=2;
  xml.panels.splice(1,1);
  assert.ok(verifyXml(recipe,xml,{receipt}).ok);
  right.articlePosition='99';
  assert.equal(verifyXml(recipe,xml,{receipt}).ok,false);
  right.articlePosition=left.articlePosition;
  xml.panels[0].identity='foreign/side';
  assert.equal(verifyXml(recipe,xml,{receipt}).ok,false);
  xml.panels[0].identity=left.identity;
  xml.panels[0].cutLengthMm++;
  assert.equal(verifyXml(recipe,xml,{receipt}).ok,false);
});

test('A3 keeps module captions and all designations on shared profiles with repeated labels', () => {
  const recipe=cabinet({displayNames:'ru',displayNameByPanel:repeated,displayNameByAssembly:{'a/b':'Шкаф у окна'}});
  const {receipt}=inventory(recipe);
  const pack=buildMeasuredDrawingPack(recipe,{receipt,paperFormat:'A3'});
  const result=verifyMeasuredDrawingPack(recipe,pack,{receipt});
  assert.equal(result.ok,true,JSON.stringify(result.issues));
  const sides=pack.bom.panels.filter(p=>p.role==='side');
  assert.equal(sides.length,2);
  assert.ok(sides.every(p=>p.name==='Деталь' && p.assemblyName==='М01 · Шкаф у окна'));
  assert.equal(sides[0].profileSignature,sides[1].profileSignature);
  assert.notEqual(sides[0].designation,sides[1].designation);
  sides[0].designation=sides[1].designation;
  assert.equal(verifyMeasuredDrawingPack(recipe,pack,{receipt}).ok,false);
});

test('property: repeated display labels never authorize foreign keys across XML order or native pose', () => {
  property('display-label-identity',24,r=>{
    const label='Элемент '+r.int(1,100);
    const displayNameByPanel=Object.fromEntries(Object.keys(repeated).map(key=>[key,label]));
    const recipe=cabinet({displayNames:'ru',displayNameByPanel,comparePanelNames:r.pick([true,false]),
      frontFacing:r.pick(['-Z','+Z'])},r.int(460,850));
    const {xml,receipt}=inventory(recipe);
    const [left,right,bottom]=xml.panels;
    xml.panels=r.shuffle(xml.panels);
    assert.ok(verifyXml(recipe,xml,{receipt}).ok);
    const other=r.pick([left,right]);
    delete bottom.designation;
    delete other.designation;
    [other.identity,bottom.identity]=[bottom.identity,other.identity];
    assert.equal(verifyXml(recipe,xml).ok,false);
    const panels=receipt.inspection.assemblies[0].panels;
    [panels[0].identity,panels[1].identity]=[panels[1].identity,panels[0].identity];
    assert.equal(verifyMeasuredDraftReadback(recipe,receipt.inspection).ok,false);
  });
});
