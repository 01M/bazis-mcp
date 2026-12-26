import test from 'node:test';
import assert from 'node:assert/strict';
import {compactMeasuredResult as compact} from '../scripts/measured-compact.mjs';
import {property} from '../fixtures/property.mjs';

const projectId = 'measured-' + 'c'.repeat(32);
const recipe = {projectId, totals:{panels:7, calculatedHoles:28}, frontFacing:'+Z'};
const design = {ok:true, status:'complete', partial:false, complianceOk:true, kinematicsOk:true, zones:[], issues:[]};
const flags = ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'];

test('compact output never substitutes a design verdict for failed drawing evidence', () => {
  const input = {ok:false, recipe, verdict:design,
    verification:{ok:false, sheetCount:12, issues:[{code:'PANEL_SHEET_BORES_MISMATCH',
      sheetNumber:9, identity:'a/body/left', expectedCount:6, actualCount:5}]}};
  const result = compact(input);
  assert.equal(result.ok,false);
  assert.equal(result.verdict.ok,true);
  assert.equal(result.summary.verification.ok,false);
  assert.deepEqual(result.discrepancies,[{path:'verification.issues[0]',code:'PANEL_SHEET_BORES_MISMATCH',
    identity:'a/body/left', sheetNumber:9, expectedCount:6, actualCount:5}]);
  for (const k of flags) assert.equal(result[k],false);
  const old = compact({...input,verdict:null});
  assert.equal(old.verdict,null);
  assert.equal(old.openQuestions[0].code,'MISSING_DESIGN_VERDICT');
});

test('compact output reports the signed residual, both collision ids and exact change counts', () => {
  const id = 'a/body/check/opening';
  const ids = ['a/body/door-left','b/body/door-right'];
  const group = {added:[{}],removed:[{},{}],changed:[{},{},{}],unchanged:[]};
  const output = compact({ok:false,recipe, verdict:{...design,ok:false,status:'blocked',kinematicsOk:false,
    issues:[{code:'overrun',id},{code:'door-vs-door',ids}]},
    constraints:[{id,axis:'width',residualMm:-2.125,source:'private survey'}],
    diff:{panels:group,hardware:group,grooves:group,holes:group}});
  assert.deepEqual(output.discrepancies,[
    {path:'verdict.issues[0]',code:'overrun',id,axis:'width',residualMm:-2.125},
    {path:'verdict.issues[1]',code:'door-vs-door',ids}
  ]);
  assert.deepEqual(output.summary.diff.holes,{added:1,removed:2,changed:3,unchanged:0});
  assert.equal(output.verdict.kinematicsOk,false);
  assert.equal(output.summary.totals.calculatedHoles,28);
});

test('compact output distinguishes provisional stock and unresolved work from approval', () => {
  const output = compact({ok:false,recipe,verdict:{...design,ok:false,status:'partial',partial:true,
    zones:[{id:'a',status:'reserved'},{id:'b',status:'previewOnly'},{id:'c',status:'unresolved'}]},
    materialCatalogReport:{ok:true,matchLevel:'partial',materialCatalogVerified:false,issues:[],
      provisionalMatches:[{targetId:'a/body/top',reasons:['CATALOG_THICKNESS_MISSING']}]}});
  assert.equal(output.summary.catalog.materialCatalogVerified,false);
  assert.equal(output.verdict.partial,true);
  assert.deepEqual(output.openQuestions.map(q=>q.code),['previewOnly','unresolved','PROVISIONAL_MATERIAL']);
  assert.deepEqual(output.openQuestions[2].reasons,['CATALOG_THICKNESS_MISSING']);
  assert.equal(output.openQuestions[2].targetId,'a/body/top');
  assert.equal(output.truncated,false);
});

test('compact output bounds long diagnostics and counts every omitted record', () => {
  const check = (questions, errors, long) => {
    const id = long ? 'д'.repeat(410) : 'body';
    const input = {ok:false,recipe:{...recipe,extra:'private',totals:{...recipe.totals,extra:'private'}},
      verdict:{...design,ok:false,status:'blocked',extra:'private',
        issues:Array.from({length:errors},()=>({code:'outsideRange',id,source:'private'})),
        zones:Array.from({length:questions},()=>({id,status:'unresolved',issues:['private']}))}};
    const before = structuredClone(input), result = compact(input);
    assert.deepEqual(input,before);
    for (const [name,n] of [['openQuestions',questions],['discrepancies',errors]]) {
      assert.equal(result[name].length,Math.min(8,n));
      assert.equal(result.omitted[name],Math.max(0,n-8));
      assert.equal(result[name].length + result.omitted[name],n);
    }
    assert.equal(result.truncated,long || questions>8 || errors>8);
    assert.equal(result.verdict.issueCount,errors);
    assert.equal(result.summary.zones.unresolved,questions);
    assert.equal(result.ok,false);
    assert.ok(Buffer.byteLength(JSON.stringify(result))<12288);
    assert.doesNotMatch(JSON.stringify(result),/private/);
    if (long) {
      assert.equal(result.discrepancies[0].truncated,true);
      assert.equal(result.discrepancies[0].id,undefined);
      assert.equal(result.discrepancies[0].path,'verdict.issues[0]');
    }
  };
  check(9,10,false);
  check(1,1,true);
  property('compact-counts-and-identities',40,({int,pick})=>check(int(1,40),int(1,40),pick([true,false])));
});
