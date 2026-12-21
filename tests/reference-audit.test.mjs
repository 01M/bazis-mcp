import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectReference,compareDrilling} from '../scripts/reference-audit.mjs';
function addPanel(r,uid,x,width){
  const p=structuredClone(r.rows[0]);
  Object.assign(p,{uid,localSize:[390,90,width],bounds:{min:[x,0,0],max:[x+width,90,390]},
    thickness:width-1});
  r.rows.push(p);
  r.summary.panels++;
  r.calculatedDrilling.push({panelUid:uid,holes:[]});
  return p;
}
test('MOVENTO checks finished width with asymmetric tolerance and both finished side thicknesses',()=>{
  const r=sample();
  r.rows.push({kind:'purchasedAssembly',uid:'m',name:'test\r760H4000B'});
  const bindings=[{type:'movento-400',runner:'m',leftWall:'a',leftSide:'b',rightSide:'c',rightWall:'d'}];
  addPanel(r,'a',0,16);
  addPanel(r,'b',20,17);
  addPanel(r,'c',495,17);
  const wall=addPanel(r,'d',516,16);
  for(const delta of [-0.001,0,1,1.5,1.501]){
    wall.bounds.min[0]=516+delta;
    wall.bounds.max[0]=532+delta;
    const {issues}=inspectReference(r,bindings);
    assert.equal(issues.filter(x=>x.code==='MOVENTO_FINISHED_SIDE').length,2);
    assert.equal(issues.some(x=>x.code==='MOVENTO_WIDTH'),delta<0||delta>1.5);
  }
});
test('magnetic TIP-ON tests body clearance independently of hinge spring',()=>{
  const r=sample();
  r.rows[1].name='hinge\r71B3550';
  r.rows.push({uid:'t',kind:'fastener',name:'ejector\r956A1002',holeDefinitions:[]});
  const front=addPanel(r,'door',0,22);
  const bindings=[{type:'magnetic-tip-on',body:'p',front:'door',hinge:'f',ejector:'t'}];
  for(const gap of [0,1.499,1.5,2]){
    front.bounds.min[2]=17+gap;
    const {issues}=inspectReference(r,bindings);
    assert.equal(issues.some(x=>x.code==='TIP_ON_GAP'),gap<1.5);
    assert.ok(issues.some(x=>x.code==='SPRUNG_HINGE_WITH_MAGNET'));
  }
});
function sample(){
  const worldPose=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]];
  const hole={position:[10,8,0],direction:[0,0,1],diameterMm:5,depthMm:10,drillMode:2};
  return {purpose:'read-only-order-reference',schemaVersion:1,apiVersion:9,units:'mm',
    sourceUnchanged:true,readIssues:[],summary:{panels:1,calculatedHoles:1,readIssues:0},
    rows:[{uid:'p',kind:'panel',worldPose,material:'core',thickness:16,
      localSize:[60,50,17],bounds:{min:[0,0,0],max:[60,50,17]},bent:false,
      contour:[{type:'circle',center:[25,25],radius:25}],cuts:[],cutCount:0,
      bands:[],bandCount:0,plasticCount:2,plastics:[0,1].map(Side=>({Side,Thickness:0.5,Material:'oak'}))},
      {uid:'f',kind:'fastener',worldPose,name:'cam',holeDefinitions:[hole]}],
    calculatedDrilling:[{panelUid:'p',holes:[{...structuredClone(hole),localEntry:[10,8,0],
      localDirection:[0,0,1],fastenerUid:'f'}]}]};
}
test('reference tracks face stacks, trajectory gaps and definitions without panel bores',()=>{
  const r=sample(),p=r.rows[0];
  assert.deepEqual(inspectReference(r).issues,[]);
  p.plastics[0].Thickness=16;
  assert.equal(inspectReference(r).issues[0].code,'LAYER_STACK_MISMATCH');
  p.bent=true;
  assert.equal(inspectReference(r).issues[0].code,'BEND_TRAJECTORY_REQUIRED');
  p.bend={direction:1,path:[{type:'arc',start:[10,0],end:[0,10],center:[0,0],ccw:true}]};
  r.rows[1].holeDefinitions[0].position=[10,8,0.5];
  assert.equal(inspectReference(r).issues[0].code,'UNPAIRED_DEFINITION');
  p.bend.path[0].end=[0,12];
  assert.throws(()=>inspectReference(r),/radius/);
});
test('seeded bore changes fail even with identical totals and different native UIDs',()=>{
  const a=inspectReference(sample()),pairs=[{expected:'p',actual:'q'}];
  let seed=3819;
  for(let i=0;i<48;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const b=structuredClone(a),h=b.panels[0].bores[0];
    b.panels[0].uid='q';
    assert.equal(compareDrilling(a,b,pairs).drillingAndBoundsMatch,true);
    const delta=0.01+seed/4294967296;
    if(i%4===0)h.position[seed%3]+=delta;
    if(i%4===1)h.direction[2]=-1;
    if(i%4===2)h.depthMm+=delta;
    if(i%4===3)h.diameterMm+=delta;
    assert.equal(compareDrilling(a,b,pairs).differences.length,2);
  }
  const r=sample();
  r.calculatedDrilling[0].holes[0].localEntry[0]+=0.5;
  assert.throws(()=>inspectReference(r),/transform/);
  assert.throws(()=>compareDrilling(a,a,[]),/mapping/);
});
