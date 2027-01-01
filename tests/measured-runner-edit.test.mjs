import {fittingXml} from '../fixtures/specification-xml.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {runnerProject,runnerBinding,runnerDrawer,surveyedRunnerBores} from '../fixtures/measured-runner-binding.mjs';
import {editMeasuredProject as edit} from '../scripts/measured-edit.mjs';
import {validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXml} from '../dist/measured-tools.js';

const resize=fields=>({op:'resize',moduleId:'r/a',...fields});
const add=binding=>({op:'addHardwareBinding',binding});
const config=frontFacing=>({frontFacing,frontEdgeBand:null,materialName:'LAB'});

test('MOVENTO edit resizes the box and right pilots without changing IDs in either frame',()=>{
  const check=(nl,frontFacing,delta)=>{
    const p=runnerProject(nl), width=p.width+delta, binding=runnerBinding(nl);
    const before=edit(p,[add(binding)],config(frontFacing));
    const next=edit(before.measured,[resize({width})],before.options);
    const [rail]=next.recipe.fittings;
    assert.equal(next.ok,true);
    assert.equal(next.attachmentVerified,false);
    assert.equal(next.recipe.nativeVerified,false);
    assert.deepEqual(rail.bores,surveyedRunnerBores(nl,width,frontFacing));
    assert.deepEqual(rail.boxSize,[width-(nl===350?32:524),140,nl+3]);
    assert.deepEqual(next.diff.hardware.changed.map(h=>h.id),['rail']);
    assert.deepEqual(next.diff.holes.changed.map(h=>h.id),['rail/r/a/side-right/2','rail/r/a/side-right/3']);
    assert.equal(next.diff.holes.unchanged.length,2);
    assert.equal(next.diff.holes.added.length+next.diff.holes.removed.length,0);
    assert.throws(()=>edit(next.measured,[resize({depth:p.depth+1})],next.options));
    const stale=structuredClone(next.recipe);
    stale.fittings[0].bores[2].at[2]++;
    assert.throws(()=>validateMeasuredDraftRecipe(stale));
    assert.deepEqual(edit(next.measured,[resize({width:p.width})],next.options).recipe,before.recipe);
  };
  for(const frame of ['+Z','-Z']) for(const nl of [350,400]) check(nl,frame,20);
  property('movento edit width',8,({int,pick})=>check(pick([350,400]),pick(['+Z','-Z']),int(1,100)));
});

test('MOVENTO migration preserves a pinned manual site while an explicit replacement stays absolute',()=>{
  for(const frame of ['+Z','-Z']) for(const nl of [350,400]){
    const p=runnerProject(nl), {calibration,...target}=runnerBinding(nl);
    // Manual input always uses the survey -Z frame, including a +Z replay.
    const [manual]=edit(p,[add(runnerBinding(nl))],config('-Z')).recipe.fittings;
    p.fittings=[manual];
    const ops=[{op:'removeFitting',id:'rail'},{...add(target),calibrateFromFittingId:'rail'}];
    const result=edit(p,ops,config(frame));
    assert.deepEqual(result.measured.hardwareBindings[0].calibration,calibration);
    assert.deepEqual(result.recipe.fittings[0].bores,surveyedRunnerBores(nl,p.width,frame));
    assert.throws(()=>edit(p,[add({...runnerBinding(nl),id:'second'})],config(frame)));
    const back=edit(result.measured,[{op:'removeHardwareBinding',id:'rail'},{op:'addFitting',fitting:manual}],result.options);
    assert.deepEqual(back.measured,p);
    assert.throws(()=>edit(back.measured,[resize({width:p.width+20})],back.options));
    manual.bores[3].at[2]++;
    assert.throws(()=>edit(p,ops,config(frame)));
  }
});

test('MOVENTO drawer bindings follow the partition with a grooved back and reject contradictory geometry',()=>{
  const p=runnerProject(), binding=runnerBinding();
  const c=p.runs[0].levels[0].cabinet;
  c.back={mode:'grooved',thicknessMm:4,rearOffsetMm:12,grooveDepthMm:8};
  for(const frame of ['+Z','-Z']) {
    const out=edit(p,[add(binding)],config(frame));
    const divider=out.recipe.assemblies[0].panels.find(x=>x.panelId==='partition-1');
    assert.equal(divider.faceSizeMm[0],464);
    assert.deepEqual(out.recipe.fittings[0].bores,surveyedRunnerBores(400,1000,frame));
    const tooLong=structuredClone(binding);
    tooLong.calibration.boxDepthMm=444;
    assert.throws(()=>edit(p,[add(tooLong)],config(frame)));
    const thicker=structuredClone(p);
    thicker.runs[0].levels[0].cabinet.sections[1].drawers[0].sideThicknessMm=15;
    assert.throws(()=>edit(thicker,[add(binding)],config(frame)));
  }
});

test('MOVENTO closed XML after resize checks both carriers, all four pilots and both locks',async()=>{
  const tag=(name,v)=>'<'+name+'>'+v+'</'+name+'>';
  const fields=data=>Object.entries(data).map(([k,v])=>tag(k,v)).join('');
  const hole=(x,y,z,s)=>tag('Отверстие',fields({ПозицияX:x,ПозицияY:y,ПозицияZ:z,
    Диаметр:2,Глубина:10,Тип:'Глухое',НаправлениеX:0,НаправлениеY:0,НаправлениеZ:s}));
  const panel=(name,l,w,t=16,holes=[])=>tag('Объект',fields({ТипОбъекта:'Панель',Наименование:name,
    ОсновнойМатериал:fields({Наименование:'LAB',Толщина:t}),Прямоугольная:'Y',
    Длина:l,Ширина:w,ОбщаяТолщина:t,Отверстия:holes.join(''),Количество:1}));
  const article=fittingXml;
  for(const frame of ['+Z','-Z']) for(const nl of [350,400]){
    // Analytic local panel dimensions for 620 and 1020 mm cabinets, not a projection of the recipe.
    const short=nl===350, p=runnerProject(nl);
    const result=edit(p,[add(runnerBinding(nl)),resize({width:p.width+20})],config(frame));
    const depth=short?380:480, x=short?588:988, boxW=short?546:454, length=short?340:390;
    const local=short?[38,258]:[58,314];
    const holes=(left,originY)=>local.map(v=>hole(frame==='+Z'?depth-v:v,(short?64:67)-originY,left?0:16,left?1:-1));
    const parts=[
      panel('side-left',depth,900,16,short?holes(true,0):[]),
      panel('side-right',depth,900,16,holes(false,0)),
      short?panel('back',588,868,10):panel('partition-1',480,868,16,holes(true,16)),
      panel('bottom',x,depth),panel('top',x,depth),
      panel('d-side-left',length,140),panel('d-side-right',length,140),
      panel('d-front',boxW,112),panel('d-back',boxW,112),panel('d-bottom',boxW,length),
      short?panel('d-facade',616,220,18):panel('d-facade',493,180),
      article(short?'760H3500S':'760H4000S',1),article('T51.7601',2)
    ];
    const xml=tag('Проект',tag('Изделие',tag('СписокЭлементов',parts.join(''))));
    const verify=xmlText=>verifyMeasuredXml({recipe:result.recipe,xmlText});
    const report=await verify(xml);
    assert.equal(report.ok,true,JSON.stringify(report.issues));
    assert.equal(report.totals.matchedPanels,11);
    assert.equal(report.totals.xmlBores,4);
    assert.equal(report.hardwarePatterns.length,2);
    assert.equal((await verify(xml.replace('<Глубина>10','<Глубина>9'))).ok,false);
    assert.equal((await verify(xml.replace(article('T51.7601',2),article('T51.7601',1)))).ok,false);
  }
});
test('MOVENTO 500 mm installed envelope requires an explicit calibrated overlay gap',()=>{
  const measured=runnerProject(400), binding=runnerBinding(400), drawer=runnerDrawer(400);
  measured.width=measured.runs[0].width=680;
  measured.depth=500;
  drawer.boxFrontZmm=0;
  drawer.front={mode:'overlay',bottomYmm:2,heightMm:220,thicknessMm:19,gapMm:2,perimeterGapMm:2};
  // 2 is a synthetic local declaration. The archived 500 overall is not a carrier depth.
  const cabinet={depthMm:479,panelThicknessMm:16,shelfCount:0,drawers:[drawer]};
  measured.runs[0].levels[0].cabinet=cabinet;
  binding.calibration.bodyDepthMm=479;
  for (const frame of ['+Z','-Z']) {
    const out=edit(measured,[add(binding)],config(frame));
    assert.deepEqual(out.recipe.fittings[0].position,[16,28,frame==='+Z'?476:24]);
    const notExplicit=structuredClone(measured);
    delete notExplicit.runs[0].levels[0].cabinet.drawers[0].front.gapMm;
    assert.throws(()=>edit(notExplicit,[add(binding)],config(frame)));
    const mismatch=structuredClone(binding);
    mismatch.calibration.bodyDepthMm=500;
    assert.throws(()=>edit(measured,[add(mismatch)],config(frame)));
    const wrongFront=structuredClone(measured);
    Object.assign(wrongFront.runs[0].levels[0].cabinet.drawers[0].front,{thicknessMm:18,gapMm:3});
    assert.throws(()=>edit(wrongFront,[add(binding)],config(frame)));
  }
});

test('MOVENTO rejects absent fronts and uncalibrated overlays even when the survey depth closes',()=>{
  assert.notEqual(runnerBinding(350).sha256,runnerBinding(400).sha256);
  for (const nl of [350,400]) for (const frame of ['+Z','-Z']){
    const check=(change)=>{
      const p=runnerProject(nl), body=p.runs[0].levels[0].cabinet;
      const d=(nl===350?body:body.sections[1]).drawers[0];
      change(p,d);
      assert.throws(()=>edit(p,[add(runnerBinding(nl))],config(frame)),/facade/);
    };
    check((p,d)=>{
      d.front={mode:'overlay',thicknessMm:22,gapMm:2,bottomYmm:2,heightMm:220,perimeterGapMm:2};
      p.depth=nl===350?404:504;
    });
    check((p,d)=>{delete d.front;p.depth=nl===350?380:480;});
    if(nl===350) {
      check((p,d)=>{d.front.gapMm=1;p.depth=399;});
      check((p,d)=>{d.front.perimeterGapMm=1;});
    }
  }
});
