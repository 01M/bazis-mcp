import test from 'node:test';
import assert from 'node:assert/strict';
import { meshPanelCollisions, auditSpecificationXml } from '../scripts/native-checks.mjs';

const panel = { min: [0, 0, 0], max: [10, 10, 10] };
const bore = { entry: [5, 5, 0], axis: [0, 0, 1], d: 4, t: 5 };
const triangle = [[5, 5, -2], [6, 5, 3], [5, 6, 3]];

test('clips triangles crossing the stock even with all original vertices outside', () => {
  const crossing = [[-5, 5, 2], [15, 5, 2], [5, 15, 2]];
  const touching = [[0, 2, 1], [0, 2, 7], [0, 8, 2]];
  const outside = [[9, 12, 1], [12, 9, 1], [12, 12, 2]];
  assert.deepEqual(meshPanelCollisions([...touching, ...crossing, ...outside], panel), [1]);
});

test('clips before checking a finite bore, including direction, depth and radius', () => {
  const check = changes => meshPanelCollisions(triangle, { ...panel, holes: [{ ...bore, ...changes }] });
  assert.deepEqual(check({}), []);
  for (const changes of [{ t: 2 }, { d: 1 }, { axis: [0, 0, -1] }]) {
    assert.deepEqual(check(changes), [0]);
  }
  const holes = [2, 8].map(x => ({ ...bore, entry: [x, 5, 0] }));
  assert.deepEqual(meshPanelCollisions([[2, 5, 1], [8, 5, 1], [2, 6, 1]], { ...panel, holes }), [0]);
});

test('translation and axis permutations preserve clearance and penetration', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const move = v => v.map((_, i) => v[(i + seed) % 3] + seed * (i - 1));
    const axis = bore.axis.map((_, i) => bore.axis[(i + seed) % 3]);
    const box = { min: move(panel.min), max: move(panel.max) };
    const holes = [{ ...bore, entry: move(bore.entry), axis }];
    assert.deepEqual(meshPanelCollisions(triangle.map(move), { ...box, holes }), []);
    assert.deepEqual(meshPanelCollisions(triangle.map(move), box), [0]);
  }
});

test('incomplete geometry cannot pass as clear', () => {
  for (const bad of [[], [[0, 0, 0]], [[NaN, 0, 0], ...triangle.slice(1)]]) {
    assert.throws(() => meshPanelCollisions(bad, panel));
  }
  assert.throws(() => meshPanelCollisions(triangle, { ...panel, holes: [{ ...bore, axis: [0, 0, 0] }] }));
});

const product = items => '<Изделие><СписокЭлементов>' + items + '</СписокЭлементов></Изделие>';
const xml = items => '<Проект>' + product(items) + '</Проект>';
const item = (type, code, extra = '') =>
  '<Элемент><ТипОбъекта>' + type + '</ТипОбъекта><Код>' + code + '</Код>' +
  extra + '<Количество>2</Количество></Элемент>';
const profile = item('Профиль', 'A', '<Ширина_готовой_детали>0,0</Ширина_готовой_детали>');
const fitting = item('Фурнитура', 'A');

test('reports zero widths and cross-category matches with nested quantities', () => {
  const group = item('Блок', 'B', '<СписокЭлементов>' + fitting + '</СписокЭлементов>');
  const report = auditSpecificationXml(xml(profile + group));
  assert.equal(report.zeroWidth.length, 1);
  assert.equal(report.possibleDuplicates.length, 1);
  const [match] = report.possibleDuplicates;
  assert.equal(match.profiles[0].quantity, 2);
  assert.equal(match.fittings[0].quantity, 4);
});

test('different articles require explicit mapping, repeated rows and different products stay separate', () => {
  const other = item('Профиль', 'B', '<Ширина>1.5</Ширина>');
  const split = '<Проект>' + product(other + fitting + fitting) + product(profile) + '</Проект>';
  assert.deepEqual(auditSpecificationXml(split).possibleDuplicates, []);
  const report = auditSpecificationXml(xml(other + fitting), row => ({ A: 'pair', B: 'pair' })[row.code]);
  assert.equal(report.possibleDuplicates.length, 1);
  assert.deepEqual(report.zeroWidth, []);
});

test('malformed XML, missing and invalid widths are not zero', () => {
  for (const input of ['<Проект>', xml(item('Профиль', 'B')), xml(profile.replace('0,0', 'NaN')),
    xml(item('Профиль', 'B', '<Ширина_готовой_детали></Ширина_готовой_детали><Ширина>20</Ширина>')),
    '<!DOCTYPE Проект>' + xml(profile)]) assert.throws(() => auditSpecificationXml(input));
});

test('accepts UTF-8 BOM from Windows XML exports without losing zero-width detection', () => {
  const report = auditSpecificationXml('\uFEFF' + xml(profile));
  assert.equal(report.zeroWidth.length, 1);
});
