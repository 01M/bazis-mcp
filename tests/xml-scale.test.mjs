import assert from 'node:assert/strict';
import test from 'node:test';
import {property} from '../fixtures/property.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';

const panel = (length, identity, name = 'shelf') => ({
  name, identity, material:'MDF\rABC', faceSizeMm:[length, 250, 16], finishedThicknessMm:16,
  panelOriginMm:[0, 10, 0], localX:[1, 0, 0], localY:[0, 1, 0], localZ:[0, 0, 1]
});
const row = (length, path, delta = 0, quantity = 1, name = 'shelf') => ({
  path, name, quantity, material:'MDF', materialCode:'ABC', thicknessMm:16,
  cutLengthMm:length, finishedLengthMm:length + delta, finishedWidthMm:250, cutWidthMm:250
});
const order = panels => ({assemblies:[{blockOriginMm:[0, 0, 0], panels}]});
const xml = panels => ({panels, hardware:[]});

test('XML groups preserve tolerance, multiplicity and unmatched row order', () => {
  const recipe = order([panel(400, 'a'), panel(400, 'b'), panel(500, 'c')]);
  const grouped = xml([row(500, 'top', 0.0009), row(400, 'bottom', -0.0009, 2, 'combined')]);
  assert.equal(verify(recipe, grouped).ok, false);
  assert.equal(verify(recipe, grouped, {ignoreNames:true}).ok, true);
  recipe.numbering = {comparePanelNames:false};
  assert.equal(verify(recipe, grouped).totals.matchedPanels, 3);
  grouped.panels[1].finishedLengthMm = '399,9991';
  assert.equal(verify(recipe, grouped).ok, true);
  const ambiguous = xml([row(400, 'first', 0.0009), row(400, 'second', -0.0009)]);
  assert.deepStrictEqual(verify(order([panel(400, 'a'), panel(490, 'b')]), ambiguous).issues, [{
    code:'PANEL_MISMATCH', identity:'b', path:'second', details:[
      'finished size [399.9991,250] !== [490,250]', 'cut size [400,250] !== [490,250]'
    ]
  }]);
  for (const bad of [399.9989, 400.0011, null, NaN, Infinity, '400mm']) {
    grouped.panels[1].finishedLengthMm = bad;
    const result = verify(recipe, grouped);
    assert.equal(result.totals.matchedPanels, 1);
    assert.equal(result.issues[0].path, 'bottom');
  }
  grouped.panels[1].quantity = 10001;
  assert.equal(verify(recipe, grouped).issues[0].code, 'INVALID_XML_PANEL_QUANTITY');
});

// Exhaustive reference for plain rectangular panels. Scan every expanded row
// in XML order, including the rows outside the admissible tolerance window.
function reference(panels, rows, ignoreNames) {
  const slots = rows.flatMap(r => Array(r.quantity).fill(r)).slice(0, panels.length);
  function compare(p, r) {
    const errors = [], width = p.faceSizeMm[0];
    if (!ignoreNames && p.name !== r.name) errors.push(`name ${r.name} !== ${p.name}`);
    if (r.materialCode !== 'ABC') errors.push('missing or conflicting panel material article');
    if (Math.abs(width - r.finishedLengthMm) > 0.001)
      errors.push(`finished size [${r.finishedLengthMm},250] !== [${width},250]`);
    if (Math.abs(width - r.cutLengthMm) > 0.001)
      errors.push(`cut size [${r.cutLengthMm},250] !== [${width},250]`);
    return errors;
  }
  const assigned = new Map(), issues = [];
  const xmlPanels = rows.reduce((n, r) => n + r.quantity, 0);
  if (xmlPanels !== panels.length)
    issues.push({code:'PANEL_COUNT_MISMATCH', expected:panels.length, actual:xmlPanels});
  function place(p, seen) {
    return slots.some((r, j) => {
      if (seen.has(j) || compare(p, r).length) return false;
      seen.add(j);
      if (assigned.has(j) && !place(assigned.get(j), seen)) return false;
      assigned.set(j, p);
      return true;
    });
  }
  const missing = panels.filter(p => !place(p, new Set()));
  const spare = slots.filter((_, j) => !assigned.has(j));
  for (const p of missing) {
    const r = spare.find(r => r.name === p.name) ?? spare[0];
    issues.push({code:'PANEL_MISMATCH', identity:p.identity, path:r?.path,
      details:r ? compare(p, r) : ['missing XML panel']});
  }
  return {
    ok:issues.length === 0,
    totals:{expectedPanels:panels.length, xmlPanels, matchedPanels:assigned.size, expectedBands:0,
      xmlBands:0, expectedBores:0, xmlBores:0, rigidHardware:0, zeroWidthProfiles:0, possibleDuplicates:0},
    productQuantity:null, edgeSideStatus:'not-applicable', edgeSlots:[],
    hardwareInventory:{expected:[], auxiliary:[], unexpected:[]}, hardwareIdentityStatus:'by-pattern',
    hardwarePatterns:[], zeroWidthProfiles:[], issues, engineeringApproved:false, productionApproved:false,
    manufacturingBlankSizesVerified:false, attachmentVerified:false
  };
}

test('seeded XML panel bijection equals exhaustive diagnostics with and without names', () => {
  property('xml indexed vs exhaustive', 120, ({int, pick, shuffle}) => {
    const panels = [], rows = [];
    const groups = int(1, 8);
    for (let i = 0; i < groups; i++) {
      const length = pick([250, 250.001, 400, 401]), qty = int(1, 3);
      const name = pick(['shelf', 'left|A', 'B"']);
      const delta = pick([0, -0.001, 0.001, -0.0009, 0.0009, -0.0011, 0.0011]);
      const actual = row(length, 'path/' + i, delta, qty, name);
      if (int(0, 7) === 0) actual.materialCode = 'other';
      rows.push(actual);
      for (let j = 0; j < qty; j++)
        panels.push(panel(length, i + '/' + j, int(0, 4) ? name : 'changed'));
    }
    rows[0].quantity = int(1, 3);
    const shuffledRows = shuffle(rows), shuffledPanels = shuffle(panels);
    for (const ignoreNames of [true, false]) {
      assert.deepStrictEqual(verify(order(shuffledPanels), xml(shuffledRows), {ignoreNames}),
        reference(shuffledPanels, shuffledRows, ignoreNames));
    }
  });
});

test('panel-indexed bores retain every fitting and assembly origin at kitchen scale', () => {
  property('XML kitchen bore index', 6, ({int, shuffle}) => {
    const assemblies = [], fittings = [], rows = [], count = int(16, 24);
    for (let i = 0; i < count; i++) {
      const panels = [], x = i * 600;
      assemblies.push({blockOriginMm:[x, 0, 0], panels});
      for (let j = 0; j < 10; j++) {
        const id = i + '/' + j, length = 400 + j;
        panels.push(panel(length, id));
        const r = row(length, id, int(0, 1) ? 0.0009 : -0.0009);
        rows.push(r);
        r.holes = [15 + i, 110].map(y => {
          fittings.push({assembly:'rigid', bores:[{panelId:id, at:[x + 8, y + 10, 0],
            axis:[0, 0, 1], d:5, t:9, drillMode:2}]});
          return {x:8, y, z:0, dx:0, dy:0, dz:1, type:'Глухое', d:5, t:9};
        });
      }
    }
    const recipe = {assemblies, fittings:shuffle(fittings)};
    const parsed = {panels:shuffle(rows), hardware:[{type:'Фурнитура', quantity:fittings.length}]};
    assert.equal(verify(recipe, parsed).ok, true);
    const bad = parsed.panels[int(0, rows.length - 1)];
    bad.holes[0].t += 0.0011;
    const result = verify(recipe, parsed);
    assert.equal(result.totals.matchedPanels, count * 10 - 1);
    assert.equal(result.issues[0].identity, bad.path);
    assert.match(result.issues[0].details[0], /missing expected bore/);
  });
});
