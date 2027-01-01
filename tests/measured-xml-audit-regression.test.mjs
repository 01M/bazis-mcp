import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {parseMeasuredBazisXml} from '../scripts/Verify-MeasuredXml.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';

// A literal XML row exercises the real SAX parser. null means absent, '' an empty element.
const field = (name, value) => value === null ? '' : `<${name}>${value}</${name}>`;
function sample(core = 16, veneer = 0) {
  const finished = core + veneer;
  const panel = {
    identity:'unit/side', name:'Side', material:'MDF', faceSizeMm:[200,100,finished],
    coreThicknessMm:core, finishedThicknessMm:finished,
    panelOriginMm:[0,0,0], localX:[1,0,0], localY:[0,1,0], localZ:[0,0,1],
    plastics:veneer ? [{side:0,material:'Oak',thicknessMm:veneer}] : []
  };
  const recipe = {
    assemblies:[{blockOriginMm:[0,0,0],panels:[panel]}],
    fittings:[{assembly:'composite',requiredMemberPatterns:[{pattern:'SCREW',count:8}],
      bores:[{panelId:panel.identity,at:[40,60,0],axis:[0,0,1],d:8,t:finished,drillMode:1}]}]
  };
  return ({raw=core, material=core, total=finished, shape='Y', diameter=8, screws=8}={}) => {
    const xml = `<Проект><Изделие><Количество>1</Количество><СписокЭлементов>
      <Объект><ТипОбъекта>Панель</ТипОбъекта><Количество>1</Количество><Наименование>Side</Наименование>
        <Длина>200</Длина><Ширина>100</Ширина>${field('Толщина',raw)}${field('ОбщаяТолщина',total)}
        ${field('Прямоугольная',shape)}
        <ОсновнойМатериал><Наименование>MDF</Наименование>${field('Толщина',material)}</ОсновнойМатериал>
        ${veneer ? `<ОблицовкаПласти1><Пласть><Наименование>Oak</Наименование>
          <Толщина>${veneer}</Толщина></Пласть></ОблицовкаПласти1>` : ''}
        <Отверстия><Отверстие><Тип>Сквозное</Тип><Диаметр>${diameter}</Диаметр>
          <ПозицияX>40</ПозицияX><ПозицияY>60</ПозицияY><ПозицияZ>0</ПозицияZ>
          <НаправлениеX>0</НаправлениеX><НаправлениеY>0</НаправлениеY><НаправлениеZ>1</НаправлениеZ>
        </Отверстие></Отверстия>
      </Объект>
      <Объект><ТипОбъекта>Фурнитура</ТипОбъекта><Количество>${screws}</Количество>
        <Код>SCREW</Код><Наименование>Screw</Наименование>
        <ОсновнойМатериал><Код>SCREW</Код><Наименование>Screw</Наименование>
          <Количество>${screws}</Количество><ЕдИзм>шт</ЕдИзм></ОсновнойМатериал>
      </Объект>
    </СписокЭлементов></Изделие></Проект>`;
    return verifyMeasuredXmlAgainstRecipe(recipe,parseMeasuredBazisXml(xml),{failOnZeroWidthProfiles:true});
  };
}

function mismatch(result, pattern) {
  const row = result.issues.find(i => i.code === 'PANEL_MISMATCH' && i.identity === 'unit/side');
  assert.equal(result.ok,false);
  assert.match(row?.details.join(' ') ?? '',pattern);
}

test('SAX compares the declared panel core even with a correct total and material', () => {
  const inspect = sample();
  assert.deepEqual(inspect().issues,[]);
  for (const raw of [18,0,-1,'','16 mm','0x10','1e2','16,0011']) {
    mismatch(inspect({raw}),/panel thickness/);
  }
  const both = inspect({raw:18,material:18});
  mismatch(both,/panel thickness/);
  mismatch(both,/material thickness/);
});

test('SAX keeps mandatory material and shape evidence, finished size, drilling and count checks', () => {
  const inspect = sample();
  for (const value of [18,0,-1,'','?','16,0011']) {
    mismatch(inspect({material:value}),/material thickness/);
    mismatch(inspect({total:value}),/^thickness/);
  }
  for (const shape of ['N','',null]) mismatch(inspect({shape}),/rectangular/);
  mismatch(inspect({material:null}),/material thickness/);
  mismatch(inspect({raw:null,total:null}),/^thickness/);
  mismatch(inspect({diameter:7}),/bore/);
  assert.ok(inspect({screws:7}).issues.some(i => i.code === 'HARDWARE_PATTERN_COUNT_MISMATCH'));
  assert.deepEqual(inspect({raw:null}).issues,[]);
  assert.deepEqual(inspect({total:null}).issues,[]);
});

test('SAX distinguishes veneer thickness from both core declarations on the closed micron interval', () => {
  function check(core,veneer) {
    const inspect = sample(core,veneer);
    assert.deepEqual(inspect().issues,[]);
    assert.deepEqual(inspect({raw:null}).issues,[]);
    mismatch(inspect({raw:core+veneer}),/panel thickness/);
    mismatch(inspect({material:core+veneer}),/material thickness/);
    mismatch(inspect({total:core}),/^thickness/);
    mismatch(inspect({total:null}),/^thickness/);
    mismatch(inspect({raw:core+veneer,total:null}),/panel thickness/);
    for (const direction of [-1,1]) {
      const raw = (core+direction*0.001).toFixed(3).replace('.',',');
      assert.deepEqual(inspect({raw}).issues,[]);
      mismatch(inspect({raw:(core+direction*0.0011).toFixed(4)}),/panel thickness/);
    }
  }
  check(16,1);
  property('SAX uncoated core and finished thickness',20,({int}) => check(int(120,240)/10,int(2,10)/10));
});

test('SAX never admits a zero thickness through the one micron tolerance', () => {
  // Numerical boundary of the comparison, not a proposed stock size.
  const inspect = sample(0.001);
  assert.deepEqual(inspect().issues,[]);
  mismatch(inspect({raw:0}),/panel thickness/);
  mismatch(inspect({material:0}),/material thickness/);
  mismatch(inspect({total:0}),/^thickness/);
});
