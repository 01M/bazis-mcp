import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {readSpecificationRows as read, specificationObject as object, specificationPiece as piece}
  from '../fixtures/specification-xml.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';

test('XML veneer orientation distinguishes explicit zero from horizontal and vertical',()=>{
  const labels=['Не задана','Горизонтальная','Вертикальная'];
  function check(side,width,textureOrientation) {
    const panel={identity:'unit/side',name:'side',material:'МДФ',coreThicknessMm:16,finishedThicknessMm:16.5,
      faceSizeMm:[width,250,16.5],plastics:[{material:'Шпон',side,thicknessMm:.5,textureOrientation}]};
    const recipe={assemblies:[{id:'unit',panels:[panel]}]};
    for (const [index,label] of [...labels,'Неизвестная'].entries()) {
      const xml=read(object('Панель',1,['Наименование','side'],['Длина',width],['Ширина',250],
        ['Прямоугольная','Y'],['ОбщаяТолщина',16.5],
        ['ОсновнойМатериал',['Наименование','МДФ'],['Толщина',16]],
        ['ОблицовкаПласти'+(side+1),['Пласть',['Наименование','Шпон'],['Толщина',.5],
          ['ОриентацияТекстуры',label]]]));
      assert.equal(verify(recipe,xml).ok,index===textureOrientation,textureOrientation+' vs '+label);
    }
  }
  for (const orientation of [0,1,2]) check(0,400,orientation);
  property('veneer label on either face',16,({int})=>check(int(0,1),int(300,900),int(0,2)));
});

const rail='560F5500B TANDEM MP ZN';
const locks=['T51.1700.04KUPP L 100 OR','T51.1700.04KUPP R 100 OR'];
const fitting={assembly:'composite',requiredMemberPatterns:[rail,...locks]};
const recipe={assemblies:[],fittings:[fitting]};

function kit(order,space,unit,materialQuantity=1) {
  const children=order.map(index=>{
    if (index===2) return piece('Сборка',rail);
    const name=index===0?'TANDEM замок, левый':'TANDEM замок, правый';
    return object('Сборка',1,['Код',locks[index].replaceAll(' ',space)],['Наименование',name],
      ['ОсновнойМатериал',['Код','T51.1700.04'],['Наименование',name],['Количество',materialQuantity],
        ['ЕдИзм',unit],['ЕдИзмСМодели','шт']]);
  });
  return ['Сборка',['ТипОбъекта','Блок'],['Код','550H2700.03'],['Количество',1],['СписокЭлементов',...children]];
}

test('TANDEM requires the native wrapper tag and type and exactly three direct objects',()=>{
  function check(order,space) {
    const row=kit(order,space,'_');
    const xml=read(row);
    assert.deepEqual(verify(recipe,xml).issues,[]);
    for (const [tag,type] of [['Объект','Блок'],['Блок','Блок'],['Сборка','Сборка']]) {
      const bad=read([tag,['ТипОбъекта',type],...row.slice(2)]);
      assert.ok(verify(recipe,bad).issues.some(i=>i.code==='TANDEM_WRAPPER_MISMATCH'));
    }
    const reject=(index,patch)=>{
      const bad=structuredClone(xml);
      Object.assign(bad.hardware[index],patch);
      assert.equal(verify(recipe,bad).ok,false,JSON.stringify(patch));
    };
    for (const patch of [{hasChildren:false},{hasMainMaterial:true},{position:'1'},{quantity:2},
      {hasPanelOperations:true}]) reject(0,patch);
    for (const index of [1,2,3]) {
      for (const patch of [{type:'Фурнитура'},{containerTag:'Сборка'},{hasChildren:true},
        {hasPanelOperations:true},{path:[0,1,index]},{path:[0,0,1,index]}]) reject(index,patch);
    }
    row.at(-1).push(object('Фурнитура',1,['Код','-Отв.']));
    assert.ok(verify(recipe,read(row)).issues.some(i=>i.code==='TANDEM_MEMBER_MISMATCH'));
  }
  check([0,1,2],'\u00a0');
  property('wrapper and children in export order',8,({shuffle,pick})=>
    check(shuffle([0,1,2]),pick([' ','\u00a0'])));
});

test('only direct left and right TANDEM locks share the exact piece material',()=>{
  function check(order,space,unit) {
    const xml=read(kit(order,space,unit));
    assert.deepEqual(verify(recipe,xml).issues,[]);
    assert.equal(verify(recipe,read(kit(order,space,unit,'1.00000000000000001'))).ok,false);
    for (const row of xml.hardware.filter(r=>r.code.startsWith('T51.'))) {
      for (const patch of [{materialCode:''},{materialCode:'T51.7601'},{materialCode:row.code},
        {materialCode:row.code,materialUnit:'шт'},{materialName:'Other'},{materialUnit:'м'},{materialUnit:''},
        {materialModelUnit:'пара'},{materialModelUnit:undefined},{ownQuantity:2},{materialQuantity:2},
        {parentMultiplier:2},{objectCode:rail},{hasMainMaterial:false},{unit:'м'}]) {
        const bad=structuredClone(xml);
        Object.assign(bad.hardware[xml.hardware.indexOf(row)],patch);
        const report=verify(recipe,bad);
        assert.equal(report.ok,false,JSON.stringify(patch));
        assert.equal(report.hardwareInventory.unexpected[0]?.reason,'article-material-mismatch');
      }
    }
    const runner=xml.hardware.find(r=>r.code===rail);
    Object.assign(runner,{materialCode:'T51.1700.04',materialUnit:'_',materialModelUnit:'шт'});
    assert.equal(verify(recipe,xml).ok,false);
    const detached=read(...kit([0,1],space,unit).at(-1).slice(1));
    const locksOnly={assemblies:[],fittings:[{...fitting,requiredMemberPatterns:locks}]};
    assert.ok(verify(locksOnly,detached).issues.some(i=>i.code==='TANDEM_MEMBER_MISMATCH'));
  }
  check([0,1,2],'\u00a0','_');
  check([2,0,1],' ','шт');
  property('lock hand spacing and piece units',12,({shuffle,pick})=>
    check(shuffle([0,1,2]),pick([' ','\u00a0']),pick(['_','шт'])));
});
