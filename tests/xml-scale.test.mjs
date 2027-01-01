import assert from 'node:assert/strict';
import test from 'node:test';
import {property} from '../fixtures/property.mjs';
import {parsedPiece} from '../fixtures/specification-xml.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';

const panel = (length, identity, name = 'shelf') => ({
  name, identity, material:'MDF\rABC', faceSizeMm:[length, 250, 16], coreThicknessMm:16, finishedThicknessMm:16,
  panelOriginMm:[0, 10, 0], localX:[1, 0, 0], localY:[0, 1, 0], localZ:[0, 0, 1]
});
const row = (length, path, delta = 0, quantity = 1, name = 'shelf') => ({
  path, name, quantity, material:'MDF', materialCode:'ABC', rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
  cutLengthMm:length, finishedLengthMm:length + delta, finishedWidthMm:250, cutWidthMm:250
});
const order = panels => ({assemblies:[{blockOriginMm:[0, 0, 0], panels}]});
const xml = panels => ({panels, hardware:[]});

test('XML dimensions and both index bounds include one micrometre without snapping finer rows', () => {
  const check = (length, step) => {
    const p = panel(length, 'p');
    for (const key of ['finishedLengthMm','cutLengthMm','finishedWidthMm','cutWidthMm','thicknessMm']) {
      const actual = row(length, 'p');
      // Express the offset in tenths of a micrometre, independently of the comparator.
      actual[key] = (Math.round(actual[key]*10000) + step)/10000;
      const result = verify(order([p]), xml([actual]));
      assert.equal(result.ok, Math.abs(step) <= 10, key + ' ' + actual[key]);
      assert.equal(result.totals.matchedPanels, Number(result.ok));
      if (!result.ok) assert.equal(result.issues[0].details.length, 1);
    }
  };
  for (const step of [-11,-10,-9,9,10,11]) check(200, step);
  property('XML closed dimension limits', 24, ({int,pick}) =>
    check(int(100000,2500000)/1000, pick([-11,-10,-9,9,10,11])));
  const p = panel(200, 'p'), actual = row(200,'p');
  for (const value of ['199,9989999999','200,0010000001']) {
    actual.finishedLengthMm = value;
    assert.equal(verify(order([p]), xml([actual])).ok, false);
  }
});

test('XML bore tolerance is invariant under translated decimal datums', () => {
  function check(block, origin) {
    const p = panel(200, 'p'), actual = row(200,'p');
    const recipe = order([p]);
    recipe.assemblies[0].blockOriginMm[0] = block/1000;
    p.panelOriginMm[0] = origin/1000;
    recipe.fittings = [{assembly:'rigid',bores:[{panelId:'p',at:[(block+origin+8100)/1000,160,0],
      axis:[0,0,1],d:5,t:9,drillMode:2}]}];
    for (const step of [-11,-10,-9,9,10,11]) {
      actual.holes = [{x:(81000+step)/10000,y:150,z:0,dx:0,dy:0,dz:1,type:'Глухое',d:5,t:9}];
      const result = verify(recipe,{panels:[actual],hardware:[parsedPiece('Фурнитура','PIN')]});
      assert.equal(result.ok,Math.abs(step)<=10,JSON.stringify(result.issues));
    }
  }
  check(800000,0);
  property('XML translated bore',16,({int})=>check(int(-2000000,2000000),int(-400000,400000)));
});

test('XML grooves retain closed 50 and 1 micrometre limits on all three dimensions', () => {
  const check = (length, through, step) => {
    const p = panel(600, 'p'), actual = row(600,'p');
    const g = {sign:'A', name:'slot', widthMm:4, depthMm:8};
    p.grooves = [{...g, through, startMm:10, endMm:length+10}];
    const cut = {...g, type:'0', lengthMm:length};
    for (const key of ['lengthMm','widthMm','depthMm']) {
      const value = (cut[key]*10000 + step)/10000;
      actual.grooves = [{...cut, [key]:value}];
      const result = verify(order([p]), xml([actual]));
      assert.equal(result.ok, Math.abs(step) <= (through ? 10 : 500), key + ' ' + value);
      if (!result.ok) assert.match(result.issues[0].details[0], /missing expected groove/);
    }
  };
  for (const sign of [-1,1]) {
    for (const step of [490,499,500,501,510]) check(200,false,sign*step);
    for (const step of [9,10,11]) check(200,true,sign*step);
  }
  property('XML groove limits', 32, ({int,pick}) => {
    const through = pick([true,false]);
    check(int(100,480),through,pick([-1,1])*((through ? 10 : 500)+int(-1,1)));
  });
});

test('XML machining totals include mitres and multiply grouped grooves by panel quantity', () => {
  const check = (count, qty) => {
    const mitre = {name:'Bevel',sign:'M45'}, slot = {name:'Slot',sign:'G4',widthMm:4,depthMm:8};
    const panels = Array.from({length:count}, (_,i) => ({
      ...panel(400,String(i)), mitreCuts:[mitre],
      grooves:Array.from({length:qty}, (_,j) => ({...slot,centerMm:10+j*10,startMm:0,endMm:200}))
    }));
    const actual = row(400,'group',0,count);
    actual.grooves = [{...mitre,type:'0',lengthMm:400,widthMm:0,depthMm:0},
      {...slot,type:'Паз',lengthMm:200,quantity:String(qty)}];
    const result = verify(order(panels),xml([actual]));
    assert.deepEqual(result.issues, []);
    assert.equal(result.mitreGeometryVerified,false);
    assert.equal(result.totals.expectedGrooves, count*(1+qty));
    assert.equal(result.totals.xmlGrooves, count*(1+qty));
    actual.grooves[1].quantity = qty-1;
    const missing = verify(order(panels),xml([actual]));
    assert.equal(missing.ok,false);
    assert.equal(missing.totals.xmlGrooves,count*qty);
  };
  check(1,2);
  property('XML machining multiplicity', 16, ({int}) => check(int(1,5),int(2,8)));
});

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
  const bind = rows.some(r => r.identity !== undefined);
  const slots = rows.flatMap(r => Array.from({length:r.quantity}, (_, i) =>
    ({r, reserved:bind && i === 0}))).slice(0, panels.length);
  // The generated rows use at most four decimal places in millimetres.
  const tenthsUm = mm => Math.round(mm*10000);
  function compare(p, r) {
    const errors = [], width = p.faceSizeMm[0];
    if (!ignoreNames && p.name !== r.name) errors.push(`name ${r.name} !== ${p.name}`);
    if (r.materialCode !== 'ABC') errors.push('missing or conflicting panel material article');
    if (Math.abs(tenthsUm(width) - tenthsUm(r.finishedLengthMm)) > 10)
      errors.push(`finished size [${r.finishedLengthMm},250] !== [${width},250]`);
    if (Math.abs(tenthsUm(width) - tenthsUm(r.cutLengthMm)) > 10)
      errors.push(`cut size [${r.cutLengthMm},250] !== [${width},250]`);
    return errors;
  }
  const assigned = new Map(), issues = [];
  const xmlPanels = rows.reduce((n, r) => n + r.quantity, 0);
  if (xmlPanels !== panels.length)
    issues.push({code:'PANEL_COUNT_MISMATCH', expected:panels.length, actual:xmlPanels});
  function place(p, seen) {
    return slots.some(({r, reserved}, j) => {
      if (seen.has(j) || compare(p, r).length) return false;
      if (reserved && (r.identity !== p.identity || r.name !== p.name ||
          (r.designation && p.designation !== r.designation))) return false;
      seen.add(j);
      if (assigned.has(j) && !place(assigned.get(j), seen)) return false;
      assigned.set(j, p);
      return true;
    });
  }
  const missing = panels.filter(p => !place(p, new Set()));
  const spare = slots.filter((_, j) => !assigned.has(j)).map(slot => slot.r);
  for (const p of missing) {
    const r = spare.find(r => r.name === p.name) ?? spare[0];
    const details = r ? compare(p, r) : ['missing XML panel'];
    if (bind && !details.length)
      details.push('Missing, conflicting or reused XML representative identity, name or designation');
    issues.push({code:'PANEL_MISMATCH', identity:p.identity, path:r?.path, details});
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

test('grouped XML reserves the first slot and reassigns contested rows in XML order', () => {
  const check = (panels, rows, ignoreNames = false) => {
    const actual = verify(order(panels), xml(rows), {ignoreNames});
    assert.deepStrictEqual(actual, reference(panels, rows, ignoreNames));
    return actual.ok;
  };
  const shelves = ['a', 'b', 'c', 'd'].map(id => panel(400, id));
  const late = {...row(400, ['one'], 0, 4), identity:'d'};
  assert.equal(check(shelves, [late]), true);
  assert.equal(check(shelves, [{...late, identity:'absent'}]), false);
  assert.equal(check(shelves, [{...late, designation:'wrong'}]), false);
  // The second panel needs the first row. Its current occupant must move.
  assert.equal(check([panel(400, 'flexible'), panel(399.999, 'fixed')],
    [row(400, 'left'), row(400.001, 'right')]), true);
  // A greedy prefix leaves "low" free. A full replay must report "high".
  assert.equal(check([panel(400, 'first'), panel(400.001, 'second'), panel(500, 'missing')],
    [row(400, 'middle'), row(399.999, 'low'), row(400.001, 'high')]), false);
  const pair = [{...row(400, ['one'], 0, 2), identity:'a'},
    {...row(400, ['two'], 0, 2), identity:'b'}];
  assert.equal(check(shelves, pair), true);
  assert.equal(check(shelves, [pair[0], {...pair[1], identity:'a'}]), false);
  property('XML named groups vs expanded slots', 100, ({int, pick, shuffle}) => {
    const panels = [], rows = [];
    const count = int(1, 5);
    for (let i = 0; i < count; i++) {
      const length = pick([400, 400.001, 600 + i]), qty = int(1, 4);
      const name = pick(['shelf', 'drawer']);
      const members = Array.from({length:qty}, (_, j) =>
        ({...panel(length, i + '/' + j, name), designation:'piece-' + j}));
      const rep = pick(members);
      panels.push(...members);
      rows.push({...row(length, ['part', String(i)], 0, qty, name),
        identity:pick([rep.identity, rep.identity, '0/0', 'absent']),
        designation:pick([rep.designation, undefined, 'stale'])});
    }
    if (int(0, 1)) rows[0].quantity = int(1, 4);
    if (int(0, 1)) pick(panels).name = 'renamed';
    const mixed = shuffle(panels), grouped = shuffle(rows);
    for (const ignoreNames of [true, false]) check(mixed, grouped, ignoreNames);
  });
});

test('grouped XML checks every member at the 1024-panel recipe limit', () => {
  const panels = Array.from({length:1024}, (_, i) => panel(400, String(i)));
  const recipe = order(panels);
  const grouped = xml([{...row(400, ['all'], 0, 1024), identity:'1023'}]);
  assert.equal(verify(recipe, grouped).ok, true);
  panels[1022].faceSizeMm[0] = 400.0011;
  const wrong = verify(recipe, grouped);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.totals.matchedPanels, 1023);
  assert.equal(wrong.issues[0].identity, '1022');
});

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
    const parsed = {panels:shuffle(rows), hardware:[parsedPiece('Фурнитура','PIN',fittings.length)]};
    assert.equal(verify(recipe, parsed).ok, true);
    const bad = parsed.panels[int(0, rows.length - 1)];
    bad.holes[0].t += 0.0011;
    const result = verify(recipe, parsed);
    assert.equal(result.totals.matchedPanels, count * 10 - 1);
    assert.equal(result.issues[0].identity, bad.path);
    assert.match(result.issues[0].details[0], /missing expected bore/);
  });
});
