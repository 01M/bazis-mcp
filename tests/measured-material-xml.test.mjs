import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {readSpecificationRows as read, specificationObject as object} from '../fixtures/specification-xml.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';

const identity = id => ['ПользовательскиеСвойства',
  ['Свойство',['Имя','bazis-mcp.measured.identity'],['Значение',id]]];

test('grouped XML stock binds the core, outline and exact representative name', () => {
  function check(width, core, qty, index, named) {
    const panels = Array.from({length:qty},(_,i)=>({
      identity:'unit/s'+i, name:'shelf-'+i, ...(named?{displayName:'Полка '+(i+1)}:{}),
      material:'МДФ', coreThicknessMm:core, finishedThicknessMm:core+1, faceSizeMm:[width,250,core+1],
      plastics:[{side:0,material:'Шпон',thicknessMm:1}]
    }));
    const assembly = {id:'unit',blockName:'Unit',panels, ...(named?{displayName:'Корпус'}:{})};
    const recipe = {numbering:{comparePanelNames:false}, assemblies:[assembly]};
    const shelf = object('Панель',qty,identity('unit/s'+index),
      ['Наименование',named?'Полка '+(index+1):'shelf-'+index],
      ['Длина',width],['Ширина',250],['ОбщаяТолщина',core+1],['Прямоугольная','Y'],
      ['ОсновнойМатериал',['Наименование','МДФ'],['Толщина',core]],
      ['ОблицовкаПласти1',['Пласть',['Наименование','Шпон'],['Толщина',1]]]);
    const xml = read(object('Блок',1,identity('assembly:unit'),['Наименование',named?'Корпус':'Unit'],
      ['СписокЭлементов',shelf]));
    const inspect = doc => verify(recipe,doc,{ignoreNames:true,failOnZeroWidthProfiles:true});
    assert.deepEqual(inspect(xml).issues,[]);
    for (const patch of [
      {materialThicknessMm:core+3}, {materialThicknessMm:core+1}, {materialThicknessMm:undefined},
      {rectangular:'N'}, {rectangular:undefined}, {name:'Чужая'}, {name:''},
      {name:named?'Полка '+((index+1)%qty+1):'shelf-'+((index+1)%qty)}
    ]) {
      const bad=structuredClone(xml);
      Object.assign(bad.panels[0],patch);
      const result=inspect(bad);
      assert.equal(result.ok,false,JSON.stringify(patch));
      assert.ok(result.issues.some(issue=>issue.code==='PANEL_MISMATCH'));
    }
    xml.hardware[0].name='Чужой блок';
    assert.ok(inspect(xml).issues.some(issue=>issue.code==='XML_ASSEMBLY_NAME_MISMATCH'));
  }
  check(400,16,2,1,true);
  check(400,16,2,0,false);
  property('grouped representative stock and printed name',20,({int,pick})=>{
    const qty=int(2,5);
    check(int(350,850),int(12,24),qty,int(0,qty-1),pick([true,false]));
  });
});

// The row quantity counts pieces inside this parent. The main material
// repeats that count exactly once even if the parent itself is grouped.
const articles = [
  ['70T3550','70T3550.TLMB\u00a0V50 NI','Сборка','71B3550'],
  ['173L6100','173L6100 MPL','Сборка','175H3100'],
  ['956A1002','956A1002 TIP-ON','Фурнитура','956A1004'],
  ['955.1008','955.1008 HPL','Фурнитура','955.0001'],
  ['2574 20','2574 20','Фурнитура','2574 36'],
  ['2574 50','2574 50','Фурнитура','2574 36'],
  ['T51.7601','T51.7601 KUPP L','Сборка','T51.7699'],
  ['PIN','PIN','Фурнитура','STUD','rigid']
];

test('each XML fitting requires the full material article, piece count and model unit', () => {
  function check([pattern,code,type,other,assembly='composite'],qty,copies,unit) {
    const recipe={assemblies:[], fittings:Array.from({length:qty*copies},()=>({
      assembly,requiredMemberPatterns:[pattern]
    }))};
    const build=(value,model='шт')=>read(object('Блок',copies,['СписокЭлементов',
      object(type,qty,['Код',code],['Наименование','Комплект'],
        ['ОсновнойМатериал',['Код',code],['Наименование','Комплект'],['Количество',value],
          ['ЕдИзм',unit],['ЕдИзмСМодели',model]])]));
    const xml=build(qty);
    assert.deepEqual(verify(recipe,xml).issues,[]);
    const reject=doc=>{
      const report=verify(recipe,doc);
      assert.equal(report.ok,false,pattern);
      assert.equal(report.hardwarePatterns[0].observedCount,0);
      assert.equal(report.hardwareInventory.unexpected.length,1);
    };
    reject(build(qty+'.00000000000000001'));
    reject(build(qty,'м'));
    for (const patch of [
      {objectCode:other}, {objectCode:undefined}, {materialCode:other}, {materialCode:undefined},
      {materialName:'Другая'}, {materialName:undefined}, {materialUnit:'м'}, {materialUnit:'_'}, {materialQuantity:qty+16},
      {materialQuantity:undefined}, {materialUnit:'',materialModelUnit:undefined},
      {hasMainMaterial:false}, {unit:'м'}, {code:other,objectCode:other,materialCode:other},
      ...(pattern!==code?[{materialCode:pattern}]:[]),
      ...[other+' '+code, ...(pattern==='70T3550'?[pattern,'70T3550.TLMB FOREIGN']:[])].map(code=>({code,objectCode:code,materialCode:code}))
    ]) {
      const bad=structuredClone(xml);
      Object.assign(bad.hardware[1],patch);
      reject(bad);
    }
    if (copies>1) reject(build(qty*copies));
  }
  for (const item of articles) check(item,1,1,'');
  property('material piece units counts and matched articles',24,({int,pick})=>
    check(pick(articles),int(1,4),int(2,4),pick(['','шт'])));
});

test('matching XML codes cannot replace a different native article variant or hand', () => {
  const codes=['T51.7601 KUPP L','T51.7601 KUPP R'];
  const fitting={assembly:'composite',requiredMemberPatterns:[{pattern:'T51.7601',count:2}]};
  const recipe={assemblies:[],fittings:[fitting]};
  const members=codes.map(code=>({name:'Замок\r'+code}));
  const receipt={inspection:{assemblies:[],fittings:[{members}]}};
  const check=variants=>verify(recipe,read(...variants.map(code=>object('Сборка',1,
    ['Наименование','Замок'],['Код',code],['ОсновнойМатериал',['Код',code],['Наименование','Замок'],
      ['Количество',1],['ЕдИзм','шт']]))),{receipt});
  assert.deepEqual(check(codes.toReversed()).issues,[]);
  assert.equal(check([codes[0],codes[0]]).ok,false);
  assert.equal(check([codes[0],'T51.7601 FOREIGN']).ok,false);
});

test('grouped XML checks optional panel stock separately from material and finish', () => {
  for (const core of [16,0.001]) {
    const finish=core===16?17:core;
    const p={name:'Shelf',material:'MDF',faceSizeMm:[400,200,finish],
      coreThicknessMm:core,finishedThicknessMm:finish,
      plastics:finish===core?[]:[{side:0,material:'Oak',thicknessMm:1}]};
    const recipe={assemblies:[{panels:['a','b'].map(identity=>({...p,identity}))}]};
    const row=object('Панель',2,identity('a'),['Наименование','Shelf'],['Длина',400],['Ширина',200],
      ['ОбщаяТолщина',finish],['Толщина',core],['Прямоугольная','Y'],
      ['ОсновнойМатериал',['Наименование','MDF'],['Толщина',core]],
      ...(finish===core?[]:[['ОблицовкаПласти1',['Пласть',['Наименование','Oak'],['Толщина',1]]]]));
    const xml=read(row);
    const inspect=patch=>{
      const doc=structuredClone(xml);
      Object.assign(doc.panels[0],patch);
      return verify(recipe,doc,{failOnZeroWidthProfiles:true});
    };
    assert.deepEqual(inspect({}).issues,[]);
    assert.deepEqual(inspect({rawThicknessMm:undefined}).issues,[]);
    for (const patch of [{rawThicknessMm:core+1},{rawThicknessMm:0},{rawThicknessMm:NaN},
      {materialThicknessMm:0},{thicknessMm:0}]) {
      const result=inspect(patch);
      assert.equal(result.ok,false,JSON.stringify(patch));
      assert.ok(result.issues.some(i=>i.code==='PANEL_MISMATCH'));
    }
  }
});
