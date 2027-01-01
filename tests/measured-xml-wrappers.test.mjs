import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { readSpecificationRows, specificationObject as object, specificationPiece } from '../fixtures/specification-xml.mjs';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';

const rail = '760H4000S', lock = 'T51.7601', kit = '760H4000B';
const member = (code, quantity = 1, type = 'Сборка') =>
  specificationPiece(type,code,quantity);
const members = () => [member(rail), member(lock), member(lock)];
const block = (children, quantity = 1) =>
  ['Блок', ['ТипОбъекта', 'Блок'], ['СписокЭлементов', ...children], ['Количество', quantity]];
function wrapper(children, { type = 'Блок', code = kit, position = '', quantity = 1, material } = {}) {
  return ['Сборка', ['ТипОбъекта', type], ['Код', code], ['Позиция', position],
    ...(material ? [material] : []), ['СписокЭлементов', ...children], ['Количество', quantity]];
}

function check(rows, count = 1, extra = []) {
  const runner = { assembly: 'composite', requiredMemberPatterns: [rail, {pattern: lock, count: 2}] };
  return verifyMeasuredXmlAgainstRecipe({ assemblies: [], fittings: [...Array(count).fill(runner), ...extra] },
    readSpecificationRows(...rows), { failOnZeroWidthProfiles: true });
}

function unexpected(report, code = kit) {
  assert.equal(report.ok, false);
  assert.ok(report.issues.some(i => i.code === 'UNEXPECTED_HARDWARE'));
  assert.ok(report.hardwareInventory.unexpected.some(r => r.code === code));
}

test('coded XML wrappers require matched descendant articles and no main material', () => {
  assert.equal(check([wrapper(members())]).ok, true);
  const result = check([block([wrapper(members())])]);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.hardwareInventory.expected.map(r => r.pattern), [rail, lock, lock]);
  const container = result.hardwareInventory.auxiliary.find(r => r.code === kit);
  assert.equal(container.reason, 'container');
  assert.deepEqual(container.path, [0, 0, 0]);
  for (const material of [['ОсновнойМатериал'], ['ОсновнойМатериал', ['Код', kit]]])
    unexpected(check([wrapper(members(), { material })]));
  unexpected(check([wrapper(members(), { position: '8' })]));
  unexpected(check([object('Фурнитура', 1, ['Код', kit], ['СписокЭлементов', ...members()])]));
  unexpected(check([wrapper([]), ...members()]));
  unexpected(check([block([]), ...members()]), '');
  unexpected(check([wrapper([...members(), member('OTHER')])]), 'OTHER');
  unexpected(check([wrapper(members(), { code: rail + ' ' + lock })]), rail + ' ' + lock);
  // Repeating a member code on the parent cannot hide excess or supply a missing rail.
  const repeated = { type: 'Сборка', code: rail };
  unexpected(check([wrapper(members(), repeated)]), rail);
  unexpected(check([wrapper([], repeated), member(lock, 2)]), rail);
  const emptyContainer = member(rail);
  emptyContainer[0] = 'Сборка';
  unexpected(check([emptyContainer, member(lock,2)]), rail);
  unexpected(check([wrapper([member(lock, 2)], {
    ...repeated, material: ['ОсновнойМатериал', ['Код', rail]]
  })]), rail);
  unexpected(check([wrapper([member('GENERIC', 1, 'Фурнитура')]), ...members()], 1, [{ assembly: 'rigid' }]));
  unexpected(check([...members(), wrapper([member(rail)])]));
  unexpected(check([wrapper([member(rail + ' ' + lock)]), ...members()]));
});

test('XML wrapper paths isolate seeded member quantities from other branches', () => {
  property('XML coded wrapper scope', 24, ({ int, pick, shuffle }) => {
    const outer = int(1, 3), quantity = int(1, 4), total = outer * quantity;
    const type = pick(['Блок', 'Сборка', 'Фрагмент']);
    const parts = shuffle([member(rail), member(lock, 2)]);
    const run = (...rows) => check([block(rows, outer)], total);
    const good = wrapper([block(parts)], { type, quantity });
    const result = run(good);
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.hardwarePatterns.map(p => p.observedCount), [total, 2 * total]);
    unexpected(run(wrapper(parts, { type, quantity, material: ['ОсновнойМатериал'] })));
    const foreign = 'OTHER-' + int(1, 100);
    unexpected(run(wrapper([...parts, member(foreign)], { type, quantity })), foreign);
    const excess = run(wrapper([...parts, member(lock)], { type, quantity }));
    unexpected(excess, lock);
    assert.ok(excess.issues.some(i => i.code === 'HARDWARE_PATTERN_COUNT_MISMATCH'));
    assert.equal(excess.hardwareInventory.unexpected.find(r => r.code === lock).quantity, total);
    // Path index 1 is not an ancestor of index 10. Drilling rows cannot justify a wrapper.
    const service = member('-Отв.', 1, 'Фурнитура');
    const sibling = run(service, wrapper([service], { type }), ...Array(8).fill(service), good);
    unexpected(sibling);
    assert.deepEqual(sibling.hardwareInventory.unexpected.map(r => r.path), [[0, 0, 1]]);
  });
});
