import assert from 'node:assert/strict';
import test from 'node:test';
import {property} from '../fixtures/property.mjs';
import {equivalent} from '../scripts/reference-plan.mjs';

test('equivalent compares array slots, named fields and finite coordinates', () => {
  assert.equal(equivalent([], new Array(1)), false);
  assert.equal(equivalent([, 1], [undefined, 1]), false);
  assert.equal(equivalent([, 1], [1, ,]), false);
  assert.equal(equivalent([, 1], [, 1]), true);
  assert.equal(equivalent([1], {0:1}), false);
  assert.equal(equivalent([0, 0], [0, 0.001]), false);
  assert.equal(equivalent([0, 0], [0, 0.0009]), true);
  for (const x of [NaN, Infinity, -Infinity]) assert.equal(equivalent([x], [x]), false);
  const a = Object.assign([1, 2, 3], {pin:{id:'x'}, '01':4});
  const b = Object.assign([1, 2, 3], {'01':4, pin:{id:'x'}});
  assert.equal(equivalent(a, b), true);
  b.pin.id = 'y';
  assert.equal(equivalent(a, b), false);
  assert.equal(equivalent(a, [1, 2, 3]), false);
  assert.equal(equivalent(Object.assign([1], {a:undefined}), Object.assign([1], {b:undefined})), false);
  const hidden = Object.defineProperty([1, 2], '1', {enumerable:false});
  hidden.extra = 2;
  assert.equal(equivalent([1, 2], hidden), false);
});

test('seeded coordinate arrays agree with independent key enumeration', () => {
  function oracle(a, b) {
    if (typeof a === 'number' || typeof b === 'number') {
      return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 0.001;
    }
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a === b;
    if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== b.length)) return false;
    const left = Object.keys(a).sort(), right = Object.keys(b).sort();
    return left.length === right.length && left.every((k, i) => k === right[i] && oracle(a[k], b[k]));
  }
  property('equivalent array coordinates', 120, ({int, pick}) => {
    const a = Array.from({length:int(1, 16)}, () => int(-15000, 15000));
    a.push({axis:[0, 0, 1]});
    a.pin = {id:'test'};
    const b = structuredClone(a);
    const index = int(0, a.length - 2);
    b[index] += pick([0, -0.0009, 0.0009, 0.001, -0.0011, 0.0011]);
    switch (int(0, 5)) {
      case 1: delete b[index]; break;
      case 2: b.length++; break;
      case 3: b.at(-1).axis[2] = -1; break;
      case 4: b.pin.id = 'changed'; break;
      case 5: delete a[index]; delete b[index]; break;
    }
    assert.equal(equivalent(a, b), oracle(a, b));
    assert.equal(equivalent(b, a), oracle(b, a));
  });
});
