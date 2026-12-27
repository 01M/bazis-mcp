import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';

const moduleId='one/body';
const base=()=>({source:'synthetic',width:900,height:800,depth:450,runs:[{id:'one',width:900,
  levels:[{id:'body',height:800,cabinet:{depthMm:450,panelThicknessMm:16,shelfCount:0}}]}]});
const body=p=>p.runs[0].levels[0].cabinet;
const op=(op,fields={})=>({op,moduleId,...fields});

test('clearing an absent appliance stack leaves the measured project and every diff group intact',()=>{
  const p=base();
  body(p).shelfCount=3;
  const result=editMeasuredProject(p,[op('setApplianceStack',{applianceStack:null})]);
  assert.deepEqual(result.measured,p);
  for (const group of Object.values(result.diff))
    for (const key of ['added','changed','removed']) assert.deepEqual(group[key],[]);
  const removed=editMeasuredProject(modernKitchen(),[op('setApplianceStack',{moduleId:'tower/full',applianceStack:null})]);
  assert.equal(removed.ok,true);
  assert.deepEqual(removed.diff.construction.removed.map(r=>r.id),['tower/full']);
  assert.equal(removed.diff.panels.removed.filter(r=>r.id.includes('appliance-support')).length,3);
});

test('semantic edits close micrometre heights, remain deterministic and preserve input',()=>{
  property('edit heights',32,({int})=>{
    const project=base(), height=int(600,1500), width=int(500,850), n=int(1,5);
    const ops=[op('resize',{height,width,depth:480}),op('setPlinth',{plinth:{heightMm:80,frontInsetMm:40}}),
      ...Array.from({length:n},()=>op('addShelf'))];
    const result=editMeasuredProject(project,ops);
    assert.deepEqual(result,editMeasuredProject(project,ops));
    assert.deepEqual(project,base());
    const c=body(result.measured);
    assert.equal(c.clearHeights.length,n+1);
    assert.equal(c.clearHeights.reduce((u,h)=>u+Math.round(h*1000),0),(height-112-16*n)*1000);
    assert.equal(c.depthMm,480);
    assert.equal(result.diff.panels.added.length,n+1);
    for(const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
      assert.equal(result[key],false);
    assert.equal(body(editMeasuredProject(result.measured,[op('removeShelf')]).measured).shelfCount,n-1);
  });
});

test('section conversion, front, drawer, material, edge and back edits recompile the full project',()=>{
  const drawer={id:'d',runner:'blum-movento-760h',nominalLengthMm:350,boxBottomYmm:30,boxHeightMm:140,
    sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:10,bottomRecessMm:13,
    front:{mode:'overlay',heightMm:200,bottomYmm:2,thicknessMm:16}};
  const result=editMeasuredProject(base(),[
    op('addSection',{section:{id:'b',openingWidthMm:400,shelfCount:0}}),
    op('setDoors',{sectionId:'main',doors:{mode:'overlay-single-left',thicknessMm:16}}),
    op('addDrawer',{sectionId:'b',drawer}),
    op('setBack',{back:{mode:'grooved',thicknessMm:4,rearOffsetMm:12,grooveDepthMm:8}}),
    {op:'setMaterial',material:'Synthetic board'},{op:'setEdge',edge:{thicknessMm:1}}
  ]);
  assert.equal(result.diff.grooves.added.length,4);
  assert.equal(body(result.measured).depthMm,432);
  const door=result.recipe.assemblies[0].panels.find(p=>p.panelId==='door-left-main');
  assert.equal(door.material,'Synthetic board');
  assert.equal(door.bands.length,4);
  assert.equal(result.kinematics.ok,true);
  const reverse=editMeasuredProject(result.measured,[
    op('removeDrawer',{sectionId:'b',drawerId:'d'}),op('setDoors',{sectionId:'main',doors:null}),
    op('removeSection',{sectionId:'b'}),op('setBack',{back:null})],result.options);
  assert.equal(reverse.diff.grooves.removed.length,4);
  assert.equal(body(reverse.measured).depthMm,450);
  assert.equal(body(reverse.measured).sections,undefined);
  assert.equal(reverse.diff.panels.removed.length,9);
});

test('invalid edits fail closed and shop violations cannot return ok',()=>{
  const p=base();
  assert.throws(()=>editMeasuredProject(p,[op('removeShelf')]),/shelf count/);
  assert.throws(()=>editMeasuredProject(p,[op('resize',{width:NaN})]));
  assert.throws(()=>editMeasuredProject(p,[op('addShelf',{moduleId:'wrong'})]),/Unknown module/);
  assert.throws(()=>editMeasuredProject(p,[op('addShelf',{path:'file'})]));
  const rejected=editMeasuredProject(p,[op('addShelf')],{shopProfile:{allowedCoreThicknessesMm:[18]}});
  assert.equal(rejected.ok,false);
  const material=editMeasuredProject(p,[{op:'setMaterial',panelId:'one/body/side-left',material:'white'}]);
  assert.equal(material.diff.panels.changed.length,1);
  assert.deepEqual(p,base());
});

test('multi-run height closure is atomic and reported motion conflicts block ok',()=>{
  const project=base();
  project.width*=2;
  project.runs.push({...structuredClone(project.runs[0]),id:'two'});
  const resize=op('resize',{height:950});
  assert.throws(()=>editMeasuredProject(project,[resize]),/residual/);
  const result=editMeasuredProject(project,[resize,{...resize,moduleId:'two/body'},
    op('setDoors',{doors:{mode:'overlay-single-right',thicknessMm:16}}),
    op('setDoors',{moduleId:'two/body',doors:{mode:'overlay-single-left',thicknessMm:16}})]);
  assert.equal(result.measured.height,950);
  assert.equal(result.ok,false);
  assert.ok(result.kinematics.conflicts.some(c=>c.kind==='door-vs-door'));
  assert.equal(project.height,800);
});
