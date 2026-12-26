import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { parseNum, specificationReader } from '../scripts/specification-xml.mjs';

// Supply SAX events directly in the mutation sandbox. The companion integration
// suite exercises the same callbacks through the real XML parser.
function read(...rows) {
  const reader = specificationReader({ measured: true });
  function emit([name, ...content]) {
    reader.opentag({ name });
    for (const child of content) {
      if (Array.isArray(child)) emit(child);
      else reader.text(String(child));
    }
    reader.closetag({ name });
  }
  emit(['Проект', ['Изделие', ['СписокЭлементов', ...rows], ['Количество', 1]]]);
  return reader.finish();
}

const object = (type, quantity, ...fields) =>
  ['Объект', ['ТипОбъекта', type], ...fields, ['Количество', quantity]];

test('XML decimals and bore fields distinguish absent data from numeric zero', () => {
  for (const invalid of ['', '  ', undefined, null, false, NaN, Infinity, '0x10', '1,0.2', '2mm'])
    assert.ok(Number.isNaN(parseNum(invalid)));
  assert.equal(parseNum(' 0,00 '), 0);
  assert.equal(parseNum(' -0.5 '), -0.5);
  const { panels: [p] } = read(object('Панель', 1, ['Отверстия',
    ['Отверстие', ['ПозицияX', 0], ['НаправлениеX', ' ']],
    ['Отверстие', ['Глубина', 'ошибка']]]));
  assert.equal(p.holes[0].x, 0);
  assert.ok(Number.isNaN(p.holes[0].dx) && Number.isNaN(p.holes[0].dy));
  assert.equal(p.holes[0].t, undefined);
  assert.ok(Number.isNaN(p.holes[1].t));
  property('XML explicit numeric zero', 24, ({ int, pick }) => {
    const n = int(-100000, 100000);
    assert.equal(parseNum((n / 1000).toFixed(3).replace('.', pick([',', '.']))), n / 1000);
    const field = pick(['ПозицияZ', 'НаправлениеY']);
    const hole = ['Отверстие', [field, pick(['', ' ', 'X'])]];
    const { panels } = read(object('Панель', 1, ['Отверстия', hole]));
    assert.ok(Number.isNaN(panels[0].holes[0][field === 'ПозицияZ' ? 'z' : 'dy']));
  });
});

test('late XML parent quantities multiply every panel and hardware row once', () => {
  const nested = (outer, inner, qty) => read(object('Блок', outer, ['СписокЭлементов',
    object('Сборка', inner, ['СписокЭлементов',
      object('Панель', qty),
      object('Фурнитура', qty, ['Код', 'F']),
      object('Профиль', 1, ['Ширина', 0], ['Код', 'F'])])]));
  const result = nested(2, 3, 4);
  assert.deepEqual(result.panels[0].path, [0, 0, 0, 0]);
  assert.deepEqual(result.hardware[2].path, [0, 0, 0, 1]);
  assert.equal(result.hardware[2].quantity, 24);
  assert.equal(result.audit.possibleDuplicates[0].fittings[0].quantity, 24);
  assert.equal(result.audit.zeroWidth[0].quantity, 6);
  for (const q of [0, -1, 0.5, ' ', '2.001', Number.MAX_SAFE_INTEGER])
    assert.throws(() => nested(q, 3, 4), /quantity/);
  property('XML hierarchical quantities', 32, ({ int }) => {
    const a = int(1, 7), b = int(1, 8), c = int(1, 12);
    const { panels, hardware, audit } = nested(a, b, c);
    for (const row of [panels[0], hardware[2]]) {
      assert.equal(row.ownQuantity, c);
      assert.equal(row.parentMultiplier, a * b);
      assert.equal(row.quantity, a * b * c);
    }
    assert.equal(audit.zeroWidth[0].quantity, a * b);
  });
});

test('numbered XML veneers preserve side and layer order independently of panel quantity', () => {
  const layer = code => ['Пласть', ['Наименование', 'V'], ['Код', code], ['Толщина', '0,5'],
    ['ОриентацияТекстуры', 'Горизонтальная'], ['Количество', 1]];
  const faces = (first, second) => object('Панель', 3, ['ОблицовкаПласти2', ...second.map(layer)],
    ['ОблицовкаПласти1', ...first.map(layer)], ['СписокКромок3', ['Кромка', ['Подрезать', 'Y']]]);
  const { panels: [panel] } = read(faces(['A', 'B'], ['C']));
  assert.equal(panel.bands[0].slot, 'СписокКромок3');
  assert.deepEqual(panel.plastics.map(p => [p.side, p.layerIndex, p.code]), [[0, 0, 'A'], [0, 1, 'B'], [1, 0, 'C']]);
  assert.deepEqual(panel.plastics[2], { side: 1, layerIndex: 0, code: 'C', material: 'V', quantity: 1,
    thicknessMm: 0.5, texture: 'Горизонтальная' });
  property('XML face ordering', 24, ({ int, shuffle }) => {
    const items = shuffle(['a', 'b', 'c', 'd', 'e']), split = int(0, items.length);
    const row = read(faces(items.slice(0, split), items.slice(split))).panels[0];
    assert.deepEqual(row.plastics.map(l => [l.side, l.layerIndex, l.code]),
      items.map((code, i) => [Number(i >= split), i < split ? i : i - split, code]));
  });
});
