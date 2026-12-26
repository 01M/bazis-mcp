import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {modules,resizeLevel} from '../scripts/measured-edit-operations.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {compositeHingeSite} from '../fixtures/measured-fittings.mjs';

test('tier edits preserve the installed depth including both finishes and the lower opening datum',()=>{
  property('lift tier closure',28,({int})=>{
    const height=int(370,590),depth=int(310,510),back=int(5,15),thicknessMm=int(16,24);
    const cabinet={depthMm:320,panelThicknessMm:16,shelfCount:1,clearHeights:[106,266],
      back:{mode:'overlay',thicknessMm:back},doors:{mode:'overlay-lift',thicknessMm,gapMm:2}};
    const level={id:'top',height:420,modules:[{id:'u',cabinet},{id:'v',cabinet:structuredClone(cabinet)}]};
    const gap={id:'gap',height:580,reserve:true};
    const p={depth:580,runs:[{id:'r',levels:[gap,level]}]};
    resizeLevel(p,{levelId:'r/gap',height:612});
    resizeLevel(p,{levelId:'r/top',height,depth});
    assert.equal(gap.height,612);
    assert.equal(level.depth,depth);
    for (const {c} of modules(p).values()) {
      assert.deepEqual(c.clearHeights,[106,height-154]);
      assert.equal(c.depthMm,depth-thicknessMm-2-back);
    }
    assert.throws(()=>resizeLevel(p,{levelId:'r/gap',depth}),/tier depth/);
    assert.throws(()=>resizeLevel(p,{levelId:'r/top',depth:581}),/tier depth/);
  });
});

test('a pinned side hinge cannot become a lift mechanism by changing the panel identity',()=>{
  const f=compositeHingeSite();
  const side={identity:f.panelIds[0],panelId:'side-left',role:'side',
    worldMinMm:[0,0,26],worldMaxMm:[16,700,420]};
  const leaf={identity:'a/door-top',panelId:'door-top',role:'door',hingeSide:'top',
    worldMinMm:[2,2,8],worldMaxMm:[598,698,24]};
  for (const b of f.bores) if (b.panelId===f.panelIds[1]) b.panelId=leaf.identity;
  f.panelIds[1]=leaf.identity;
  assert.throws(()=>validateFittingLayout([f],[{id:'a',panels:[side,leaf]}]),/uncalibrated lift hardware/);
});
