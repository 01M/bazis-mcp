import test from 'node:test';
import assert from 'node:assert/strict';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {property} from '../fixtures/property.mjs';

test('shared partition leaves have distinct animated carriers and collide when opened together',()=>{
  property('section leaves',12,({int})=>{
    const w=int(350,480), width=48+w+420;
    const sections=['a','b'].map((id,i)=>({id,openingWidthMm:i?420:w,shelfCount:0,
      doors:{mode:i?'overlay-double':'overlay-single-right',thicknessMm:16}}));
    const p=planMeasured({source:'synthetic',width,height:800,depth:418,runs:[{id:'one',width,
      levels:[{id:'body',height:800,cabinet:{panelThicknessMm:16,depthMm:400,sections}}]}]});
    const {recipe,kinematics}=compileMeasuredDraftRecipe(p,{animateOpenings:true,kinematics:{},frontEdgeBand:{thicknessMm:1}});
    const a=recipe.assemblies[0];
    assert.deepEqual(a.animatedBlocks.map(b=>b.salonType),['doorRight','doorLeft','doorRight']);
    const doors=a.panels.filter(d=>d.panelId.startsWith('door-'));
    assert.equal(doors[0].worldMaxMm[0],w+22);
    assert.equal(doors[1].worldMinMm[0],w+26);
    assert.ok(doors.every(d=>d.bands.length===4));
    assert.ok(kinematics.conflicts.some(c=>c.kind==='door-vs-door'));
  });
});

test('adjacent drawer and right hinge share the front envelope but conflict in motion',()=>{
  const sections=[{id:'a',openingWidthMm:400,shelfCount:0,doors:{mode:'overlay-single-right',thicknessMm:16}},
    {id:'b',openingWidthMm:400,shelfCount:0,drawers:[{id:'d',runner:'blum-movento-760h',nominalLengthMm:350,
      boxBottomYmm:30,boxHeightMm:140,sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:10,bottomRecessMm:13,
      front:{mode:'overlay',heightMm:200,bottomYmm:2,thicknessMm:16}}]}];
  const p=planMeasured({source:'synthetic',width:848,height:800,depth:418,runs:[{id:'one',width:848,
    levels:[{id:'body',height:800,cabinet:{panelThicknessMm:16,depthMm:400,sections}}]}]});
  const result=compileMeasuredDraftRecipe(p,{animateOpenings:true,kinematics:{},frontFacing:'+Z'});
  assert.ok(result.kinematics.conflicts.some(c=>c.kind==='door-vs-drawer'));
  assert.throws(()=>compileMeasuredDraftRecipe(p,{kinematics:{enforce:true}}),/kinematics conflict/);
});
