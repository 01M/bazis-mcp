import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {compactMeasuredResult} from '../scripts/measured-compact.mjs';
import {storageVolume,variantMetrics,sameMeasuredSite} from '../scripts/variant-metrics.mjs';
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
    assert.equal(variantMetrics(result,profile).cutting,null);
  }
  const blocked=variantMetrics(result,{...installationStock,sheetSizeMm:[200,160]});
  assert.match(blocked.cuttingIssue,/Oversize/);
  assert.equal(blocked.cutting,null);
  assert.throws(()=>variantMetrics({...result,recipe:{...result.recipe,totals:{panels:16}}},installationStock),/inventory/);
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
  assert.equal(measure({...box,applianceStack:{shaftDepthMm:40,openBackThicknessMm:10,
    bays:[{kind:'open',widthMm:568,heightMm:230},{kind:'oven',widthMm:568,heightMm:400}]}}).litres,52.256);
  property('storage-net-openings',48,({int})=>{
    const a=int(1,5),b=int(0,4),setback=int(1,32),shelf=int(12,20);
    const spec={...box,plinth:{heightMm:80},shelfThicknessMm:shelf,
      sections:[{shelfCount:a,openingWidthMm:300,shelfFrontInsetMm:setback},{shelfCount:b,openingWidthMm:252}],
      back:{mode:'grooved',thicknessMm:4,grooveWidthMm:5,rearOffsetMm:12}};
    const expected=300*(688-a*shelf)*(433-setback)+252*(688-b*shelf)*433;
    assert.equal(measure(spec).litres,Math.round(expected/1000)/1000);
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
  const {ok,recipe,compliance}=compileMeasuredDraftRecipe(plan);
  assert.equal(ok,true);
  const manifest={ok,totals:recipe.totals,unresolved:[],verdict:recipe.verdict,partialAccepted:false,
    complianceOk:true,complianceOverride:false,gostIssueCount:0,shopIssueCount:0};
  const verify=p=>verifyPackagePolicy(manifest,recipe,p,compliance);
  verify(plan);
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
