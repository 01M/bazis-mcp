import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {revisionFixture} from '../fixtures/order-revision.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {validateObservation} from '../scripts/order-revision.mjs';
import {validateHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

test('binding and catalog limits retain the last identity and reject overflow',()=>{
  const entries=Array.from({length:1024},(_,i)=>({
    id:'mount'+i,article:'FLIPPER',panelId:'unit/shelf-'+i,catalogId:'item'+i,sha256:'e'.repeat(64)
  }));
  const state=revisionFixture().current;
  const pins=state.catalog.fittings=Object.fromEntries(entries.map(b=>[b.catalogId,b.sha256]));
  validateHardwareBindings(entries);
  validateObservation(state);
  property('late pin corruption',12,r=>{
    const i=r.int(128,1023), b=entries[i];
    pins[b.catalogId]='?';
    assert.throws(()=>validateObservation(state),/fitting pins/);
    pins[b.catalogId]=b.sha256;
    assert.throws(()=>validateHardwareBindings(entries.with(i,{...b,panelId:entries[0].panelId})),/duplicate target/);
  });
  pins.extra='e'.repeat(64);
  assert.throws(()=>validateObservation(state),/fitting pins/);
  assert.throws(()=>validateHardwareBindings([...entries,{...entries[0],id:'extra',panelId:'extra'}]),/invalid binding list/);
});

test('panel cap is cumulative on compilation and independent recipe admission',()=>{
  const plan={source:'tall cabinets',width:19200,height:2200,depth:360,
    transfer:Array.from({length:32},(_,i)=>makeAssemblyTransfer({
      id:'run'+i+'/body',originMm:[600*i,0,0],heightMm:2200,
      // 28 shelves and four carcass panels per cabinet.
      clearHeights:[...Array(28).fill(59),68]
    }))};
  const {recipe}=compileMeasuredDraftRecipe(plan);
  assert.equal(recipe.totals.panels,1024);
  assert.equal(validateMeasuredDraftRecipe(recipe),true);
  plan.transfer[31]=makeAssemblyTransfer({id:'run31/body',originMm:[18600,0,0],heightMm:2200,
    clearHeights:[...Array(29).fill(56),80]});
  assert.throws(()=>compileMeasuredDraftRecipe(plan),/maximum panel limit \(1024\)/);
  recipe.assemblies.at(-1).panels.push({});
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/maximum panel limit/);
});
