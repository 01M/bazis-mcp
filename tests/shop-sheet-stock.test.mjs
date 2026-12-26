import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {evaluateProductionCompliance} from '../scripts/gost-rules.mjs';
import {planSheetCuts} from '../scripts/measured-cutting.mjs';

const blank = {id: 'side', lengthMm: 980, widthMm: 580, coreMm: 16, material: 'oak', textureOrientation: 1};
const stock = {sheetSizeMm: [1000, 600], trimMm: 10, kerfMm: 4};
const check = (panel, profile = stock) => evaluateProductionCompliance({panels: [panel]}, profile);

test('sheet stock checks both trimmed axes before cutting and keeps independent shop limits', () => {
  const exact = check(blank);
  assert.equal(exact.ok, true);
  assert.deepEqual(exact.shopRulesChecked, ['sheetSizeMm']);
  assert.equal(exact.productionApproved, false);
  assert.equal(exact.engineeringApproved, false);
  for (const field of ['lengthMm', 'widthMm']) {
    const part = {...blank, [field]: blank[field] + 0.001};
    const report = check(part, {...stock, maxSheetLengthMm: 2800, maxSheetWidthMm: 2070});
    assert.equal(report.ok, false);
    assert.deepEqual(report.shopIssues, [{
      scope: 'shop-profile', code: 'PANEL_EXCEEDS_RAW_SHEET', id: 'side',
      sizeMm: [part.lengthMm, part.widthMm], sheetLimitMm: [980, 580],
      sheetSizeMm: [1000, 600], trimMm: 10, grain: 'x'
    }]);
  }
  const limited = check(blank, {...stock, maxSheetLengthMm: 979, maxSheetWidthMm: 600});
  assert.equal(limited.ok, false);
  assert.deepEqual(limited.shopIssues[0].sheetLimitMm, [979, 600]);
  assert.equal(check(blank, {sheetSizeMm: {lengthMm: 980, widthMm: 580}}).ok, true);
  assert.equal(check({...blank, lengthMm: 982, cutLengthMm: 980, cutWidthMm: 580}).ok, true);
  assert.throws(() => check({...blank, cutWidthMm: 580}), RangeError);
});

test('sheet stock obeys material grain then global grain then local texture', () => {
  const sideways = {...blank, lengthMm: 580, widthMm: 980};
  assert.equal(check(sideways).ok, false);
  assert.equal(check({...sideways, textureOrientation: 0}).ok, true);
  assert.equal(check({...sideways, textureOrientation: 2}).ok, true);
  assert.equal(check(sideways, {...stock, grain: 'y'}).ok, true);
  const profile = {...stock, grain: 'none', grainByMaterial: {oak: 'x'}};
  assert.equal(check(sideways, profile).ok, false);
  assert.equal(check({...sideways, material: 'birch'}, profile).ok, true);
  assert.equal(check(blank, {...stock, grain: 'y'}).ok, false);
  const unknown = check({...sideways, textureOrientation: undefined});
  assert.ok(unknown.unverified.includes('SHEET_GRAIN_NOT_CONFIGURED'));
  assert.equal(check({...sideways, textureOrientation: undefined, widthMm: 981}).ok, false);
});

test('invalid stock, trim, grain and kerf fail even before a blank is supplied', () => {
  for (const sheetSizeMm of [null, [], [100, 50, 20], [100, 0], [10001, 5000], [900, NaN],
    [300, 50.0001], {lengthMm: 300}, {lengthMm: 200, widthMm: 60, extra: 2}]) {
    assert.throws(() => evaluateProductionCompliance({}, {sheetSizeMm}));
  }
  for (const changes of [{trimMm: -1}, {trimMm: 300}, {trimMm: 0.0001}, {trimMm: null},
    {kerfMm: Infinity}, {kerfMm: -1}, {grain: 'z'}, {grainByMaterial: []}, {grainByMaterial: {oak: 'Z'}}]) {
    assert.throws(() => evaluateProductionCompliance({}, {...stock, ...changes}));
  }
  assert.throws(() => check({...blank, textureOrientation: 3}));
});

test('seeded sheet preflight agrees with the cutter for one blank at micrometre boundaries', () => {
  property('shop-sheet-stock', 72, ({int, pick}) => {
    const x = int(300000, 2000000), y = int(100000, 1500000), t = int(0, 15000);
    const size = [(x + 2*t)/1000, (y + 2*t)/1000];
    const profile = {
      sheetSizeMm: pick([size, {lengthMm: size[0], widthMm: size[1]}]),
      trimMm: t/1000, kerfMm: int(0, 5000)/1000, grain: pick([undefined, 'x', 'y', 'none']),
      grainByMaterial: pick([{}, {oak: pick(['x', 'y', 'none'])}])
    };
    const [u, v] = pick([[x, y], [y, x]]);
    const p = {...blank, textureOrientation: int(0, 2),
      lengthMm: (u + int(-1, 1))/1000, widthMm: (v + int(-1, 1))/1000};
    const cut = () => planSheetCuts([{...p, identity: p.id, coreThicknessMm: p.coreMm,
      cutLengthMm: p.lengthMm, cutWidthMm: p.widthMm}], profile);
    const verdict = check(p, profile);
    if (verdict.ok) assert.equal(cut().sheetCount, 1);
    else {
      assert.equal(verdict.shopIssues[0].code, 'PANEL_EXCEEDS_RAW_SHEET');
      assert.throws(cut, /Oversize blank: side/);
    }
  });
});
