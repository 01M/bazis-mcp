import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {diffMeasuredRecipes} from '../scripts/measured-diff.mjs';

test('stable panel and machining identities survive numbering and order changes',()=>{
  property('edit diff',48,({int})=>{
    const d=int(2,20);
    const a={assemblies:[{panels:[{identity:'a',designation:'1',grooves:[{depthMm:d}]},{identity:'b'}]}],
      fittings:[{id:'h',catalogId:'old',bores:[{panelId:'b',d}]}]};
    const b=structuredClone(a);
    const panels=b.assemblies[0].panels.reverse();
    panels[1].designation='3';
    panels[1].grooves[0].depthMm++;
    panels[0].material='new';
    b.fittings[0].bores[0].d++;
    b.fittings[0].catalogId='other';
    const diff=diffMeasuredRecipes(a,b);
    assert.deepEqual(diff.panels.unchanged,['a']);
    for (const kind of ['panels','hardware','holes','grooves']) assert.equal(diff[kind].changed.length,1);
    assert.equal(diff.holes.changed[0].after.d,d+1);
    b.fittings=[];
    assert.equal(diffMeasuredRecipes(a,b).holes.removed.length,1);
    assert.equal(diffMeasuredRecipes(b,a).hardware.added.length,1);
  });
});
