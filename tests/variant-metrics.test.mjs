import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {runnerBinding} from '../fixtures/measured-runner-binding.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {compactMeasuredResult,compactVariantIssues} from '../scripts/measured-compact.mjs';
import {storageVolume,variantMetrics,sameMeasuredSite,checkedBlankAreaM2} from '../scripts/variant-metrics.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {verifyPackagePolicy} from '../scripts/measured-package-evidence.mjs';
import {installationSurvey,installationStock} from '../fixtures/installation.mjs';

test('physical metrics use box interiors, every blank, explicit sheet parameters and both Gola cuts',()=>{
  const result=compileMeasuredDraftRecipe(golaSurvey());
  const v=variantMetrics(result,installationStock);
  assert.equal(v.partCount,17);
  assert.equal(v.edgeLengthM,7.552);
  assert.equal(v.blankAreaM2,2.245736);
  assert.equal(v.storage.litres,Math.round(2*526*308*112/1000)/1000);
  assert.deepEqual(v.gola.map(g=>[g.type,g.lengthM]),[['L',.6],['C',.6]]);
  assert.equal(v.cutting.partCount,17);
  assert.equal(v.cutting.sheetCount,2);
  assert.equal(v.cutting.utilizationPct,Math.round(2245736*10000/(2800*2070*2))/100);
  for (const k of ['trimMm','kerfMm','sheetSizeMm']) {
    const profile={...installationStock};
    delete profile[k];
    const incomplete=variantMetrics(result,profile);
    assert.equal(incomplete.cutting,null);
    assert.equal(incomplete.cuttingIssue,null);
  }
  const blocked=variantMetrics(result,{...installationStock,sheetSizeMm:[200,160]});
  assert.match(blocked.cuttingIssue,/Oversize/);
  assert.equal(blocked.cutting,null);
  assert.throws(()=>variantMetrics({...result,recipe:{...result.recipe,totals:{panels:16}}},installationStock),/inventory/);
  const plan=golaSurvey();
  plan.hardwareBindings=[runnerBinding(350)];
  const fitted=variantMetrics(compileMeasuredDraftRecipe(plan,{frontFacing:'-Z'}),installationStock);
  assert.deepEqual(fitted.hardware,[{name:'Направляющие',article:'760H3500S + T51.7601 ×2',qty:1,boreCount:4,source:'native'}]);
  assert.deepEqual(fitted.memberPatterns,[{pattern:'760H3500S',qty:1},{pattern:'T51.7601',qty:2}]);
});

test('a stock map requires sheet dimensions and both explicit allowances, including zero',()=>{
  const result=compileMeasuredDraftRecipe(golaSurvey()),{recipe}=result;
  const zero={...installationStock,kerfMm:0,trimMm:0};
  const complete=build(recipe,{shopProfile:zero});
  assert.equal(complete.cutting.kerfMm,0);
  assert.equal(complete.cutting.trimMm,0);
  assert.deepEqual(verify(recipe,complete,{shopProfile:zero}).issues,[]);
  assert.deepEqual(variantMetrics(result,zero).cutting,complete.workshop.total);
  function check(shopProfile) {
    const pack=build(recipe,{shopProfile});
    assert.deepEqual(verify(recipe,pack,{shopProfile}).issues,[]);
    assert.equal(pack.cutting,null);
    assert.deepEqual(pack.workshop.sheets,[]);
    assert.equal(pack.workshop.total,null);
    assert.ok(pack.sheets.every(s=>!['cutting','cut-list'].includes(s.kind) &&
      s.tables.every(t=>!t.id.startsWith('work-stock-'))));
    const v=variantMetrics(result,shopProfile);
    assert.equal(v.cutting,null);
    assert.equal(v.cuttingIssue,null);
    assert.deepEqual(v.sheets,[]);
    assert.ok(verify(recipe,complete,{shopProfile}).issues.some(i=>i.code==='CUT_STOCK'));
    assert.ok(verify(recipe,pack,{shopProfile:zero}).issues.some(i=>i.code==='MISSING_CUTTING'));
  }
  for (const k of ['trimMm','kerfMm','sheetSizeMm']) {
    const profile={...zero};
    delete profile[k];
    check(profile);
  }
  property('stock requirements',5,({int,shuffle})=>{
    const profile={...installationStock,trimMm:int(0,12),kerfMm:int(0,5)};
    for(const k of shuffle(['trimMm','kerfMm','sheetSizeMm']).slice(0,int(1,3))) delete profile[k];
    check(profile);
  });
});

test('micrometre blank areas round once across permutations and reject a wrong sheet total',()=>{
  function check(lengths,depth,expected) {
    const placements=lengths.map((w,i)=>{
      const y=60+100*i;
      return {panelId:'shelf-'+(i+1),faceSizeMm:[w,depth,16],ownerOriginMm:[0,y,depth],
        localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],worldMinMm:[0,y,0],worldMaxMm:[w,y+16,depth],frontPlaneZ:0};
    });
    const spec={widthMm:600,heightMm:800,depthMm:depth,panelThicknessMm:16,shelfCount:3};
    const result=compileMeasuredDraftRecipe({source:'shelves',width:600,height:800,depth,
      transfer:[{id:'r/a',spec,layout:{blockOriginMm:[0,0,0],placements}}]},{frontEdgeBand:null});
    const options={shopProfile:installationStock};
    const metrics=variantMetrics(result,installationStock);
    const pack=build(result.recipe,options);
    assert.equal(metrics.blankAreaM2,expected);
    assert.equal(pack.workshop.total.blankAreaM2,expected);
    assert.equal(pack.workshop.sheets[0].blankAreaM2,expected);
    assert.deepEqual(metrics.cutting,pack.workshop.total);
    assert.deepEqual(verify(result.recipe,pack,options).issues,[]);
    pack.workshop.total.blankAreaM2+=1e-9;
    assert.throws(()=>checkedBlankAreaM2(pack.bom.panels,pack.workshop.total,3),/Sheet inventory mismatch/);
    assert.ok(verify(result.recipe,pack,options).issues.some(i=>i.code==='WORKSHOP_EXPORT'));
  }
  // Exactly 520565474500 µm². The descending float sum fell just below half.
  const sizes=[510.025,497.025,480.025];
  check(sizes,350.06,0.520565475);
  check(sizes.toReversed(),350.06,0.520565475);
  property('blank permutations',9,({int,shuffle})=>{
    const length=int(490000,560000),depth=int(320000,390000);
    const expected=Math.round((3*length-43000)*depth/1000)/1e9;
    check(shuffle([length,length-13000,length-30000]).map(v=>v/1000),depth/1000,expected);
  });
});

test('required measurements precede truncation of the variant issue preview',()=>{
  const code='MISSING_LIFT_OFF_CLEARANCE';
  function check(length,positions) {
    const issues=Array.from({length},(_,i)=>({code:positions.includes(i)?code:'ROOM_ZONE',id:'r/'+i}));
    const compliance={gostIssues:[{code:'gost'}],shopIssues:[],unverified:['stock']};
    const row=compactVariantIssues({issues},compliance,{issues:[{code:'catalog'}]});
    assert.deepEqual(row.missing,['stock',code]);
    assert.equal(row.issueCount,length+2);
    assert.equal(row.omittedIssues,Math.max(0,length+2-16));
    assert.deepEqual(row.issues,[...issues,{code:'gost'},{code:'catalog'}].slice(0,16));
    assert.deepEqual(row.openQuestions.map(q=>[q.path,q.code,q.id,q.inputField,q.unit]),
      positions.map(i=>['verdict.issues['+i+']',code,'r/'+i,'cabinet.liftOffClearanceMm','mm']));
  }
  for(const i of [0,15,16,30]) check(31,[i]);
  check(31,[0,15,16,30]);
  const lift=compactVariantIssues({zones:[{id:'r/u'}],issues:[{code:'lift-ceiling-unknown',ids:['r/u/door-top']}]},
    {gostIssues:[],shopIssues:[],unverified:[]});
  const [q]=lift.openQuestions;
  assert.deepEqual(lift.missing,['LIFT_CEILING_UNKNOWN']);
  assert.deepEqual([q.id,q.moduleId,q.inputField,q.unit],['r/u/door-top','r/u','kinematics.ceilingYMm','mm']);
  property('question after diagnostics',20,({int})=>{
    const n=int(1,64);
    check(n,[int(0,n-1)]);
  });
});

test('storage uses clear openings and excludes appliance space, bad shape and ambiguous bowl volumes',()=>{
  const measure=spec=>storageVolume([{spec,panels:[],id:'A'}]);
  const box={widthMm:600,heightMm:800,depthMm:450,panelThicknessMm:16,shelfCount:2};
  assert.equal(measure(box).litres,188.122);
  assert.equal(measure({...box,back:{mode:'inset',thicknessMm:10}}).litres,183.941);
  assert.equal(measure({dishwasher:{}}).litres,0);
  const mixed={spec:{...box,shelfCount:1,drawers:[{id:'d',boxHeightMm:120,bottomRecessMm:4,
    bottomThicknessMm:16,frontBackThicknessMm:16}]},blockOriginMm:[0,100,0],panels:[
    {role:'drawer-bottom',drawerId:'d',faceSizeMm:[500,400],worldMinMm:[0,150],worldMaxMm:[500,166]},
    {role:'shelf',worldMinMm:[0,400],worldMaxMm:[568,416]}]};
  assert.equal(storageVolume([mixed]).litres,Math.round((500*368*100+568*450*468)/1000)/1000);
  assert.deepEqual(measure({...box,countertop:{cutouts:[{}]}}),{litres:0,excluded:['A']});
  assert.deepEqual(storageVolume([{spec:box,panels:[{curve:{}}],id:'B'}]),{litres:0,excluded:['B']});
  assert.deepEqual(storageVolume([{spec:box,panels:[{mitreCuts:[{edge:'left'}]}],id:'C'}]),{litres:0,excluded:['C']});
  const top={mode:'rails',front:{depthMm:70,thicknessMm:16},rear:{orientation:'vertical',heightMm:90,thicknessMm:18}};
  assert.equal(measure({...box,top}).litres,Math.round(568*736*432/1000)/1000);
  assert.equal(measure({...box,applianceStack:{shaftDepthMm:40,openBackThicknessMm:10,
    bays:[{kind:'open',widthMm:568,heightMm:230},{kind:'oven',widthMm:568,heightMm:400}]}}).litres,52.256);
  property('storage-net-openings',48,({int})=>{
    const a=int(1,5),b=int(0,4),setback=int(1,32),shelf=int(12,20);
    const spec={...box,plinth:{heightMm:80},shelfThicknessMm:shelf,
      sections:[{shelfCount:a,openingWidthMm:300,shelfFrontInsetMm:setback},{shelfCount:b,openingWidthMm:252}],
      back:{mode:'grooved',thicknessMm:4,grooveWidthMm:5,rearOffsetMm:12}};
    const expected=300*(688-a*shelf)*(433-setback)+252*(688-b*shelf)*433;
    assert.equal(measure(spec).litres,Math.round(expected/1000)/1000);
    const rear={...top.rear,thicknessMm:int(12,24)};
    assert.equal(measure({...box,top:{...top,rear}}).litres,Math.round(568*736*(450-rear.thicknessMm)/1000)/1000);
  });
});

test('one survey fixes the reserve location and both walls while allowing panel changes',()=>{
  const base={width:600,height:800,depth:400,frontFacing:'+Z',corner:{turn:'left',A:{depthMm:400},B:{depthMm:500}},
    transfer:[{id:'a/b',spec:{niche:{widthMm:400,depthMm:400,leftGapMm:1}},
      layout:{blockOriginMm:[200,0,0],placements:[{worldMinMm:[201,0,0]}]}}],
    boxes:[{role:'panel',x:20},{role:'reserve',x:200}],constraints:[{id:'site',gapMm:10}],roomEnvelope:{toleranceMm:1},
    deliveryAndErection:{minCeilingMm:2400}};
  const same=change=>{const p=structuredClone(base);change(p);return sameMeasuredSite(base,p);};
  assert.equal(same(p=>p.boxes[0].x++),true);
  assert.equal(same(p=>delete p.transfer[0].spec.niche),false);
  assert.equal(same(p=>p.transfer[0].layout.placements[0].worldMinMm[0]++),false);
  assert.equal(same(p=>p.transfer[0].spec.niche.leftGapMm++),false);
  for (const change of [p=>p.width++,p=>p.height++,p=>p.depth++,p=>p.frontFacing='-Z',p=>p.corner.B.depthMm++,
    p=>p.corner.A.depthMm++,p=>p.boxes[1].x++,p=>p.constraints[0].gapMm++,p=>p.roomEnvelope.toleranceMm++,
    p=>p.deliveryAndErection.minCeilingMm--]) assert.equal(same(change),false);
});

test('installation blockers and structured questions survive compact output and package admission',()=>{
  const plan=golaSurvey(),{roomEnvelope,deliveryAndErection}=installationSurvey();
  roomEnvelope.leftAngleDeg=90;
  for (const s of roomEnvelope.sections) s.leftMm=-10;
  Object.assign(plan,{roomEnvelope,deliveryAndErection,kinematics:{ceilingYMm:2300},ceilingYMm:2390});
  plan.transfer[0].shadowGap=10;
  const pending=compileMeasuredDraftRecipe(plan);
  const compact=compactMeasuredResult(pending);
  assert.equal(compact.ok,false);
  assert.equal(compact.summary.roomEnvelope.ceilingYMm,2300);
  assert.equal(compact.summary.deliveryAndErection.clearHeightMm,2300);
  assert.equal(compact.openQuestions[0].inputField,'cabinet.liftOffClearanceMm');
  assert.equal(compact.openQuestions[0].id,'r/a');
  assert.equal(compact.openQuestions[0].unit,'mm');
  assert.match(compact.openQuestions[0].prompt,/навеса/);
  assert.ok(pending.verdict.zones[0].issues.some(i=>i.code==='MISSING_LIFT_OFF_CLEARANCE'));
  plan.transfer[0].liftOffClearanceMm=7.5;
  const {ok,recipe,compliance,kinematics}=compileMeasuredDraftRecipe(plan);
  assert.equal(ok,true);
  const manifest={ok,totals:recipe.totals,unresolved:[],verdict:recipe.verdict,partialAccepted:false,
    complianceOk:true,complianceOverride:false,gostIssueCount:0,shopIssueCount:0,kinematicsOk:true,kinematicsConflictCount:0};
  const verify=p=>verifyPackagePolicy(manifest,recipe,p,compliance,kinematics);
  verify(plan);
  assert.throws(()=>verifyPackagePolicy(manifest,recipe,plan,compliance),/Kinematics/);
  for (const change of [p=>p.transfer[0].shadowGap++,p=>p.roomEnvelope.leftAngleDeg--,
    p=>p.deliveryAndErection.minCeilingMm++,p=>p.kinematics.ceilingYMm++,p=>p.kinematics.handleProjectionMm=450]) {
    const p=structuredClone(plan);
    change(p);
    assert.throws(()=>verify(p),/Installation/);
  }
  for (const change of [r=>delete r.deliveryAndErection,r=>delete r.roomEnvelope,r=>r.verdict.installation.roomOk=false,
    r=>r.deliveryAndErection.modules[0].depthDiagonalMm--,r=>r.roomEnvelope.clearances[0].availableMm++]) {
    const r=structuredClone(recipe);
    change(r);
    assert.throws(()=>validateMeasuredDraftRecipe(r));
  }
});
