import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';

// Literal parsed rows, independent of the draft builder and XML projection code.
function sample() {
  const panel = { identity:'a/p', name:'P', material:'M', faceSizeMm:[200,100,16],
    coreThicknessMm:16, finishedThicknessMm:16, panelOriginMm:[0,0,0], localX:[1,0,0], localY:[0,1,0], localZ:[0,0,1] };
  const row = { name:'P', quantity:1, position:'7', material:'M', rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
    finishedLengthMm:200, finishedWidthMm:100, cutLengthMm:200, cutWidthMm:100 };
  const recipe = { assemblies:[{blockOriginMm:[0,0,0], panels:[panel]}] };
  const xml = { panels:[row], hardware:[] };
  return { panel, row, recipe, verify: receipt => verifyMeasuredXmlAgainstRecipe(recipe, xml, {receipt}) };
}

test('XML core and band articles survive grouping independently of display names', () => {
  function check(core, edge, copies) {
    const { panel, row, recipe, verify } = sample();
    panel.material = 'M\r' + core;
    panel.bands = [{edge:'left', material:'PVC\r'+edge, lengthMm:100, widthMm:16, thicknessMm:1, clipPanel:true}];
    row.cutLengthMm = 199;
    row.materialCode = core;
    row.bands = [{material:'PVC', code:edge, lengthMm:100, widthMm:16, thicknessMm:1, clipPanel:true}];
    recipe.numbering = {comparePanelNames:false};
    for (let i=1; i<copies; i++) recipe.assemblies[0].panels.push({...panel,identity:'a/p'+i});
    row.quantity = copies;
    assert.equal(verify().ok, true);
    for (const [target, field] of [[row,'materialCode'],[row.bands[0],'code']]) {
      const original = target[field];
      for (const wrong of ['other', '', undefined]) {
        target[field] = wrong;
        assert.equal(verify().ok, false, field + ' ' + wrong);
      }
      target[field] = original;
      target.material += '\nforeign';
      assert.equal(verify().ok, false);
      target.material = target.material.split('\n')[0];
    }
  }
  check('A','B',1);
  property('xml-core-edge-pins', 32, r => check('M'+r.int(1,999),'E'+r.int(1,999),r.int(2,5)));
});

test('XML mitres cannot disappear or reverse while retaining the same name', () => {
  function check(axis, high, count) {
    const { panel, row, verify } = sample();
    const sign = high ? 'M45H' : 'M45L', opposite = high ? 'M45L' : 'M45H';
    panel.mitreCuts = Array.from({length:count}, (_,i) => ({axis, max:i===1, high, name:'Запил 45°', sign}));
    const cut = {name:'Запил 45°', sign, type:'0', quantity:count, lengthMm:axis ? 202 : 102, widthMm:0, depthMm:0};
    row.grooves = [cut];
    const baseline = verify();
    assert.equal(baseline.ok, true);
    row.grooves = [];
    assert.equal(verify().ok, false);
    for (const patch of [{sign:opposite}, {name:'Паз'}, {quantity:count+1}, {type:'Паз'}]) {
      row.grooves = [{...cut, ...patch}];
      assert.equal(verify().ok, false, JSON.stringify(patch));
    }
    assert.equal(baseline.mitreGeometryVerified, false);
  }
  check(1,true,1);
  property('xml-mitre-identity', 32, r => check(r.int(0,1),r.pick([true,false]),r.int(1,2)));
});

test('XML dimensioned grooves require both identifying fields', () => {
  function check(widthMm, depthMm) {
    const { panel, row, verify } = sample();
    const name = 'Паз под заднюю стенку', sign = 'П'+widthMm+'x'+depthMm;
    panel.grooves = [{name, sign, startMm:0, endMm:200, widthMm, depthMm, axis:0, centerMm:90, highFace:true}];
    const cut = {name, sign, type:'Паз', quantity:1, lengthMm:200, widthMm, depthMm};
    row.grooves = [cut];
    assert.equal(verify().ok, true);
    for (const patch of [{sign:'П9x9'}, {name:'Запил 45°'}, {name:''}, {sign:''}]) {
      row.grooves = [{...cut, ...patch}];
      assert.equal(verify().ok, false, JSON.stringify(patch));
    }
  }
  check(4,8);
  property('xml-groove-identity', 32, r => check(r.int(3,6),r.int(3,10)));
});

test('XML supplied receipt cannot lose or overwrite semantic identity', () => {
  function check(copies, position) {
    const { panel, row, recipe, verify } = sample();
    const panels = recipe.assemblies[0].panels;
    for (let i=1; i<copies; i++) panels.push({...panel,identity:'a/p'+i});
    row.quantity = copies;
    row.position = position;
    const pins = panels.map(p => ({identity:p.identity, articlePosition:position}));
    const withPins = entries => verify({ inspection:{assemblies:[{panels:entries}]} });
    assert.equal(verify().ok, true);
    assert.equal(withPins(pins).ok, true); // shared ArtPos is legal for grouped copies
    assert.equal(withPins([{...pins[0], articlePosition:'stale'},...pins]).ok, false);
    assert.equal(withPins(pins.slice(1)).ok, false);
    assert.equal(withPins([{...pins[0], identity:'other'},...pins]).ok, false);
    assert.equal(withPins([{...pins[0], articlePosition:' '},...pins.slice(1)]).ok, false);
    assert.equal(verify({}).ok, false);
    recipe.projectId = 'current';
    const inspection = {assemblies:[{panels:pins}]};
    assert.equal(verify({projectId:'current',inspection}).ok, true);
    assert.equal(verify({projectId:'other',inspection}).ok, false);
    panels.push({...panel});
    row.quantity++;
    assert.equal(verify().ok, false);
  }
  check(1,'7');
  property('xml-receipt-pins', 32, r => check(r.int(2,5),String(r.int(1,999))));
});
