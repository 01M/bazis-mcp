import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {cornerProject} from '../fixtures/corner.mjs';
import {compositePin} from '../fixtures/measured-fittings.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {editMeasuredProject as edit} from '../scripts/measured-edit.mjs';
import {planMeasuredProject,editMeasuredProject,generateMeasuredDrawings} from '../dist/measured-tools.js';

const lift={mode:'overlay-lift',thicknessMm:16};
const level=(levelId,fields)=>({op:'resizeLevel',levelId,...fields});
const stop=(doorId,angleDeg)=>({op:'setDoorLimiter',doorId,angleDeg});
const compile=(p,frontFacing='+Z')=>compileMeasuredDraftRecipe(planMeasured(p,{frontFacing}));
const flags=['manufacturingBlankSizesVerified','engineeringApproved','productionApproved','attachmentVerified'];
const body=(depthMm,doors)=>({depthMm,panelThicknessMm:16,shelfCount:0,...(doors?{doors}:{})});
const gap=()=>({id:'gap',height:600,reserve:true});
const upper=(depth=338)=>({id:'upper',height:420,depth,cabinet:body(depth-18,lift)});
const sample=()=>({width:600,depth:578,height:1740,source:'synthetic wall',
  site:{height:1760,commonDatum:true,minGap:0,maxGap:100,source:'shared floor'},
  runs:[{id:'a',width:600,levels:[{id:'base',height:720,cabinet:body(560,'overlay-double16')},gap(),upper()]}],
  kinematics:{nativeAnimation:true,doorMaxAngleDeg:110,handleProjectionMm:22}});
const id='a/upper/door-top';

test('a draft handle retains the ceiling and resolves a blocked lift after changing the gap, depth and doors',async()=>{
  const measured=sample(), l=measured.runs[0].levels[2];
  l.cabinet.doors={mode:'overlay-single-left',thicknessMm:16};
  const first=await planMeasuredProject({measured,compact:true});
  const next=({draftHandle,revision,measuredSha256},operations,compact=false)=>
    editMeasuredProject({draftHandle,revision,measuredSha256,operations,compact});
  const doors={op:'setDoors',moduleId:'a/upper',doors:lift};
  const blocked=await next(first,[level('a/gap',{height:610}),level('a/upper',{depth:358}),doors],true);
  assert.equal(blocked.revision,2);
  assert.equal(blocked.ok,false);
  assert.equal(blocked.summary.boundsMm.height,1750);
  assert.ok(blocked.summary.lifts.minCeilingClearanceMm < -140);
  const hit=blocked.discrepancies.find(d=>d.code==='door-vs-ceiling');
  assert.equal(hit.maxSafeDoorLimiterDeg,33);
  const fixed=await next(blocked,[stop(id,hit.maxSafeDoorLimiterDeg)]);
  assert.equal(fixed.ok,true);
  assert.equal(fixed.revision,3);
  const part=fixed.recipe.assemblies[1].panels.find(p=>p.identity===id);
  assert.deepEqual(part.worldMaxMm,[598,1748,358]);
  assert.equal(part.openingAngleDeg,33);
  assert.equal(part.bands.length,4);
  assert.equal(fixed.recipe.totals.calculatedHoles,0);
  assert.ok(fixed.kinematics.liftSweeps[0].ceilingClearanceMm>0);
  const pack=await generateMeasuredDrawings({draftHandle:fixed.draftHandle,compact:true});
  assert.equal(pack.summary.verification.ok,true);
  assert.equal(pack.summary.lifts.minCeilingClearanceMm,fixed.kinematics.liftSweeps[0].ceilingClearanceMm);
  for (const result of [first,blocked,fixed,fixed.recipe,pack]) for (const f of flags) assert.equal(result[f],false);
  await assert.rejects(next(fixed,[stop('unknown',42)]),/unknown door/);
  await assert.rejects(next(fixed,[stop('__proto__',10)]));
  const back=await next(fixed,[stop(id,null),{...doors,doors:l.cabinet.doors}]);
  assert.equal(back.recipe.assemblies[1].panels.at(-1).hingeSide,'left');
  assert.equal(l.depth,338);
});

test('property: linear wall tiers retain independent rear, shelf and ceiling datums',()=>{
  property('lift tier edits',20,({int,pick})=>{
    const p=sample(), frontFacing=pick(['+Z','-Z']), depth=int(310,410), height=int(360,440);
    const l=p.runs[0].levels[2];
    delete l.depth;
    Object.assign(l.cabinet,{shelfCount:1,clearHeights:[140,232]});
    const saved=structuredClone(p);
    const r=edit(p,[level('a/upper',{height,depth}),level('a/gap',{height:1020-height}),stop(id,90)],{frontFacing});
    assert.equal(r.ok,true);
    assert.deepEqual(p,saved);
    assert.deepEqual(r.measured.runs[0].levels[2].cabinet.clearHeights,[140,height-188]);
    const {panels}=r.recipe.assemblies[1], front=panels.at(-1);
    assert.deepEqual([front.worldMinMm[2],front.worldMaxMm[2]],
      frontFacing==='+Z'?[depth-16,depth]:[578-depth,594-depth]);
    assert.equal(front.worldMaxMm[1],1738);
    assert.equal(r.kinematics.liftSweeps[0].ceilingClearanceMm,0);
    assert.equal(edit(r.measured,[level('a/gap',{height:1021-height})],r.options).ok,false);
    assert.deepEqual(edit(r.measured,[level('a/upper',{height,depth})],r.options).diff.panels.changed,[]);
  });
});

test('missing ceiling, closed roof penetration and uncalibrated lift mounts fail closed',async()=>{
  const p=sample();
  p.kinematics={doorMaxAngleDeg:85};
  delete p.site;
  const incomplete=await planMeasuredProject({measured:p,compact:true});
  assert.equal(incomplete.ok,false);
  assert.ok(incomplete.openQuestions.some(q=>q.code==='LIFT_CEILING_UNKNOWN'));
  p.kinematics.ceilingYMm=1739;
  assert.equal(compile(p).verdict.issues[0].code,'cabinet-vs-ceiling');
  p.kinematics.ceilingYMm=1740;
  assert.equal(compile(p).ok,true);
  p.hardwareBindings=[{id:'wrong',article:'71B3550',catalogId:'hinge',sha256:compositePin,panelId:id}];
  assert.throws(()=>compile(p),/overlay door/);
  delete p.hardwareBindings;
  assert.throws(()=>edit(p,[level('a/gap',{depth:350})]),/tier depth/);
  assert.throws(()=>edit(p,[level('a/other',{height:10})]),/level/);
  p.runs[0].levels[2].depth++;
  assert.throws(()=>compile(p),/front depth mismatch/);
});

function corner(turn) {
  const p=cornerProject(turn);
  p.height=1740;
  p.kinematics={nativeAnimation:true,doorMaxAngleDeg:4,ceilingYMm:1850};
  for (const row of [p,p.corner]) row.runs[0].levels.push(gap(),{...upper(),cornerFillerMm:60});
  return p;
}

test('property: the two upper returns close separately and resizing A moves only the adjoining section on B',()=>{
  property('upper return seam',16,({int,pick})=>{
    const p=corner(pick(['left','right'])), frontFacing=pick(['+Z','-Z']);
    const upperB=p.corner.runs[0].levels[2];
    upperB.cabinet={depthMm:320,panelThicknessMm:16,sections:[
      {id:'tea',shelfCount:0,openingWidthMm:340,doors:lift},{id:'mug',shelfCount:0,openingWidthMm:452}]};
    const depth=int(300,390);
    const r=edit(p,[level('a/upper',{depth})],{frontFacing});
    assert.equal(r.ok,true);
    const [a,au,b,bu]=r.recipe.assemblies;
    assert.deepEqual([a.spec.widthMm,b.spec.widthMm,au.spec.widthMm,bu.spec.widthMm],[600,600,840,1178-depth]);
    assert.deepEqual(bu.spec.sections.map(s=>s.openingWidthMm),[340,790-depth]);
    assert.equal(bu.panels.find(p=>p.hingeSide==='top').identity,'b/upper/door-top-tea');
    const plan=planMeasured(r.measured,{frontFacing});
    for (const asm of [au,bu]) for (const panel of asm.panels) {
      const box=plan.boxes.find(b=>b.id===panel.identity);
      assert.deepEqual(Object.values(box.originMm),panel.worldMinMm);
      assert.deepEqual(Object.values(box.sizeMm),panel.worldMaxMm.map((v,i)=>v-panel.worldMinMm[i]));
    }
    const resized=edit(r.measured,[{op:'resize',moduleId:'a/upper',width:850}],r.options);
    assert.equal(resized.recipe.assemblies[1].spec.widthMm,850);
    assert.equal(resized.measured.width,1220);
    assert.equal(resized.recipe.corner.tiers[0].A.fillerMm,50);
    for (const change of [t=>t.A.faceMm++,t=>t.B.startMm++,t=>t.bottomMm++,t=>t.A.fillerMm++]) {
      const bad=structuredClone(r.recipe);
      change(bad.corner.tiers[0]);
      assert.throws(()=>validateMeasuredDraftRecipe(bad),/upper/);
    }
  });
});

test('independent wall overhang uses the inside datum with no phantom filler',()=>{
  for (const turn of ['left','right']) for (const front of ['+Z','-Z']) {
    const p=corner(turn);
    const l=p.runs[0].levels[2];
    delete l.cornerFillerMm;
    assert.throws(()=>compile(p,front),/must mate/);
    l.cornerInsetMm=95;
    p.corner.runs[0].levels[2]={id:'empty',height:420,reserve:true};
    const a=compile(p,front).recipe.assemblies[1];
    assert.equal(a.spec.widthMm,1125);
    assert.ok(!a.panels.some(p=>p.role==='corner-filler'));
    const left=a.panels.find(p=>p.panelId==='side-left');
    assert.equal(left.worldMinMm[0],turn==='left'?95:0);
  }
});

test('property: a section switches to lift and a changed tier depth moves the arc into a lamp',()=>{
  property('section lamp clearance',12,({int,pick})=>{
    const p=sample(),l=p.runs[0].levels[2],depth=int(335,365);
    const section='a/upper/door-top-tea';
    l.depth=depth;
    l.cabinet={depthMm:depth-18,panelThicknessMm:16,sections:[
      {id:'tea',openingWidthMm:276,shelfCount:0,doors:{...lift,mode:'overlay-single-left'}},
      {id:'mugs',openingWidthMm:276,shelfCount:0}]};
    const z=578-depth-440;
    p.kinematics={doorMaxAngleDeg:90,obstacles:[{id:'lamp',minMm:[50,1700,z-6],maxMm:[90,1740,z]}]};
    const frontFacing=pick(['+Z','-Z']);
    const r=edit(p,[{op:'setDoors',moduleId:'a/upper',sectionId:'tea',doors:lift}],{frontFacing});
    assert.equal(r.ok,true);
    assert.equal(r.diff.panels.added[0].id,section);
    const blocked=edit(r.measured,[level('a/upper',{depth:depth+40})],r.options);
    const hit=blocked.verdict.issues.find(i=>i.ids?.includes('lamp'));
    assert.equal(blocked.ok,false);
    assert.ok(hit.ids.includes(section));
    assert.ok(hit.maxSafeDoorLimiterDeg>0 && hit.maxSafeDoorLimiterDeg<90);
    assert.equal(edit(blocked.measured,[stop(section,hit.maxSafeDoorLimiterDeg)],r.options).ok,true);
    hit.maxSafeDoorLimiterDeg++;
    assert.throws(()=>validateMeasuredDraftRecipe(blocked.recipe),/safe limiter/);
  });
});

test('a deep distant cupboard cannot claim clearance at another upper joint',()=>{
  const p=corner('left');
  p.corner.width+=600;
  p.corner.runs.unshift({id:'far',width:600,levels:[
    {id:'tall',height:1740,cabinet:body(560,'overlay-double16')}]});
  assert.equal(compile(p).ok,true);
  p.corner.runs.at(-1).levels[2].cornerFillerMm=19;
  assert.throws(()=>compile(p),/upper front clearance/);
});
