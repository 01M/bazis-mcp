import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {grooveMesh,grooveReceipt,lightingSurvey} from '../fixtures/groove-snapshot.mjs';
import {verifyGrooveLayout,verifyGrooveMesh} from '../scripts/panel-finish-geometry.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';
import {diffMeasuredRecipes} from '../scripts/measured-diff.mjs';

const compile=()=>compileMeasuredDraftRecipe(lightingSurvey(),{frontEdgeBand:null}).recipe;
const host=record=>record.assemblies[0].panels.at(-1);

test('X1 operation permutation preserves independent readback and semantic machining differences',()=>{
  const original=compile(), receipt=grooveReceipt(original);
  function check(shuffle) {
    const recipe=structuredClone(original), snapshot=structuredClone(receipt.inspection);
    const p=host(recipe), act=host(snapshot);
    p.grooves=shuffle(p.grooves);
    act.cutDetails=shuffle(act.cutDetails);
    validateMeasuredDraftRecipe(recipe);
    const verify=()=>verifyMeasuredDraftReadback(recipe,snapshot);
    assert.deepEqual(verify().issues,[]);
    const change=p.grooves.find(g=>g.opId==='under2');
    change.depthMm+=0.5;
    const diff=diffMeasuredRecipes(original,recipe).grooves;
    assert.deepEqual(diff.changed.map(c=>c.id),['r/a/top/groove/under2']);
    assert.equal(diff.unchanged.length,3);
    change.depthMm-=0.5;
    const cut=act.cutDetails[0];
    for (const patch of [{sign:'other'},{name:'other'},{freeForm:false},{freeForm:undefined},
        {trajectorySegments:2},{contourSegments:3},act.cutDetails[1]]) {
      act.cutDetails[0]={...cut,...patch};
      assert.ok(verify().issues.some(i=>i.code==='GROOVE_CUT_DATA_MISMATCH'));
    }
    p.grooves[0].opId=p.grooves[1].opId;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/duplicate groove/);
    assert.throws(()=>diffMeasuredRecipes(original,recipe),/Duplicate groove/);
  }
  check(xs=>xs.reverse());
  property('groove-permutation',12,({shuffle})=>check(shuffle));
  const before=compile(), after=structuredClone(before);
  after.assemblies[0].spec.ledDrivers[0].article='changed';
  assert.equal(diffMeasuredRecipes(before,after).construction.changed.length,1);
});

test('roleless kitchen recipes keep historical signed notches in both directions',()=>{
  for (const frontFacing of ['-Z','+Z']) {
    const {recipe}=compileMeasuredDraftRecipe(golaSurvey(),{frontFacing});
    for (const p of recipe.assemblies[0].panels.filter(p=>p.role==='side')) {
      const [l,c]=p.grooves;
      l.sign='GOLA-L-844-56-25-16-X'+l.startMm;
      c.sign='GOLA-C-414-72-25-16-X'+c.startMm;
      for (const g of [l,c]) {delete g.role; delete g.opId;}
    }
    validateMeasuredDraftRecipe(recipe);
    const first=recipe.assemblies[0].panels[0].grooves[0];
    first.role='countertop';
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Gola/);
  }
});

function xmlRows(recipe) {
  const panels=recipe.assemblies[0].panels.map((p,i)=>{
    const [w,h,t]=p.faceSizeMm;
    const grooves=(p.grooves??[]).map(g=>({
      name:g.name,sign:g.sign,type:0,quantity:1,lengthMm:g.endMm-g.startMm,widthMm:g.widthMm,depthMm:g.depthMm
    }));
    return {position:i+1,name:p.name,material:p.material,quantity:1,finishedLengthMm:w,
      finishedWidthMm:h,cutLengthMm:w,cutWidthMm:h,rectangular:'Y',materialThicknessMm:t,thicknessMm:t,grooves};
  });
  return {panels,hardware:[]};
}

test('X2 signed XML requires each row once and rejects a displaced or incomplete operation',()=>{
  const recipe=compile();
  function run(shuffle,index) {
    const xml=xmlRows(recipe), stock=xml.panels.at(-1);
    stock.grooves=shuffle(stock.grooves);
    const verify=()=>verifyMeasuredXmlAgainstRecipe(recipe,xml);
    assert.deepEqual(verify().issues,[]);
    const other=stock.grooves[(index+1)%4],row=stock.grooves[index];
    for (const patch of [{name:row.name+'x'},{quantity:2},{widthMm:row.widthMm+0.02},
        {depthMm:row.depthMm+0.02},{lengthMm:row.lengthMm-0.02},{type:1},
        {sign:other.sign},other,...row.sign.split(':').map((_,j)=>({
          sign:row.sign.split(':').map((s,k)=>s+(k===j?'X':'')).join(':')
        }))]) {
      stock.grooves[index]={...row,...patch};
      assert.equal(verify().ok,false,JSON.stringify(patch));
    }
    stock.grooves.splice(index,1);
    other.quantity=2;
    assert.equal(verify().ok,false);
  }
  run(xs=>xs.reverse(),0);
  property('groove-xml-coordinates',8,({shuffle,int})=>run(shuffle,int(0,3)));
});

test('X3 only a paired FreeForm zero with a valid mesh can replace missing XML dimensions',()=>{
  const recipe=compile(), xml=xmlRows(recipe), receipt=grooveReceipt(recipe);
  const verify=r=>verifyMeasuredXmlAgainstRecipe(recipe,xml,{receipt:r});
  for (const row of xml.panels.at(-1).grooves) {
    row.widthMm=0;
    assert.equal(verify(receipt).ok,false);
    row.depthMm=0;
    assert.equal(verify().ok,false);
    assert.deepEqual(verify(receipt).issues,[]);
    row.type=1;
    assert.equal(verify(receipt).ok,false);
    row.type=0;
    delete row.widthMm;
    assert.equal(verify(receipt).ok,false);
    row.widthMm=0;
  }
  const detail=host(receipt.inspection);
  detail.cutDetails[0].freeForm=false;
  assert.equal(verify(receipt).ok,false);
  detail.cutDetails[0].freeForm=true;
  detail.bevelVertices.splice(6,3);
  assert.ok(verify(receipt).issues.some(i=>i.code==='GROOVE_RECEIPT_MISMATCH'));
});

const slot=(opId,highFace,axis,centerMm,startMm,endMm,depthMm)=>({
  role:'led',opId,axis,centerMm,startMm,endMm,widthMm:10,depthMm,highFace
});
const sizeMm=[300,300,18];

test('the local web depends on both projected intervals and the stricter profile minimum',()=>{
  function check(axis,web,depth) {
    const a=slot('a',false,axis,60,15,240,depth), b=slot('b',true,1-axis,140,0,250,18-depth-web);
    const verify=()=>verifyGrooveLayout([a,b],sizeMm,web);
    verify();
    b.depthMm+=0.001;
    assert.throws(verify,/web/);
    b.startMm=65;
    verify();
    b.startMm-=0.001;
    assert.throws(verify,/web/);
    b.centerMm=245;
    verify();
    b.centerMm-=0.001;
    assert.throws(verify,/web/);
    b.depthMm=2;
    b.highFace=false;
    assert.throws(verify,/same face/);
    b.highFace=true;
    b.depthMm=18;
    b.through=true;
    b.role='cable-entry';
    assert.throws(verify,/through/);
  }
  check(0,4,7);
  property('groove-web',32,({pick,int})=>check(pick([0,1]),int(4,8),int(3,7)));
  const cuts=[slot('one',true,1,40,0,100,9),slot('two',false,1,40,10,140,6)];
  assert.throws(()=>verifyGrooveLayout(cuts,sizeMm,1),/web/);
  assert.throws(()=>verifyGrooveLayout(cuts,sizeMm,NaN),/minimum/);
});

test('complete interval topology rejects duplicate floors, missing walls, sealed ends and hidden cuts',()=>{
  function check(axis,highFace,flip,center,shuffle) {
    const g=slot('long',highFace,axis,center,0,230,6);
    const b=slot('cross',!highFace,1-axis,90,20,300,8);
    const grooves=[g,b], mesh=grooveMesh(sizeMm,grooves,flip);
    const verify=vs=>verifyGrooveMesh(vs,{sizeMm,grooves});
    assert.deepEqual(verify(mesh).issues,[]);
    // Splitting one triangle into a fan changes triangle counts and ordering.
    const [a,c,d]=mesh, mid=a.map((v,k)=>(v+c[k]+d[k])/3);
    const fan=[[a,c,mid],[c,d,mid],[d,a,mid]];
    const tris=Array.from({length:mesh.length/3-1},(_,i)=>mesh.slice(i*3+3,i*3+6));
    assert.deepEqual(verify(shuffle([...fan,...tris]).flat()).issues,[]);
    // All original corners remain and the total floor area is unchanged.
    assert.equal(verify([fan[0],fan[1],fan[1],...tris].flat()).ok,false);
    for (const offset of [6,12,18,30,36,42,48,mesh.length-3]) {
      const damaged=mesh.slice();
      damaged.splice(offset,3);
      assert.equal(verify(damaged).ok,false,'missing triangle '+offset);
    }
    const entrance=highFace?18:0,floor=highFace?12:6;
    const point=(l,y,z)=>axis===0?[l,y,z]:[y,l,z];
    const cap=[point(0,0,entrance),point(0,300,entrance),point(0,center,floor)];
    assert.equal(verify(mesh.concat(cap)).ok,false);
    assert.equal(verify(mesh.concat([[200,200,4],[250,240,5],[260,205,6]])).ok,false);
    assert.equal(verify(mesh.concat(mesh.slice(6,9))).ok,false);
    assert.equal(verify(mesh.concat(mesh.slice(-3))).ok,false);
    assert.equal(verifyGrooveMesh(mesh,{sizeMm,grooves,minWebMm:4.001}).ok,false);
  }
  check(0,true,false,55,xs=>xs.reverse());
  property('groove-retessellation',16,({pick,int,shuffle})=>
    check(pick([0,1]),pick([true,false]),pick([true,false]),int(45,130),shuffle));
});
