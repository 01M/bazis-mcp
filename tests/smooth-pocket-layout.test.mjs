import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {rotateAssembly,rotateVector} from '../scripts/measured-corner.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {auditPanelMachining} from '../scripts/machining-web.mjs';

function example(gap=1,turn=0,frontFacing='+Z',wall=16,width=640) {
  const {layout}=makeAssemblyTransfer({id:'a',widthMm:width,panelThicknessMm:wall,
    clearHeights:[260,540-3*wall]});
  const panels=layout.placements.map(p=>({...p,identity:'a/'+p.panelId,panelOriginMm:p.ownerOriginMm,
    coreThicknessMm:wall,coreOffsetZMm:0}));
  const shelf=panels.find(p=>p.panelId==='shelf-1');
  shelf.worldMinMm[0]+=gap;
  shelf.worldMaxMm[0]-=gap;
  shelf.faceSizeMm[0]-=2*gap;
  shelf.panelOriginMm[0]+=gap;
  const assembly=rotateAssembly({id:'a',blockOriginMm:layout.blockOriginMm,panels},turn);
  return {frontFacing,assemblies:[assembly],workshopHardware:{shelves:[{
    identity:shelf.identity,article:'2574 50',frontInsetMm:35,rearInsetMm:39
  }]}};
}

test('smooth pocket openings follow both carrier faces in signed workshop frames',()=>{
  function check(gap,turn,front,wall,width) {
    const report=evaluateCraftEngineering(example(gap,turn,front,wall,width));
    assert.equal(report.ok,gap===1);
    assert.equal(report.issues.length,gap===1?0:4);
    assert.ok(report.issues.every(i=>i.code==='FLIPPER_COLLAR_INTERFERENCE'));
    assert.equal(report.machining.boreCount,8);
    assert.deepEqual(report.machining.issues,[]);
    for (const f of report.layout.sites) {
      const left=f.id.includes('/left/'),s=left?1:-1,x=left?wall:width-wall;
      const z=(front==='+Z'?[325,39]:[35,321])[f.id.endsWith('/front')?0:1];
      const [pin,pocket]=f.bores.map(b=>rotateVector(b.at,-turn));
      assert.deepEqual(pin,[x,wall+267,z]);
      assert.deepEqual(pocket,[x+s*6.5,wall+260,z]);
      assert.ok(Math.abs(7.5-s*(pocket[0]-(x+s*gap))-(1+gap))<1e-9);
    }
  }
  check(1,0,'+Z',16,640);
  check(0,-1,'-Z',18,735);
  assert.throws(()=>evaluateCraftEngineering(example(1.001)),/shelf contact/);
  property('smooth pocket carrier face',32,r=>check(r.pick([0,.25,.5,.999,1]),r.int(-1,1),
    r.pick(['+Z','-Z']),r.pick([16,18]),r.int(500,890)));
});

test('smooth rim audit rejects excess gap and measured shifts inside the general matching tolerance',()=>{
  const check=(gap,turn,hand,shift)=>{
    const r=example(gap,turn);
    const {article,...site}=evaluateCraftEngineering(r).layout.sites[hand];
    r.fittings=[{...site,diagnosticStud:article}];
    const [pin,cup]=site.bores,k=turn?2:0;
    const observedBores=new Map(site.bores.map(b=>[b,structuredClone(b)]));
    const audit=()=>auditPanelMachining(r,[],{observedBores}).issues;
    const rejected=()=>assert.equal(audit()[0]?.code,'FLIPPER_POCKET_MISMATCH');
    assert.deepEqual(audit(),[]);
    observedBores.get(cup).at[k]+=shift;
    rejected();
    observedBores.set(cup,structuredClone(cup));
    observedBores.get(pin).at[k]+=shift;
    rejected();
    observedBores.set(pin,structuredClone(pin));
    cup.edgeOpen=false;
    rejected();
    cup.edgeOpen=true;
    assert.deepEqual(audit(),[]);
    const shelf=r.assemblies[0].panels.find(p=>p.identity===cup.panelId);
    const edge=pin.axis[k]<0?shelf.worldMinMm:shelf.worldMaxMm;
    edge[k]=pin.at[k]-pin.axis[k]*1.0005;
    rejected();
  };
  check(1,0,0,-.0005);
  check(.5,1,3,.0005);
  property('smooth rim measured offset',32,r=>check(r.pick([0,.5,1]),r.int(-1,1),r.int(0,3),
    r.pick([-1,1])*r.int(1,9)/10000));
});
