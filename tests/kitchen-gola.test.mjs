import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaCabinet,golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {grooveReceipt} from '../fixtures/groove-snapshot.mjs';
import {diffMeasuredRecipes} from '../scripts/measured-diff.mjs';
import {runnerBinding} from '../fixtures/measured-runner-binding.mjs';
import {golaObstacles,planGola,verifyGola,verifyGolaClearance} from '../scripts/kitchen-gola.mjs';
import {rotateAssembly} from '../scripts/measured-corner.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {operationSign,verifyGrooveMesh} from '../scripts/panel-finish-geometry.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';

const compile=frontFacing=>compileMeasuredDraftRecipe(golaSurvey(),{frontFacing,frontEdgeBand:null}).recipe;

test('Gola adapter anchors use the real facade and wall planes and survive the construction diff',()=>{
  const exercise=(facing,y)=>{
    const before=compile(facing), recipe=structuredClone(before), asm=recipe.assemblies[0];
    const front=asm.spec.drawers[0].front;
    const leaf=asm.panels.find(p=>p.panelId==='d-facade');
    front.bottomYmm=leaf.worldMinMm[1]=leaf.panelOriginMm[1]=y;
    front.heightMm=leaf.faceSizeMm[1]=432-y;
    const verify=()=>verifyGola(asm,facing==='+Z');
    assert.throws(verify,/does not overlap/);
    const adapter={article:'fixture',wallYmm:120,facadeYmm:y+1};
    front.adapter=adapter;
    verify();
    const [row]=diffMeasuredRecipes(before,recipe).construction.changed;
    assert.deepEqual(row.after.adapters,[{drawerId:'d',...adapter}]);
    for (const bad of [{facadeYmm:y},{wallYmm:170},{wallYmm:58},{article:' '},{facadeYmm:NaN}]) {
      front.adapter={...adapter,...bad};
      assert.throws(verify,/adapter/);
    }
  };
  exercise('-Z',170);
  property('adapter datums',8,({pick,int})=>exercise(pick(['-Z','+Z']),int(171,295)));
});

test('a static rail and both sides stay below the surveyed ceiling without lift doors',()=>{
  function check(frontFacing,drop) {
    const plan=golaSurvey();
    plan.kinematics={ceilingYMm:900};
    const clear=compileMeasuredDraftRecipe(plan,{frontFacing});
    assert.equal(clear.ok,true);
    plan.kinematics.ceilingYMm-=drop;
    const blocked=compileMeasuredDraftRecipe(plan,{frontFacing,kinematics:{ceilingYMm:1000}});
    const ids=['side-left','side-right','rail-front','rail-rear'].map(id=>'r/a/'+id);
    assert.equal(blocked.ok,false);
    assert.deepEqual(blocked.verdict.issues,[{code:'cabinet-vs-ceiling',ids}]);
    clear.recipe.kitchenMotion.ceilingYMm-=drop;
    assert.throws(()=>validateMeasuredDraftRecipe(clear.recipe),/motion verdict/);
  }
  check('+Z',0.001);
  property('static kitchen ceiling',10,({int,pick})=>check(pick(['+Z','-Z']),int(1,29000)/1000));
});

test('both Gola finger approaches stay open from the outer facade plane on every front',()=>{
  function check(facing,y,depth) {
    const frontFacing=facing[0]+'Z', turn=facing[1]==='X'?1:0;
    const asm=rotateAssembly(compile(frontFacing).assemblies[0],turn,[900,80,1100]);
    const recipe={frontFacing,assemblies:[asm],corner:{}};
    const point=(u,h,d)=>{
      const z=frontFacing==='+Z'?380+d:20-d;
      return turn?[900+z,80+h,1100-u]:[900+u,80+h,1100+z];
    };
    function obstacle(offset) {
      const a=point(260,y,offset), b=point(270,y+1,offset+0.5);
      return {id:'strip',minMm:a.map((v,i)=>Math.min(v,b[i])),maxMm:a.map((v,i)=>Math.max(v,b[i]))};
    }
    recipe.kitchenMotion={obstacles:[obstacle(20)]};
    verifyGolaClearance(recipe);
    recipe.kitchenMotion.obstacles=[obstacle(depth)];
    assert.throws(()=>verifyGolaClearance(recipe),/strip obstructs .*grip/);
    const [{minMm:worldMinMm,maxMm:worldMaxMm}]=recipe.kitchenMotion.obstacles;
    delete recipe.kitchenMotion;
    recipe.assemblies.push({panels:[{identity:'fascia',worldMinMm,worldMaxMm}]});
    assert.throws(()=>verifyGolaClearance(recipe),/grip by fascia/);
    recipe.assemblies.pop();
    assert.throws(()=>verifyGolaClearance(recipe,[{id:'metal',vertices:[
      point(260,y,depth),point(270,y,depth),point(265,y+1,depth+0.5)]}]),/mesh obstructs .*grip/);
  }
  const faces=['+Z','-Z','+X','-X'];
  for (const facing of faces) for (const y of [450,880]) check(facing,y,19.5);
  property('Gola outside approach',12,({pick,int})=>check(pick(faces),pick([int(432,467),int(870,899)]),int(1,19)));
});

test('a Gola facade must overlap its installed drawer front wall by a positive height',()=>{
  function check(facing,bottom) {
    const asm=compile(facing).assemblies[0];
    const facade=asm.panels.find(p=>p.panelId==='d-facade'),dr=asm.spec.drawers[0];
    function place(y) {
      facade.worldMinMm[1]=dr.front.bottomYmm=y;
      dr.front.heightMm=432-y;
      verifyGola(asm,facing==='+Z');
    }
    place(169.999);
    assert.throws(()=>place(bottom),/does not overlap/);
    dr.boxHeightMm++;
    assert.throws(()=>place(160),/wall height/);
  }
  check('+Z',170);
  property('Gola facade bearing',10,({int,pick})=>check(pick(['-Z','+Z']),int(171,410)));
});

test('Gola grip, rear web, partition head and inter-notch ligament follow actual faces',()=>{
  property('profile web and grip',32,({int})=>{
    const {gola:g}=golaCabinet(), center=int(400,500), drop=int(25,40), gap=int(14,24);
    const depth=int(25,42), head=int(14,22), start=int(70,130);
    Object.assign(g.top,{frontDropMm:drop,notchDepthMm:depth});
    Object.assign(g.middle[0],{centerYmm:center,frontGapMm:2*gap});
    const part=(id,role,y,z,h,d)=>({id,role,originMm:{x:0,y,z},sizeMm:{x:16,y:h,z:d}});
    const panels=[
      part('s','side',start,0,900-start,400),part('p','partition',start+16,0,900-start-16-head,390),
      part('upper','drawer-facade',center+gap,-20,900-drop-center-gap,18),
      part('lower','drawer-facade',start,-20,center-gap-start,18),
      part('rail-front','rail-front',900-head,depth,head,64)
    ];
    const plan=()=>planGola(g,panels,900,600);
    const cuts=plan();
    assert.equal(cuts.length,4);
    const notch=cuts.find(c=>c.panelId==='p' && c.name==='Gola L');
    assert.deepEqual(notch.worldMinMm,[0,844,0]);
    assert.deepEqual(notch.worldMaxMm,[16,900-head,depth]);
    assert.equal(notch.sign,'GOLA-L-'+(828-start)+'-'+(56-head)+'-'+depth+'-16');
    panels[4].originMm.z--;
    assert.throws(plan,/obstructed by rail-front/);
    panels.pop();
    g.top.frontDropMm++;
    assert.throws(plan,/upper front drop/);
    g.top.frontDropMm--;
    g.middle[0].frontGapMm+=2;
    assert.throws(plan,/middle grip gap/);
    g.middle[0].frontGapMm-=2;
    g.middle[0].notchDepthMm=351;
    assert.throws(plan,/insufficient web/);
    g.middle[0].notchDepthMm=25;
    g.top.notchHeightMm=900-center-36-39;
    assert.throws(plan,/between notches/);
  });
});

test('Gola admission binds each signed cutter and remaining web to the unturned stock',()=>{
  for (const front of ['-Z','+Z']) {
    const recipe=compile(front);
    const asm=recipe.assemblies[0], p=asm.panels[0];
    const start=front==='+Z'?355:0;
    assert.deepEqual(p.grooves.map(c=>c.sign),[
      'GOLA-L-gola:0:H:872:'+start+':'+(start+25)+':56:16:gola-L',
      'GOLA-C-gola:0:H:450:'+start+':'+(start+25)+':72:16:gola-C1']);
    assert.doesNotThrow(()=>verifyGola(asm,front==='+Z'));
    for (const change of [
      p=>p.grooves[1].centerMm++, p=>p.grooves[0].worldMinMm[1]++,
      p=>p.grooves[0].startMm++, p=>p.grooves[0].endMm--,
      p=>p.grooves[0].sign+='a',p=>p.grooves.pop(),p=>p.grooves[0].widthMm--,
      p=>p.grooves[1].highFace=false,p=>p.frontPlaneZ++
    ]) {
      const copy=structuredClone(recipe);
      change(copy.assemblies[0].panels[0]);
      assert.throws(()=>validateMeasuredDraftRecipe(copy),/Gola/);
      const edits=copy.assemblies[0].panels[0].grooves;
      if (edits.every((g,i)=>g.sign===p.grooves[i].sign)) {
        // A new but internally consistent mark does not change the grip.
        for (const g of edits) g.sign=operationSign(g);
        assert.throws(()=>verifyGola(copy.assemblies[0],front==='+Z'),/Gola/);
      }
    }
    const g=asm.spec.gola;
    p.grooves.push({...p.grooves[0],through:undefined});
    assert.throws(()=>verifyGola(asm,front==='+Z'),/unexpected carrier machining/);
    p.grooves.pop();
    g.minWebMm=356;
    assert.throws(()=>verifyGola(asm,front==='+Z'),/remaining web/);
    g.minWebMm=40;
    g.middle[0].heightMm=39;
    assert.throws(()=>verifyGola(asm,front==='+Z'),/profile/);
    g.middle[0].heightMm=70;
    g.middle[0].wallMm=Infinity;
    assert.throws(()=>verifyGola(asm,front==='+Z'),/profile/);
    g.middle[0].wallMm=2;
    g.top.notchDepthMm=23;
    assert.throws(()=>verifyGola(asm,front==='+Z'),/profile/);
    delete asm.spec.gola;
    assert.throws(()=>verifyGola(asm,front==='+Z'),/unexpected notch/);
  }
});

test('Gola webs and lips follow both quarter turns and block a moving neighbour',()=>{
  for (const frontFacing of ['-Z','+Z']) {
    const asm=compile(frontFacing).assemblies[0];
    for (const turn of [1,-1]) {
      const moved=rotateAssembly(asm,turn,[1000,80,900]);
      const [l,lip,c,upper,lower]=golaObstacles(moved);
      const z0=turn===1?300:900;
      const z=frontFacing==='+Z'?380:20, hand=frontFacing==='+Z'?-1:1;
      const x0=1000+turn*z, sense=turn*hand;
      const interval=(a,b)=>[x0+sense*a,x0+sense*b].sort((a,b)=>a-b);
      const [xa,xb]=interval(22,24);
      assert.deepEqual(l.minMm,[xa,925,z0]);
      assert.deepEqual(l.maxMm,[xb,980,z0+600]);
      assert.equal(lip.minMm[1],978);
      assert.deepEqual(c.minMm,[xa,495,z0]);
      assert.deepEqual(c.maxMm,[xb,565,z0+600]);
      assert.deepEqual(lower.minMm,[interval(0,22)[0],495,z0]);
      assert.deepEqual(upper.maxMm,[interval(0,22)[1],565,z0+600]);
      const neighbour={panels:[{identity:'neighbour',role:'side',worldMinMm:[xa,530,z0+20],
        worldMaxMm:[xb,550,z0+30]}]};
      assert.throws(()=>verifyGolaClearance({frontFacing,assemblies:[moved,neighbour]}),/neighbour/);
    }
    const plan=golaSurvey();
    plan.kinematics={drawers:[{id:'other',minMm:[110,445,100],maxMm:[120,455,120],travelMm:70}]};
    const result=compileMeasuredDraftRecipe(plan,{frontFacing});
    assert.equal(result.ok,false);
    assert.ok(result.kinematics.conflicts.some(c=>c.drawerId==='other' && c.obstacleId?.includes('/gola/C1/web')));
  }
});

test('Gola rejects MOVENTO, hinge, connector, mesh and sink intrusions independently',()=>{
  const plan=golaSurvey();
  plan.hardwareBindings=[runnerBinding(350)];
  const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing:'-Z'});
  const f=recipe.fittings[0];
  verifyGolaClearance(recipe);
  f.position=[16,350,23];
  assert.throws(()=>verifyGolaClearance(recipe),/runner box obstructs/);
  recipe.fittings=[{id:'hinge',kind:'hinge',position:[16,450,24],bores:[]}];
  assert.throws(()=>verifyGolaClearance(recipe),/mount obstructs/);
  recipe.fittings=[{id:'tie',kind:'connector',position:[16,450,80],
    bores:[{at:[16,450,48],axis:[-1,0,0],t:11.5,d:8}]}];
  assert.throws(()=>verifyGolaClearance(recipe),/drilling obstructs/);
  assert.throws(()=>verifyGolaClearance(recipe,[{id:'hardware',vertices:[[120,450,5],[120,450,55],[140,458,5]]}]),
    /fitting mesh obstructs/);
  delete recipe.fittings;
  recipe.assemblies[0].spec.countertop={cutouts:[{xMm:80,frontMm:10,widthMm:220,depthMm:100}]};
  assert.throws(()=>verifyGolaClearance(recipe),/channel obstructs/);
});

test('open Gola and plinth notches reject caps, sealed mouths, missing and duplicate walls',()=>{
  property('open mouths',23,({int})=>{
    const w=int(325,650), h=int(600,870), t=int(14,26), d=int(18,48);
    const wall=([x,y],[u,v])=>[[x,y,0],[u,v,0],[u,v,t],[u,v,t],[x,y,t],[x,y,0]];
    for (const [x0,x1,y0,y1] of [[0,d,h-60,h],[w-d,w,h-60,h],[0,d,220,290],[w-d,w,220,290],[30,w-30,h-25,h]]) {
      const g={axis:0,through:true,startMm:x0,endMm:x1,centerMm:(y0+y1)/2,widthMm:y1-y0,depthMm:t,highFace:true};
      const vertices=wall([x0,y0],[x1,y0]);
      if (x1!==w) vertices.push(...wall([x1,y0],[x1,y1]));
      if (x0!==0) vertices.push(...wall([x0,y0],[x0,y1]));
      if (y1!==h) vertices.push(...wall([x0,y1],[x1,y1]));
      const check=vs=>verifyGrooveMesh(vs,{sizeMm:[w,h,t],grooves:[g]}).ok;
      assert.equal(check(vertices),true);
      assert.equal(check(vertices.slice(3)),false);
      assert.equal(check([...vertices.slice(3),...vertices.slice(3,6)]),false);
      assert.equal(check([...vertices,[x0,y0,t],[x1,y0,t],[x1,y1,t]]),false);
      if (y1===h) assert.equal(check([...vertices,...wall([0,h],[w,h])]),false);
      if (x0===0) assert.equal(check([...vertices,...wall([0,0],[0,h])]),false);
      if (x1===w) assert.equal(check([...vertices,...wall([w,0],[w,h])]),false);
    }
  });
});

test('Gola XML rejects a displaced groove even with matching stale recipe and export labels',()=>{
  const recipe=compile('+Z');
  const panels=recipe.assemblies[0].panels.map(p=>{
    const [w,h,t]=p.faceSizeMm;
    return {name:p.name,material:p.material,position:recipe.assemblies[0].panels.indexOf(p)+1,
      quantity:1,finishedLengthMm:w,finishedWidthMm:h,
      cutLengthMm:w,cutWidthMm:h,rectangular:'Y',materialThicknessMm:t,thicknessMm:t,grooves:p.role==='side'?['GOLA-L-gola:0:H:872:355:380:56:16:gola-L',
        'GOLA-C-gola:0:H:450:355:380:72:16:gola-C1'].map((sign,i)=>({type:0,name:i?'Gola C':'Gola L',sign,
          lengthMm:25,widthMm:0,depthMm:0})):[]};
  });
  const receipt=grooveReceipt(recipe);
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe,{panels,hardware:[]}).ok,false);
  const verify=()=>verifyMeasuredXmlAgainstRecipe(recipe,{panels,hardware:[]},{receipt});
  assert.equal(verify().ok,true);
  const c=panels[0].grooves[1];
  for (const [key,v] of [['sign',c.sign.replace(':355:',':0:')],['widthMm',undefined],['depthMm',undefined],['lengthMm',24]]) {
    const old=c[key];
    c[key]=v;
    assert.equal(verify().ok,false);
    c[key]=old;
  }
  const cut=recipe.assemblies[0].panels[0].grooves[1];
  cut.centerMm+=3;
  cut.sign=c.sign=c.sign.replace(':450:',':453:');
  assert.ok(verify().issues.some(i=>i.code==='KITCHEN_RECIPE_MISMATCH'));
});
