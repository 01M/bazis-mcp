import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {fittingSite} from '../fixtures/measured-fittings.mjs';

function kitchen(n,width,cabinet) {
  return {source:'synthetic kitchen',width:n*width,height:800,depth:400,
    runs:Array.from({length:n},(_,i)=>({id:'r'+i,width,levels:[{id:'body',height:800,cabinet}]}))};
}

test('three drawers per unit keep all six moving panels in a 24 module kitchen',()=>{
  const drawers=[0,1,2].map(i=>({
    id:'box'+i,runner:'blum-movento-760h',nominalLengthMm:350,boxBottomYmm:30+250*i,
    boxHeightMm:140,sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:16,bottomRecessMm:13,
    front:{mode:'overlay',bottomYmm:2+250*i,heightMm:220,thicknessMm:24,gapMm:2,perimeterGapMm:2}
  }));
  const input=kitchen(24,600,{panelThicknessMm:16,shelfCount:0,depthMm:374,back:{mode:'inset',thicknessMm:10},drawers});
  const {recipe,kinematics}=compileMeasuredDraftRecipe(planMeasured(input),{animateOpenings:true});
  assert.equal(recipe.totals.panels,552);
  assert.equal(recipe.totals.animatedBlocks,72);
  assert.deepEqual(kinematics.conflicts,[]);
  for(const asm of recipe.assemblies) for(const block of asm.animatedBlocks) assert.equal(block.panelIdentities.length,6);
});

test('large measured kitchens retain every support binding and pinned bore',()=>{
  function exercise(n,width,frontFacing) {
    const input=kitchen(n,width,{panelThicknessMm:16,shelfCount:6,depthMm:382,doors:'overlay-double16'});
    input.hardwareBindings=input.runs.flatMap(({id})=>Array.from({length:6},(_,i)=>({
      id:id+'s'+i,article:'FLIPPER',panelId:id+'/body/shelf-'+(i+1),catalogId:'support',sha256:'b'.repeat(64)
    })));
    const {recipe}=compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}),{frontFacing});
    assert.equal(recipe.totals.panels,12*n);
    assert.equal(recipe.hardwareBindings.length,n*6);
    assert.equal(recipe.fittings.length,24*n);
    assert.equal(new Set(recipe.fittings.map(f=>f.id)).size,24*n);
    assert.equal(recipe.totals.calculatedHoles,recipe.fittings.reduce((n,f)=>n+f.bores.length,0));
    assert.equal(validateMeasuredDraftRecipe(recipe),true);
    for(const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
      assert.equal(recipe[key],false);
    recipe.fittings.at(-1).sha256='0'.repeat(64);
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/pin|binding/);
  }
  exercise(24,600,'+Z');
  property('full support inventory across kitchen sizes',3,r=>exercise(r.int(16,24),r.int(550,800),r.pick(['+Z','-Z'])));
});

test('measured input admits the bounded manual fitting inventory',()=>{
  const input=kitchen(1,600,{panelThicknessMm:16,shelfCount:1,depthMm:400});
  input.fittings=Array.from({length:2048},(_,i)=>({...fittingSite(),id:'site'+i}));
  assert.equal(planMeasured(input).fittings.length,2048);
  input.fittings.push({...fittingSite(),id:'overflow'});
  assert.throws(()=>planMeasured(input),/2048/);
});
