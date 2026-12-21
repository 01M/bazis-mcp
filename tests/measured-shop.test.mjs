import test from 'node:test';
import assert from 'node:assert/strict';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
function plan(margin,width=760,mode='overlay'){
  const cabinet={panelThicknessMm:16,shelfCount:2,clearHeights:[220,300,316],depthMm:230,
    back:{mode,thicknessMm:8,perimeterInsetMm:margin},
    doors:{mode:'overlay-double',thicknessMm:22,gapMm:2,perimeterGapMm:2,centerGapMm:3}};
  return planMeasured({source:'synthetic',width,height:900,depth:mode==='overlay'?262:254,
    runs:[{id:'a',width,levels:[{id:'b',height:900,cabinet}]}]});
}
const options={frontFacing:'+Z',frontEdgeBand:false};
test('seeded overlay reveals preserve coverage, shelf chain and independent rear readback',()=>{
  let seed=9007;
  for(let i=0;i<20;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const margin=(seed%15000)/1000,width=600+seed%400;
    const {recipe}=compileMeasuredDraftRecipe(plan(margin,width),options);
    const panels=recipe.assemblies[0].panels;
    const rear=panels.find(x=>x.panelId==='back');
    assert.deepEqual(rear.worldMinMm,[margin,margin,0]);
    assert.deepEqual(rear.worldMaxMm,[(width*1000-margin*1000)/1000,(900000-margin*1000)/1000,8]);
    assert.equal(panels.find(x=>x.panelId==='shelf-2').worldMinMm[1],552);
    recipe.assemblies[0].spec.back.perimeterInsetMm=16;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/perimeter/);
  }
  assert.throws(()=>plan(16),/overlap/);
  assert.throws(()=>plan(1,760,'inset'),/overlap/);
});
test('mixed material binding is complete and exact by identity and core',()=>{
  const p=plan(1);
  const panels=compileMeasuredDraftRecipe(p,options).recipe.assemblies[0].panels;
  const materialByPanel=Object.fromEntries(panels.map(x=>[x.identity,{coreMm:x.coreThicknessMm,material:'synthetic '+x.coreThicknessMm}]));
  const compile=()=>compileMeasuredDraftRecipe(p,{...options,materialByPanel});
  for(const x of compile().recipe.assemblies[0].panels)assert.equal(x.material,'synthetic '+x.coreThicknessMm);
  materialByPanel.extra={};
  assert.throws(compile,/Unknown panel/);
  delete materialByPanel.extra;
  materialByPanel['a/b/back'].coreMm=22;
  assert.throws(compile,/material binding/);
  delete materialByPanel['a/b/back'];
  assert.throws(compile,/material binding/);
});
