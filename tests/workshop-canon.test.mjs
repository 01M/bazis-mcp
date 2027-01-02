import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {fittingSite} from '../fixtures/measured-fittings.mjs';
import {readSpecificationRows,specificationObject,specificationPiece} from '../fixtures/specification-xml.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';
import {compileMeasuredDraftRecipe as compile,validateMeasuredDraftRecipe as validate} from '../scripts/measured-draft-plan.mjs';
import {resolveCraftDefaults} from '../scripts/craft-defaults.mjs';
import {evaluateCraftEngineering as audit} from '../scripts/craft-engineering.mjs';
import {edgeLimits} from '../scripts/carcass-contacts.mjs';

const plan=(t=16,depth=360,doors,extra={})=>({source:'synthetic',width:600,height:800,depth,
  transfer:[makeAssemblyTransfer({id:'a',depthMm:depth,panelThicknessMm:t,doors,...extra})]});
const issue=(r,code)=>r.verdict.issues.some(i=>i.code===code);
const face=(front,back)=>({material:'Oak\rV05',faceVisibility:{front,back}});

test('one visible face fixes the core, local bore and numbered XML plastic',()=>{
  function exercise(front,depth) {
    const f=fittingSite('dowel','box');
    for (const p of [f.position,...f.bores.map(b=>b.at)]) {
      p[0]=16.5;
      p[1]=front?8:8.5;
    }
    const v=face(front,!front);
    const opts={veneer:v,materialName:'MDF',frontEdgeBand:null,frontFacing:'-Z'};
    const input={...plan(16.5,depth),fittings:[f]};
    const {recipe}=compile(input,opts);
    const [left,,bottom]=recipe.assemblies[0].panels;
    assert.equal(left.panelOriginMm[0],front?16.5:16);
    assert.deepEqual(bottom.panelOriginMm,[16.5,front?0:.5,depth]);
    assert.deepEqual([bottom.coreThicknessMm,bottom.finishedThicknessMm,bottom.coreOffsetZMm],[16,16.5,front?0:.5]);
    assert.ok(recipe.unverified.includes('VENEER_BALANCE_UNVERIFIED'));
    assert.equal(recipe.totals.calculatedHoles,2);
    const panels=['side-left','side-right','bottom','top'].map((name,i)=>{
      const [x,y]=i<2?[depth,800]:[567,depth];
      const hole=(x,y,z,dx,dz)=>['Отверстие',['Тип','Глухое'],['Диаметр',6],['Глубина',8],
        ['ПозицияX',x],['ПозицияY',y],['ПозицияZ',z],['НаправлениеX',dx],['НаправлениеY',0],['НаправлениеZ',dz]];
      return specificationObject('Панель',1,['Наименование',name],['Позиция',i+1],
        ['Длина',x],['Ширина',y],['ОбщаяТолщина',16.5],['Прямоугольная','Y'],
        ['ОсновнойМатериал',['Наименование','MDF'],['Толщина',16]],
        ['ОблицовкаПласти'+(front?1:2),['Пласть',['Наименование','Oak'],['Код','V05'],['Толщина',.5]]],
        ['Отверстия',...i===0?[hole(40,front?8:8.5,front?0:-.5,0,1)]:i===2?[hole(0,depth-40,8,1,0)]:[]]);
    });
    const xml=readSpecificationRows(...panels,specificationPiece('Фурнитура','PIN'));
    assert.deepEqual(verify(recipe,xml).issues,[]);
    const row=xml.panels[2],[layer]=row.plastics;
    for (const bad of [[],[layer,layer],[{...layer,side:1-layer.side}],[{...layer,thicknessMm:.501}]]) {
      row.plastics=bad;
      assert.equal(verify(recipe,xml).ok,false);
    }
    row.plastics=[layer];
    row.thicknessMm=16.501;
    assert.equal(verify(recipe,xml).ok,false);
    row.thicknessMm=16.5;
    row.holes[0].z+=.5;
    assert.equal(verify(recipe,xml).ok,false);
    assert.throws(()=>compile(input,{...opts,veneer:{...v,frontMm:.5,backMm:.5}}),/consent/);
    const pair=plan(17,depth,undefined,{clearHeights:[374,375]});
    for (const veneer of [face(true,true),{...v,veneerHiddenFacesApproved:true}]) {
      const shelf=compile(pair,{...opts,veneer}).recipe.assemblies[0].panels.at(-1);
      assert.equal(shelf.plastics.length,2);
      assert.deepEqual(shelf.bands.map(b=>b.material),Array(4).fill('Oak\rV05'));
    }
    assert.throws(()=>compile(pair,{...opts,veneer:{...v,veneerHiddenFacesApproved:1}}));
  }
  for(const front of [true,false]) exercise(front,380);
  property('visible side and depth',8,r=>exercise(r.pick([true,false]),r.int(270,460)));
});

test('floor mounts depend on actual stock and narrow joints use both depth bounds',()=>{
  function exercise(t,depth) {
    const mounts=[{assemblyId:'a',kind:'floor',seat:'upright-end'}];
    const {recipe}=compile({...plan(t,depth),workshopHardware:{mounts}});
    const [choice]=recipe.craft.layout.mounts;
    assert.equal(choice.article,t>=25?'Integrato-Z':'Integrato');
    assert.equal(issue(recipe,'INTEGRATO_UPRIGHT_MIN_18'),t<18);
    assert.ok(choice.catalogCalibrationRequired);
    if (t<25) assert.deepEqual(choice.adjustmentMm,[12,25]);
    assert.throws(()=>validate(recipe,{native:true}),/calibrated/);
    const narrow=depth>=100 && depth<=150;
    assert.equal(edgeLimits([25,depth-25],depth).ok,narrow);
    const joint={article:'KON 7x50 IB',identity:'a/bottom',receiverId:'a/side-left',offsetsMm:[25,depth-25]};
    const run=()=>compile({...plan(16,depth),workshopHardware:{joints:[joint]}}).recipe;
    if (narrow) assert.equal(run().craft.layout.sites.length,2);
    else assert.throws(run,/matching carrier/);
  }
  for (const depth of [99,100,150,151]) for (const t of [16,18,24,25]) exercise(t,depth);
  property('upright mortise and narrow endpoints',12,r=>exercise(r.int(16,30),r.int(95,165)));
});

test('hanger rear stock, groove and reserved strip are independent of hanger family',()=>{
  function exercise(hanger,t,w) {
    const body={mounting:{kind:'wall-lower',hanger},back:{thicknessMm:t,grooveWidthMm:w}};
    const design=resolveCraftDefaults({preset:'workshop-v1',runs:[{id:'a',levels:[{id:'b',cabinet:body}]}]}).input;
    const back=design.runs[0].levels[0].cabinet.back;
    const r=compile(plan()).recipe,a=r.assemblies[0];
    const [left,right,bottom,top]=a.panels;
    r.frontFacing='+Z';
    a.spec.back=back;
    for (const [p,x,y,dx,dy] of [[left,8,8,8,784],[right,584,8,8,784],
        [bottom,16,8,568,8],[top,16,784,568,8]])
      p.grooves=[{role:'rear',widthMm:w,depthMm:8,worldMinMm:[x,y,16],worldMaxMm:[x+dx,y+dy,16+w]}];
    a.panels.push({...top,panelId:'back',role:'back',identity:'a/back',material:'MDF',localZ:[0,0,1],
      worldMinMm:[8,8,16],worldMaxMm:[592,792,16+t]});
    r.workshopHardware={mounts:[{...design.workshopHardware.mounts[0],assemblyId:'a'}]};
    const run=()=>audit(r);
    const result=run();
    assert.equal(result.layout.mounts[0].article,hanger??'LIBRA');
    assert.ok(!result.issues.some(i=>i.code.startsWith('HANGER_')));
    a.panels.at(-1).material='LDSP';
    assert.ok(run().issues.some(i=>i.code==='HANGER_BACK_MATERIAL'));
    a.panels.at(-1).material='MDF';
    const fitting=fittingSite('dowel','box');
    r.fittings=[fitting];
    for (const b of fitting.bores) b.at[2]=9;
    assert.ok(run().issues.some(i=>i.code==='HANGER_BORE_CONFLICT'));
    delete r.fittings;
    for (const [k,v] of [['rearOffsetMm',15.999],['grooveWidthMm',6],['grooveDepthMm',7],['thicknessMm',5]]) {
      const before=back[k];
      back[k]=v;
      assert.ok(run().issues.some(i=>i.code==='HANGER_BACK_GEOMETRY'));
      back[k]=before;
    }
  }
  exercise(undefined,3,4);
  exercise('CAMAR',4,5);
  property('hanger family and groove',10,r=>exercise('LIBRA H'+r.int(1,11),r.pick([3,4]),r.pick([4,5])));
});

test('32 mm excludes both 110 tables and never borrows their load chart',()=>{
  function exercise(t,table) {
    const p=plan(16,360,{mode:'overlay-single-left',thicknessMm:t});
    const recipe=compile(p).recipe;
    const report=audit(recipe,{hingeTable:table,extraMassKg:0,densityKgM3:760});
    assert.equal(report.issues.some(i=>i.code==='STANDARD_HINGE_ON_32'),t===32 && !!table);
    if (t===32) {
      assert.equal(report.doors[0].hingeTable,'thick-door-95');
      assert.equal(report.doors[0].load,null);
      assert.ok(report.unverified.some(i=>i.code==='catalogCalibrationRequired'));
      assert.throws(()=>validate({...recipe,orderScope:'diagnostic'},{native:true}),/thick-door/);
    } else assert.equal(report.doors[0].hingeTable,table??'clip-110');
  }
  const gauges=[16,18,19,22,24,32];
  for (const t of gauges) for (const table of [undefined,'clip-110','sensys-110']) exercise(t,table);
  property('hinge tables and gauge',10,r=>exercise(r.pick(gauges),r.pick(['sensys-110','clip-110'])));
});

test('niche filler width requires an explicit exception beyond either endpoint',()=>{
  function exercise(preset,widthMm) {
    const strip={side:'left',widthMm};
    const run=()=>resolveCraftDefaults({preset,runs:[{id:'a',levels:[{id:'b',cabinet:{niche:{},fillers:[strip]}}]}]})
      .input.runs[0].levels[0].cabinet.fillers[0].widthMm;
    if (widthMm<50 || widthMm>60) {
      assert.throws(run,/FILLER_WIDTH/);
      strip.justification='surveyed return';
    }
    assert.equal(run(),widthMm??50);
  }
  for (const w of [undefined,49,50,60,61]) exercise('workshop-v1',w);
  property('filler endpoints',22,r=>exercise(r.pick(['workshop-v1','italian-2-4']),r.int(40,75)));
});

test('in-niche cams favor the hidden face and visible sides reject through screws',()=>{
  function exercise(frontFacing,depth,article) {
    const surface=(panelId,face,source)=>({panelId:'a/'+panelId,face,source,toolAccess:true,toleranceMm:0});
    const outer=surface('side-left','+Z','wall');
    const assemblyAccess={stage:'pre-assembled',surfaces:[outer,surface('bottom','-Z','floor'),
      surface('bottom','+Z','open'),surface('top','+Z','ceiling')]};
    const p={...plan(16,depth,'overlay-double16'),assemblyAccess};
    const last=depth-54;
    const joint={identity:'a/bottom',receiverId:'a/side-left',offsetsMm:[37,last],dowelOffsetsMm:[69,last-32],
      article:'KON 7x50 IB'};
    const run=()=>compile({...p,workshopHardware:{joints:[joint]}},{frontFacing}).recipe;
    assert.equal(run().carcass.contacts[0].choice.insideCups,0);
    outer.source='visible';
    assert.ok(issue(run(),'VISIBLE_CONFIRMAT'));
    outer.source='wall';
    assemblyAccess.stage='in-niche';
    assert.ok(issue(run(),'TOOL_INACCESSIBLE'));
    Object.assign(joint,{article,cam:{studDiameterMm:5,studDepthMm:12,pocketDiameterMm:15,
      pocketDepthMm:13,setbackMm:34,edgeDiameterMm:8}});
    const r=run(),choice=r.carcass.contacts[0].choice;
    assert.deepEqual(r.verdict.issues,[]);
    assert.equal(choice.cupFace,'-Z');
    assert.equal(r.carcass.contacts[2].choice.cupFace,'+Z');
    assert.equal(choice.catalogCalibrationRequired,true);
    const [cam,,dowel]=r.craft.layout.sites;
    assert.equal(cam.bores[2].at[1],0);
    assert.equal(dowel.bores[1].t,22);
    // Even an accessible, screened inside face loses to a fully covered face.
    assert.equal(choice.cups.find(c=>c.face==='+Z').view,'intermittent');
    assert.notEqual(choice.cups.find(c=>c.face==='+Z').rank,null);
    joint.cupFace='+Z';
    assert.ok(issue(run(),'CUP_VISIBILITY_OR_ACCESS'));
    assemblyAccess.surfaces[2].source='visible';
    assert.ok(issue(run(),'CUP_VISIBILITY_OR_ACCESS'));
    delete joint.cupFace;
    joint.dowelOffsetsMm[0]++;
    assert.ok(issue(run(),'JOINT_PITCH'));
  }
  exercise('+Z',187,'MINIFIX');
  property('cam mounting and grid',8,r=>exercise(r.pick(['+Z','-Z']),187+32*r.int(0,6),r.pick(['MINIFIX','RASTEX'])));
});
