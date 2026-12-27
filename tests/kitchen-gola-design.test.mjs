import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaCabinet} from '../fixtures/kitchen-gola.mjs';
import {runnerBinding} from '../fixtures/measured-runner-binding.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';

function project() {
  const {heightMm:height,widthMm:width,...cabinet}=golaCabinet();
  return {source:'synthetic channel dimensions',width,height,depth:400,
    runs:[{id:'r',width,levels:[{id:'a',height,cabinet}]}]};
}
const body=m=>m.runs[0].levels[0].cabinet;

test('a separated Gola front requires a named adapter anchored on both parts',()=>{
  const m=project(), front=body(m).drawers[0].front;
  Object.assign(front,{bottomYmm:200,heightMm:232});
  assert.throws(()=>planMeasured(m),/does not overlap/);
  front.adapter={article:'fixture',facadeYmm:210,wallYmm:120};
  const {recipe}=compileMeasuredDraftRecipe(planMeasured(m));
  assert.equal(recipe.attachmentVerified,false);
  assert.equal(validateMeasuredDraftRecipe(recipe),true);
  front.adapter.wallYmm=170;
  assert.throws(()=>planMeasured(m),/adapter/);
});

test('the Gola planner rejects a detached front even when both grip gaps are correct',()=>{
  const m=project(), f=body(m).drawers[0].front;
  function place(y) {
    Object.assign(f,{bottomYmm:y,heightMm:432-y});
    return planMeasured(m);
  }
  place(169.999);
  assert.throws(()=>place(170),/does not overlap/);
  property('Gola drawer wall contact',10,({int})=>assert.throws(()=>place(int(171,410)),/does not overlap/));
});

test('Gola doors and partition use the actual plinth, rail and rear datums after edits',()=>{
  property('section profile chain',18,({int,pick})=>{
    const m=project(), c=body(m), base=int(70,160), drop=int(22,43), moduleId='r/a';
    const frontFacing=pick(['+Z','-Z']);
    delete c.gola.middle;
    delete c.drawers;
    delete c.shelfCount;
    c.plinth={heightMm:base,frontInsetMm:60,sideMode:'under-sides'};
    c.sections=['left','right'].map(id=>({id,openingWidthMm:276,shelfCount:0,
      doors:{mode:'overlay-single-'+id,thicknessMm:18}}));
    const vertical=pick([true,false]);
    if (vertical) c.top.rear={orientation:'vertical',heightMm:94,thicknessMm:16};
    else c.back={mode:'grooved',thicknessMm:4,grooveDepthMm:8,rearOffsetMm:12};
    const gola=structuredClone(c.gola);
    gola.top.frontDropMm=drop;
    gola.top.notchHeightMm=58;
    const result=editMeasuredProject(m,[{op:'setGola',moduleId,gola}],{frontFacing});
    assert.ok(result.ok);
    assert.equal(result.diff.grooves.changed.length,3);
    assert.equal(c.gola.top.notchHeightMm,56);
    const {panels}=result.recipe.assemblies[0];
    assert.deepEqual(panels.filter(p=>p.role==='door').map(p=>p.faceSizeMm),
      [[296,898-base-drop,18],[296,898-base-drop,18]]);
    const part=panels.find(p=>p.role==='partition'), cut=part.grooves[0];
    assert.equal(cut.sign,'GOLA-L-'+(826-base)+'-42-25-16-X'+(frontFacing==='+Z'?339:0));
    assert.equal(cut.worldMinMm[1],842);
    assert.equal(cut.worldMaxMm[1],884);
    const side=panels.find(p=>p.role==='side');
    assert.equal(side.grooves.length,vertical?1:2);
    assert.equal(side.grooves.find(c=>c.through).widthMm,58);
    if (!vertical) {
      const drift=structuredClone(result.recipe);
      const rear=drift.assemblies[0].panels.find(p=>p.role==='side').grooves.find(g=>!g.through);
      rear.centerMm+=int(1,9);
      assert.throws(()=>validateMeasuredDraftRecipe(drift),/groove datum/);
    }
    const reset=editMeasuredProject(result.measured,[{op:'setGola',moduleId,gola:null}],{frontFacing});
    assert.equal(reset.diff.grooves.removed.length,3);
    const moved=structuredClone(result.recipe), stock=moved.assemblies[0].panels.find(p=>p.role==='partition');
    stock.worldMinMm[0]+=1;
    stock.worldMaxMm[0]+=1;
    stock.panelOriginMm[0]+=1;
    stock.grooves[0].worldMinMm[0]+=1;
    stock.grooves[0].worldMaxMm[0]+=1;
    assert.throws(()=>validateMeasuredDraftRecipe(moved),/carrier frame/);
    cut.worldMaxMm[1]++;
    assert.throws(()=>validateMeasuredDraftRecipe(result.recipe),/Gola/);
  });
});

test('Gola and synthetic MOVENTO retain actual drawer fronts and reject unmachinable profiles',()=>{
  for (const frontFacing of ['-Z','+Z']) {
    const m=project();
    m.hardwareBindings=[runnerBinding(350),{...runnerBinding(350),id:'upper',panelId:'r/a/u-bottom'}];
    const {ok,recipe}=compileMeasuredDraftRecipe(planMeasured(m,{frontFacing}));
    assert.equal(ok,true);
    assert.equal(recipe.totals.calculatedHoles,8);
    assert.equal(recipe.totals.grooves,4);
    for (const change of [
      c=>c.drawers[1].boxBottomYmm=475,
      c=>c.drawers[0].front.heightMm++,
      c=>c.top.front.insetMm=24,
      c=>c.gola.middle[0].centerYmm++,
      c=>c.gola.middle[0].notchHeightMm=70.001,
      c=>c.gola.top.notchDepthMm=20,
      c=>c.gola.top.frontDropMm=2,
      c=>c.gola.middle.push({...c.gola.middle[0]}),
      c=>delete c.top
    ]) {
      const bad=structuredClone(m);
      change(body(bad));
      assert.throws(()=>planMeasured(bad,{frontFacing}),/Gola/);
    }
    const noPin=structuredClone(m);
    body(noPin).gola.top.catalogId='unconfirmed';
    assert.throws(()=>planMeasured(noPin,{frontFacing}),/catalogId/);
  }
});

test('a middle-only grip does not change a solid roof or the upper facade',()=>{
  const m=project(), c=body(m);
  delete c.gola.top;
  delete c.top;
  c.drawers[1].front.heightMm=430;
  const {recipe,ok}=compileMeasuredDraftRecipe(planMeasured(m));
  assert.ok(ok);
  assert.equal(recipe.totals.grooves,2);
  const {panels}=recipe.assemblies[0];
  assert.equal(panels.find(p=>p.panelId==='u-facade').worldMaxMm[1],898);
  assert.equal(panels.find(p=>p.role==='top').grooves,undefined);
});
