import test from 'node:test';
import assert from 'node:assert/strict';
import {resizeHingedDepth} from '../scripts/reference-plan.mjs';
function seed(){
  const side={id:'side',kind:'panel',bounds:{min:[0,0,0],max:[16,600,400]},size:[400,600,16],
    axes:[[0,0,1],[0,1,0],[-1,0,0]],edges:[[[16,0,0],[16,0,400]],[[16,0,400],[16,600,400]],[[16,600,400],[16,600,0]],[[16,600,0],[16,0,0]]],bands:[]};
  const top={id:'top',kind:'panel',bounds:{min:[16,580,0],max:[784,596,400]},size:[768,400,16],
    axes:[[1,0,0],[0,0,-1],[0,1,0]],edges:[[[16,580,400],[784,580,400]],[[784,580,400],[784,580,0]],[[784,580,0],[16,580,0]],[[16,580,0],[16,580,400]]],
    bands:[{edge:[[16,580,400],[784,580,400]],attrs:{Thickness:1}}]};
  const f={id:'f',kind:'fastener',bounds:{min:[0,50,370],max:[16,60,390]},size:[16,10,20],
    pose:[[0,50,370],[1,50,370],[0,51,370],[0,50,371]],holeDefinitions:[]};
  return {family:'hinged',carcassSizeMm:[800,600,400],rows:[side,top,f],
    bores:[{panelId:'side',fittingId:'f',position:[0,55,380],direction:[1,0,0],diameterMm:3,depthMm:12,drillMode:2}]};
}
test('depth oracle shrinks both local contour axes, preserves thickness, rigid fitting pose and drilling',()=>{
  const base=seed(),snapshot=JSON.stringify(base),d=resizeHingedDepth(base,360);
  assert.deepEqual(d.carcassSizeMm,[800,600,360]);
  assert.deepEqual(d.rows[0].size,[360,600,16]);assert.deepEqual(d.rows[1].size,[768,360,16]);
  assert.deepEqual(d.rows[2].size,[16,10,20]);assert.deepEqual(d.rows[2].pose[0],[0,50,330]);
  assert.deepEqual(d.rows[1].bands[0].edge,[[16,580,360],[784,580,360]]);
  assert.deepEqual(d.bores[0].position,[0,55,340]);
  assert.equal(JSON.stringify(base),snapshot);
});
test('depth oracle rejects rigid plane intersections, unsupported scope and invalid bore anchors',()=>{
  for(const d of [NaN,319,401,360.01])assert.throws(()=>resizeHingedDepth(seed(),d),/scope/);
  const a=seed();a.rows[2].bounds.min[2]=190;assert.throws(()=>resizeHingedDepth(a,360),/Rigid hardware/);
  const b=seed();b.bores[0].position[2]=180;assert.throws(()=>resizeHingedDepth(b,360),/Bore crosses/);
  assert.throws(()=>resizeHingedDepth(resizeHingedDepth(seed(),360),340),/width-only/);
});
