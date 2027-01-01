import {fittingXml} from '../fixtures/specification-xml.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {magneticProject,magnet,autoConnector} from '../fixtures/measured-magnetic.mjs';
import {runnerBinding,runnerProject} from '../fixtures/measured-runner-binding.mjs';
import {editMeasuredProject as edit} from '../scripts/measured-edit.mjs';
import {validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXml} from '../dist/measured-tools.js';

const add=binding=>({op:'addHardwareBinding',binding});
const resize=fields=>({op:'resize',moduleId:'one/cab',...fields});
const opts=frontFacing=>({frontFacing,frontEdgeBand:null,materialName:'LAB'});
const all=()=>[magnet(),magnet('right'),autoConnector(),autoConnector(false)].map(add);
const dimensions={width:920,height:960,depth:470};
const frames=['+Z','-Z'];

test('bound magnetic and carcass sites round trip through measured edits without stale bores',()=>{
  const run=(frame,size)=>{
    const before=edit(magneticProject(),all(),opts(frame));
    const after=edit(before.measured,[resize(size)],before.options);
    // Both calibrated mounts retain a 2 mm air gap, below the 2.6 mm
    // minimum for the actual adhesive strike, even after resizing.
    for (const result of [before,after]) {
      assert.equal(result.ok,false);
      assert.deepEqual(result.recipe.verdict.issues,['left','right'].map(side=>({
        id:'one/cab/door-'+side,code:'EJECTOR_GAP_TOO_SMALL',gapMm:2,minGapMm:2.6})));
      assert.throws(()=>validateMeasuredDraftRecipe(result.recipe,{native:true}),/Blocked/);
    }
    const carcass=edit(magneticProject(),[add(autoConnector()),add(autoConnector(false)),resize(size)],opts(frame));
    assert.equal(carcass.ok,true);
    assert.equal(carcass.recipe.totals.calculatedHoles,20);
    assert.equal(after.recipe.totals.calculatedHoles,22);
    for(const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
      assert.equal(after[key],false);
    for(const key of ['hardware','holes']){
      const d=after.diff[key];
      assert.equal(d.added.length+d.removed.length,0);
      assert.ok(d.changed.length>0);
    }
    const stale=structuredClone(after.recipe);
    stale.fittings[0].bores[0].at[0]--;
    assert.throws(()=>validateMeasuredDraftRecipe(stale));
    assert.deepEqual(edit(after.measured,[resize({width:900,height:900,depth:450})],after.options).recipe,before.recipe);
  };
  for(const frame of frames)run(frame,dimensions);
  property('magnetic and carcass resize',8,({int,pick})=>run(pick(frames),{
    width:int(901,1050),height:int(902,1080),depth:int(451,590)}));
});

test('magnetic door accepts the calibrated unsprung hinge and rejects the sprung hinge',()=>{
  for(const frame of frames){
    const hinge={id:'hinge',catalogId:'hinge',sha256:'d'.repeat(64),article:'70T3550',panelId:magnet().panelId,
      calibration:{cupOffsetMm:8.5,pilotOffsetMm:18,pilotPitchMm:45,platePitchMm:32}};
    const r=edit(magneticProject(),[add(hinge),add(magnet()),resize(dimensions)],opts(frame));
    assert.equal(r.recipe.totals.calculatedHoles,16);
    const p=magneticProject(),l=p.runs[0].levels[0];
    l.height=p.height=800;
    l.cabinet.depthMm=432;
    l.cabinet.doors.thicknessMm=16;
    delete hinge.calibration;
    hinge.article='71B3550';
    assert.throws(()=>edit(p,[add(magnet()),add(hinge)],opts(frame)),/conflicts with sprung hinge/);
    l.cabinet.doors.mode='overlay-single-left';
    delete l.cabinet.doors.centerGapMm;
    p.width=p.runs[0].width=520;
    const side=edit(p,[add(magnet('left',false)),resize({width:540,height:850})],opts(frame));
    assert.deepEqual(side.recipe.fittings[0].bores[0].at,[533,798,frame==='+Z'?432:18]);
  }
});

test('explicit magnetic calibration can be imported and resized in one edit',()=>{
  const p=magneticProject(), {calibration,...target}=magnet();
  p.fittings=edit(p,[add(magnet())],opts('-Z')).recipe.fittings;
  for(const frame of frames){
    const migrated=edit(p,[{op:'removeFitting',id:target.id},{...add(target),calibrateFromFittingId:target.id},
      resize(dimensions)],opts(frame));
    assert.deepEqual(migrated.measured.hardwareBindings[0].calibration,calibration);
    assert.deepEqual(migrated.recipe.fittings[0].bores[0].at,[409,7,frame==='+Z'?446:24]);
  }
});

test('manual runner lacking drawer ownership is rejected before edit or recipe replay',()=>{
  for(const nl of [350,400]) {
    const p=runnerProject(nl), b=runnerBinding(nl);
    const {recipe}=edit(p,[add(b)],opts('-Z'));
    const other=structuredClone(recipe.fittings[0]);
    other.id='other';
    other.panelIds=other.panelIds.slice(0,2);
    other.position[1]+=30;
    for(const bore of other.bores)bore.at[1]+=30;
    p.fittings=[other];
    assert.throws(()=>edit(p,[add(b)],opts('-Z')),/distinct drawer owner/);
    recipe.fittings.push(other);
    recipe.totals.fittings++;
    recipe.totals.calculatedHoles+=4;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/distinct drawer owner/);
  }
});

test('survey XML verifies two push latches and eight carcass sites after resize',async()=>{
  // Independent local panel coordinates for the dimensioned 920 x 960 x 470 order.
  const tag=(name,v)=>'<'+name+'>'+v+'</'+name+'>';
  const fields=data=>Object.entries(data).map(([k,v])=>tag(k,v)).join('');
  const hole=(x,y,z,d,t,dx,dy,dz)=>tag('Отверстие',fields({ПозицияX:x,ПозицияY:y,ПозицияZ:z,
    Диаметр:d,Глубина:t,Тип:'Глухое',НаправлениеX:dx,НаправлениеY:dy,НаправлениеZ:dz}));
  const panel=(name,l,w,t,holes=[])=>tag('Объект',fields({ТипОбъекта:'Панель',Наименование:name,
    ОсновнойМатериал:fields({Наименование:'LAB',Толщина:t}),Прямоугольная:'Y',
    Длина:l,Ширина:w,ОбщаяТолщина:t,Отверстия:holes.join(''),Количество:1}));
  const parts=['956A1002','955.1008','2 16230 10 BL','TARGETJ10/P16/M6'].map((code,i)=>
    fittingXml(code,i<2?2:4));
  for(const frame of frames){
    const {recipe}=edit(magneticProject(),[...all(),resize(dimensions)],opts(frame));
    const plus=frame==='+Z',panels=[],bottom=[],top=[];
    for(const hand of ['left','right']){
      const left=hand==='left', side=[], sign=left?1:-1;
      for(const x of plus?[396,60]:[50,386]){
        side.push(hole(x,8,left?0:16,5,11.5,0,0,sign),hole(x,952,left?0:16,8,13,0,0,sign));
        bottom.push(hole(left?0:888,446-x,8,8,30,sign,0,0));
        top.push(hole(left?0:888,446-x,8,10,40,sign,0,0),hole(left?20:868,446-x,0,10,8,0,0,1));
      }
      panels.push(panel('side-'+hand,446,960,16,side),panel('door-'+hand,457,956,22));
      bottom.push(hole(left?393:495,plus?0:446,7,10,74,0,plus?1:-1,0));
    }
    panels.push(panel('bottom',888,446,16,bottom),panel('top',888,446,16,top));
    const xml=tag('Проект',tag('Изделие',tag('СписокЭлементов',[...panels,...parts].join(''))));
    const verify=xmlText=>verifyMeasuredXml({recipe,xmlText});
    const report=await verify(xml);
    assert.equal(report.ok,true,JSON.stringify(report.issues));
    assert.equal(report.totals.matchedPanels,6);
    assert.equal(report.totals.xmlBores,22);
    assert.equal(report.hardwarePatterns.length,4);
    for(const t of [74,30,40]){
      const bad=await verify(xml.replace(tag('Глубина',t),tag('Глубина',t-1)));
      assert.equal(bad.ok,false);
      assert.equal(bad.issues[0].code,'PANEL_MISMATCH');
    }
    assert.equal((await verify(xml.replace('955.1008','wrong'))).ok,false);
  }
});
