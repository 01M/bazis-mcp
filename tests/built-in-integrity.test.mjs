import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {measuredFrontOffsetUm} from '../scripts/measured-transfer.mjs';
import {verifyGrooveMesh} from '../scripts/panel-finish-geometry.mjs';

test('niche depth combines overhangs with wall gaps and front projections',()=>{
  property('installed depth',40,({int})=>{
    const f=int(25,65),r=int(10,30),g=int(1,8);
    const c={depthMm:520,countertop:{frontMm:f,rearMm:r},niche:{frontGapMm:g,rearGapMm:3},
      doors:{thicknessMm:16},back:{mode:'overlay',thicknessMm:6}};
    const depth=(520+f+r+g+3)*1000;
    assert.equal(measuredFrontOffsetUm(c,depth),(f+g)*1000);
    assert.throws(()=>measuredFrontOffsetUm(c,depth-1),/depth mismatch/);
    c.countertop.frontMm=0;
    assert.equal(measuredFrontOffsetUm(c,depth-(f-18)*1000),(18+g)*1000);
  });
});

test('open cutouts require full disjoint walls and no bridging triangles',()=>{
  property('through walls',25,({int})=>{
    const t=int(16,44), w=int(100,300),d=int(90,250);
    const g={axis:0,highFace:true,through:true,centerMm:40+d/2,startMm:30,endMm:30+w,widthMm:d,depthMm:t};
    const xy=[[30,40],[30+w,40],[30+w,40+d],[30,40+d]];
    const triangles=xy.flatMap((p,i)=>{
      const q=xy[(i+1)%4];
      return [[...p,0],[...q,0],[...q,t],[...q,t],[...p,t],[...p,0]];
    });
    const check=vertices=>verifyGrooveMesh(vertices,{sizeMm:[500,400,t],grooves:[g]}).ok;
    assert.equal(check(triangles),true);
    assert.equal(check(triangles.slice(3)),false);
    assert.equal(check([...triangles,[0,0,t],[500,0,t],[0,400,t]]),false);
    assert.equal(check([...triangles.slice(3),...triangles.slice(3,6)]),false);
  });
});
