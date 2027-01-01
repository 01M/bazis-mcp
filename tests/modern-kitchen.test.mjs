import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {grooveReceipt} from '../fixtures/groove-snapshot.mjs';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {bundleMeasuredDraftLibrary,loadMeasuredDraftSources} from '../scripts/measured-draft-bundle.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';
import {parseMeasuredBazisXml} from '../scripts/Verify-MeasuredXml.mjs';
import {rehearseAcceptance} from '../scripts/Prepare-ResidentAcceptance.mjs';
import {acceptanceArgs} from '../scripts/resident-acceptance.mjs';
import {planMeasuredProject,editMeasuredProject,generateMeasuredDrawings} from '../dist/measured-tools.js';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

const compile=(input,frontFacing='+Z')=>compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}));
const approvals=['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'];
const part=(recipe,id)=>recipe.assemblies.flatMap(a=>a.panels).find(p=>p.identity===id);

test('the return ventilation note and the hinged module grip are independently legible',()=>{
  const {recipe}=compile(modernKitchen());
  for (const paperFormat of ['A3','A4']) {
    const pack=buildMeasuredDrawingPack(recipe,{paperFormat});
    const issues=()=>verifyMeasuredDrawingPack(recipe,pack).issues;
    assert.deepEqual(issues(),[]);
    const note=pack.sheets.find(s=>s.kind==='return').labels.find(l=>l.kind==='vent');
    const text=note.text;
    for (const n of [40,50]) {
      note.text=text.replace(String(n),String(n+1));
      assert.ok(issues().some(i=>i.code==='VENT_LABEL'));
    }
    note.text=text;
    const profile=pack.sheets.flatMap(s=>s.tables).find(t=>t.id==='work-gola-1').rows[0];
    assert.match(profile[0],/^М01 /);
    assert.equal(profile[5],'30');
    profile[5]='31';
    assert.ok(issues().some(i=>i.code==='WORKSHOP_TABLE'&&i.prefix==='gola'));
  }
});

test('installed obstructions, discharge headroom and projected pulls survive compilation',()=>{
  const input=modernKitchen();
  input.site={height:2200,source:'survey',commonDatum:true,minGap:0,maxGap:300};
  assert.throws(()=>compile(input),/ceiling/);
  input.site.height=2236;
  assert.equal(compile(input).ok,true);
  input.kinematics.obstacles=[{id:'pipe',minMm:[1540,0,30],maxMm:[1590,817,95]}];
  assert.throws(()=>compile(input),/pipe obstructs/);
  delete input.kinematics.obstacles;
  delete input.corner;
  input.width=1800;
  const [sink,gap,drawer]=input.runs.map(r=>r.levels[0].cabinet);
  delete sink.doors;
  delete sink.gola;
  delete drawer.drawers;
  delete drawer.gola;
  gap.dishwasher.plinthDropMm=28;
  input.kinematics.handleProjectionMm=20;
  assert.throws(()=>compile(input),/fouls/);
  for (const c of [sink,gap,drawer]) c.plinth.frontInsetMm=150;
  gap.dishwasher.plinthDropMm=0;
  input.kinematics.handleProjectionMm=120;
  assert.throws(()=>compile(input),/fouls/);
});

test('a second sink on the far support keeps its machining datum on the spanning blank',()=>{
  const input=modernKitchen();
  const far=input.runs[2].levels[0].cabinet;
  delete far.drawers;
  delete far.gola;
  far.countertop.cutouts=[{id:'bowl',xMm:80,frontMm:160,widthMm:400,depthMm:300}];
  const {recipe}=compile(input);
  const top=part(recipe,'sink/base/countertop');
  const slot=top.grooves[1];
  assert.equal(slot.startMm,1920);
  assert.equal(slot.sign,'countertop:0:H:310:1920:2320:300:38:right-countertop-bowl');
  slot.sign=slot.sign.replace('1920','80');
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/shared cut/);
});

test('both kitchen hands validate in the bundled worker with a single spanning worktop and a relieved toe',()=>{
  const {code}=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
  const validate=vm.runInNewContext(code+'\nmeasuredDraftPlan.validateMeasuredDraftRecipe');
  for (const size of [450,600]) for (const front of ['+Z','-Z']) {
    const input=modernKitchen(size),{recipe,ok,kinematics}=compile(input,front);
    assert.deepEqual(kinematics.unverifiedApplianceDoors,size===450?['tower/full/fridge-1']:
      ['tower/full/oven-2','tower/full/microwave-3']);
    assert.equal(ok,true);
    for (const key of approvals) assert.equal(recipe[key],false);
    assert.equal(validate(JSON.parse(JSON.stringify(recipe))),true);
    if (size===450) {
      const drift=structuredClone(recipe);
      part(drift,'sink/base/side-left').grooves.find(g=>!g.through).centerMm++;
      assert.throws(()=>validate(drift),/groove datum/);
    }
    const top=part(recipe,'sink/base/countertop'),toe=part(recipe,'sink/base/plinth');
    assert.equal(top.faceSizeMm[0],1840+size);
    assert.equal(toe.faceSizeMm[0],1200+size);
    assert.deepEqual(top.sharedAssemblyIds,['sink/base','wash/base','drawers/base']);
    assert.equal(part(recipe,'drawers/base/countertop'),undefined);
    assert.equal(part(recipe,'wash/base/dishwasher-facade').bands.length,4);
    assert.equal(toe.grooves[0].sign,'DW-600-'+size+'-24-16');
    assert.equal(top.grooves[0].startMm,730);
    const ab=recipe.assemblies[1].animatedBlocks[0];
    assert.equal(ab.salonType,'doorFlap');
    ab.animation.doorAngleDeg*=-1;
    assert.throws(()=>validate(recipe),/pivot/);
    input.runs[1].levels[0].cabinet.dishwasher.plinthDropMm=0;
    assert.throws(()=>compile(input,front),/fouls/);
  }
});

test('shared return follows local axes and recipe admission catches shifted openings, cuts and axes',()=>{
  property('dishwasher on return',12,({pick,int})=>{
    const size=pick([450,600]),input=modernKitchen(size);
    const a=input.runs,b=input.corner.runs;
    input.runs=b;
    input.corner.runs=a;
    input.corner.width=input.width;
    input.width=1840;
    input.corner.turn='right';
    const {recipe,ok}=compile(input,pick(['+Z','-Z']));
    assert.ok(ok);
    const dw=recipe.assemblies.find(a=>a.spec.dishwasher);
    assert.equal(dw.frontFacing,'-X');
    if (size===450) {
      const drift=structuredClone(recipe);
      part(drift,'sink/base/side-right').grooves.find(g=>!g.through).centerMm++;
      assert.throws(()=>validateMeasuredDraftRecipe(drift),/groove datum/);
    }
    const t=part(recipe,'sink/base/countertop');
    assert.equal(t.worldMaxMm[2]-t.worldMinMm[2],1240+size);
    const bad=structuredClone(recipe);
    part(bad,'sink/base/countertop').grooves[0].startMm+=int(1,40);
    assert.throws(()=>validateMeasuredDraftRecipe(bad),/profile or position/);
    dw.animatedBlocks[0].animation.axisStartMm[1]+=int(1,30);
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/pivot/);
  });
});

test('joint motion rejects a neighbouring hinge at an intermediate angle and recompiles edited MCP drafts',async()=>{
  const measured=modernKitchen();
  const bad=structuredClone(measured);
  bad.runs[0].levels[0].cabinet.doors.mode='overlay-double';
  const clash=compile(bad);
  assert.equal(clash.ok,false);
  assert.ok(clash.kinematics.conflicts.some(c=>c.kind==='door-vs-door' &&
    c.firstDoorId==='sink/base/door-right' && c.secondDoorId==='wash/base/dishwasher-facade'));
  const original=await planMeasuredProject({measured});
  assert.equal(original.ok,true);
  const imported=await generateMeasuredDrawings({recipe:original.recipe,compact:true});
  assert.equal(imported.summary.dishwashers.count,1);
  assert.equal(imported.summary.unverifiedApplianceDoors,2);
  assert.ok(imported.openQuestions.some(q=>q.code==='APPLIANCE_DOOR_MOTION_UNVERIFIED'));
  const {draftHandle,revision}=original;
  const dishwasher=structuredClone(measured.runs[1].levels[0].cabinet.dishwasher);
  dishwasher.openingWidthMm=450;
  const changed=await editMeasuredProject({draftHandle,revision,operations:[
    {op:'resize',moduleId:'wash/base',width:450},
    {op:'setDishwasher',moduleId:'wash/base',dishwasher},
    {op:'setTop',moduleId:'end/base',top:measured.runs[2].levels[0].cabinet.top},
    {op:'setApplianceStack',moduleId:'tower/full',applianceStack:modernKitchen(450).corner.runs[0].levels[0].cabinet.applianceStack}
  ]});
  assert.equal(changed.ok,true);
  assert.equal(changed.diff.construction.changed.length,3);
  assert.equal(changed.recipe.projectBoundsMm.width,2290);
  assert.equal(part(changed.recipe,'sink/base/countertop').faceSizeMm[0],2290);
  const gola=structuredClone(measured.runs[2].levels[0].cabinet.gola);
  gola.middle[0].wallMm=3;
  const gauge=await editMeasuredProject({draftHandle:changed.draftHandle,compact:true,
    operations:[{op:'setGola',moduleId:'drawers/base',gola}]});
  assert.equal(gauge.summary.diff.construction.changed,1);
  assert.equal(gauge.summary.dishwashers.count,1);
  const sheets=await generateMeasuredDrawings({draftHandle:gauge.draftHandle,compact:true,paperFormat:'A4'});
  assert.equal(sheets.ok,true);
  for(const key of approvals) assert.equal(sheets[key],false);
  await assert.rejects(editMeasuredProject({draftHandle,operations:[
    {op:'resize',moduleId:'wash/base',width:450}]}),/Dishwasher/);
});

// Build native-style rows from panel planes, with independent slot selection
// and pre-edge dimensions. FreeForm carries explicit zeroes and a signed path.
function document(recipe) {
  const tag=(key,value)=>'<'+key+'>'+value+'</'+key+'>';
  const rows=recipe.assemblies.flatMap(a=>a.panels.map(p=>{
    const [x,y,t]=p.faceSizeMm;
    let w=x,h=y;
    const bands=p.bands.map(b=>{
      const axis=a.wing==='B'?0:2;
      const front=(p.localX[axis]?'x':'y');
      // Turning a stock blank does not renumber its four edges.
      const high=recipe.frontFacing==='+Z';
      const slot=b.edge==='front'?(front==='x'?(high?2:1):(high?4:3)):
        {left:1,right:2,top:3,bottom:4}[b.edge];
      if (slot<3) w--; else h--;
      return tag('СписокКромок'+slot,tag('Кромка',tag('Наименование','LAB PVC 1')+
        tag('ДлинаБезСвеса',slot<3?y:x)+tag('Ширина',t)+tag('Толщина',1)+tag('Подрезать','Y')+tag('Обозначение','E1')));
    }).join('');
    const cuts=(p.grooves??[]).map(g=>tag('Паз',tag('Тип',0)+tag('Название',g.name)+tag('Обозначение',g.sign)+
      tag('Количество',1)+tag('Длина',g.endMm-g.startMm)+tag('Ширина',0)+tag('Глубина',0))).join('');
    const [name,article]=p.material.split('\r');
    return tag('ТипОбъекта','Панель')+tag('Наименование',p.name)+tag('Количество',1)+
      tag('Длина',w)+tag('Ширина',h)+tag('Длина_готовой_детали',x)+tag('Ширина_готовой_детали',y)+
      tag('ОбщаяТолщина',t)+tag('Прямоугольная','Y')+
      tag('ОсновнойМатериал',tag('Наименование',name)+tag('Код',article)+tag('Толщина',p.coreThicknessMm))+
      bands+tag('СписокПазов',cuts);
  })).map((row,i)=>tag('Объект',tag('Позиция',i+1)+row)).join('');
  return tag('Проект',tag('Изделие',tag('СписокЭлементов',rows)));
}

test('parsed kitchen XML binds numbered edges, one worktop, notches, appliance supports and overlay',()=>{
  for (const front of ['+Z','-Z']) {
    const {recipe}=compile(modernKitchen(),front),xml=document(recipe);
    const receipt=grooveReceipt(recipe);
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe,parseMeasuredBazisXml(xml)).ok,false);
    const inspect=text=>verifyMeasuredXmlAgainstRecipe(recipe,parseMeasuredBazisXml(text),{failOnZeroWidthProfiles:true,receipt});
    const result=inspect(xml);
    assert.deepEqual(result.issues,[]);
    assert.equal(result.edgeSideStatus,'verified');
    assert.equal(result.totals.matchedPanels,49);
    assert.equal(result.totals.xmlGrooves,8);
    for (const value of ['GOLA-C-gola:0:H:350:','DW-600-600-24-16','RECT-sink-730','dishwasher-facade',
      'appliance-support-1','rail-upright','rail-front','rail-rear','stack-back-1']) {
      assert.ok(xml.includes(value),value);
      assert.equal(inspect(xml.replace(value,value+'X')).ok,false,value);
    }
    recipe.assemblies.find(a=>a.spec.applianceStack).spec.applianceStack.shaftDepthMm++;
    assert.ok(inspect(xml).issues.some(i=>i.code==='KITCHEN_RECIPE_MISMATCH'));
  }
});

test('dedicated resident kitchen rehearsal prepares only the new cases with exact entrypoint checks',async()=>{
  assert.deepEqual(acceptanceArgs(['--modern-kitchen','--dry-run']),{dryRun:true,modern:true});
  assert.throws(()=>acceptanceArgs(['--modern-kitchen','--modern-kitchen','--dry-run']));
  const result=await rehearseAcceptance(()=>'a'.repeat(40),()=>{},true);
  assert.deepEqual(result.scenarios.map(c=>[c.id,c.panels]),[['kitchen-600',49],['kitchen-450',47]]);
  assert.equal(result.scriptChecks,3);
  assert.equal(result.startMode,'empty-seed');
  assert.match(result.preview.review,/--require-xml --strict-zero-width$/);
  for (const k of [...approvals,'nativeVerified','retryAllowed']) assert.equal(result[k],false);
});
