import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {runnerProject} from '../fixtures/measured-runner-binding.mjs';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {planMeasuredProject} from '../dist/measured-tools.js';

const base=row=>row.runs[0].levels[0].cabinet;
const draft=(project,frontFacing,options)=>compileMeasuredDraftRecipe(planMeasured(project,{frontFacing}),options);
const panel=(asm,id)=>asm.panels.find(p=>p.panelId===id);
const axes=['x','y','z'];

test('a cross-wing dowel enters the two meeting filler faces in opposite directions',()=>{
  for (const turn of ['left','right']) for (const front of ['+Z','-Z']) {
    const p=cornerProject(turn), sign=front==='+Z'?1:-1;
    const receiverPanelId='a/base/corner-filler', edgePanelId='b/base/corner-filler';
    p.joinery=[{idPrefix:'seam',catalogId:'c',sha256:'c'.repeat(64),kind:'dowel',
      meshPolicy:'drilling-only',datumMode:'faceButt',seams:[{receiverPanelId,edgePanelId}],
      seamOffsetsFromStartMm:[51],localBores:['receiver','edge'].map(target=>({
        target,fromFace:'mating',d:6,t:9,drillMode:2}))}];
    const {recipe}=draft(p,front);
    const [dowel]=recipe.fittings;
    assert.deepEqual(dowel.position,[turn==='left'?552:668,51,sign===1?560:660]);
    assert.deepEqual(dowel.bores.map(h=>[h.panelId,h.axis]),
      [[receiverPanelId,[0,0,-sign]],[edgePanelId,[0,0,sign]]]);
    dowel.bores[0].axis[2]*=-1;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/dowel joint/);
  }
});

function checkPreview(plan,recipe) {
  const panels=recipe.assemblies.flatMap(a=>a.panels);
  assert.equal(plan.boxes.length,panels.length);
  for (const p of panels) {
    const box=plan.boxes.find(b=>b.id===p.identity);
    assert.deepEqual(axes.map(k=>box.originMm[k]),p.worldMinMm);
    assert.deepEqual(axes.map(k=>Math.round((box.originMm[k]+box.sizeMm[k])*1000)/1000),p.worldMaxMm);
  }
}

test('property: net width and return depth close independently at the two surveyed walls',()=>{
  function check(turn,frontFacing,da,db,wa,wb,fa,fb) {
    const p=cornerProject(turn);
    for (const [row,d,w,peer,f] of [[p,da,wa,db,fa],[p.corner,db,wb,da,fb]]) {
      delete base(row).doors;
      base(row).depthMm=d;
      row.depth=d+18;
      row.runs[0].width=w;
      row.width=w+peer+f;
    }
    p.corner.fillerMm={A:fa,B:fb};
    const plan=planMeasured(p,{frontFacing});
    const {recipe,ok}=compileMeasuredDraftRecipe(plan);
    assert.equal(ok,true);
    checkPreview(plan,recipe);
    const [a,b]=recipe.assemblies;
    const left=turn==='left', plus=frontFacing==='+Z';
    assert.deepEqual(recipe.corner.datumMm,[left?0:wa+db+fa,0,plus?0:wb+da+fb]);
    const A=panel(a,'corner-filler'), B=panel(b,'corner-filler');
    assert.deepEqual(A.worldMinMm,[left?db-16:wa,0,plus?da-16:wb+fb]);
    assert.deepEqual(B.worldMaxMm,[left?db:wa+fa+16,720,plus?da+fb:wb+fb]);
    assert.equal((plus?B.worldMinMm:B.worldMaxMm)[2],(plus?A.worldMaxMm:A.worldMinMm)[2]);
    assert.equal(plan.constraints.filter(c=>c.id.startsWith('corner/')&&c.residualMm===0).length,2);
    for (const row of [p,p.corner]) {
      row.width+=0.001;
      assert.throws(()=>planMeasured(p,{frontFacing}),/width residual/);
      row.width=Math.round(row.width);
    }
  }
  for (const turn of ['left','right']) for (const front of ['+Z','-Z']) check(turn,front,560,560,600,600,60,60);
  property('corner-wall-closure',20,({int,pick})=>check(pick(['left','right']),pick(['-Z','+Z']),
    int(380,600),int(400,650),int(450,800),int(450,800),int(35,95),int(35,95)));
});

test('property: the joint carries both slabs and mates the plinths without obstructing a sink',()=>{
  property('corner-kitchen',16,({pick,int})=>{
    const p=cornerProject(pick(['left','right'])), frontFacing=pick(['+Z','-Z']);
    const lips=[pick([0,18,30]),pick([10,18,40])];
    for (const [i,row] of [p,p.corner].entries()) {
      row.depth=560+Math.max(18,lips[i]);
      const c=base(row);
      c.plinth={heightMm:100,frontInsetMm:int(20,70),sideMode:pick(['under-sides','between-sides'])};
      c.countertop={frontMm:lips[i],thicknessMm:38,
        cutouts:[{id:'sink',xMm:80,frontMm:80,widthMm:400,depthMm:310,clearanceBelowMm:100}]};
    }
    const plan=planMeasured(p,{frontFacing}), {recipe}=compileMeasuredDraftRecipe(plan);
    checkPreview(plan,recipe);
    const [a,b]=recipe.assemblies,plus=frontFacing==='+Z';
    const seam=plus?560+lips[0]:1220-560-lips[0];
    const bearing=panel(a,'corner-support');
    assert.equal(panel(a,'countertop')[plus?'worldMaxMm':'worldMinMm'][2],seam);
    assert.equal(panel(b,'countertop')[plus?'worldMinMm':'worldMaxMm'][2],seam);
    assert.equal(bearing.worldMinMm[2],seam-8);
    assert.equal(bearing.worldMaxMm[2],seam+8);
    assert.equal(bearing.worldMaxMm[1],682);
    assert.equal(panel(a,'corner-plinth')[plus?'worldMaxMm':'worldMinMm'][2],
      panel(b,'corner-plinth')[plus?'worldMinMm':'worldMaxMm'][2]);
    assert.equal(recipe.totals.grooves,4);
    for (const id of ['corner-support','corner-filler','corner-plinth','countertop']) {
      const copy=structuredClone(recipe);
      panel(copy.assemblies[0],id).worldMinMm[2]+=1;
      assert.throws(()=>validateMeasuredDraftRecipe(copy),/Corner/);
    }
    base(p.corner).countertop.cutouts[0].xMm=16;
    assert.throws(()=>draft(p,frontFacing),/opening/);
  });
});

test('upper handles constrain a corner with two open bases and require explicit clearance',()=>{
  property('corner-overhead-handle',12,({pick,int})=>{
    const p=cornerProject(pick(['left','right'])), front=pick(['+Z','-Z']);
    for (const row of [p,p.corner]) {
      const levels=row.runs[0].levels;
      levels.push({...structuredClone(levels[0]),id:'upper'});
      delete base(row).doors;
    }
    p.height=1440;
    p.kinematics={doorMaxAngleDeg:1};
    p.corner.clearanceMm=int(5,15);
    p.corner.handleMm.B=60-18-p.corner.clearanceMm;
    assert.equal(draft(p,front).ok,true);
    p.corner.handleMm.B+=0.001;
    assert.throws(()=>draft(p,front),/clearance on A/);
  });
});

test('corner depth and return fillers follow installed air independently of model seating',()=>{
  function check(turn,frontFacing,wing,top,modelGapMm,workingGapMm) {
    const p=cornerProject(turn);
    p.kinematics={doorMaxAngleDeg:1};
    p.orderScope='diagnostic';
    for (const row of [p,p.corner]) {
      row.depth=top?590:576+workingGapMm;
      const body=base(row);
      body.doors={mode:'overlay-double',thicknessMm:16,modelGapMm,workingGapMm};
      if (top) body.countertop={thicknessMm:38,frontMm:30};
    }
    // A projecting worktop masks the reduced model depth but cannot reduce
    // the space needed by a pull on the perpendicular installed leaf.
    p.corner.handleMm[wing]=Math.round((60-16-workingGapMm-2)*1000)/1000;
    const {recipe,ok}=draft(p,frontFacing);
    assert.equal(ok,true);
    assert.equal(validateMeasuredDraftRecipe(recipe,{native:true}),true);
    for (const d of recipe.frontDatums) {
      if (!top) assert.equal(d.installedDepthMm,p.depth);
      const projection=d.facing[0]==='+'?d.installedFaceMm:1220-d.installedFaceMm;
      assert.equal(Math.round(projection*1000),Math.round((576+workingGapMm)*1000));
    }
    p.corner.handleMm[wing]=Math.round((p.corner.handleMm[wing]+0.1)*1000)/1000;
    assert.throws(()=>draft(p,frontFacing),/insufficient front and handle clearance/);
  }
  check('left','+Z','B',true,2,3);
  check('right','-Z','A',false,2,3);
  property('installed corner projection',24,({pick,int})=>check(pick(['left','right']),pick(['-Z','+Z']),
    pick(['A','B']),pick([true,false]),pick([2,3]),int(2000,3100)/1000));
});

test('corner admission binds handedness, stock frame and the actual front envelope',()=>{
  property('corner-frame-tamper',12,({pick})=>{
    const {recipe}=draft(cornerProject(pick(['left','right'])),pick(['+Z','-Z']));
    const b=recipe.assemblies[1], p=panel(b,'corner-filler');
    const untyped=structuredClone(recipe);
    untyped.corner.handleMm.B=58;
    for (const part of untyped.assemblies[1].panels)
      for (const key of ['role','sectionId','hingeSide','openingAngleDeg']) delete part[key];
    assert.throws(()=>validateMeasuredDraftRecipe(untyped),/Corner/);
    p.panelOriginMm=p.panelOriginMm.map((n,i)=>n+p.localX[i]*p.faceSizeMm[0]+p.localZ[i]*p.faceSizeMm[2]);
    p.localX=p.localX.map(n=>-n);
    p.localZ=p.localZ.map(n=>-n);
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/panel frame/);
  });
});

test('a shallow upper cabinet retains its wall datum on the return',()=>{
  for (const turn of ['left','right']) for (const front of ['+Z','-Z']) {
    const p=cornerProject(turn);
    p.height=1440;
    for (const row of [p,p.corner]) {
      const upper=structuredClone(row.runs[0].levels[0]);
      upper.id='wall';
      upper.cabinet.depthMm=320;
      row.runs[0].levels.push(upper);
    }
    const plan=planMeasured(p,{frontFacing:front});
    const {recipe}=compileMeasuredDraftRecipe(plan,{kinematics:{doorMaxAngleDeg:35}});
    checkPreview(plan,recipe);
    const b=recipe.assemblies.find(a=>a.id==='b/wall');
    const door=panel(b,'door-left');
    assert.deepEqual([door.worldMinMm[0],door.worldMaxMm[0]],turn==='left'?[322,338]:[882,898]);
    p.corner.runs[0].levels[1].cabinet.depthMm=561;
    assert.throws(()=>draft(p,front),/front depth mismatch/);
  }
});

test('simultaneous full strokes block both wings, a safe door limit survives MCP compact review',async()=>{
  for (const turn of ['left','right']) for (const frontFacing of ['+Z','-Z']) {
    const p=cornerProject(turn);
    const result=await planMeasuredProject({measured:p,frontFacing,compact:true});
    assert.equal(result.ok,false);
    const pair=result.discrepancies.find(d=>d.code==='door-vs-door');
    assert.equal(pair.maxSafeSymmetricLimiterDeg,50);
    p.kinematics={doorLimiters:Object.fromEntries(pair.ids.map(id=>[id,pair.maxSafeSymmetricLimiterDeg]))};
    assert.equal(draft(p,frontFacing).ok,true);
    delete p.kinematics;
    for (const row of [p,p.corner]) {
      row.width=1040;
      row.depth=400;
      row.runs[0].levels[0].cabinet=base(runnerProject(350));
    }
    const blocked=draft(p,frontFacing,{animateOpenings:true});
    assert.equal(blocked.verdict.status,'blocked');
    assert.ok(blocked.kinematics.conflicts.some(c=>c.kind==='drawer-vs-drawer'));
    assert.deepEqual(blocked.recipe.assemblies[1].animatedBlocks[0].animation.axisEndMm,
      [turn==='left'?350:-350,0,0]);
    p.kinematics={enforce:true};
    assert.throws(()=>draft(p,frontFacing),/kinematics conflict/);
  }
});
