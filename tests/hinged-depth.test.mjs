import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {resizeHingedDepth,validateHingedDraft} from '../scripts/reference-plan.mjs';
function seed(){
  const side={id:'side',kind:'panel',bounds:{min:[0,0,0],max:[16,600,400]},size:[400,600,16],
    axes:[[0,0,1],[0,1,0],[-1,0,0]],edges:[[[16,0,0],[16,0,400]],[[16,0,400],[16,600,400]],[[16,600,400],[16,600,0]],[[16,600,0],[16,0,0]]],bands:[]};
  const top={id:'top',kind:'panel',bounds:{min:[16,580,0],max:[784,596,400]},size:[768,400,16],
    axes:[[1,0,0],[0,0,-1],[0,1,0]],edges:[[[16,580,400],[784,580,400]],[[784,580,400],[784,580,0]],[[784,580,0],[16,580,0]],[[16,580,0],[16,580,400]]],
    bands:[{edge:[[16,580,400],[784,580,400]],attrs:{Thickness:1}}]};
  const f={id:'f',kind:'fastener',bounds:{min:[0,50,370],max:[16,60,390]},size:[16,10,20],
    pose:[[0,50,370],[1,50,370],[0,51,370],[0,50,371]],holeDefinitions:[]};
  return {family:'hinged',openingWidthMm:768,carcassSizeMm:[800,600,400],rows:[side,top,f],summary:{panels:2,joinery:1,calculatedHoles:1},
    bores:[{panelId:'side',fittingId:'f',position:[0,55,380],direction:[1,0,0],diameterMm:3,depthMm:12,drillMode:2}]};
}
test('depth oracle shrinks both local contour axes, preserves thickness, rigid fitting pose and drilling',()=>{
  const base=seed(),snapshot=JSON.stringify(base),d=resizeHingedDepth(base,360);
  assert.deepEqual(d.carcassSizeMm,[800,600,360]);
  assert.deepEqual(d.rows[0].size,[360,600,16]);assert.deepEqual(d.rows[1].size,[768,360,16]);
  assert.deepEqual(d.rows[2].size,[16,10,20]);assert.deepEqual(d.rows[2].pose[0],[0,50,330]);
  assert.deepEqual(d.rows[1].bands[0].edge,[[16,580,360],[784,580,360]]);
  assert.deepEqual(d.bores,[{...base.bores[0],position:[0,55,340]}]);
  assert.deepEqual(d.rows.map(r=>r.bounds),[{min:[0,0,0],max:[16,600,360]},{min:[16,580,0],max:[784,596,360]},{min:[0,50,330],max:[16,60,350]}]);
  assert.deepEqual(d.rows[2].pose,[[0,50,330],[1,50,330],[0,51,330],[0,50,331]]);
  assert.equal(d.openingWidthMm,768);assert.deepEqual(d.summary,base.summary);
  assert.equal(JSON.stringify(base),snapshot);
});
test('depth oracle rejects rigid plane intersections, unsupported scope and invalid bore anchors',()=>{
  for(const d of [NaN,319,401,360.01])assert.throws(()=>resizeHingedDepth(seed(),d),/scope/);
  const a=seed();a.rows[2].bounds.min[2]=190;assert.throws(()=>resizeHingedDepth(a,360),/Rigid hardware/);
  const b=seed();b.bores[0].position[2]=180;assert.throws(()=>resizeHingedDepth(b,360),/Bore crosses/);
  assert.throws(()=>resizeHingedDepth(resizeHingedDepth(seed(),360),340),/width-only/);
});

test('depth oracle rejects invalid complete source geometry rather than only testing Z',()=>{
  for(const change of [
    s=>{s.bores[0].position[0]=1000;},s=>{s.bores[0].position[1]=1000;},
    s=>{s.bores[0].diameterMm=-10;},s=>{s.bores[0].direction=[10,0,0];},
    s=>{s.bores[0].depthMm=999;},s=>{s.bores[0].drillMode=99;},
    s=>{s.summary.panels=900;},s=>{s.bores.push({...s.bores[0]});s.summary.calculatedHoles++;},
    s=>{s.rows.push({...s.rows[0],id:'copy'});s.summary.panels++;},
    s=>{s.rows[2].pose[1][0]+=10;},
    s=>{s.rows[2].bounds.min[0]=1000;s.rows[2].bounds.max[0]=1016;},
    s=>{s.rows[0].edges[0][0][1]+=5;},s=>{s.rows[0].axes[0]=[0,0,-1];},
    s=>{s.rows[1].bounds.min[0]-=1;s.rows[1].bounds.max[0]-=1;s.rows[1].edges=s.rows[1].edges.map(e=>e.map(v=>[v[0]-1,v[1],v[2]]));s.rows[1].bands=s.rows[1].bands.map(b=>({...b,edge:b.edge.map(v=>[v[0]-1,v[1],v[2]])}));}
  ]){const s=seed();change(s);assert.throws(()=>resizeHingedDepth(s,360));}
});

test('generated tenth-millimetre depth cases preserve rigid geometry, contour topology and bore identities',()=>{
 for(let i=0;i<80;i++){
   const depth=400-i,base=seed(),d=resizeHingedDepth(base,depth),delta=depth-400;
   validateHingedDraft(d);
   assert.equal(d.carcassSizeMm[2],depth);assert.deepEqual(d.rows[2].size,base.rows[2].size);
   assert.equal(d.bores[0].position[2],380+delta);assert.deepEqual(d.bores[0].direction,base.bores[0].direction);
   assert.equal(d.bores[0].diameterMm,base.bores[0].diameterMm);assert.equal(d.bores[0].depthMm,base.bores[0].depthMm);
 }
});

test('property: depth changes preserve full rigid basis, finish and drilling for tenth-mm inputs',()=>{
  property('hinged-depth',96,r=>{
    const d=r.int(3200,4000)/10,base=seed(),copy=structuredClone(base),p=resizeHingedDepth(base,d),delta=d-400;
    validateHingedDraft(p);
    assert.deepEqual(base,copy);
    assert.equal(p.carcassSizeMm[2],d);
    assert.deepEqual(p.rows[2].size,base.rows[2].size);
    for(let i=0;i<4;i++)assert.ok(Math.abs(p.rows[2].pose[i][2]-base.rows[2].pose[i][2]-delta)<1e-8);
    assert.deepEqual(p.rows[2].pose.map(v=>v.slice(0,2)),base.rows[2].pose.map(v=>v.slice(0,2)));
    assert.ok(Math.abs(p.bores[0].position[2]-380-delta)<1e-8);
    assert.deepEqual({...p.bores[0],position:base.bores[0].position},base.bores[0]);
    assert.ok(Math.abs(p.rows[1].bands[0].edge[0][2]-d)<1e-8);
    assert.equal(p.openingWidthMm,base.openingWidthMm);
    for(const bad of [d=>{d.bores[0].depthMm=r.int(100,999);},d=>{d.bores[0].drillMode=r.int(10,99);},
      d=>{d.rows[2].pose[1][0]+=r.int(2,20);},d=>{d.rows[0].edges[0][0][1]+=r.int(1,20);}]){
      const x=seed();bad(x);assert.throws(()=>resizeHingedDepth(x,360));
    }
  });
});

test('hinged seed blind depth retains material along signed face and edge drilling axes',()=>{
 for(const [axis,extent] of [[0,16],[1,600],[2,400]])for(const sign of [-1,1]){
  const s=seed(),h=s.bores[0];h.position=[8,55,380];h.position[axis]=sign>0?0:extent;
  h.direction=[0,0,0];h.direction[axis]=sign;
  h.depthMm=extent-1;validateHingedDraft(s);
  for(const depth of [extent,extent-0.0005,extent+0.001]){
   h.depthMm=depth;assert.throws(()=>validateHingedDraft(s),/blind bore|axis leaves panel/);
  }
  h.depthMm=extent;h.drillMode=1;validateHingedDraft(s);
 }
 const s=seed(),h=s.bores[0];h.position=[0,55,380];h.direction=[Math.SQRT1_2,Math.SQRT1_2,0];
 h.depthMm=16/Math.SQRT1_2-0.01;validateHingedDraft(s);
 h.depthMm=16/Math.SQRT1_2;assert.throws(()=>validateHingedDraft(s),/blind bore/);
});

test('hinged seed near-unit direction cannot manufacture a false blind residual',()=>{
 for(const sign of [-1,1])for(const norm of [0.9991,0.9995,0.9999,1,1.0005,1.0009]){
  const s=seed(),h=s.bores[0];h.position=[sign>0?0:16,55,380];h.direction=[sign*norm,0,0];
  h.depthMm=10;const original=structuredClone(s);validateHingedDraft(s);assert.deepEqual(s,original);
  for(const depth of [16-0.0005,16,16.001]){
   h.depthMm=depth;assert.throws(()=>validateHingedDraft(s),/blind bore|axis leaves panel/);
  }
  h.depthMm=15.99;validateHingedDraft(s);
  h.drillMode=1;h.depthMm=16;validateHingedDraft(s);
 }
 const s=seed(),h=s.bores[0];h.direction=[Math.SQRT1_2*0.9995,Math.SQRT1_2*0.9995,0];
 h.depthMm=16/Math.SQRT1_2-0.01;validateHingedDraft(s);
 h.depthMm=16/Math.SQRT1_2;assert.throws(()=>validateHingedDraft(s),/blind bore/);
});
