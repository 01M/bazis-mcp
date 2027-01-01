import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMeasuredBazisXml } from '../scripts/Verify-MeasuredXml.mjs';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';
import { auditSpecificationXml } from '../scripts/xml-audit.mjs';

const product = rows => '<Изделие><СписокЭлементов>' + rows + '</СписокЭлементов></Изделие>';
const xml = rows => '\uFEFF<Проект>' + product(rows) + '</Проект>';
const quantity = n => '<Количество>' + n + '</Количество>';
const item = (type, fields, qty = 1) =>
  '<Объект><ТипОбъекта>' + type + '</ТипОбъекта>' + fields + quantity(qty) + '</Объект>';
const group = (rows, qty = 1) => item('Блок', '<СписокЭлементов>' + rows + '</СписокЭлементов>', qty);
const plastic = (name, code) => '<Пласть><Наименование>' + name + '</Наименование><Код>' + code +
  '</Код><Толщина>0,5</Толщина><Количество>1</Количество><ОриентацияТекстуры>Горизонтальная</ОриентацияТекстуры></Пласть>';
const first = plastic('Oak', 'O'), second = plastic('Ash', 'A');
const panel = item('Панель',
  '<Наименование>P</Наименование><Прямоугольная>Y</Прямоугольная>' +
  '<ОсновнойМатериал><Наименование>M</Наименование><Код>C</Код><Толщина>16</Толщина></ОсновнойМатериал>' +
  '<Длина>200</Длина><Ширина>100</Ширина><ОбщаяТолщина>17</ОбщаяТолщина>' +
  '<ОблицовкаПласти1>' + first + second + '</ОблицовкаПласти1>' +
  '<Отверстия><Отверстие><Тип>Сквозное</Тип><ПозицияX>45</ПозицияX><ПозицияY>55</ПозицияY>' +
  '<ПозицияZ>0</ПозицияZ><НаправлениеX>0</НаправлениеX><НаправлениеY>0</НаправлениеY>' +
  '<НаправлениеZ>1</НаправлениеZ><Диаметр>5</Диаметр></Отверстие></Отверстия>');
const recipe = {
  assemblies: [{ blockOriginMm: [0, 0, 0], panels: [{
    identity: 'panel', name: 'P', material: 'M\rC', faceSizeMm: [200, 100, 17], coreThicknessMm: 16, finishedThicknessMm: 17,
    panelOriginMm: [0, 0, 0], localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
    plastics: ['Oak\rO', 'Ash\rA'].map(material => ({ side: 0, material, thicknessMm: 0.5, textureOrientation: 1 }))
  }] }],
  fittings: [{ assembly: 'composite', requiredMemberPatterns: ['PIN'],
    bores: [{ panelId: 'panel', at: [45, 55, 0], axis: [0, 0, 1], d: 5, t: 17, drillMode: 1 }] }]
};
const pinFields = '<Код>P<![CDATA[IN]]></Код><Наименование>Pin</Наименование>' +
  '<ОсновнойМатериал><Код>PIN</Код><Наименование>Pin</Наименование><Количество>1</Количество><ЕдИзм>шт</ЕдИзм></ОсновнойМатериал>';
const pin = item('Фурнитура', pinFields);

test('SAX reads named block and assembly wrappers only inside item lists', () => {
  const source = xml('<Блок><ТипОбъекта>Блок</ТипОбъекта><Количество>1</Количество><СписокЭлементов>' +
    '<Сборка><ТипОбъекта>Блок</ТипОбъекта><Код>GROUP</Код><Позиция/><СписокЭлементов>' +
    item('Сборка', pinFields) +
    '</СписокЭлементов><Количество>2</Количество></Сборка></СписокЭлементов></Блок>');
  const { hardware } = parseMeasuredBazisXml(source);
  assert.deepEqual(hardware.map(h => [h.code, h.hasMainMaterial, h.quantity]),
    [['', false, 1], ['GROUP', false, 2], ['PIN', true, 2]]);
  const spec = {assemblies:[], fittings:[{assembly:'composite',requiredMemberPatterns:[{pattern:'PIN',count:2}]}]};
  const check = text => verifyMeasuredXmlAgainstRecipe(spec, parseMeasuredBazisXml(text));
  assert.deepEqual(check(source).issues, []);
  for (const bad of [source.replace('<Позиция/>','<ОсновнойМатериал/>'),
    source.replace('<Код>PIN</Код>', '<Код>OTHER</Код>')])
    assert.ok(check(bad).issues.some(i => i.code === 'UNEXPECTED_HARDWARE'));
  const unknown = source.replace('<Сборка>', '<Нечто>').replace('</Сборка>', '</Нечто>');
  assert.throws(() => parseMeasuredBazisXml(unknown), /Unsupported XML item/);
  assert.throws(() => parseMeasuredBazisXml(source.replace('</Блок>', '<Сборка/></Блок>')), /Unsupported XML hierarchy/);
});

test('real SAX events keep grouped paths and quantities consistent with the duplicate audit', () => {
  const profile = item('Профиль', '<Код>PIN</Код><Ширина>0,0</Ширина>');
  const source = xml(group(group(panel + pin + profile, 2), 3) + item('Фурнитура', ''));
  const result = parseMeasuredBazisXml(source);
  assert.equal(result.productQuantity, null);
  assert.equal(result.panels[0].quantity, 6);
  assert.deepEqual(result.panels[0].path, [0, 0, 0, 0]);
  assert.equal(result.panels[0].materialCode, 'C');
  assert.equal(result.hardware[0].hasChildren, true);
  assert.equal(result.hardware[2].code, 'PIN');
  assert.equal(result.hardware[2].parentMultiplier, 6);
  assert.equal(result.hardware[3].widthMm, 0);
  assert.deepEqual(result.hardware[4].path, [0, 1]);
  assert.equal(result.hardware[4].code, '');
  assert.equal(result.hardware[4].name, '');
  assert.deepEqual(result.audit, auditSpecificationXml(source));
  assert.equal(result.audit.possibleDuplicates[0].fittings[0].quantity, 6);
  assert.equal(result.audit.zeroWidth[0].quantity, 6);
});

test('SAX to measured verification rejects omitted zero, reordered veneers and extra hardware', () => {
  const source = xml(group(panel + pin)).replace('</Изделие>', quantity(1) + '</Изделие>');
  const verdict = text => verifyMeasuredXmlAgainstRecipe(recipe, parseMeasuredBazisXml(text));
  const baseline = verdict(source);
  assert.equal(baseline.ok, true, JSON.stringify(baseline.issues));
  for (const bad of [
    source.replace('<НаправлениеX>0</НаправлениеX>', ''),
    source.replace('<ПозицияZ>0</ПозицияZ>', '<ПозицияZ> </ПозицияZ>'),
    source.replace('</Отверстие>', '<Глубина>?</Глубина></Отверстие>'),
    source.replace(first + second, second + first),
    source.replaceAll('ОблицовкаПласти1', 'ОблицовкаПласти2'),
    source.replace('<Код>O</Код>', '<Код>A</Код>'),
    source.replace('Горизонтальная', 'Вертикальная'),
    xml(group(panel + pin, 2)),
    xml(panel + pin + item('Фурнитура', '<Код>OTHER</Код>', 100)),
    xml(panel + pin + item('Фурнитура', ''))
  ]) assert.equal(verdict(bad).ok, false);
});

test('SAX measured reader rejects malformed scope, quantities and unsupported finish groups', () => {
  const panelWith = extra => xml(panel.replace('</Объект>', extra + '</Объект>'));
  for (const invalid of [
    '<!DOCTYPE Проект>' + xml(panel).slice(1),
    xml(panel).replace('</Проект>', product(pin) + '</Проект>'),
    xml(panel).replace('</Проект>', pin + '</Проект>'),
    xml(panel).replace('</Изделие>', quantity(2) + '</Изделие>'),
    xml(group(panel, 0)),
    xml(group(panel, '   ')),
    xml(group(panel)).replace('Блок</ТипОбъекта>', 'Блок</ТипОбъекта>' + quantity(1)),
    xml(panel).replace('<ПозицияZ>0</ПозицияZ>', '<ПозицияZ>5</ПозицияZ><ПозицияZ>0</ПозицияZ>'),
    panelWith('<СписокКромокСМЧертеж><Кромка/></СписокКромокСМЧертеж>'),
    panelWith('<СписокКромок_СМЧертеж>nonempty</СписокКромок_СМЧертеж>'),
    panelWith('<СписокКромок5/>'),
    panelWith('<ОблицовкаПласти1/>'),
    panelWith('<ОблицовкаПласти3>' + first + '</ОблицовкаПласти3>'),
    panelWith('<ОблицовкаПласти2><Обёртка>' + first + '</Обёртка></ОблицовкаПласти2>')
  ]) assert.throws(() => parseMeasuredBazisXml(invalid));
  const slots = [1, 2, 3, 4].map(i => 'СписокКромок' + i);
  const edges = slots.map(tag => '<' + tag + '><Кромка><Подрезать>N</Подрезать></Кромка></' + tag + '>').join('');
  const row = parseMeasuredBazisXml(panelWith(edges + '<СписокКромокСМЧертеж/>')).panels[0];
  assert.deepEqual(row.bands.map(b => b.slot), slots);
  assert.ok(row.bands.every(b => b.clipPanel === false));
});
