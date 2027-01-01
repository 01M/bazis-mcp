import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {craftProfile,resolveCraftDefaults} from '../scripts/craft-defaults.mjs';
import {validateEngineeringOptions} from '../scripts/craft-engineering.mjs';
import {compileMeasuredDraftRecipe as compile,validateMeasuredDraftRecipe as validate} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXmlAgainstRecipe as verifyXml} from '../scripts/measured-xml-verify.mjs';
import {computePanelCutSizeMm} from '../scripts/panel-finish-geometry.mjs';

const id='bay/body';
function plan({width=600,height=800,doors,finish,hingePreferences,preset='workshop-v1',shelf=false}={}) {
  const {input,craft,appliedDefaults}=resolveCraftDefaults({runs:[{id:'bay',levels:[
    {id:'body',cabinet:{doors,finish}}]}]},{preset,shopProfile:hingePreferences?{hingePreferences}:{}});
  const offset=doors?20:0;
  const transfer=makeAssemblyTransfer({id,widthMm:width,heightMm:height,depthMm:350,originMm:[0,0,offset],
    doors:input.runs[0].levels[0].cabinet.doors,clearHeights:shelf?[109,height-157]:null});
  if (doors?.mode==='overlay-lift') transfer.layout.placements.at(-1).panelId='door-top';
  return {source:'synthetic',width,height,depth:350+offset,ceilingYMm:1800,transfer:[transfer],craft,appliedDefaults};
}

test('hinge spacing uses the same shop limits for placement and receipt review',()=>{
  for (const [key,min,max] of [['shelfClearanceMm',50,60],['drawerSetbackMm',80,100]]) {
    for (const value of [min,max]) {
      craftProfile({hingePreferences:{[key]:value}});
      validateEngineeringOptions({[key]:value});
    }
    for (const value of [min-.001,max+.001,min+.0001,NaN,Infinity,'55',null]) {
      assert.throws(()=>craftProfile({hingePreferences:{[key]:value}}),new RegExp(key));
      assert.throws(()=>validateEngineeringOptions({[key]:value}),new RegExp(key));
    }
  }
  const legacy=compile(plan({preset:'standard-rf'})).recipe.craft.engineering;
  assert.equal(legacy.shelfClearanceMm,undefined);
  assert.equal(legacy.drawerSetbackMm,undefined);
  function check(hingePreferences,preset,frontFacing) {
    const p=plan({preset,hingePreferences,shelf:true,doors:{mode:'overlay-single-left',thicknessMm:18}});
    p.hardwareBindings=[{id:'cup',article:'71B3550',catalogId:'pin',panelId:id+'/door-left',sha256:'a'.repeat(64)}];
    const {recipe,appliedDefaults}=compile(p,{frontFacing});
    const expected=hingePreferences??{shelfClearanceMm:50,drawerSetbackMm:80};
    assert.equal(recipe.fittings[0].position[1],125-expected.shelfClearanceMm);
    for (const [key,value] of Object.entries(expected)) {
      const decision=appliedDefaults.find(d=>d.parameter===key);
      assert.equal(decision.value,value);
      assert.equal(decision.basis,hingePreferences?'shop-profile':preset);
      assert.equal(recipe.craft.engineering[key],value);
    }
    assert.equal(validate(recipe),true);
  }
  check(undefined,'workshop-v1','+Z');
  check({shelfClearanceMm:60,drawerSetbackMm:100},'italian-2-4','-Z');
  property('hinge spacing and policy',10,r=>check({shelfClearanceMm:r.int(50,60),drawerSetbackMm:r.int(80,100)},
    r.pick(['workshop-v1','italian-2-4']),r.pick(['+Z','-Z'])));
});

test('enamel lift requires four painted edges with zero tape deduction in recipe and XML',()=>{
  const doors={mode:'overlay-lift',thicknessMm:18};
  const exercise=(width,height,frontFacing)=>{
    const p=plan({width,height,doors,finish:{body:'enamel',door:'enamel'}});
    const {recipe,appliedDefaults,ok}=compile(p,{frontFacing});
    assert.equal(ok,true);
    const leaf=recipe.assemblies[0].panels.at(-1);
    assert.equal(leaf.hingeSide,'top');
    assert.equal(recipe.totals.bands,0);
    assert.deepEqual(computePanelCutSizeMm(leaf),[width-4,height-4]);
    assert.deepEqual(recipe.paintedEdges.at(-1),{identity:id+'/door-top',edges:['L','R','B','T']});
    assert.equal(appliedDefaults.find(d=>d.subject===leaf.identity && d.parameter==='paintedEdgeDeductionMm').value,0);
    const stock=(name,finishedLengthMm,finishedWidthMm,thicknessMm=16)=>({name,quantity:1,
      material:'МДФ под эмаль '+thicknessMm+' мм',finishedLengthMm,finishedWidthMm,thicknessMm,
      cutLengthMm:finishedLengthMm,cutWidthMm:finishedWidthMm,bands:[],rectangular:'Y',materialThicknessMm:thicknessMm});
    const xml={panels:[stock('side-left',350,height),stock('side-right',350,height),
      stock('bottom',width-32,350),stock('top',width-32,350),stock('door-top',width-4,height-4,18)],hardware:[]};
    assert.deepEqual(verifyXml(recipe,xml).issues,[]);
    xml.panels.at(-1).cutWidthMm--;
    assert.equal(verifyXml(recipe,xml).ok,false);
    xml.panels.at(-1).cutWidthMm++;
    for (const edit of [r=>r.paintedEdges.pop(),r=>r.paintedEdges.at(-1).edges.pop(),
      r=>r.paintedEdges.at(-1).edges[1]='L',r=>r.paintedEdges.push(r.paintedEdges.at(-1)),
      r=>r.craft.policies[id].door='mdf']) {
      const copy=structuredClone(recipe);
      edit(copy);
      assert.throws(()=>validate(copy),/painted|enamel|four edges/);
      assert.ok(verifyXml(copy,xml).issues.some(i=>i.code==='LIFT_STOCK_PROJECTION'));
    }
  };
  exercise(600,800,'+Z');
  property('painted lift blank',10,r=>exercise(r.int(400,595),r.int(450,810),r.pick(['+Z','-Z'])));
  assert.throws(()=>compile(plan({doors,finish:{door:'mdf'}})),/four edges/);
  assert.equal(compile(plan({doors})).recipe.assemblies[0].panels.at(-1).bands.length,4);
});

test('glass support binds real glass stock independently of carcass finish',()=>{
  function exercise(width,thickness,frontFacing,body,gap) {
    const p=plan({width,finish:{body},shelf:true});
    const [a]=p.transfer,raw=a.layout.placements.at(-1);
    a.spec.shelfFrontInsetMm=10;
    a.spec.shelfThicknessMm=thickness;
    raw.faceSizeMm=[width-32,340,thickness];
    raw.frontPlaneZ=raw.worldMinMm[2]=10;
    raw.worldMaxMm[1]=125+thickness;
    const identity=id+'/shelf-1';
    p.workshopHardware={shelves:[{identity,article:'glass',source:'project',frontInsetMm:35,rearInsetMm:35,
      seat:{projectionMm:9,collarMm:0,minBearingMm:5,boreDepthMm:9,axisDropMm:4,diameterMm:5}}]};
    const options={frontFacing,removableShelfSideGapMm:gap};
    const {ok,recipe}=compile(p,options);
    assert.equal(ok,true);
    const shelf=recipe.assemblies[0].panels.at(-1);
    assert.equal(shelf.material,'Стекло '+thickness+' мм');
    assert.equal(shelf.textureOrientation,2);
    assert.deepEqual(shelf.bands,[]);
    assert.ok(!recipe.paintedEdges?.some(row=>row.identity===identity));
    assert.ok(recipe.unverified.includes('GLASS_PAD_AND_RETENTION_UNVERIFIED'));
    p.craft.profile.stockPolicy={bodyMaterial:'particleboard'};
    p.craft.profile.shelfPolicy={beam:{loadKgM2:10,modulusMPa:{particleboard:2000}}};
    const [beam]=compile(p,options).compliance.craftEngineering.shelves;
    assert.equal(beam.status,'unverified');
    assert.equal(beam.modulusMPa,null);
    const materials=Object.fromEntries(recipe.assemblies[0].panels.map(q=>
      [q.identity,{material:q.material,coreMm:q.coreThicknessMm}]));
    materials[identity].material='Стекло закалённое '+thickness+' мм\rSYNTHETIC';
    assert.equal(compile(p,{...options,materialByPanel:materials}).ok,true);
    for (const wrong of ['ЛДСП '+thickness+' мм','МДФ 6 мм','Стекло 5 мм']) {
      materials[identity].material=shelf.material=wrong;
      assert.throws(()=>compile(p,{...options,materialByPanel:materials}),/glass shelf/);
      assert.throws(()=>validate(recipe),/glass shelf/);
    }
  }
  exercise(600,6,'+Z','ldsp',.5);
  exercise(600,6,'-Z','enamel',1);
  property('glass shell independence',12,r=>exercise(r.int(480,620),r.pick([6,8]),
    r.pick(['+Z','-Z']),r.pick(['mdf','ldsp','enamel']),r.pick([0,.5,1])));
});
