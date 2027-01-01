import {fittingXml} from '../fixtures/specification-xml.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {compositeHingeSite,compositePin} from '../fixtures/measured-fittings.mjs';
import {editMeasuredProject as edit} from '../scripts/measured-edit.mjs';
import {editMeasuredProject as editTool,planMeasuredProject,verifyMeasuredXml} from '../dist/measured-tools.js';

const moduleId='one/body';
const door={id:'right',article:'71B3550',catalogId:'hinge71b',sha256:compositePin,panelId:moduleId+'/door-right'};
const shelf={id:'support',article:'FLIPPER',catalogId:'flipper2574',sha256:'f'.repeat(64),panelId:moduleId+'/shelf-1'};
const add=binding=>({op:'addHardwareBinding',binding});
const remove=id=>({op:'removeHardwareBinding',id});
const resize=fields=>({op:'resize',moduleId,...fields});
const site=(result,id)=>result.recipe.fittings.find(f=>f.id===id);
const project=(width=900,height=800,t=16)=>({
  source:'synthetic binding edit',width,height,depth:450,runs:[{id:'one',width,levels:[{id:'body',height,
    cabinet:{depthMm:450-t-2,panelThicknessMm:16,shelfCount:1,
      doors:{mode:'overlay-double',thicknessMm:t,perimeterGapMm:2,centerGapMm:2,gapMm:2}}}]}]
});
const identifiers=changes=>changes.map(c=>c.id).sort();

// Independent dimensions in the survey frame. The native +Z front is at
// project depth and the transfer -Z front is at zero.
function checkSites(result,frontFacing,width,height,t) {
  const z=inward=>frontFacing==='+Z'?450-inward:inward;
  assert.equal(result.recipe.fittings.length,6);
  assert.equal(result.recipe.totals.calculatedHoles,18);
  const right=width-16,sideId=moduleId+'/side-right';
  for (const [end,y] of [['bottom',100],['top',height-100]]) {
    const f=site(result,'right-'+end);
    assert.deepEqual(f.position,[right,y,z(t)]);
    assert.deepEqual(f.panelIds,[sideId,door.panelId]);
    assert.deepEqual(f.bores.filter(b=>b.panelId===sideId).map(b=>b.at),
      [[right,y-16,z(t+37)],[right,y+16,z(t+37)]]);
    const cup=f.bores.find(b=>b.d===35);
    assert.deepEqual(cup.at,[right-6.5,y,z(t)]);
    assert.deepEqual(cup.axis,[0,0,frontFacing==='+Z'?1:-1]);
  }
  const y=(height-16)/2;
  for (const [side,x,sign] of [['left',16,1],['right',right,-1]]) {
    for (const [end,inward] of [['front',t+2+37],['rear',450-37]]) {
      const f=site(result,'support-'+side+'-'+end);
      assert.deepEqual(f.position,[x,y,z(inward)]);
      assert.deepEqual(f.panelIds,[moduleId+'/side-'+side,shelf.panelId]);
      assert.deepEqual(f.bores.find(b=>b.d===5).at,[x,y+7,z(inward)]);
      assert.deepEqual(f.bores.find(b=>b.d===15).at,[x+sign*6.5,y,z(inward)]);
    }
  }
}

test('binding edits track width and height independently with stable fitting and hole identities',()=>{
  const check=(frontFacing,width,height,t)=>{
    const measured=project(width,height,t);
    const initial=edit(measured,[add(door),add(shelf)],{frontFacing});
    checkSites(initial,frontFacing,width,height,t);
    assert.equal(initial.diff.hardware.added.length,6);
    assert.equal(initial.diff.holes.added.length,18);
    const wider=edit(initial.measured,[resize({width:width+20})],initial.options);
    checkSites(wider,frontFacing,width+20,height,t);
    assert.deepEqual(identifiers(wider.diff.hardware.changed),
      ['right-bottom','right-top','support-right-front','support-right-rear']);
    assert.equal(wider.diff.holes.changed.length,14);
    const taller=edit(wider.measured,[resize({height:height+20})],wider.options);
    checkSites(taller,frontFacing,width+20,height+20,t);
    assert.deepEqual(taller.diff.hardware.unchanged,['right-bottom']);
    assert.equal(taller.diff.holes.changed.length,13);
    for (const result of [wider,taller]) {
      for (const group of [result.diff.hardware,result.diff.holes]) {
        assert.deepEqual(group.added,[]);
        assert.deepEqual(group.removed,[]);
      }
      assert.deepEqual(result.measured.hardwareBindings,[door,shelf]);
      assert.equal(result.measured.fittings,undefined);
      assert.equal(result.attachmentVerified,false);
    }
    const restored=edit(taller.measured,[resize({width,height}),remove('support'),remove('right')],taller.options);
    assert.deepEqual(restored.measured,measured);
    assert.equal(restored.diff.hardware.removed.length,6);
    assert.equal(restored.diff.holes.removed.length,18);
    assert.deepEqual(measured,project(width,height,t));
  };
  for (const frame of ['+Z','-Z']) check(frame,900,800,16);
  property('hardware edit frame',18,({int,pick})=>check(pick(['+Z','-Z']),int(410,530)*2,int(320,410)*2,pick([16,18])));
});

test('binding operations reject duplicate, stale and incomplete group replacements',()=>{
  const measured=project();
  assert.throws(()=>edit(measured,[remove(door.id)]),/Unknown hardware binding/);
  assert.throws(()=>edit(measured,[add(door),add(door)]),/Duplicate hardware binding/);
  assert.throws(()=>edit(measured,[add({...door,unexpected:true})]));
  assert.throws(()=>edit(measured,[add({...door,manualSites:['right-top']})]));
  const initial=edit(measured,[add(shelf)]);
  const removeShelf={op:'removeShelf',moduleId};
  assert.throws(()=>edit(initial.measured,[removeShelf]));
  const after=edit(initial.measured,[removeShelf,remove(shelf.id)]);
  assert.equal(after.diff.hardware.removed.length,4);
  assert.equal(after.diff.holes.removed.length,8);
  assert.deepEqual(initial.measured.hardwareBindings,[shelf]);
});

test('raising a cabinet with a fixed shelf moves only the upper door hinge',()=>{
  const measured=project();
  measured.runs[0].levels[0].cabinet.clearHeights=[200,552];
  const initial=edit(measured,[add(door),add(shelf)]);
  const raised=edit(initial.measured,[resize({height:820})],initial.options);
  assert.deepEqual(identifiers(raised.diff.hardware.changed),['right-top']);
  assert.equal(raised.diff.holes.changed.length,5);
  assert.deepEqual(site(raised,'support-left-front').position,[16,216,395]);
  assert.deepEqual(site(raised,'right-top').position,[884,720,434]);
  const restored=edit(raised.measured,[resize({height:800})],raised.options);
  assert.deepEqual(restored.recipe,initial.recipe);
});

test('a calibrated unsprung hinge follows the door centre and keeps its local cup offset',()=>{
  property('synthetic pinned 70T edit',12,({int,pick})=>{
    const height=int(900,1150),frontFacing=pick(['+Z','-Z']),cupOffsetMm=int(7,10);
    const binding={...door,article:'70T3550',catalogId:'unsprung',sha256:'c'.repeat(64)};
    const p=project(900,height,22);
    assert.throws(()=>edit(p,[add(binding)],{frontFacing}),/calibration/);
    const calibration={cupOffsetMm,pilotOffsetMm:cupOffsetMm+9.5,pilotPitchMm:45,platePitchMm:32};
    const initial=edit(p,[add({...binding,calibration})],{frontFacing});
    const result=edit(initial.measured,[resize({height:height+20})],initial.options);
    const middle=site(result,'right-middle'),z=frontFacing==='+Z'?428:22;
    assert.deepEqual(middle.position,[884,height/2+10,z]);
    assert.equal(middle.mechanism,'unsprung');
    assert.deepEqual(middle.bores.find(b=>b.d===35).at,[884-cupOffsetMm,height/2+10,z]);
    assert.deepEqual(identifiers(result.diff.hardware.changed),['right-middle','right-top']);
    assert.equal(result.diff.holes.changed.length,10);
  });
});

test('MCP replays a manual site in transfer coordinates while its companion stays bound',async()=>{
  const manual=(id,y,x=884)=>({op:'addFitting',fitting:{
    ...compositeHingeSite({id,assemblyId:moduleId,side:'right',y,sideInnerX:x,doorRearZ:16}),
    mechanism:'sprung'
  }});
  for (const frontFacing of ['+Z','-Z']) {
    const initial=await editTool({measured:project(),frontFacing,operations:[add(door),add(shelf)]});
    const next=(prev,...operations)=>editTool({measured:prev.measured,...prev.options,operations});
    const replace=op=>next(initial,remove(door.id),add({...door,manualSites:['right-top']}),op);
    for (const change of [{catalogId:'different'},{sha256:'b'.repeat(64)},
      {mechanism:'unsprung'},{requiredMemberPatterns:['70T3550','173L6100']}]) {
      const bad=manual('right-top',675);
      Object.assign(bad.fitting,change);
      await assert.rejects(replace(bad));
    }
    const override=await replace(manual('right-top',675));
    const z=frontFacing==='+Z'?434:16;
    assert.deepEqual(site(override,'right-top').position,[884,675,z]);
    assert.deepEqual(identifiers(override.diff.hardware.changed),['right-top']);
    assert.equal(override.diff.holes.changed.length,5);
    const again=await planMeasuredProject({measured:override.measured,...override.options});
    assert.deepEqual(again.recipe,override.recipe);
    await assert.rejects(next(override,resize({width:920})));
    const widened=await next(override,resize({width:920}),{op:'removeFitting',id:'right-top'},manual('right-top',675,904));
    assert.deepEqual(site(widened,'right-bottom').position,[904,100,z]);
    assert.deepEqual(site(widened,'right-top').position,[904,675,z]);
    const explicit=await next(widened,remove(door.id),manual('right-bottom',125,904));
    assert.deepEqual(explicit.measured.hardwareBindings,[shelf]);
    assert.deepEqual(site(explicit,'right-bottom').position,[904,125,z]);
    assert.deepEqual(identifiers(explicit.diff.hardware.changed),['right-bottom']);
    assert.equal(explicit.recipe.fittings.length,6);
    assert.equal(explicit.productionApproved,false);
  }
});

test('one existing pinned unsprung hinge supplies the local offsets across edits without hand-entered coordinates',async()=>{
  for (const frontFacing of ['-Z','+Z']) {
    const measured=project(900,1100,22);
    const binding={...door,article:'70T3550',catalogId:'unsprung',sha256:'b'.repeat(64)};
    const legacy={...compositeHingeSite({id:'existing',assemblyId:moduleId,side:'right',sideInnerX:884,
      y:125,doorRearZ:22}),catalogId:binding.catalogId,sha256:binding.sha256,
      requiredMemberPatterns:['70T3550','173L6100'],mechanism:'unsprung'};
    for (const bore of legacy.bores.filter(h=>h.panelId===binding.panelId)) bore.at[0]-=2;
    measured.fittings=[legacy];
    const operations=[{op:'removeFitting',id:legacy.id},{...add(binding),calibrateFromFittingId:legacy.id},
      resize({width:920,height:1120})];
    const result=await editTool({measured,frontFacing,operations});
    // Calibration survives the edit. The measured offsets exhaust both
    // adjustment millimetres and the middle hinge meets the centre shelf.
    assert.equal(result.ok,false);
    assert.deepEqual(result.recipe.verdict.issues.map(i=>i.code),[
      'HINGE_ADJUSTMENT_EXHAUSTED','HINGE_ADJUSTMENT_EXHAUSTED','HINGE_ADJUSTMENT_EXHAUSTED','HINGE_SHELF_CLEARANCE']);
    assert.deepEqual(result.measured.hardwareBindings[0].calibration,
      {cupOffsetMm:8.5,pilotOffsetMm:18,pilotPitchMm:45,platePitchMm:32});
    assert.equal(result.recipe.totals.calculatedHoles,15);
    assert.deepEqual(site(result,'right-middle').bores[0].at,[895.5,560,frontFacing==='+Z'?428:22]);
    const replay=await planMeasuredProject({measured:result.measured,...result.options});
    assert.deepEqual(replay.recipe,result.recipe);
    const clear=structuredClone(measured);
    clear.runs[0].levels[0].cabinet.shelfCount=0;
    for (const bore of clear.fittings[0].bores.filter(h=>h.panelId===binding.panelId)) bore.at[0]+=2;
    const aligned=await editTool({measured:clear,frontFacing,operations});
    assert.equal(aligned.ok,true);
    assert.equal(aligned.measured.hardwareBindings[0].calibration.cupOffsetMm,6.5);
    for(const bad of [{sha256:'f'.repeat(64)},{requiredMemberPatterns:['71B3550','173L6100']}]) {
      await assert.rejects(editTool({measured:{...measured,fittings:[{...legacy,...bad}]},frontFacing,operations}));
    }
    const drift=structuredClone(measured);
    drift.fittings[0].bores[2].at[0]+=0.5;
    await assert.rejects(editTool({measured:drift,frontFacing,operations}));
  }
});

test('a partition supports a section shelf but never implies a half-overlay hinge template',async()=>{
  for (const frontFacing of ['-Z','+Z']) {
    const measured=project(), cabinet=measured.runs[0].levels[0].cabinet;
    delete cabinet.doors;
    delete cabinet.shelfCount;
    cabinet.sections=[{id:'a',openingWidthMm:426,shelfCount:1,
      doors:{mode:'overlay-single-left',thicknessMm:16}},{id:'b',openingWidthMm:426,shelfCount:0}];
    measured.hardwareBindings=[{...door,id:'outer',panelId:moduleId+'/door-left-a'},
      {...shelf,panelId:moduleId+'/section-a-shelf-1'}];
    const args={measured,frontFacing,operations:[resize({width:920})]};
    const result=await editTool(args);
    assert.equal(result.ok,true);
    assert.equal(site(result,'support-right-front').panelIds[0],moduleId+'/partition-1');
    assert.equal(site(result,'outer-top').panelIds[0],moduleId+'/side-left');
    cabinet.sections[0].doors.mode='overlay-single-right';
    measured.hardwareBindings[0].panelId=moduleId+'/door-right-a';
    await assert.rejects(editTool(args),/half-overlay hinge on partition/);
  }
});

test('independent XML after a 20 mm resize verifies 28 bores and rejects a stale right pilot',async()=>{
  // Analytic local panel coordinates for a 920 x 800 x 450 module, independent
  // of the returned recipe. No native export or renderer is involved.
  const measured=project();
  measured.hardwareBindings=[{...door,id:'left',panelId:moduleId+'/door-left'},door,shelf];
  const tag=(t,v)=>'<'+t+'>'+v+'</'+t+'>';
  const fields=d=>Object.entries(d).map(([k,v])=>tag(k,v)).join('');
  const point=(x,y,z,d,t,dz)=>tag('Отверстие',fields({ПозицияX:x,ПозицияY:y,ПозицияZ:z,
    Диаметр:d,Глубина:t,Тип:'Глухое',НаправлениеX:0,НаправлениеY:0,НаправлениеZ:dz}));
  const panel=(name,l,w,holes=[])=>tag('Объект',fields({ТипОбъекта:'Панель',Наименование:name,
    ОсновнойМатериал:fields({Наименование:'LAB',Толщина:16}),Прямоугольная:'Y',
    Длина:l,Ширина:w,ОбщаяТолщина:16,Отверстия:holes.join(''),Количество:1}));
  const parts=['71B3550','173L6100','2574 20','2574 36'].map(code=>
    fittingXml(code,4));
  for(const frontFacing of ['-Z','+Z']){
    const result=await editTool({measured,materialName:'LAB',frontFacing,frontEdgeBand:null,
      operations:[resize({width:920})]});
    const plus=frontFacing==='+Z';
    const panels=[panel('bottom',888,432),panel('top',888,432),
      panel('shelf-1',888,432,[6.5,881.5].flatMap(x=>[37,395].map(y=>point(x,y,0,15,12,1))))];
    for(const hand of ['left','right']){
      const left=hand==='left',x=v=>left?v:457-v;
      panels.push(panel('side-'+hand,432,800,[
        ...[84,116,684,716].map(y=>point(plus?397:35,y,left?0:16,2,10,left?1:-1)),
        ...[37,395].map(z=>point(z,399,left?0:16,5,9,left?1:-1))]));
      panels.push(panel('door-'+hand,457,796,[98,698].flatMap(y=>[
        point(x(20.5),y,plus?0:16,35,13,plus?1:-1),
        ...[-22.5,22.5].map(dy=>point(x(30),y+dy,plus?0:16,2,10,plus?1:-1))])));
    }
    const xml=tag('Проект',tag('Изделие',tag('СписокЭлементов',[...panels,...parts].join(''))));
    const verify=xmlText=>verifyMeasuredXml({recipe:result.recipe,xmlText});
    const report=await verify(xml);
    assert.equal(report.ok,true);
    assert.equal(report.totals.matchedPanels,7);
    assert.equal(report.totals.xmlBores,28);
    assert.equal(report.hardwarePatterns.length,4);
    const stale=await verify(xml.replace('<ПозицияX>427</ПозицияX>','<ПозицияX>407</ПозицияX>'));
    assert.equal(stale.ok,false);
    assert.equal(stale.issues[0].code,'PANEL_MISMATCH');
  }
});
