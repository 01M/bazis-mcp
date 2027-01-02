import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {survey} from '../fixtures/veneer-calibration.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {compileMeasuredDraftRecipe as compile,validateMeasuredDraftRecipe as validate} from '../scripts/measured-draft-plan.mjs';
import {compileHardwareBindings as bind,validateHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {parseMeasuredDraftArgs as parse} from '../scripts/measured-draft-args.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';

test('panel veneer CLI excludes competing finish flags',()=>{
  const flags=['--input','input.json','--resident','--veneer-by-panel','map.json'];
  assert.equal(parse(flags).veneerByPanel,'map.json');
  for (const extra of [['--veneer','.5'],['--veneer-material','Oak'],['--panel-lab'],['--order','x']])
    assert.throws(()=>parse([...flags,...extra]),/--veneer-by-panel/);
  property('map exclusivity',8,({pick})=>{
    const other=pick(['--veneer','--veneer-material']);
    assert.throws(()=>parse([other,'0',...flags]),/conflicts/);
  });
});

test('finished single and double face packs locate PAD and CLIP pilots',()=>{
  function exercise(thickness,frontFacing,back) {
    const {plan,options}=survey(false,frontFacing);
    plan.depth=400;
    const asm=makeAssemblyTransfer({id:'a/b',depthMm:380,panelThicknessMm:thickness,originMm:[0,0,20],
      doors:{mode:'overlay-single-left',thicknessMm:thickness,gapMm:2}});
    plan.transfer=[asm];
    const pad=plan.hardwareBindings[1];
    plan.hardwareBindings=[pad,{id:'clip',article:'71B3550',panelId:'a/b/door-left',catalogId:'clip',sha256:'f'.repeat(64)}];
    options.veneerByPanel=Object.fromEntries(asm.layout.placements.map(p=>['a/b/'+p.panelId,
      {material:'Oak',faceVisibility:{front:thickness===17||!back,back:thickness===17||back}}]));
    const {recipe}=compile(plan,options);
    validate(recipe,{native:true});
    const left=recipe.assemblies[0].panels[0];
    assert.equal(left.coreOffsetZMm,thickness===17||back ? .5 : 0);
    const seam=recipe.fittings.find(f=>f.id==='pad-left-front');
    assert.deepEqual(seam.bores.map(h=>[h.at[0],h.at[1],h.d,h.t]),
      [[thickness,thickness/2,5,11.5],[thickness,thickness/2,8,30]]);
    assert.equal(recipe.fittings.find(f=>f.id==='clip-bottom').bores[0].at[0],thickness+6.5);
    left.coreOffsetZMm=.5-left.coreOffsetZMm;
    assert.throws(()=>bind(recipe.assemblies,[pad],options),/connector/);
    assert.throws(()=>validate(recipe,{native:true}));
  }
  exercise(16.5,'+Z',true);
  exercise(17,'-Z',false);
  property('core offsets and mounting planes',10,({pick})=>exercise(pick([16.5,17]),pick(['+Z','-Z']),pick([true,false])));
});

test('smooth housings preserve lateral and vertical datums on thick shelves',()=>{
  function exercise(gauge,housingArticle,facing) {
    const {plan,options}=survey(true,facing);
    const {recipe}=compile(plan,options);
    const b={...plan.hardwareBindings[0],housingArticle};
    const shelf=recipe.assemblies[0].panels.find(p=>p.identity===b.panelId);
    shelf.finishedThicknessMm=gauge;
    shelf.worldMaxMm[1]=shelf.worldMinMm[1]+gauge;
    const sites=bind(recipe.assemblies,[b],options);
    assert.equal(sites.length,4);
    for(const f of sites) {
      const [pin,cup]=f.bores;
      assert.deepEqual(f.requiredMemberPatterns,[housingArticle,'2574 50']);
      assert.deepEqual([pin.d,pin.t,cup.d,cup.t,pin.at[1]-shelf.worldMinMm[1],
        (pin.at[0]-cup.at[0])*pin.axis[0]],[5,13,15,12,7,6.5]);
    }
    assert.throws(()=>validateHardwareBindings([{...b,housingArticle:undefined,diagnosticStud:'2574 36'}]));
    assert.throws(()=>bind(recipe.assemblies,[{...b,diagnosticStud:'2574 36'}],options));
    assert.throws(()=>bind(recipe.assemblies,[{...b,diagnosticStud:undefined}],options));
    assert.throws(()=>bind(recipe.assemblies,[{...b,housingArticle:'2574 36'}],options));
  }
  for(const t of [16,18,19,22,25,33]) exercise(t,'2574 23','+Z');
  property('housing hand and gauge',8,({pick})=>exercise(pick([16,19,33]),pick(['2574 20','2574 23']),pick(['-Z','+Z'])));
});

test('thick leaves require their own sprung hinge and matching plate',()=>{
  function exercise(t,facing,missing) {
    const {plan,options}=survey(true,facing,t);
    const {recipe}=compile(plan,options);
    validate(recipe,{native:true});
    for (const b of plan.hardwareBindings.filter(b=>b.article==='71B9550')) {
      const sites=recipe.fittings.filter(f=>f.catalogId===b.catalogId);
      assert.equal(sites.length,2);
      for(const f of sites) {
        const [cup,a,c,...plate]=f.bores;
        assert.deepEqual([cup.d,cup.t,a.at[1]-cup.at[1],c.at[1]-cup.at[1]],[35,12.5,-22.5,22.5]);
        assert.deepEqual(plate.map(h=>[h.at[1]-cup.at[1],Math.abs(cup.at[2]-h.at[2])]),
          b.plateArticle==='173L6100'?[[-16,37],[16,37]]:[[0,20],[0,52]]);
      }
    }
    for (const hingeTable of ['clip-110','sensys-110']) {
      const report=evaluateCraftEngineering(recipe,{hingeTable,densityKgM3:760,extraMassKg:0});
      assert.ok(report.doors.every(d=>d.hingeTable==='thick-door-95' && d.load===null));
      assert.ok(report.issues.some(i=>i.code==='STANDARD_HINGE_ON_32'));
    }
    recipe.hardwareBindings.splice(missing,1);
    assert.throws(()=>validate(recipe,{native:true}),/thick-door-95 catalogCalibrationRequired/);
  }
  exercise(33,'+Z',2);
  exercise(32,'-Z',1);
  property('both plate axes',8,({pick})=>exercise(pick([32,33]),pick(['-Z','+Z']),pick([1,2])));
});

test('TANDEM boxes use the full opening and independent lock articles',()=>{
  function exercise(side,facing) {
    const {plan,options}=survey(true,facing,33,side);
    const {recipe}=compile(plan,options);
    validate(recipe,{native:true});
    const b=plan.hardwareBindings.at(-1),asm=recipe.assemblies[0];
    const run=()=>bind([asm],[b],options)[0],site=run();
    assert.deepEqual(site.boxSize,[232,140,550]);
    assert.deepEqual(site.requiredMemberPatterns,['560F5500B TANDEM MP ZN','T51.1700.04KUPP L 100 OR','T51.1700.04KUPP R 100 OR']);
    const z=facing==='+Z'?[543,319]:[72,296];
    assert.deepEqual(site.bores.map(h=>h.at),[184,416].flatMap(x=>z.map(d=>[x,214,d])));
    const d=asm.spec.sections[1].drawers[0];
    for (const [k,v] of [['nominalLengthMm',500],['sideThicknessMm',16],['runner','blum-movento-760h']]) {
      const before=d[k];d[k]=v;assert.throws(run);d[k]=before;
    }
    asm.panels.find(p=>p.panelId==='d-bottom').worldMaxMm[0]+=.5;
    assert.throws(run);
  }
  exercise(17,'+Z');
  exercise(19,'-Z');
  property('runner gauge and rotation',8,({pick})=>exercise(pick([17,18,19]),pick(['-Z','+Z'])));
});
