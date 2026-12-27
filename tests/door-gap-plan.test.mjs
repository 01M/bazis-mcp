import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {checkProductionRules} from '../dist/production-rules.js';

function wall(insetsMm,margin=3,mode='overlay-double') {
  const doors={mode,thicknessMm:22,gapMm:3,perimeterGapMm:1,insetsMm};
  if (mode==='overlay-double') Object.assign(doors,
    {centerGapMm:3,centerSpec:{basis:'standard-rf',customSpecMaxMm:3}});
  const cabinet={panelThicknessMm:16,shelfCount:1,depthMm:299,doors,
    niche:{widthMm:800,depthMm:324,leftGapMm:margin,rightGapMm:margin,topGapMm:margin,bottomGapMm:margin}};
  return {source:'synthetic',width:800,height:1100,depth:324,runs:[{id:'m',width:800,
    levels:[{id:'wall',height:1100,cabinet}]}]};
}

test('finished niche reserves, four independent reveals and depth standoff close on installed panels', () => {
  const run = (insets,margin,mode,frontFacing) => {
    const plan=planMeasured(wall(insets,margin,mode));
    const {recipe,compliance}=compileMeasuredDraftRecipe(plan,{frontFacing});
    const [unit]=recipe.assemblies;
    const leaves=unit.panels.filter(p=>p.role==='door');
    const edge=(axis,side)=>Math.round(1000*leaves[axis==='min'?0:leaves.length-1][axis==='min'?'worldMinMm':'worldMaxMm'][side]);
    const [left,right,bottom,top]=['left','right','bottom','top'].map(side=>Math.round((insets[side]??1)*1000));
    assert.equal(unit.spec.heightMm,1100-2*margin);
    assert.equal(unit.spec.widthMm,800-2*margin);
    assert.equal(unit.spec.niche.heightMm,1100);
    assert.equal(edge('min',0),margin*1000+left);
    assert.equal(edge('max',0),(800-margin)*1000-right);
    assert.equal(edge('min',1),margin*1000+bottom);
    assert.equal(edge('max',1),(1100-margin)*1000-top);
    assert.equal(edge('min',2),frontFacing==='+Z'?302000:0);
    assert.equal(edge('max',2),frontFacing==='+Z'?324000:22000);
    assert.equal(compliance.ok,true);
    if (mode==='overlay-double') {
      assert.equal(Math.round((leaves[1].worldMinMm[0]-leaves[0].worldMaxMm[0])*1000),3000);
      assert.equal(Math.round(leaves[0].faceSizeMm[0]*1000),Math.floor(((800-margin*2)*1000-left-right-3000)/2));
    } else assert.equal(leaves.length,1);
    for (const side of ['left','right','top','bottom']) {
      const bad=structuredClone(recipe);
      bad.assemblies[0].spec.doors.insetsMm[side]=(Math.round((insets[side]??1)*1000)+1)/1000;
      assert.throws(()=>validateMeasuredDraftRecipe(bad),/Incorrect door placement/);
    }
    for (const [low,high] of [['left','right'],['bottom','top']]) {
      const bad=structuredClone(recipe);
      const n=bad.assemblies[0].spec.niche;
      n[low+'GapMm']++;
      n[high+'GapMm']--;
      assert.throws(()=>validateMeasuredDraftRecipe(bad),/Niche/);
    }
  };
  run({},3,'overlay-double','+Z');
  run({left:0,top:2},4,'overlay-single-right','-Z');
  property('installed-niche-reveals',18,r=>run(Object.fromEntries(['left','right','bottom','top']
    .map(side=>[side,r.int(100,1999)/1000])),r.int(1,9),
    r.pick(['overlay-single-left','overlay-single-right','overlay-double']),r.pick(['+Z','-Z'])));
  const bad=wall({});
  bad.runs[0].levels[0].cabinet.depthMm++;
  assert.throws(()=>planMeasured(bad),/depth|offset/);
});

test('15 mm geometric overlay requires the correct cup offset from the side', () => {
  const project=wall({left:1,right:2});
  const body=project.runs[0].levels[0].cabinet;
  body.depthMm++;
  body.doors.gapMm=2;
  const {recipe}=compileMeasuredDraftRecipe(planMeasured(project));
  const panel=id=>recipe.assemblies[0].panels.find(p=>p.panelId===id);
  assert.equal(panel('side-left').worldMaxMm[0]-panel('door-left').worldMinMm[0],15);
  assert.equal(panel('door-right').worldMaxMm[0]-panel('side-right').worldMinMm[0],14);
  project.hardwareBindings=[{id:'pin',article:'70T3550',catalogId:'hinge',sha256:'f'.repeat(64),
    panelId:'m/wall/door-left',calibration:{cupOffsetMm:8.5,pilotOffsetMm:18,pilotPitchMm:45,platePitchMm:32}}];
  assert.throws(()=>compileMeasuredDraftRecipe(planMeasured(project)),/70T3550 cup calibration disagrees with overlay/);
  Object.assign(project.hardwareBindings[0].calibration,{cupOffsetMm:6.5,pilotOffsetMm:16});
  const {compliance}=compileMeasuredDraftRecipe(planMeasured(project));
  const left=compliance.craftEngineering.doors.find(d=>d.id==='m/wall/door-left');
  assert.deepEqual(left.overlays.map(o=>[o.faMm,o.tbMm,o.deltaMm]),Array(3).fill([15,4,0]));
});

test('production rules require an explicit limit basis and expose the baseline comparison', async () => {
  const run = row => checkProductionRules({project:{openingGaps:[row]}});
  const seam={kind:'free-seam',gapMm:3,customSpecMaxMm:3};
  await assert.rejects(run(seam),/basis/);
  const allowed=await run({...seam,basis:'standard-rf'});
  assert.equal(allowed.ok,true);
  assert.equal(allowed.openingGapChecks[0].exceedsDefaultGost,true);
  await assert.rejects(run({...seam,kind:'inset-drawer',basis:'standard-rf'}),/basis/);
});
