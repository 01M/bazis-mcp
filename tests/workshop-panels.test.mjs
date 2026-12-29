import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {compileMeasuredDraftRecipe as build,validateMeasuredDraftRecipe as validate,
  verifyMeasuredDraftReadback as verify} from '../scripts/measured-draft-plan.mjs';
import {requireNativeCalibration} from '../scripts/measured-fittings.mjs';
import {computePanelCutSizeMm} from '../scripts/panel-finish-geometry.mjs';
import {evaluateCraftEngineering as audit} from '../scripts/craft-engineering.mjs';
import {plannedHardware} from '../scripts/drawing-workshop.mjs';
import {expectedHardware} from '../scripts/drawing-inventory.mjs';

const panelId='a/b/shelf-1';
const detail=(sideGapMm,front=.4,rear=.4)=>({identity:panelId,source:'project',sideGapMm,
  totalDeductionMm:2*sideGapMm,edgesMm:{left:.4,right:.4,front,rear}});
const design=(wall=16,width=600,depth=350)=>({orderScope:'calibration',source:'synthetic',width,depth,height:800,
  transfer:[makeAssemblyTransfer({id:'a/b',widthMm:width,depthMm:depth,panelThicknessMm:wall,
    clearHeights:[320,480-3*wall]})]});
const shelf=recipe=>recipe.assemblies[0].panels.find(p=>p.identity===panelId);
const sites=(r,options)=>{
  const report=audit(r,options);
  r.craft={layout:report.layout};
  assert.deepEqual(plannedHardware(r),expectedHardware(r));
  return report;
};

test('four shelf edges preserve the front datum and total reduction independently',()=>{
  function exercise(width,depth,frontFacing,gap,gauge) {
    const row=detail(gap,gauge);
    const input={...design(16,width,depth),shelfDetails:[row]};
    const {recipe}=build(input,{frontFacing});
    const p=shelf(recipe);
    const finished=width-32-2*gap;
    assert.equal(p.faceSizeMm[0],finished);
    assert.deepEqual(computePanelCutSizeMm(p),[finished-.8,Math.round((depth-.4-gauge)*1000)/1000]);
    assert.equal(p.bands.find(b=>b.edge===(frontFacing==='+Z'?'bottom':'top')).thicknessMm,gauge);
    const snapshot=exactSnapshotFromRecipe(recipe);
    assert.equal(verify(recipe,snapshot).ok,true);
    const [a,b]=shelf(snapshot).bands.slice(-2);
    [a.edge,b.edge]=[b.edge,a.edge];
    assert.ok(verify(recipe,snapshot).issues.some(i=>i.code==='BAND_DATA_MISMATCH'));
    const wrong=structuredClone(recipe);
    const edges=wrong.shelfDetails[0].edgesMm;
    [edges.front,edges.rear]=[edges.rear,edges.front];
    assert.throws(()=>validate(wrong),/edge treatment/);
    row.totalDeductionMm=gap;
    assert.throws(()=>build(input),/total deduction/);
  }
  exercise(600,350,'+Z',.5,2);
  property('shelf edge axes and blank',12,r=>exercise(r.int(500,850),r.int(270,610),
    r.pick(['+Z','-Z']),r.pick([.5,1,1.25]),r.pick([.8,1,2])));
  const input={...design(),shelfDetails:[detail(.5)]};
  for (const n of [.4,.8,1]) {
    input.shelfDetails[0].edgesMm={left:n,right:n,front:n,rear:n};
    assert.deepEqual(computePanelCutSizeMm(shelf(build(input).recipe)),[567-2*n,350-2*n]);
  }
  delete input.shelfDetails[0].edgesMm.left;
  assert.throws(()=>build(input),/four shelf/);
});

test('diagnostic smooth stud and collared D5 preserve independent bases',()=>{
  function exercise(frontFacing,width,gap) {
    const smooth={id:'stud',article:'FLIPPER',catalogId:'smooth',sha256:'f'.repeat(64),panelId,
      diagnosticStud:'2574 50',reserveLevels:[-32,32]};
    const pin={id:'pin',article:'D5-collar',catalogId:'d5',sha256:'b'.repeat(64),panelId:'a/b/shelf-2'};
    const input={...design(16,width),hardwareBindings:[smooth,pin],shelfDetails:[
      detail(gap,2),{...detail(1.25,.8),identity:pin.panelId}]};
    input.transfer[0]=makeAssemblyTransfer({id:'a/b',widthMm:width,depthMm:350,clearHeights:[200,250,286]});
    const {recipe}=build(input,{frontFacing,frontEdgeBand:{material:'PVC',thicknessMm:1}});
    if (gap<1) {
      assert.equal(recipe.verdict.ok,false);
      assert.throws(()=>validate(recipe,{native:true}),/Blocked machining/);
    } else validate(recipe,{native:true});
    assert.equal(recipe.totals.calculatedHoles,12);
    assert.ok(recipe.unverified.includes('FLIPPER_SMOOTH_CALIBRATION_REQUIRED'));
    for (const f of recipe.fittings) {
      const smooth=f.assembly==='composite';
      assert.equal(f.bores[0].at[1],smooth?223:479.5);
      assert.equal(f.bores[0].t,smooth?13:9);
      assert.equal(f.bores[0].at[0],f.id.includes('left')?16:width-16);
      if (smooth) {
        assert.deepEqual(f.requiredMemberPatterns,['2574 20','2574 50']);
        assert.equal(Math.abs(f.bores[1].at[0]-f.bores[0].at[0]),6.5);
        assert.throws(()=>requireNativeCalibration([f],[{id:f.id,members:[{name:'2574 36'}]}]),/conflicting/);
        assert.throws(()=>requireNativeCalibration([{...f,diagnosticStud:undefined}]),/catalogCalibrationRequired/);
      }
    }
    delete recipe.hardwareBindings;
    assert.throws(()=>validate(recipe,{native:true}),/matching binding/);
    input.shelfDetails[1]={...detail(.5),identity:pin.panelId};
    assert.throws(()=>build(input),/shelf gap/);
    input.shelfDetails[1]={...detail(1.25),identity:pin.panelId};
    input.shelfDetails[0]=detail(1.001);
    assert.throws(()=>build(input),/shelf gap/);
    delete smooth.diagnosticStud;
    input.shelfDetails[0]=detail(.5);
    assert.throws(()=>build(input),/shelf gap/);
  }
  exercise('+Z',600,0);
  property('stud carrier and pin separation',10,r=>exercise(r.pick(['+Z','-Z']),r.int(450,750),r.pick([0,.5,1])));
});

test('loose supports separate collar contact, pad depth and the glass front',()=>{
  function trial(article,gap,frontFacing='+Z',inset=10,pin=35,thickness=6) {
    const {recipe}=build(design(16,703),{frontFacing,removableShelfSideGapMm:gap,frontEdgeBand:null});
    const p=shelf(recipe),glass=article==='glass';
    const plus=frontFacing==='+Z';
    if (glass) {
      p.worldMaxMm[1]=p.worldMinMm[1]+thickness;
      p.coreThicknessMm=thickness;
      if (plus) p.worldMaxMm[2]-=inset;
      else p.worldMinMm[2]+=inset;
    }
    recipe.workshopHardware={shelves:[{identity:panelId,article,source:'catalog',frontInsetMm:pin,rearInsetMm:30,
      seat:{projectionMm:9,collarMm:article==='D5-collar'?1:0,minBearingMm:4,
        boreDepthMm:9,axisDropMm:glass?4:2.5,diameterMm:5}}]};
    const result=sites(recipe);
    assert.equal(result.layout.sites.length,4);
    assert.equal(plannedHardware(recipe)[0].qty,4);
    assert.equal(plannedHardware(recipe).length,1);
    return result.issues.map(i=>i.code);
  }
  assert.deepEqual(trial('D5-collar',1.25),[]);
  assert.ok(trial('D5-collar',.5).includes('SHELF_COLLAR_INTERFERENCE'));
  assert.deepEqual(trial('D5-smooth',.5),[]);
  assert.ok(trial('D5-smooth',3).includes('SHELF_BEARING_TOO_SHORT'));
  assert.ok(trial('glass',.5,'+Z',10,35,5).includes('GLASS_SHELF_TOO_THIN'));
  property('glass setback is independent of pin depth',12,r=>{
    const facing=r.pick(['+Z','-Z']),pin=r.int(30,40);
    assert.deepEqual(trial('glass',.5,facing,10,pin),[]);
    assert.ok(trial('glass',.5,facing,r.pick([9,11]),pin).includes('GLASS_FRONT_SETBACK'));
    assert.throws(()=>trial('glass',.5,facing,10,r.pick([29,41])),/insets/);
  });
});

test('suffixed KON maps, dowel cylinder reserve and drift use the actual core',()=>{
  function joint(long,wall,seat,driftMm,dowelArticle,frontFacing,hand) {
    const {recipe}=build(design(wall),{frontFacing});
    const receiverId='a/b/side-'+hand;
    recipe.workshopHardware={joints:[{identity:'a/b/bottom',receiverId,article:long?'KON 7x70 IB':'KON 7x50 IB',
      offsetsMm:[40],dowelOffsetsMm:[72],dowelArticle,dowelSeatMm:seat}],
      sideVisibility:[{identity:receiverId,exposure:'wall'}]};
    return sites(recipe,{driftMm,tipMm:0,bodyMaterial:'particleboard',minWallMm:{particleboard:3}});
  }
  function exercise(long,seat,driftMm,dowel,frontFacing,hand) {
    const wall=long?25:16;
    const result=joint(long,wall,seat,driftMm,dowel,frontFacing,hand);
    const [k,d]=result.layout.sites;
    assert.equal(k.headDiameterMm,10);
    assert.equal(k.countersinkDepthMm,1.5);
    assert.deepEqual(k.bores.map(h=>[h.d,h.t]),[[8,wall],[5,long?46:35]]);
    const diameter=dowel==='10x30'?10:8;
    assert.deepEqual(d.bores.map(h=>[h.d,h.t]),[[diameter,seat],[diameter,32-seat]]);
    const thin=diameter===10 && !long;
    assert.equal(result.unverified.some(i=>i.code==='DOWEL_10_THIN_CORE_TRIAL_REQUIRED'),thin);
    assert.equal(result.issues.some(i=>i.code==='BORE_WALL_BELOW_MIN'),thin && driftMm>0);
    assert.throws(()=>joint(long,long?22:25,seat,driftMm,dowel,frontFacing,hand),/matching/);
  }
  exercise(false,10,.5,'10x30','+Z','left');
  exercise(true,12,.5,'8x30','-Z','right');
  property('KON and dowel engagement',24,r=>exercise(r.pick([true,false]),r.pick([10,12]),
    r.pick([0,.25,.5]),r.pick(['8x30','10x30']),r.pick(['+Z','-Z']),r.pick(['left','right'])));
});

test('veneer packs retain fractional values and unresolved balance',()=>{
  const measure=(t,frontMm,backMm)=>build(design(t),{veneer:{frontMm,backMm}}).recipe;
  const one=measure(16.5,.5,0);
  assert.equal(shelf(one).finishedThicknessMm,16.5);
  assert.equal(shelf(one).coreThicknessMm,16);
  assert.ok(one.unverified.includes('VENEER_BALANCE_UNVERIFIED'));
  assert.ok(one.unverified.includes('FRACTIONAL_PACK_UNVERIFIED'));
  property('nominal veneer and core',12,r=>{
    const core=r.int(16,24),gauge=r.pick([.5,1]);
    const pair=measure(core+2*gauge,gauge,gauge);
    assert.equal(shelf(pair).coreThicknessMm,core);
    assert.ok(!pair.unverified.includes('VENEER_BALANCE_UNVERIFIED'));
    assert.ok(measure(core+gauge,gauge,0).unverified.includes('VENEER_BALANCE_UNVERIFIED'));
  });
});
