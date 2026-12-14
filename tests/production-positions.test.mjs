import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
const sandbox={};
vm.runInNewContext(source.slice(0,source.lastIndexOf('(() => {')),sandbox);
test('internal identity survives changing production designation; invalid property rejected',()=>{
  const o={Designation:'DRAFT.WALL.12'},m=new Map(),api={GetObjectUserProperties:()=>m};
  assert.equal(sandbox.moventoIdentity(o,api,false),'DRAFT.WALL.12');
  m.set('bazis-mcp.identity','DRAFT.WALL.12');o.Designation='P.001';
  assert.equal(sandbox.moventoIdentity(o,api,true),'DRAFT.WALL.12');
  assert.equal(sandbox.moventoIdentity(o,api,false),null);
  m.set('bazis-mcp.identity','invalid');
  assert.throws(()=>sandbox.moventoIdentity(o,api,true),/Invalid internal/);
});
test('native arranger loads installed settings, compares finish and drilling, rejects native errors',()=>{
  const model={},parameters={options:{LoadFromSettings(){this.loaded=true;}}};
  const arranger={parameters,errors:[],ArrangeObjects(){return true;}};
  const api={NewArranger:()=>arranger,ArrangeMode:{allObjects:1,check:2},ArrangeAccuarcy:{thousandth:3}};
  sandbox.nativeMoventoArrange(api,model,'allObjects');
  assert.equal(parameters.list,model);assert.equal(parameters.arrangeMode,1);
  assert.equal(parameters.options.loaded,true);assert.equal(parameters.options.comparePanelHoles,true);
  for(const key of ['arrangeAssemblies','arrangeFasteners','comparePanelButts','comparePanelButtOrder','comparePanelCuts',
    'comparePanelFaceType','comparePanelHoles','comparePanelNames','comparePanelPlastics','comparePanelTexture',
    'comparePanelThickness','compareThroughHolesDir','compareMaterialAttendance'])assert.equal(parameters.options[key],true,key);
  assert.equal(parameters.options.comparisonAccuracyType,3);assert.equal(parameters.selectedOnly,false);
  assert.equal(parameters.options.compareUserProperties,false);
  sandbox.nativeMoventoArrange(api,model,'check');assert.equal(parameters.arrangeMode,2);
  arranger.errors=[{message:'conflict'}];
  assert.throws(()=>sandbox.nativeMoventoArrange(api,model,'check'),/conflict/);
});

test('property: native numbering never substitutes production designation for durable identity',()=>{
  property('numbering-identity',64,r=>{
    const identity='DRAFT.WALL.12',o={Designation:'P.'+r.int(1,100000)},m=new Map([['bazis-mcp.identity',identity]]),api={GetObjectUserProperties:()=>m};
    assert.equal(sandbox.moventoIdentity(o,api,true),identity);
    assert.equal(sandbox.moventoIdentity(o,api,false),null);
    m.set('bazis-mcp.identity','invalid-'+r.int(1,10000));assert.throws(()=>sandbox.moventoIdentity(o,api,true));
  });
});

test('property: numbering overrides arbitrary installed comparison settings without masking native failure',()=>{
  const keys=['arrangeAssemblies','arrangeFasteners','comparePanelButts','comparePanelButtOrder','comparePanelCuts',
    'comparePanelFaceType','comparePanelHoles','comparePanelNames','comparePanelPlastics','comparePanelTexture',
    'comparePanelThickness','compareThroughHolesDir','compareMaterialAttendance'];
  property('numbering-options',64,r=>{
    const model={},settings=Object.fromEntries([...keys,'compareUserProperties'].map(k=>[k,r.pick([true,false])]));
    const options={LoadFromSettings(){Object.assign(this,settings);}},parameters={options},mode=r.pick(['allObjects','check']),
      success=r.pick([true,false]),errors=r.pick([[],[{message:'synthetic conflict'}]]);
    const arranger={parameters,errors,ArrangeObjects(){return success;}};
    const api={NewArranger:()=>arranger,ArrangeMode:{allObjects:1,check:2},ArrangeAccuarcy:{thousandth:3}};
    if(success&&errors.length===0)assert.doesNotThrow(()=>sandbox.nativeMoventoArrange(api,model,mode));
    else assert.throws(()=>sandbox.nativeMoventoArrange(api,model,mode));
    assert.equal(parameters.list,model);assert.equal(parameters.arrangeMode,api.ArrangeMode[mode]);assert.equal(parameters.selectedOnly,false);
    for(const k of keys)assert.equal(options[k],true,k);
    assert.equal(options.compareUserProperties,false);assert.equal(options.comparisonAccuracyType,3);
  });
});
