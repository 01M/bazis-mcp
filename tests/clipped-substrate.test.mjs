import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {computePanelCutSizeMm} from '../scripts/panel-finish-geometry.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {compileCarcassJoinery} from '../scripts/measured-joinery.mjs';
import {compileHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {rotateAssembly} from '../scripts/measured-corner.mjs';

const casePlan=(depthMm=360)=>({width:600,height:800,depth:depthMm+18,source:'edge test',
  transfer:[makeAssemblyTransfer({id:'a/base',depthMm,doors:'overlay-double16',originMm:[0,0,18]})]});

test('edge deductions must leave positive stock on both blank axes at compile and admission',()=>{
  const exercise=(depth,extra)=>{
    const plan=casePlan(depth);
    const compile=thicknessMm=>compileMeasuredDraftRecipe(plan,{frontEdgeBand:{thicknessMm}});
    // Turn the left side's stock axes in its plane, preserving its normal.
    const side=plan.transfer[0].layout.placements[0];
    Object.assign(side,{localX:[0,1,0],localY:[0,0,-1],faceSizeMm:[800,depth,16]});
    side.ownerOriginMm[2]=depth;
    assert.throws(()=>compile(depth+extra),/Non-positive blank/);
    const {recipe}=compile(1);
    assert.deepEqual(computePanelCutSizeMm(recipe.assemblies[0].panels[0]),[800,depth-1]);
    for (const id of ['side-left','bottom']) {
      const p=recipe.assemblies[0].panels.find(p=>p.panelId===id);
      const [band]=p.bands;
      band.thicknessMm=depth-0.001;
      assert.ok(computePanelCutSizeMm(p).includes(0.001));
      band.thicknessMm=depth+extra;
      assert.throws(()=>computePanelCutSizeMm(p),/Non-positive blank/);
      assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Non-positive blank/);
      band.clipPanel=false;
      assert.equal(validateMeasuredDraftRecipe(recipe),true);
    }
    const leaf=recipe.assemblies[0].panels.find(p=>p.panelId==='door-left');
    for(const b of leaf.bands) if (b.edge==='left'||b.edge==='right') b.thicknessMm=148.5;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Non-positive blank/);
  };
  exercise(240,0);
  exercise(200,1);
  property('positive residual core',10,({int})=>exercise(int(180,270),int(0,10)/1000));
});

test('closed hinge cups and seam bores must fit the clipped substrate in every orientation',()=>{
  const exercise=(frontFacing,turn,hand,gauge)=>{
    const opts={frontFacing};
    const base=compileMeasuredDraftRecipe(casePlan(),opts).recipe.assemblies[0];
    const asm=turn?rotateAssembly(base,turn,[650,0,920]):base;
    const part=id=>asm.panels.find(p=>p.panelId===id);
    const door=part('door-'+hand);
    const hinge={id:'cup',article:'71B3550',catalogId:'pin',panelId:door.identity,sha256:'a'.repeat(64)};
    const bind=()=>compileHardwareBindings([asm],[hinge],opts);
    // Cup centre 20.5 mm from finished edge, radius 17.5 mm.
    const band=door.bands.find(b=>b.edge===hand);
    band.thicknessMm=3;
    const sites=bind();
    assert.equal(validateFittingLayout(sites,[asm],opts),10);
    band.thicknessMm=3.001;
    assert.throws(bind,/clipped substrate/);
    assert.throws(()=>validateFittingLayout(sites,[asm],opts),/clipped substrate/);
    band.clipPanel=false;
    assert.equal(bind().length,2);

    const side=part('side-'+hand), bottom=part('bottom');
    const joint={idPrefix:'pin',catalogId:'stud',sha256:'b'.repeat(64),kind:'dowel',meshPolicy:'drilling-only',
      datumMode:'faceButt',seams:[{receiverPanelId:side.identity,edgePanelId:bottom.identity}],
      zOffsetsFromFrontMm:[3+gauge],localBores:['receiver','edge'].map(target=>({target,fromFace:'mating',d:6,t:9,drillMode:2}))};
    const join=()=>compileCarcassJoinery([asm],[joint],opts);
    for (const p of [side,bottom]) p.bands[0].thicknessMm=gauge;
    const holes=join();
    assert.equal(validateFittingLayout(holes,[asm],opts),2);
    for (const p of [side,bottom]) {
      p.bands[0].thicknessMm=gauge+0.001;
      assert.throws(join,/clipped substrate/);
      assert.throws(()=>validateFittingLayout(holes,[asm],opts),/clipped substrate/);
      p.bands[0].thicknessMm=gauge;
    }
  };
  for (const facing of ['+Z','-Z']) for (const turn of [0,1,-1]) exercise(facing,turn,'left',1);
  property('signed edge, drill radius and core boundary',12,({int,pick})=>
    exercise(pick(['+Z','-Z']),pick([-1,0,1]),pick(['left','right']),int(1,5)));
});
