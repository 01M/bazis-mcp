import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {compileHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {rotateAssembly,rotateVector} from '../scripts/measured-corner.mjs';

function draft({wall=18,shelf=18,y=200,height=480,frontFacing='+Z',turn=0,reserveLevels}={}) {
  const panel=(panelId,worldMinMm,worldMaxMm,k)=>({
    panelId,identity:'base/'+panelId,role:k?'shelf':'side',worldMinMm,worldMaxMm,
    coreThicknessMm:worldMaxMm[k]-worldMinMm[k],coreOffsetZMm:0,
    panelOriginMm:[0,0,0],frontPlaneZ:frontFacing==='+Z'?worldMaxMm[2]:worldMinMm[2],
    localX:k?[1,0,0]:[0,0,1],localY:k?[0,0,-1]:[0,1,0],localZ:k?[0,1,0]:[-1,0,0]
  });
  const assembly={id:'base',blockOriginMm:[0,0,0],panels:[
    panel('side-left',[0,0,0],[wall,height,310],0),
    panel('side-right',[700-wall,0,0],[700,height,310],0),
    panel('shelf-1',[wall,y,10],[700-wall,y+shelf,300],1)
  ]};
  const assemblies=[turn?rotateAssembly(assembly,turn):assembly];
  const binding={id:'stud',article:'FLIPPER',catalogId:'support',panelId:'base/shelf-1',
    sha256:'c'.repeat(64),frontInsetMm:40,rearInsetMm:50};
  if (reserveLevels!==undefined) binding.reserveLevels=reserveLevels;
  const fittings=compileHardwareBindings(assemblies,[binding],{frontFacing});
  return {assemblies,frontFacing,hardwareBindings:[binding],fittings};
}

const reserves=report=>report.unverified.filter(row=>row.code==='FLIPPER_RESERVE_NOT_DRILLED');
test('FLIPPER checks the full shelf height and keeps optional rows outside native drilling',()=>{
  const original=draft();
  assert.deepEqual(reserves(evaluateCraftEngineering(original)),[]);
  for (const pitch of [30,32]) {
    const r=draft({reserveLevels:[-pitch,pitch]});
    assert.deepEqual(r.fittings,original.fittings);
    assert.equal(r.fittings.length,4);
    const report=evaluateCraftEngineering(r);
    assert.deepEqual(report.issues,[]);
    assert.equal(report.layout,undefined);
    assert.equal(report.machining.boreCount,8);
    const [row]=reserves(report);
    assert.equal(row.id,'base/shelf-1');
    assert.equal(row.bores.length,8);
    assert.deepEqual(row.bores[0],{panelId:'base/side-left',at:[18,207-pitch,260],axis:[-1,0,0],d:5,t:9});
    assert.deepEqual(row.bores.at(-1),{panelId:'base/side-right',at:[682,207+pitch,60],axis:[1,0,0],d:5,t:9});
    r.fittings.pop();
    assert.throws(()=>evaluateCraftEngineering(r),/four installed pins/);
  }
  for (const reserveLevels of [null,32,[],[-31,31],[-30,32],[-32,'32'],[32,-32],[-32,0,32]]) {
    assert.throws(()=>draft({reserveLevels}),/reserveLevels/);
  }
  for (const y of [31,431]) assert.throws(()=>draft({y,reserveLevels:[-32,32]}),/outside carrier/);
  assert.throws(()=>draft({height:217}),/adjacent carrier/);
  assert.throws(()=>draft({shelf:19}),/shelf/);
  assert.throws(()=>draft({wall:19}),/carrier/);
});

test('property: FLIPPER reserve diagnostics follow the installed local pin across signed frames',()=>{
  property('bound-flipper-reserve',48,({pick,int})=>{
    const y=int(32,430),pitch=pick([30,32]),wall=pick([16,18]),shelf=pick([16,18]);
    const frontFacing=pick(['+Z','-Z']),turn=int(-1,1);
    const r=draft({wall,shelf,y,frontFacing,turn,reserveLevels:[-pitch,pitch]});
    assert.equal(validateFittingLayout(r.fittings,r.assemblies,{frontFacing}),8);
    const report=evaluateCraftEngineering(r);
    assert.deepEqual(report.issues,[]);
    assert.equal(report.bores.length,8);
    const [row]=reserves(report);
    assert.equal(row.bores.length,8);
    for (const sign of [-1,1]) for (const z of frontFacing==='+Z'?[260,60]:[50,250]) {
      for (const delta of [-pitch,pitch]) {
        const x=sign<0?wall:700-wall;
        const at=rotateVector([x,y+7+delta,z],turn);
        const h=row.bores.find(b=>b.at.every((v,k)=>v===at[k]));
        assert.deepEqual(h,{panelId:'base/side-'+(sign<0?'left':'right'),at,
          axis:rotateVector([sign,0,0],turn),d:5,t:9});
      }
    }
  });
});
