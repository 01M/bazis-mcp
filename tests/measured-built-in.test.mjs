import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
const synthetic=()=>({source:'synthetic built-in',width:1000,height:900,depth:620,runs:[{id:'one',width:1000,levels:[
  {id:'base',height:900,cabinet:{panelThicknessMm:16,shelfCount:0,depthMm:560,
    niche:{widthMm:1000,depthMm:620,leftGapMm:2,rightGapMm:3,frontGapMm:5,rearGapMm:5},
    fillers:[{side:'left',widthMm:45},{side:'right',widthMm:30,setbackMm:8}],
    countertop:{thicknessMm:38,leftMm:20,rightMm:40,frontMm:35,rearMm:15,
      cutouts:[{id:'sink',xMm:150,frontMm:110,widthMm:400,depthMm:350,clearanceBelowMm:150}]}}}]}]});

const cabinet=m=>m.runs[0].levels[0].cabinet;

test('niche fit and paired sink cutouts stay registered in both depth frames',()=>{
  property('built-in',28,({int,pick})=>{
    const m=synthetic(),c=cabinet(m),ct=c.countertop;
    const left=int(25,65),thick=int(22,42),x=int(90,180);
    c.fillers[0].widthMm=left;
    ct.thicknessMm=thick;
    ct.cutouts[0].xMm=x;
    const plan=planMeasured(m);
    const walls=plan.constraints.find(c=>c.id.endsWith('/niche')).wallPanels;
    assert.deepEqual(walls.left,['filler-left']);
    assert.deepEqual(walls.right,['countertop']);
    const frontFacing=pick(['+Z','-Z']);
    const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing});
    const asm=recipe.assemblies[0];
    assert.equal(asm.spec.widthMm,955-left);
    assert.equal(asm.spec.heightMm,900-thick);
    assert.equal(recipe.totals.grooves,2);
    const panels=asm.panels, top=panels.find(p=>p.panelId==='countertop');
    assert.deepEqual(top.worldMinMm,[left-18,900-thick,5]);
    assert.deepEqual(top.worldMaxMm,[997,900,615]);
    const g=top.grooves[0], lower=panels.find(p=>p.panelId==='top').grooves[0];
    assert.equal(g.worldMinMm[0],left-18+x);
    assert.equal(g.worldMinMm[2],frontFacing==='+Z'?155:115);
    assert.equal(g.worldMinMm[1],lower.worldMaxMm[1]);
    assert.equal(g.worldMaxMm[0],lower.worldMaxMm[0]);
    const pack=buildMeasuredDrawingPack(recipe);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    for (const sheet of pack.sheets.filter(s=>['overview','module'].includes(s.kind)))
      assert.equal(sheet.primitives.rects.filter(r=>r.cutoutSign).length,1);
    const card=pack.sheets.find(s=>s.kind==='panel'&&s.sourceCoverage.panelIdentities.includes(top.identity));
    card.primitives.rects.find(r=>r.cutoutSign).x++;
    assert.ok(verifyMeasuredDrawingPack(recipe,pack).issues.some(i=>i.code==='CUTOUT_CARD_GEOMETRY'));
    g.centerMm++;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Cutout profile/);
    c.niche.rearGapMm++;
    assert.throws(()=>planMeasured(m),/depth mismatch/);
  });
});

test('reject interference, invalid wall closure and stale manufacturing constraints',()=>{
  const fails=(change,reason)=>{
    const m=synthetic();
    change(cabinet(m));
    assert.throws(()=>compileMeasuredDraftRecipe(planMeasured(m)),reason);
  };
  fails(c=>c.niche.widthMm++,/niche/);
  fails(c=>c.fillers[1].side='left',/Duplicate filler/);
  fails(c=>c.countertop.cutouts.push({...c.countertop.cutouts[0],id:'hob'}),/overlapping/);
  fails(c=>c.countertop.cutouts[0].xMm=20,/opening/);
  fails(c=>{delete c.shelfCount;c.sections=[{id:'a',shelfCount:0,openingWidthMm:400},
    {id:'b',shelfCount:0,openingWidthMm:462}]},/obstructed/i);
  fails(c=>{c.shelfCount=1;c.clearHeights=[714,100]},/obstructed/i);
  const plan=planMeasured(synthetic());
  assert.equal(compileMeasuredDraftRecipe(plan,{shopProfile:{maxSheetLengthMm:935,maxSheetWidthMm:900}}).compliance.ok,false);
  const {recipe}=compileMeasuredDraftRecipe(plan);
  recipe.assemblies[0].spec.niche.leftGapMm++;
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Niche closure/);
});

test('edit built-ins without changing the niche or mutating input',()=>{
  const m=synthetic(), c=cabinet(m), moduleId='one/base';
  const after=editMeasuredProject(m,[
    {op:'setCountertop',moduleId,countertop:{...c.countertop,thicknessMm:30,frontMm:45}},
    {op:'setFillers',moduleId,fillers:[{side:'left',widthMm:60}]},
    {op:'addShelf',moduleId}
  ]);
  assert.equal(cabinet(after.measured).depthMm,550);
  assert.deepEqual(cabinet(after.measured).clearHeights,[411,411]);
  assert.equal(after.diff.grooves.changed.length,2);
  assert.deepEqual(m,synthetic());
  const reset=editMeasuredProject(after.measured,[{op:'setNiche',moduleId,niche:null},
    {op:'setCountertop',moduleId,countertop:null},{op:'setFillers',moduleId,fillers:null}]);
  assert.equal(reset.diff.grooves.removed.length,2);
  assert.equal(cabinet(reset.measured).depthMm,620);
});

import {parseMeasuredBazisXml} from '../scripts/Verify-MeasuredXml.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';

test('parsed production XML binds both openings and rejects missing dimensions or a displaced sign',()=>{
  const {recipe}=compileMeasuredDraftRecipe(planMeasured(synthetic()),{frontEdgeBand:null});
  const rows=recipe.assemblies[0].panels.map((p,i)=>{
    const g=p.grooves?.[0];
    const cuts=g?`<Паз><Тип>0</Тип><Название>Cutout sink</Название>
      <Обозначение>RECT-sink-150-110-400-350-${p.panelId==='top'?16:38}</Обозначение>
      <Количество>1</Количество><Длина>400</Длина><Ширина>0</Ширина><Глубина>0</Глубина></Паз>`:'';
    return `<Объект><ТипОбъекта>Панель</ТипОбъекта><Наименование>${p.name}</Наименование>
      <Позиция>${i+1}</Позиция><Количество>1</Количество>
      <Длина>${p.faceSizeMm[0]}</Длина><Ширина>${p.faceSizeMm[1]}</Ширина><Толщина>${p.finishedThicknessMm}</Толщина>
      <Прямоугольная>Y</Прямоугольная><ОсновнойМатериал><Толщина>${p.coreThicknessMm}</Толщина><Наименование>${p.material.split('\r')[0]}</Наименование><Код>${p.material.split('\r')[1] ?? ''}</Код></ОсновнойМатериал>
      <СписокПазов>${cuts}</СписокПазов></Объект>`;
  }).join('');
  const xml='<Проект><Изделие><СписокЭлементов>'+rows+'</СписокЭлементов></Изделие></Проект>';
  const verify=text=>verifyMeasuredXmlAgainstRecipe(recipe,parseMeasuredBazisXml(text));
  assert.equal(verify(xml).ok,true);
  assert.equal(verify(xml.replace('sink-150','sink-151')).ok,false);
  assert.equal(verify(xml.replace('<Глубина>0</Глубина>','')).ok,false);
});
