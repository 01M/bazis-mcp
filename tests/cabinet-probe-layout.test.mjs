import {property} from '../fixtures/property.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { cabinetProbeLayout, edgeCalibrationLayout, bandedCabinetLayout, drillingCalibrationLayout, drilledCabinetLayout, cabinetAcceptanceLayout } from '../scripts/cabinet-probe-layout.mjs';
import { planCabinet } from '../dist/cabinet-plan.js';

test('native probe layout uses the existing planner and maps all eight corners', () => {
  const l = cabinetProbeLayout();
  assert.equal(l.stage, 'nominal-geometry-only');
  assert.deepEqual(l.plan, planCabinet(l.spec));
  assert.equal(l.placements.length, 6);
  assert.equal(l.plan.fabricationDraft.frontBands.length, 6);
  assert.equal(l.plan.fabricationDraft.dowelJoints.length, 8);
  for (const p of l.placements) {
    const part = l.plan.panels.find(part => part.id === p.panelId);
    assert.ok(part);
    assert.equal(p.faceSizeMm[2], l.spec.panelThicknessMm);
    const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    assert.deepEqual(cross(p.localX, p.localY).map(n => n || 0), p.localZ);
    const point = (u, v, w) => p.ownerOriginMm.map((x, i) =>
      x + l.blockOriginMm[i] + u*p.localX[i] + v*p.localY[i] + w*p.localZ[i]);
    const [a,b,c] = p.faceSizeMm;
    const corners = [0,a].flatMap(x => [0,b].flatMap(y => [0,c].map(z => point(x,y,z))));
    const expectedMin = Object.values(part.originMm).map((x,i) => x + l.blockOriginMm[i]);
    const expectedMax = expectedMin.map((x,i) => x + Object.values(part.sizeMm)[i]);
    assert.deepEqual([0,1,2].map(i => Math.min(...corners.map(p => p[i]))), expectedMin);
    assert.deepEqual([0,1,2].map(i => Math.max(...corners.map(p => p[i]))), expectedMax);
    assert.deepEqual(p.worldMinMm, expectedMin);
    assert.deepEqual(p.worldMaxMm, expectedMax);
    assert.equal(p.frontPlaneZ, part.originMm.z);
    const contour = [point(0,0,0),point(a,0,0),point(a,b,0),point(0,b,0)];
    assert.equal(contour.filter((v,i) =>
      v[2] === p.frontPlaneZ && contour[(i+1)%4][2] === p.frontPlaneZ).length, 1);
  }
});

test('unprepared native probe stops before touching any native APIs or files', () => {
  const script = readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8') +
    '\n' + readFileSync(new URL('../bridge/probes/09-cabinet-layout.js', import.meta.url), 'utf8');
  assert.throws(() => runInNewContext(script, { require: () => ({}) }), /Prepare an authorized probe/);
});

test('edge calibration isolates two identical planner-derived side panels with opposite clip flags', () => {
  const l = edgeCalibrationLayout();
  assert.equal(l.stage, 'edge-calibration');
  assert.equal(l.placements.length, 2);
  const [a,b] = l.placements;
  assert.deepEqual(a.faceSizeMm, [560,720,16]);
  assert.deepEqual(a.faceSizeMm, b.faceSizeMm);
  assert.deepEqual(a.band, { thicknessMm:1, widthMm:16, lengthMm:720, clipPanel:true });
  assert.deepEqual(b.band, {...a.band, clipPanel:false});
  assert.ok(a.worldMaxMm[0] < b.worldMinMm[0]);
  assert.equal(a.frontPlaneZ, b.frontPlaneZ);
  assert.deepEqual(l.plan, cabinetProbeLayout().plan);
});

test('banded cabinet retains nominal panel geometry and maps all six planner front bands', () => {
  const nominal = cabinetProbeLayout(), banded = bandedCabinetLayout();
  assert.equal(banded.stage, 'banded-cabinet');
  assert.deepEqual(banded.plan, nominal.plan);
  assert.deepEqual(banded.placements.map(({band, ...p}) => p), nominal.placements);
  assert.equal(banded.placements.length, 6);
  assert.deepEqual(banded.placements.map(p => p.band.lengthMm), [720,720,768,768,768,768]);
  assert.equal(banded.placements.reduce((n,p) => n + p.band.lengthMm, 0), 4512);
  for (const p of banded.placements) {
    const b = nominal.plan.fabricationDraft.frontBands.find(b => b.panelId === p.panelId);
    assert.deepEqual(p.band, { thicknessMm:b.thicknessMm, widthMm:b.widthMm, lengthMm:b.lengthMm, clipPanel:true });
  }
});

test('drilling calibration selects one existing planner joint and its two banded panels', () => {
  const l = drillingCalibrationLayout(), full = bandedCabinetLayout();
  assert.equal(l.stage,'drilling-calibration');
  assert.deepEqual(l.plan,full.plan);
  assert.deepEqual(l.placements,full.placements.filter(p=>['side-left','bottom'].includes(p.panelId)));
  assert.deepEqual(l.joint,full.plan.fabricationDraft.dowelJoints[0]);
  assert.deepEqual(l.joint.holes.map(h=>h.panelId),['side-left','bottom']);
  assert.deepEqual(l.joint.holes.map(h=>h.depthMm),[12,20]);
  assert.deepEqual(l.joint.holes.map(h=>h.entryMm),[{x:16,y:8,z:40},{x:16,y:8,z:40}]);
  assert.deepEqual(l.joint.holes.map(h=>h.direction),[{x:-1,y:0,z:0},{x:1,y:0,z:0}]);
});

test('full drilling retains the validated cabinet and selects all eight existing joints', () => {
  const l = drilledCabinetLayout(), b = bandedCabinetLayout();
  assert.equal(l.stage,'drilled-cabinet');
  assert.deepEqual(l.placements,b.placements);
  assert.deepEqual(l.joints,b.plan.fabricationDraft.dowelJoints);
  assert.equal(new Set(l.joints.map(j=>j.id)).size,8);
  const holes = l.joints.flatMap(j=>j.holes);
  assert.equal(holes.length,16);
  assert.deepEqual(l.placements.map(p=>holes.filter(h=>h.panelId===p.panelId).length),[4,4,4,4,0,0]);
});

test('bounded acceptance uses actual planner for variable geometry and shelf counts', () => {
  for (const [w,h,d,count,inset] of [[450,601,350,0,0],[900,1000,420,4,35],[800,1800,560,8,20]]) {
    const spec={widthMm:w,heightMm:h,depthMm:d,panelThicknessMm:16,shelfCount:count,
      shelfFrontInsetMm:inset,frontEdgeBandThicknessMm:1,carcassJoinery:'dowel8x30'};
    const l=cabinetAcceptanceLayout(spec);
    assert.deepEqual(l.plan,planCabinet(spec));
    assert.equal(l.placements.length,4+count);
    assert.equal(l.joints.length,8);
    assert.deepEqual(l.placements.map(p=>p.band.lengthMm),[h,h,...Array(2+count).fill(w-32)]);
    assert.equal(l.placements.at(-1).worldMaxMm[2],d);
    assert.ok(l.joints.every(j=>j.holes.every(hole=>[16,w-16].includes(hole.entryMm.x))));
  }
  for(const override of [{panelThicknessMm:18},{frontEdgeBandThicknessMm:2},{shelfCount:9},{carcassJoinery:undefined}]){
    assert.throws(()=>cabinetAcceptanceLayout({...cabinetProbeLayout().spec,...override}),/Acceptance supports/);
  }
  assert.throws(()=>cabinetAcceptanceLayout({...cabinetProbeLayout().spec,widthMm:10}));
});

test('native extended layout supports vertical back and all four door edges',()=>{
  const l=cabinetAcceptanceLayout({...cabinetProbeLayout().spec,back:'overlay6',doors:'overlay-double16'});
  const [back,left,right]=l.placements.slice(-3);
  assert.deepEqual(back.faceSizeMm,[800,720,6]);
  assert.deepEqual(back.bands,[]);
  for(const p of [left,right]) {
    assert.equal(p.vertical,true);
    assert.deepEqual(p.localZ,[0,0,1]);
    assert.deepEqual(p.faceSizeMm,[397,716,16]);
    assert.equal(p.bands.length,4);
    assert.deepEqual(p.bands.map(b=>b.lengthMm),[716,716,397,397]);
    assert.equal(p.worldMinMm[2],-18);
    assert.equal(p.worldMaxMm[2],-2);
  }
  assert.equal(l.placements.reduce((n,p)=>n+(p.bands?.length??Number(Boolean(p.band))),0),14);
});

test('property: native section admission independently binds each panel box, basis, band and section identity',()=>{
  const ctx={};runInNewContext(readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8'),ctx);
  property('section-native-placements',96,r=>{
    const n=r.int(2,4),heightMm=r.int(600,1800),depthMm=r.int(300,600);
    let budget=8-(n-1);
    const sections=Array.from({length:n},(_,i)=>{
      const shelfCount=r.int(0,Math.min(3,budget));budget-=shelfCount;
      return {id:'s'+i,openingWidthMm:r.int(200,500),shelfCount,shelfFrontInsetMm:shelfCount?r.int(0,40):0};
    });
    const spec={widthMm:sections.reduce((n,s)=>n+s.openingWidthMm,0)+(n+1)*16,heightMm,depthMm,
      panelThicknessMm:16,frontEdgeBandThicknessMm:1,carcassJoinery:'dowel8x30',sections};
    const l=cabinetAcceptanceLayout(spec);
    assert.equal(ctx.validateSectionedCabinetPlacements(l),true);
    assert.equal(l.joints.length,8);
    for(const part of l.plan.panels){
      const p=l.placements.find(p=>p.panelId===part.id),size=part.sizeMm;
      assert.deepEqual(p.worldMinMm,[1000+part.originMm.x,part.originMm.y,part.originMm.z]);
      assert.deepEqual(p.worldMaxMm,[1000+part.originMm.x+size.x,part.originMm.y+size.y,part.originMm.z+size.z]);
      assert.equal(p.faceSizeMm[2],16);
      if(part.role==='partition'){assert.deepEqual(p.localZ,[-1,0,0]);assert.equal(p.band.lengthMm,heightMm-32);}
      assert.equal(ctx.validateSectionedCabinetPlacements({...l,placements:l.placements.filter(x=>x!==p)}),false);
    }
    for(const change of [p=>{p.ownerOriginMm[0]+=1;},p=>{p.localZ=p.localZ.map(x=>-x);},
      p=>{p.worldMaxMm[2]+=1;},p=>{p.band.lengthMm+=1;},p=>{p.panelId='unknown';}]){
      const bad=structuredClone(l);change(bad.placements[r.int(0,bad.placements.length-1)]);
      assert.equal(ctx.validateSectionedCabinetPlacements(bad),false);
    }
    const bad=structuredClone(l);bad.spec.sections[0].openingWidthMm+=1;
    assert.equal(ctx.validateSectionedCabinetPlacements(bad),false);
  });
});

test('property: clean section draft uses no synthetic joinery and exact native admission',async()=>{
  const {compileSectionDraft}=await import('../scripts/sectioned-worker-plan.mjs');
  const ctx={productPlanner:{equivalent:(a,b)=>JSON.stringify(a)===JSON.stringify(b)}};
  runInNewContext(readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8'),ctx);
  property('clean-section-plan',64,r=>{
    const sections=[{id:'left',openingWidthMm:r.int(200,500),shelfCount:r.int(0,3)},
      {id:'right',openingWidthMm:r.int(200,500),shelfCount:r.int(0,3)}];
    const spec={widthMm:sections.reduce((n,s)=>n+s.openingWidthMm,48),heightMm:r.int(600,1500),
      depthMm:r.int(300,600),panelThicknessMm:16,frontEdgeBandThicknessMm:1,sections};
    const {plan,layout}=compileSectionDraft(spec,'layout-'+'a'.repeat(32));
    assert.equal(ctx.validateSectionedDraftPlan(plan,layout),true);
    assert.equal(plan.calculatedHoles,0);assert.equal(plan.attachmentVerified,false);
    assert.equal(layout.plan.fabricationDraft.dowelJoints.length,0);
    for(const bad of [{...plan,attachmentVerified:true},{...plan,panels:plan.panels+1},{...plan,calculatedHoles:1},
      {...plan,spec:{...spec,carcassJoinery:'dowel8x30'}}])assert.equal(ctx.validateSectionedDraftPlan(bad,layout),false);
    assert.throws(()=>compileSectionDraft({...spec,carcassJoinery:'dowel8x30'},plan.projectId));
  });
});
