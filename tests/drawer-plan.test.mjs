import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DrawerGeometryError,planDrawer} from '../dist/drawer-plan.js';

const spec={runner:'blum-tandem-560h',openingWidthMm:568,openingDepthMm:500,openingHeightMm:200,
 nominalLengthMm:450,sideThicknessMm:16,frontBackThicknessMm:16,boxHeightMm:140,
 bottomThicknessMm:8,bottomRecessMm:13,grooveDepthMm:5,grooveClearanceMm:0.2,boxBottomYmm:20,boxFrontZmm:0};

test('TANDEM drawer envelope and five cut parts',()=>{
 const p=planDrawer(spec);
 assert.equal(p.internalWidthMm,526);
 assert.equal(p.boxWidthMm,558);
 assert.equal(p.boxDepthMm,440);
 assert.equal(p.sideClearanceMm,5);
 assert.equal(p.panels.length,5);
 assert.deepEqual(p.panels[4],{id:'drawer-bottom',originMm:{x:16,y:33,z:11},sizeMm:{x:536,y:8,z:418}});
 assert.deepEqual(p.cutList.map(x=>[x.quantity,x.lengthMm,x.widthMm,x.thicknessMm]),[[2,440,140,16],[2,526,140,16],[1,536,418,8]]);
 assert.equal(p.runner.articleVerified,false);
});
test('bottom groove draft contains each intended wall intersection',()=>{
 const p=planDrawer(spec),b=p.panels[4];
 for(const wall of p.panels.slice(0,4)){
  const g=p.grooves.find(x=>x.panelId===wall.id);
  for(const a of ['x','y','z']){
   const min=Math.max(b.originMm[a],wall.originMm[a]),max=Math.min(b.originMm[a]+b.sizeMm[a],wall.originMm[a]+wall.sizeMm[a]);
   assert.ok(max>min);
   assert.ok(g.originMm[a]<=min&&g.originMm[a]+g.sizeMm[a]>=max);
  }
 }
});
test('drawer planner rejects incompatible dimensions instead of guessing',()=>{
 for(const patch of [{openingWidthMm:42},{openingDepthMm:452},{boxBottomYmm:70},
  {boxHeightMm:21},{grooveDepthMm:8,frontBackThicknessMm:8},{boxFrontZmm:48}]){
   assert.throws(()=>planDrawer({...spec,...patch}),DrawerGeometryError);
 }
 for(const patch of [{nominalLengthMm:451},{sideThicknessMm:18},{bottomRecessMm:11},{runner:'unknown'}]){
   assert.throws(()=>planDrawer({...spec,...patch}),{name:'ZodError'});
 }
});

test('property: generated TANDEM widths preserve groove coverage and five cut parts',()=>{
  property('drawer-groove',96,r=>{
    const p=planDrawer({...spec,openingWidthMm:r.int(300,900)}),b=p.panels[4];
    assert.equal(p.panels.length,5);assert.equal(p.runner.articleVerified,false);
    for(const wall of p.panels.slice(0,4)){
      const g=p.grooves.find(x=>x.panelId===wall.id);
      for(const a of ['x','y','z']){
        const min=Math.max(b.originMm[a],wall.originMm[a]),max=Math.min(b.originMm[a]+b.sizeMm[a],wall.originMm[a]+wall.sizeMm[a]);
        assert.ok(max>min);assert.ok(g.originMm[a]<=min&&g.originMm[a]+g.sizeMm[a]>=max);
      }
    }
  });
});
