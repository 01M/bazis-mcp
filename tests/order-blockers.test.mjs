import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {orderBlockers} from '../scripts/Run-Order.mjs';

test('order checks retain independent blockers even when the design passes',()=>{
  function exercise(width,height,depth) {
    const plan={source:'synthetic',width,height,depth,transfer:[makeAssemblyTransfer({
      id:'u',widthMm:width,heightMm:height,depthMm:depth})]};
    const options={materialName:'Sheet\rS16',frontEdgeBand:null};
    const compiled={plan,options,...compileMeasuredDraftRecipe(plan,options)};
    assert.ok(compiled.verdict.ok);
    const drawings={verification:{ok:true}};
    const check=(input=compiled,pins=[])=>orderBlockers(input,drawings,pins).map(b=>b.code);
    const base=['CONTACTS','NATIVE_RECIPE'];
    compiled.materialCatalogReport={ok:true,materialCatalogVerified:false};
    assert.deepEqual(check(),['MATERIAL_CATALOG',...base]);
    compiled.materialCatalogReport.materialCatalogVerified=true;
    assert.deepEqual(check(),base);
    assert.deepEqual(check({...compiled,options:{}}),['MATERIALS',...base]);
    assert.deepEqual(check(compiled,[{}]),[...base,'FITTING_FILES']);
    for (const field of ['verdict','compliance','kinematics'])
      assert.deepEqual(check({...compiled,[field]:{ok:false}}),['DESIGN',...base]);
    drawings.verification.ok=false;
    drawings.siteFit={status:'blocked'};
    assert.deepEqual(check(),[...base,'DRAWINGS','SITE']);
  }
  exercise(650,810,390);
  property('unresolved full-order contacts survive passing design verdicts',8,({int})=>
    exercise(int(500,700),int(720,840),int(320,430)));
});
