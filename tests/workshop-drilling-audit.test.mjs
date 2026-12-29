import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {addStrike} from '../fixtures/measured-strike.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {compositeHingeSite} from '../fixtures/measured-fittings.mjs';
import {rotateAssembly,rotateFitting} from '../scripts/measured-corner.mjs';
import {compileMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {assessShelves} from '../scripts/shelf-deflection.mjs';

const pin='b'.repeat(64);
const scene=(side='left',thicknessMm=16)=>{
  const transfer=[makeAssemblyTransfer({id:'a',originMm:[0,0,thicknessMm+3],
    doors:{mode:'overlay-double',thicknessMm,gapMm:3}})];
  const hinge=compositeHingeSite({side,sideInnerX:side==='left'?16:584,doorRearZ:thicknessMm});
  for (const hole of hinge.bores.slice(3)) hole.at[2]+=3;
  return {source:'synthetic',width:600,height:800,depth:363+thicknessMm,transfer,fittings:[hinge]};
};

test('H01 cup, carrier and both screw datums follow the signed hand and plate article',()=>{
  const check=(side,frontFacing,turn,thickness)=>{
    const r=compileMeasuredDraftRecipe(scene(side,thickness),{frontFacing}).recipe;
    r.assemblies=[rotateAssembly(r.assemblies[0],turn)];
    const [hinge]=r.fittings;
    const exercise=(f,pass)=>{
      r.fittings=[rotateFitting(f,turn)];
      const validate=()=>validateFittingLayout(r.fittings,r.assemblies,{frontFacing});
      if (pass) assert.equal(validate(),5);
      else assert.throws(validate,/plate|cup/);
      const report=evaluateCraftEngineering(r);
      assert.equal(report.issues.some(i=>i.code==='HINGE_DRILLING_CONFLICT'),!pass);
    };
    exercise(hinge,true);
    for (const i of [0,3]) {
      const reverse=structuredClone(hinge),b=reverse.bores[i],k=i===0?2:0;
      b.at[k]+=b.axis[k]*(i===0?thickness:16);
      b.axis[k]*=-1;
      exercise(reverse,false);
      const through=structuredClone(hinge);
      Object.assign(through.bores[i],{drillMode:1,t:i===0?thickness:16});
      exercise(through,false);
    }
    const wrong=structuredClone(hinge);
    wrong.bores.pop();
    exercise(wrong,false);
    const straight=structuredClone(hinge);
    straight.requiredMemberPatterns[1]='BLUM/175H3100';
    exercise(straight,false);
    const sign=frontFacing==='+Z'?1:-1;
    for (const [i,z] of [20,52].entries()) {
      const at=straight.bores[i+3].at;
      at[1]=100;
      at[2]+=sign*(37-z);
    }
    straight.bores.reverse();
    exercise(straight,true);
    straight.requiredMemberPatterns[1]='173L6100';
    exercise(straight,false);
  };
  check('left','-Z',0,16);
  property('hinge-entry-datums',24,r=>check(r.pick(['left','right']),r.pick(['-Z','+Z']),
    r.pick([0,1,-1]),r.pick([16,18,19,22])));
});

function snapshot(recipe) {
  const result=exactSnapshotFromRecipe(recipe);
  result.rootCount+=recipe.fittings.length;
  result.bores=recipe.fittings.flatMap(f=>f.bores.map(h=>({...structuredClone(h),fittingId:f.id})));
  result.calculatedHoles=result.bores.length;
  result.fittings=recipe.fittings.map(f=>({id:f.id,datumMode:f.datumMode,definitions:f.bores,vertices:[],frame:'none'}));
  result.placement=recipe.fittings.map(f=>({id:f.id,physicalMeshVerified:false}));
  return result;
}

test('H02 physical names, prefixed articles and buffer returns cannot contradict the mounted door',()=>{
  const plan=scene();
  const [hinge]=plan.fittings;
  hinge.requiredMemberPatterns=['CLIP top','173L6100'];
  hinge.mechanism='unsprung';
  const ejector={id:'push',catalogId:'pusher',sha256:pin,kind:'ejector',assembly:'composite',
    mechanism:'magnetic',meshPolicy:'required',datumMode:'faceEdge',panelIds:['a/bottom','a/door-left'],
    position:[245,9,19],requiredMemberPatterns:['956A1002','955.1008'],
    bores:[{panelId:'a/bottom',at:[245,9,19],axis:[0,0,1],d:10,t:73,drillMode:2}]};
  plan.fittings.push(ejector);
  const {ok,recipe}=compileMeasuredDraftRecipe(plan,{frontFacing:'-Z'});
  assert.equal(ok,true);
  const actual=snapshot(recipe);
  for (const [i,item] of actual.fittings.entries()) {
    const names=i?['956A1002','955.1008']:['CLIP top 70T3550','173L6100'];
    const x=i?245:16,y=i?9:100;
    Object.assign(item,{assembly:'composite',frame:'global',members:names.map(name=>({name,kind:'fastener'})),
      carrierCount:2,vertices:[[x,y,20],[x+2,y,20],[x,y+2,21]]});
    if (i) addStrike(item,[245,9,16],-1);
    actual.placement[i]={id:item.id,assembly:'composite',physicalMeshVerified:true,frame:'global',
      toleranceMm:0,memberCount:i?3:2,carrierCount:2,...(i?{strikePlate:{
        centerMm:[245,9,16],widthMm:18,heightMm:13,lowerMarginMm:0.5,
        minSignedMm:-1,maxSignedMm:0,contactAreaMm2:234,modelSide:'air-side',thicknessMm:1,overhangMm:0}}:{})};
  }
  const run=()=>verifyMeasuredDraftReadback(recipe,actual);
  const control=run();
  assert.equal(control.ok,true,JSON.stringify(control.issues));
  const generic=structuredClone(recipe);
  generic.fittings[0].requiredMemberPatterns.pop();
  assert.equal(verifyMeasuredDraftReadback(generic,actual).ok,true);
  generic.fittings[0].bores[3].at[2]++;
  const displaced=structuredClone(actual);
  displaced.bores[3].at[2]++;
  displaced.fittings[0].definitions[3].at[2]++;
  assert.match(verifyMeasuredDraftReadback(generic,displaced).issues[0]?.message,/173L6100 plate pattern/);
  actual.fittings[0].members[0].name='CLIP top 71B3550';
  assert.match(run().issues[0]?.message,/mechanism conflicts with 71B3550/);
  const [h,e]=recipe.fittings;
  const validate=()=>validateFittingLayout(recipe.fittings,recipe.assemblies);
  for (const prefix of ['BLUM/','BLUM.','ART.','BLUM-']) {
    h.requiredMemberPatterns[0]=prefix+'71B3550';
    assert.throws(validate,/mechanism conflicts with 71B3550/);
    assert.ok(evaluateCraftEngineering(recipe).issues.some(i=>i.code==='MAGNET_SPRUNG_HINGE'));
  }
  e.mechanism='buffer';
  delete e.requiredMemberPatterns;
  delete h.mechanism;
  assert.equal(validate(),6);
  for (const name of ['70T3550','70T3550.TL','70T3550.TLMB','70T3550.OTHER']) {
    h.requiredMemberPatterns[0]={pattern:'BLUM/'+name,count:1};
    assert.throws(validate,/buffer ejector conflicts with unsprung/);
    assert.ok(evaluateCraftEngineering(recipe).issues.some(i=>i.code==='BUFFER_UNSPRUNG_HINGE'));
  }
  recipe.fittings.pop();
  assert.ok(evaluateCraftEngineering(recipe,{openingKind:'buffer'}).issues.some(i=>i.code==='BUFFER_UNSPRUNG_HINGE'));
});

test('H03 support housings cannot acquire fivefold stiffness by relabelling a connector',()=>{
  const id='a/shelf-1',panels=[
    {identity:'a/side-left',panelId:'side-left',worldMinMm:[0,0,0],worldMaxMm:[16,800,400]},
    {identity:id,panelId:'shelf-1',role:'shelf',appliedSideGapMm:0,coreThicknessMm:16,
      worldMinMm:[16,300,0],worldMaxMm:[816,316,400]}];
  const site={id:'support',catalogId:'mount',sha256:pin,kind:'connector',meshPolicy:'required',
    assembly:'composite',datumMode:'faceFace',panelIds:['a/side-left',id],position:[16,300,37],
    bores:[{panelId:'a/side-left',at:[16,307,37],axis:[-1,0,0],d:5,t:9,drillMode:2},
      {panelId:id,at:[22.5,300,37],axis:[0,1,0],d:15,t:12,drillMode:2,edgeOpen:true}]};
  const r={assemblies:[{panels}],fittings:[site]};
  const validate=()=>validateFittingLayout(r.fittings,r.assemblies);
  const evaluate=()=>{
    const report={issues:[],warnings:[],unverified:[]};
    const [row]=assessShelves(r,{bodyMaterial:'particleboard',
      shelfBeam:{loadKgM2:50,modulusMPa:{particleboard:1800},fixedShelfIds:[id]}},report);
    assert.equal(row.support,'simple');
    assert.equal(row.status,'block');
    assert.equal(row.deflectionMm,row.simplySupportedMm);
    assert.ok(report.issues.some(i=>i.code==='SHELF_FIXITY_CONFLICT'));
    assert.equal(report.issues.some(i=>i.code==='SHELF_SUPPORT_KIND_CONFLICT'),site.kind!=='shelfSupport');
  };
  assert.throws(validate,/shelf support kind/);
  evaluate();
  // Eliminate the known pocket diameter to isolate article recognition.
  site.bores[1].d=16;
  for (const label of ['2574 20','BLUM/2574 36','2574 50','FLIPPER','FLIPPER2574','shelf-pin']) {
    site.requiredMemberPatterns=[{pattern:label,count:1}];
    assert.throws(validate,/shelf support kind/);
    evaluate();
  }
  site.kind='shelfSupport';
  assert.equal(validate(),2);
  evaluate();
  property('shelf-physical-evidence',12,random=>{
    site.kind=random.pick(['connector','shelfSupport']);
    site.requiredMemberPatterns=[random.pick(['2574 20','2574 36','2574 50'])];
    panels[1].worldMaxMm[0]=random.int(820,1040);
    evaluate();
  });
});

test('M11 a groove alone makes the nominal full shelf section unverified',()=>{
  const shelf={role:'shelf',identity:'shelf',worldMinMm:[0,0,0],worldMaxMm:[660,18,300],coreThicknessMm:18};
  const options={bodyMaterial:'mdf',shelfBeam:{loadKgM2:20,modulusMPa:{mdf:2100}}};
  for (const grooved of [false,true]) {
    const report={issues:[],warnings:[],unverified:[]};
    if (grooved) shelf.grooves=[{worldMinMm:[0,12,270],worldMaxMm:[660,18,280]}];
    const [row]=assessShelves({assemblies:[{panels:[shelf]}]},options,report);
    assert.equal(row.unverified,grooved);
    assert.equal(report.unverified.some(i=>i.code==='SHELF_NET_SECTION_UNVERIFIED'),grooved);
  }
});

function dowels({y=8,depth=12,edgeDepth=22,through=false,stations=[55],tipMm=.5,driftMm=.5,min=3.5}={}) {
  const fittings=stations.map((z,i)=>{
    const panelIds=['a/side-left','a/bottom'],position=[16,y,z];
    return {id:'d'+i,kind:'dowel',catalogId:'dowel',sha256:pin,position,panelIds,
      meshPolicy:'drilling-only',datumMode:'faceButt',bores:panelIds.map((panelId,n)=>({
        panelId,at:[...position],axis:[n?1:-1,0,0],t:n?edgeDepth:depth,d:8,drillMode:n && through?1:2}))};
  });
  return compileMeasuredDraftRecipe({source:'synthetic',width:600,height:800,depth:360,
    transfer:[makeAssemblyTransfer({id:'a'})],fittings},{frontFacing:'-Z',
    shopProfile:{machiningPolicy:{tipMm,driftMm,minWallMm:{particleboard:min}}}});
}

test('M02 H10 asymmetric coatings shift the face depth and identify every blocked wall',()=>{
  const {recipe}=dowels();
  const panel=recipe.assemblies[0].panels.find(p=>p.panelId==='side-left');
  const options={bodyMaterial:'particleboard',tipMm:.5,driftMm:.5,minWallMm:{particleboard:3.5}};
  panel.coreThicknessMm=15;
  for (const sign of [-1,1]) {
    panel.localZ=[sign,0,0];
    panel.coreOffsetZMm=.25;
    const report=evaluateCraftEngineering(recipe,options);
    const issue=report.issues.find(i=>i.code==='BORE_WALL_BELOW_MIN');
    assert.equal(issue.remainingMm,sign===-1?2.75:3.25);
    assert.equal(issue.minWallMm,3.5);
    assert.deepEqual(issue.atMm,[16,8,55]);
    assert.equal(issue.site,'d0');
    assert.equal(report.bores[issue.bore].depthMm,sign===-1?11.75:11.25);
  }
  const breakthrough=evaluateCraftEngineering(recipe,{...options,driftMm:4});
  const issue=breakthrough.issues.find(i=>i.code==='BORE_BREAKTHROUGH');
  assert.equal(issue.remainingMm,0);
  assert.equal(issue.minWallMm,3.5);
  assert.deepEqual(issue.atMm,[16,8,55]);
  property('asymmetric-face-wall',16,r=>{
    panel.coreOffsetZMm=r.int(1,99)/100;
    const sign=r.pick([-1,1]);
    panel.localZ=[sign,0,0];
    const report=evaluateCraftEngineering(recipe,options);
    const wall=report.issues.find(i=>i.code==='BORE_WALL_BELOW_MIN');
    const entry=sign===-1?panel.coreOffsetZMm:1-panel.coreOffsetZMm;
    assert.ok(Math.abs(wall.remainingMm-(2.5+entry))<1e-8);
  });
});

test('S01 observed single walls include the actual entry, tip, tilt, drift and barrel depth',()=>{
  const {recipe,ok}=dowels();
  assert.equal(ok,true);
  const verify=(r,i,edit)=>{
    const actual=snapshot(r);
    assert.equal(verifyMeasuredDraftReadback(r,actual).ok,true);
    edit(actual.bores[i]);
    const result=verifyMeasuredDraftReadback(r,actual);
    assert.equal(result.issues[0]?.code,'MACHINING_READBACK_CONFLICT');
    return result.issues[0].issues[0];
  };
  for (const edit of [h=>h.t+=.0005,h=>h.at[0]-=.0005,h=>h.axis[1]=.0005]) {
    const face=verify(recipe,0,edit);
    assert.equal(face.code,'BORE_WALL_BELOW_MIN');
    assert.equal(face.minWallMm,3.5);
    assert.ok(face.remainingMm<3.5);
  }
  assert.equal(verify(recipe,1,h=>h.d+=.0005).code,'BORE_WALL_BELOW_MIN');
  const thinner=snapshot(recipe);
  const side=thinner.assemblies[0].panels.find(p=>p.identity==='a/side-left');
  side.coreThicknessMm-=.0005;
  side.finishedSizeMm[2]-=.0005;
  side.boundsMinMm[0]+=.0005;
  for (const v of side.faceVertices) if (v[2]===16) v[2]-=.0005;
  const measured=verifyMeasuredDraftReadback(recipe,thinner);
  assert.deepEqual(measured.issues.map(i=>i.code),['MACHINING_READBACK_CONFLICT']);
  assert.equal(measured.issues[0].issues[0].remainingMm,3.4995);
  const through=dowels({through:true,edgeDepth:568,y:4.04,depth:10,tipMm:1,driftMm:.01,min:.03});
  assert.equal(through.ok,true);
  assert.equal(verify(through.recipe,1,h=>h.axis[1]=-.0008).code,'BORE_BREAKTHROUGH');
  property('readback-edge-tilt',20,r=>{
    const sign=r.pick([-1,1]),through=r.pick([true,false]),edgeDepth=through?568:r.int(50,70);
    const y=sign>0?11.96:4.04;
    const draft=dowels({edgeDepth,through,y,depth:10,tipMm:1,driftMm:.01,min:.03});
    assert.equal(draft.ok,true);
    const edge=verify(draft.recipe,1,h=>h.axis[1]=sign*.0008);
    assert.equal(edge.code,'BORE_BREAKTHROUGH');
    assert.ok(Math.abs(edge.remainingMm-(.03-.0008*(edgeDepth+1)/Math.hypot(1,.0008)))<1e-8);
  });
});

test('M01 measured axis tilt consumes the web between two nominally tangent clearance envelopes',()=>{
  const {recipe,ok}=dowels({stations:[55,67],min:2});
  assert.equal(ok,true);
  const actual=snapshot(recipe);
  assert.equal(verifyMeasuredDraftReadback(recipe,actual).ok,true);
  actual.bores[1].axis[2]=.0008;
  const result=verifyMeasuredDraftReadback(recipe,actual);
  assert.equal(result.issues[0]?.code,'MACHINING_READBACK_CONFLICT');
  const web=result.issues[0].issues[0];
  assert.equal(web.code,'MACHINING_WEB_BELOW_MIN');
  assert.equal(web.webMm,3.9788);
});
