import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {syntheticAcceptancePins,legacyAcceptancePins} from '../fixtures/resident-acceptance.mjs';
import {buildResidentAcceptanceCases as build} from '../scripts/resident-acceptance-recipes.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

function compile({measured,frontFacing}) {
  const plan=planMeasured(JSON.parse(JSON.stringify(measured)),{frontFacing});
  const result=compileMeasuredDraftRecipe(plan,{frontFacing,animateOpenings:true,
    frontEdgeBand:{thicknessMm:1,material:'SAMPLE BAND'}});
  assert.equal(result.ok,true);
  const recipe=JSON.parse(JSON.stringify(result.recipe));
  validateMeasuredDraftRecipe(recipe);
  for (const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
    assert.equal(recipe[key],false);
  return recipe;
}

test('grouped acceptance preserves the sink survey and moves each calibrated mount with its own carrier',()=>{
  const pins=syntheticAcceptancePins(), saved=structuredClone(pins);
  const {cases,omitted}=build(pins);
  assert.deepEqual(pins,saved);
  assert.deepEqual(omitted,['tipBottom','tipSide']);
  assert.deepEqual(cases.map(c=>c.id),['built-in','resize-sections','resize-bottom',
    'resize-350','resize-400','corner-left','corner-right']);
  const [sink,sections,bottom,short,long]=cases.slice(0,5).map(compile);
  const panels=sink.assemblies[0].panels;
  assert.deepEqual(panels.filter(p=>p.role==='filler').map(p=>p.panelId),['filler-left','filler-right']);
  assert.deepEqual(panels.flatMap(p=>p.grooves??[]).map(g=>[g.sign,g.through,g.worldMinMm,g.worldMaxMm]),[
    ['RECT-sink-150-110-400-350-16',true,[177,846,155],[577,862,505]],
    ['RECT-sink-150-110-400-350-38',true,[177,862,155],[577,900,505]]
  ]);
  const site=(recipe,id)=>recipe.fittings.find(f=>f.id===id);
  assert.deepEqual(site(sections,'right-top').position,[904,720,454]);
  assert.deepEqual(site(sections,'flipper-left-front').panelIds,
    ['one/base/partition-1','one/base/section-b-shelf-1']);
  assert.deepEqual(site(sections,'pad-right-front').position,[904,8,402]);
  assert.deepEqual(site(sections,'target-right-rear').position,[904,804,60]);
  assert.deepEqual(site(bottom,'hinge70-middle').bores[0].at,[22.5,480,448]);
  const reverse=compile({...cases[2],frontFacing:'-Z'});
  assert.deepEqual(site(reverse,'hinge70-middle').bores[0].at,[22.5,480,22]);
  for (const [recipe,y,front,rear] of [[short,64,342,122],[long,67,58,314]]) {
    assert.deepEqual(site(recipe,'rail').bores.map(b=>b.at),
      [[16,y,front],[16,y,rear],[604,y,front],[604,y,rear]]);
  }
  for (const {resize} of cases.slice(1,5)) {
    assert.equal(resize.to.width-resize.from.width,20);
    assert.ok(resize.movedSites.length && resize.movedBores.length);
  }
});

test('historical magnetic coordinates still resize but cannot bypass air or overlay admission',()=>{
  const old=legacyAcceptancePins(), current=syntheticAcceptancePins();
  assert.throws(()=>build(old),/resize-bottom.*HINGE_ADJUSTMENT_EXHAUSTED.*EJECTOR_GAP_TOO_SMALL/);
  assert.throws(()=>build({...current,hinge70:old.hinge70}),/resize-bottom.*HINGE_ADJUSTMENT_EXHAUSTED/);
  for (const side of [false,true]) {
    const key=side?'tipSide':'tipBottom',frontFacing=side?'-Z':'+Z';
    const name=side?'resize-side':'resize-bottom';
    assert.throws(()=>build({...current,[key]:old[key]}),new RegExp(name+'.*EJECTOR_GAP_TOO_SMALL'));
    const panelId='one/base/door-left';
    const measured={source:'synthetic legacy pin',width:520,height:900,depth:450,
      runs:[{id:'one',width:520,levels:[{id:'base',height:900,cabinet:{depthMm:426,panelThicknessMm:16,
        shelfCount:0,doors:{mode:'overlay-single-left',thicknessMm:22}}}]}],
      hardwareBindings:[{...old.hinge70,id:'hinge70',panelId},
        {...old[key],id:key,panelId,bodyPanelId:'one/base/'+(side?'side-right':'bottom')}]};
    const result=editMeasuredProject(measured,[{op:'resize',moduleId:'one/base',width:540,height:960,depth:470}],
      {frontFacing});
    const at=id=>result.recipe.fittings.find(f=>f.id===id).bores[0].at;
    assert.deepEqual(at('hinge70-middle'),[24.5,480,side?22:448]);
    assert.deepEqual(at(key),side?[533,908,24]:[488,7,446]);
    for (const edit of [result.diff.hardware,result.diff.holes]) {
      assert.equal(edit.added.length+edit.removed.length,0);
      assert.ok(edit.changed.length);
    }
    assert.equal(result.ok,false);
    assert.throws(()=>validateMeasuredDraftRecipe(result.recipe,{native:true}),/Blocked/);
  }
});

test('grouped corners retain opposite pull vectors, pivot signs, seam support and rotated drilling',()=>{
  const {cases}=build(syntheticAcceptancePins());
  for (const row of cases.slice(-2)) {
    const recipe=compile(row), left=row.id==='corner-left';
    const panels=recipe.assemblies.flatMap(a=>a.panels);
    const panel=id=>panels.find(p=>p.identity===id);
    const edge=left?'worldMaxMm':'worldMinMm',other=left?'worldMinMm':'worldMaxMm';
    const seam=left?590:1110;
    assert.equal(panel('a/base/countertop')[edge][2],seam);
    assert.equal(panel('b/base/countertop')[other][2],seam);
    const support=panel('a/base/corner-support');
    assert.deepEqual([support.worldMinMm[2],support.worldMaxMm[2],support.worldMaxMm[1]],[seam-8,seam+8,762]);
    assert.equal(panel('a/base/corner-filler')[edge][2],panel('b/base/corner-filler')[other][2]);
    for (const id of ['a/base/top','a/base/countertop']) {
      const [cut]=panel(id).grooves;
      assert.equal(cut.through,true);
      assert.deepEqual([0,2].map(k=>cut.worldMaxMm[k]-cut.worldMinMm[k]),[400,350]);
    }
    const blocks=recipe.assemblies.flatMap(a=>a.animatedBlocks??[]);
    assert.deepEqual(blocks.find(b=>b.salonType==='box').animation.axisEndMm,[left?350:-400,0,0]);
    const lifts=blocks.filter(b=>b.salonType==='doorLift');
    assert.deepEqual(lifts.map(b=>b.id),['a/upper/door-top','b/upper/door-top-outer']);
    for (const [i,{id,animation:a}] of lifts.entries()) {
      assert.equal(a.doorAngleDeg,(left?-1:1)*(i?95:90));
      assert.deepEqual(a.axisEndMm.map((x,k)=>x-a.axisStartMm[k]),i?[0,0,-350]:[left?656:756,0,0]);
      assert.deepEqual(panel(id).bands.map(b=>b.edge),['left','right','bottom','top']);
    }
    const rail=recipe.fittings.find(f=>f.kind==='runner');
    assert.deepEqual(rail.bores.map(b=>b.axis),[[0,0,1],[0,0,1],[0,0,-1],[0,0,-1]]);
    const cup=recipe.fittings.find(f=>f.id==='return-top').bores.find(b=>b.d===35);
    assert.deepEqual(cup.at,left?[384,700,1677.5]:[676,700,22.5]);
  }
});

test('only supplied calibration enters a batch and missing optional slots remain explicit',()=>{
  const all=legacyAcceptancePins();
  for (const [key,depth,stations] of [['runner350',380,[377,663]],['runner400',480,[459,681]],
    ['runner400',470,[467,663]]]) {
    const pins={hinge71:all.hinge71,flipper:all.flipper,[key]:structuredClone(all[key])};
    pins[key].calibration.bodyDepthMm=depth;
    const {cases,omitted}=build(pins);
    assert.deepEqual(omitted,Object.keys(all).filter(k=>!Object.hasOwn(pins,k)));
    assert.deepEqual(cases.map(c=>c.id),['built-in','resize-sections','resize-'+key.slice(-3),
      'corner-left','corner-right']);
    for (const [i,row] of cases.slice(-2).entries()) {
      const rail=compile(row).fittings.find(f=>f.kind==='runner');
      assert.equal(rail.sha256,pins[key].sha256);
      assert.deepEqual(rail.position,[stations[i],28,i===0?1204:1064]);
    }
  }
  for (const damage of [p=>delete p.flipper,p=>delete p.hinge71,p=>{delete p.runner350;delete p.runner400},
    p=>delete p.runner350.calibration.rearBoreMm,p=>delete p.tipSide.calibration,
    p=>delete p.hinge70.calibration,p=>p.target.sha256=p.pad.sha256,
    p=>p.flipper.catalogId=p.hinge71.catalogId,p=>p.pad.manualSites=['pad-left-front']]) {
    const pins=legacyAcceptancePins();
    damage(pins);
    assert.throws(()=>build(pins));
  }
  property('acceptance article substitutions',20,({shuffle})=>{
    const pins=legacyAcceptancePins();
    const [key,other]=shuffle(Object.keys(pins).filter(k=>k!=='tipSide'));
    pins[key].article=pins[other].article;
    assert.throws(()=>build(pins),/article/);
  });
});
