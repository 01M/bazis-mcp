import test from 'node:test';
import assert from 'node:assert/strict';
import {property,propertyAsync} from '../fixtures/property.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';
import {editMeasuredProject as editTool} from '../dist/measured-tools.js';

const moduleId='one/body';
const project=()=>({source:'synthetic',width:900,height:800,depth:450,runs:[{id:'one',width:900,
  levels:[{id:'body',height:800,cabinet:{depthMm:450,panelThicknessMm:16,shelfCount:0}}]}]});
const cabinet=(p,index=0)=>p.runs[index].levels[0].cabinet;
const resize=fields=>({op:'resize',moduleId,...fields});

test('a repeated resize does not move the shelf or generate a spurious diff',()=>{
  const p=project();
  Object.assign(cabinet(p),{shelfCount:1,clearHeights:[200,552]});
  const same=editMeasuredProject(p,[resize({height:800})]);
  assert.deepEqual(same.measured,p);
  assert.deepEqual(same.diff.panels.changed,[]);
  const taller=editMeasuredProject(p,[resize({height:840})]);
  assert.deepEqual(cabinet(taller.measured).clearHeights,[200,592]);
  assert.ok(taller.diff.panels.unchanged.includes(moduleId+'/shelf-1'));
  const restored=editMeasuredProject(taller.measured,[resize({height:800})],taller.options);
  assert.deepEqual(restored.measured,p);
  assert.deepEqual(restored.recipe,same.recipe);
});

test('a repeated resize closes fractional reserve levels in micrometres',()=>{
  const check=(low,high)=>{
    const p=project();
    p.height=(800000+low+high)/1000;
    p.runs[0].levels.push({id:'gap',height:low/1000,reserve:true},
      {id:'clearance',height:high/1000,reserve:true});
    const result=editMeasuredProject(p,[resize({height:800})]);
    assert.deepEqual(result.measured,p);
    assert.deepEqual(result.diff.panels.changed,[]);
  };
  check(8200,100);
  property('reserve heights',12,({int})=>check(int(100,30000),int(100,30000)));
});

test('local depth respects the shared rear datum and explicit front closure',()=>{
  property('two cabinet depth resize',16,({int,pick})=>{
    const p=project();
    p.width*=2;
    p.runs.push({...structuredClone(p.runs[0]),id:'two'});
    const depth=int(490,560),frontFacing=pick(['+Z','-Z']);
    const local=editMeasuredProject(p,[resize({depth})],{frontFacing});
    assert.equal(local.measured.depth,depth);
    assert.equal(cabinet(local.measured).depthMm,depth);
    assert.equal(cabinet(local.measured,1).depthMm,450);
    const right=local.recipe.assemblies[1].panels.find(x=>x.panelId==='side-right');
    assert.deepEqual([right.worldMinMm[2],right.worldMaxMm[2]],frontFacing==='+Z'?[0,450]:[depth-450,depth]);
    Object.assign(cabinet(p,1),{depthMm:426,doors:{mode:'overlay-single-left',thicknessMm:16},back:'overlay6'});
    assert.throws(()=>editMeasuredProject(p,[resize({depth})]),/front depth mismatch/);
    const all=editMeasuredProject(p,[resize({depth,scope:'project'})]);
    assert.equal(cabinet(all.measured,1).depthMm,depth-24);
    assert.equal(cabinet(p,1).depthMm,426);
    assert.throws(()=>editMeasuredProject(p,[resize({depth,scope:'all'})]));
  });
});

test('MCP edits accept returned options, require new panel bindings and recheck the catalog',async()=>{
  await propertyAsync('repeat measured edit',10,async({int})=>{
    const measured=project(),t=int(17,24);
    cabinet(measured).shelfThicknessMm=t;
    const materialCatalog={schemaVersion:1,sourceMode:'manual',engineeringApproved:false,
      materials:[{name:'body',kind:'sheet',thicknessMm:16},{name:'side',kind:'sheet',thicknessMm:16},
        {name:'shelf',kind:'sheet',thicknessMm:t}]};
    const set=(panel,material)=>({op:'setMaterial',panelId:moduleId+'/'+panel,material});
    const first=await editTool({measured,materialName:'body',materialCatalog,frontEdgeBand:null,
      operations:[set('side-left','side')]});
    assert.equal(first.materialCatalogReport.ok,true);
    assert.equal(Object.hasOwn(first.options,'shopProfile'),false);
    const next=(prev,...operations)=>editTool({measured:prev.measured,...prev.options,operations});
    const add={op:'addShelf',moduleId};
    await assert.rejects(next(first,add),/Missing material binding/);
    await assert.rejects(next(first,set('unknown','shelf')),/Unknown panel/);
    const mismatch=await next(first,add,set('shelf-1','body'));
    assert.equal(mismatch.ok,false);
    assert.equal(mismatch.materialCatalogReport.ok,false);
    const added=await next(first,add,set('shelf-1','shelf'));
    assert.equal(added.materialCatalogReport.ok,true);
    assert.deepEqual(added.options.materialByPanel[moduleId+'/shelf-1'],{material:'shelf',coreMm:t});
    const removed=await next(added,{op:'removeShelf',moduleId});
    assert.deepEqual(removed.options,first.options);
    assert.equal(removed.recipe.assemblies[0].panels.find(p=>p.panelId==='side-left').material,'side');
    assert.equal(cabinet(first.measured).shelfCount,0);
  });
});
