import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {evaluateMeasuredCompliance} from '../scripts/measured-compliance.mjs';
import {evaluateProductionCompliance,checkOpeningGap} from '../scripts/gost-rules.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

const limit = (customSpecMaxMm=3, basis='standard-rf') => ({basis,customSpecMaxMm});
function pair(centerGapMm=3, perimeterGapMm=1, centerSpec=limit()) {
  const doors={mode:'overlay-double',thicknessMm:22,centerGapMm,perimeterGapMm,centerSpec};
  const unit=makeAssemblyTransfer({id:'m',originMm:[0,0,24],doors});
  return {source:'synthetic',width:600,height:800,depth:384,transfer:[unit]};
}

test('free meeting seam keeps its own maximum, basis and baseline comparison', () => {
  const run = (gap, max, basis) => {
    const plan=pair(gap,1,limit(max,basis));
    const result=compileMeasuredDraftRecipe(plan);
    const {openingGapChecks,gostWarnings,gostIssues,ok}=result.compliance;
    const seams=openingGapChecks.filter(c=>c.kind==='free-seam');
    assert.equal(openingGapChecks.length,7);
    assert.equal(seams.length,1);
    const [seam]=seams;
    assert.equal(seam.id,'m/door-center-gap');
    assert.equal(seam.gapMm,gap);
    assert.equal(seam.basis,basis);
    assert.equal(seam.customSpecApplied,true);
    assert.equal(seam.referenceOnly,true);
    assert.equal(seam.exceedsDefaultGost,gap>2);
    assert.equal(seam.standardLimitMm,2);
    assert.equal(seam.appliedLimitMm,max);
    assert.equal(seam.ok,gap<=max);
    assert.equal(ok,gap<=max);
    assert.equal(gostIssues.length,Number(gap>max));
    assert.deepEqual(gostWarnings.map(w=>w.code),gap>2 && gap<=max?['DEFAULT_GOST_GAP_EXCEEDED']:[]);
    assert.ok(openingGapChecks.filter(c=>c.kind==='door').every(c=>c.gapMm===1 && !c.customSpecApplied));
    // Keep the declaration and independently change the finished gap.
    const right=plan.transfer[0].layout.placements.find(p=>p.panelId==='door-right');
    right.worldMinMm[0]=Math.round((right.worldMinMm[0]+max-gap+.001)*1000)/1000;
    const changed=evaluateMeasuredCompliance(plan);
    assert.equal(changed.ok,false);
    assert.equal(changed.gostIssues[0].gapMm,(Math.round(max*1000)+1)/1000);
  };
  run(3,3,'standard-rf');
  run(3.001,3,'standard-rf');
  run(2,2,'drawing');
  property('free-seam-limits',16,r=>run(r.int(1800,3900)/1000,r.int(1800,3900)/1000,
    r.pick(['drawing','shop-profile'])));
  const raw=pair();
  delete raw.transfer[0].spec.doors.centerSpec;
  assert.equal(compileMeasuredDraftRecipe(raw).compliance.ok,false);
  const verify = gap => evaluateProductionCompliance({openingGaps:[gap]});
  const naked={kind:'door',gapMm:3,customSpecMaxMm:3};
  assert.throws(()=>verify(naked),/basis/);
  assert.throws(()=>checkOpeningGap({...naked,kind:'free-seam'}),/basis/);
  assert.throws(()=>checkOpeningGap({...naked,basis:'standard-rf'}),/basis/);
  assert.throws(()=>verify({...naked,basis:'standard-rf'}),/basis/);
  assert.throws(()=>verify({...naked,kind:'free-seam',customSpecMaxMm:4,basis:'standard-rf'}),/basis/);
  assert.throws(()=>verify({...naked,basis:'other'}),/basis/);
  assert.throws(()=>verify({...naked,basis:'shop-profile',customSpecMaxMm:NaN}),RangeError);
  assert.equal(verify({...naked,basis:'drawing',gapMm:-.001}).ok,false);
  assert.equal(verify({...naked,basis:'drawing'}).ok,true);
});

test('a single opening exception cannot mask an opposite edge or a second leaf', () => {
  const run = (e, wall) => {
    const plan=pair(), {spec,layout}=plan.transfer[0];
    spec.doors.openingSpec={[wall]:limit(e,'drawing')};
    const leaves=layout.placements.filter(p=>p.panelId.startsWith('door-'));
    const changes=[
      ['left',leaves[0].worldMinMm,0,e],
      ['right',leaves[1].worldMaxMm,0,(600000-Math.round(e*1000))/1000],
      ['bottom',leaves[0].worldMinMm,1,e],
      ['top',leaves[1].worldMaxMm,1,(800000-Math.round(e*1000))/1000]
    ];
    for (const [edge,at,k,x] of changes) {
      const before=at[k];
      at[k]=x;
      const report=evaluateMeasuredCompliance(plan);
      assert.equal(report.ok,edge===wall);
      assert.equal(report.openingGapChecks.find(c=>c.gapMm===e && c.kind==='door').customSpecApplied,edge===wall);
      at[k]=before;
    }
    spec.doors.openingSpec={left:{...limit(3,'drawing'),kind:'free-seam'}};
    assert.throws(()=>evaluateMeasuredCompliance(plan),/specification/);
    spec.doors.openingSpec={left:limit(3)};
    assert.throws(()=>evaluateMeasuredCompliance(plan),/basis/);
    delete spec.doors.openingSpec;
    spec.doors.insetsMm={left:-1};
    assert.throws(()=>evaluateMeasuredCompliance(plan),RangeError);
    spec.doors.insetsMm={right:20.001};
    assert.throws(()=>evaluateMeasuredCompliance(plan),RangeError);
  };
  for (const edge of ['left','right','bottom','top']) run(2.001,edge);
  property('opening-side-limits',18,r=>run(r.int(2001,4200)/1000,r.pick(['left','right','bottom','top'])));
});

// Two adjacent sections use a common 16 mm partition. The two meeting
// edges are hinge edges, unlike the free centre in the previous tests.
function shared(leftUm,rightUm) {
  const plan=pair(), unit=plan.transfer[0], {spec,layout}=unit;
  const [a,b]=layout.placements.filter(p=>p.panelId.startsWith('door-'));
  a.panelId='door-right-a';
  b.panelId='door-left-b';
  a.worldMaxMm[0]=(300000-leftUm)/1000;
  b.worldMinMm[0]=b.ownerOriginMm[0]=(300000+rightUm)/1000;
  a.faceSizeMm[0]=(299000-leftUm)/1000;
  b.faceSizeMm[0]=(299000-rightUm)/1000;
  layout.placements.push({...layout.placements[0],panelId:'partition-1',
    faceSizeMm:[360,768,16],worldMinMm:[292,16,24],worldMaxMm:[308,784,384],ownerOriginMm:[308,16,0]});
  delete spec.doors;
  delete spec.shelfCount;
  spec.sections=['a','b'].map((id,i)=>{
    const side=i?'left':'right';
    return {id,shelfCount:0,openingWidthMm:276,doors:{mode:'overlay-single-'+side,thicknessMm:22,
      perimeterGapMm:1,insetsMm:{[side]:(i?rightUm:leftUm)/1000},halfOverlay:{series:'110-C5-R1'},
      openingSpec:{[side]:limit(4,'shop-profile')}}};
  });
  return plan;
}

test('two half-overlay hinge sides require both physical minima regardless of a shop maximum', () => {
  const run=(a,b,extra) => {
    const plan=shared(a,b);
    const sections=plan.transfer[0].spec.sections;
    sections[0].doors.halfOverlay.minGapMm=(1600+extra)/1000;
    const {compliance,verdict,recipe}=compileMeasuredDraftRecipe(plan);
    const [row]=compliance.halfOverlayChecks;
    assert.equal(row.gapMm,(a+b)/1000);
    assert.equal(row.minimumMm,(3200+extra)/1000);
    const blocked=a+b<3200+extra;
    assert.equal(compliance.ok,!blocked);
    assert.deepEqual(compliance.gostIssues,[]);
    assert.equal(row.ok,!blocked);
    assert.equal(verdict.issues.some(r=>r.code==='HALF_OVERLAY_GAP_TOO_SMALL'),blocked);
    if (blocked) {
      assert.equal(verdict.status,'blocked');
      recipe.verdict.issues=[];
      assert.throws(()=>validateMeasuredDraftRecipe(recipe),/Half-overlay conflict/);
    }
    delete sections[1].doors.halfOverlay;
    assert.ok(evaluateMeasuredCompliance(plan).unverified.includes('HALF_OVERLAY_CLEARANCE_UNVERIFIED'));
    sections[0].doors.halfOverlay.minGapMm=1.599;
    assert.throws(()=>evaluateMeasuredCompliance(plan),/physical minimum/);
  };
  run(1500,1500,0);
  run(1600,1599,0);
  run(1700,1500,0);
  run(1675,1600,76);
  property('half-overlay-two-minima',16,r=>run(r.int(1200,2200),r.int(1200,2200),r.int(0,200)));
  const invalid=shared(1600,1600);
  invalid.transfer[0].spec.sections[0].doors.thicknessMm=16;
  assert.throws(()=>evaluateMeasuredCompliance(invalid),/half-overlay/);
});
