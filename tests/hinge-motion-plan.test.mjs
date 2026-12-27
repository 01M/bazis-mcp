import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {verifyPackagePolicy} from '../scripts/measured-package-evidence.mjs';

function example() {
  const cabinet={depthMm:580,panelThicknessMm:16,shelfCount:1,
    doors:{mode:'overlay-single-left',thicknessMm:18,gapMm:2,perimeterGapMm:1}};
  const roomEnvelope={commonDatum:true,toleranceMm:0,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,
    sections:[0,500,1300].map(yMm=>({leftMm:0,widthMm:600,yMm})),
    levels:[0,600].map(xMm=>({xMm,zMm:0,floorYMm:0,ceilingYMm:800})),zones:[],
    revealDepthMm:{left:600,right:600,top:600,bottom:600}};
  const hingeKinematics=[{identity:'row/case/door-left',table:'clip-110',tbMm:4,edgeRadiusMm:1}];
  return {source:'synthetic opening',width:600,height:780,depth:600,roomEnvelope,kinematics:{hingeKinematics},
    runs:[{id:'row',width:600,levels:[{id:'case',height:780,cabinet}]}]};
}
function build(measured,frontFacing='+Z',kinematics={}) {
  return compileMeasuredDraftRecipe(planMeasured(measured,{frontFacing}),{frontFacing,kinematics});
}

test('H6 measured F survives orientation, compiler options and recipe replay',()=>{
  const ex=example(),c=build(ex);
  assert.equal(c.ok,true);
  const manifest={ok:true,totals:c.recipe.totals,unresolved:[],verdict:c.verdict,partialAccepted:false,
    complianceOk:true,complianceOverride:false,gostIssueCount:0,shopIssueCount:0,
    kinematicsOk:true,kinematicsConflictCount:0};
  const plan=planMeasured(ex,{frontFacing:'+Z'});
  const verify=(p,k)=>verifyPackagePolicy(manifest,c.recipe,p,c.compliance,k);
  verify(plan,c.kinematics);
  assert.throws(()=>verify(plan,{...c.kinematics,hingeClearances:[]}),/Hinge kinematics/);
  const wrong=structuredClone(plan);
  wrong.kinematics.hingeKinematics[0].tbMm++;
  assert.throws(()=>verify(wrong,c.kinematics),/Hinge kinematics/);
  assert.equal(c.recipe.hingeClearances[0].clearanceMm,.2);
  assert.deepEqual(c.recipe.hingeClearances,c.kinematics.hingeClearances);
  assert.ok(c.compliance.unverified.includes('HINGE_TRAJECTORY_UNVERIFIED'));
  for (const edit of [r=>delete r.hingeClearances,r=>r.hingeClearances[0].gapMm=2,
    r=>r.roomMotion.hingeKinematics[0].table='sensys-110',r=>delete r.roomMotion.hingeKinematics,
    r=>r.roomEnvelope.survey.revealDepthMm.left=620]) {
    const row=structuredClone(c.recipe);
    edit(row);
    assert.throws(()=>validateMeasuredDraftRecipe(row),/hinge|Hinge|verdict/);
  }
  assert.throws(()=>build(ex,'-Z',{hingeKinematics:[]}),/Conflicting/);
  ex.kinematics.hingeKinematics.push(ex.kinematics.hingeKinematics[0]);
  assert.throws(()=>build(ex),/Duplicate/);
  ex.kinematics.hingeKinematics.pop();
  ex.kinematics.hingeKinematics[0].identity='missing';
  assert.throws(()=>build(ex),/Unknown/);
  const a=example();
  delete a.roomEnvelope;
  const draft=build(a);
  assert.equal(draft.recipe.hingeClearances[0].gapMm,null);
  assert.ok(draft.compliance.unverified.includes('HINGE_GAP_UNVERIFIED'));
  draft.recipe.hingeClearances[0].gapMm=0;
  assert.throws(()=>validateMeasuredDraftRecipe(draft.recipe),/Hinge/);
  property('replay checks both signed depths',18,({int,pick})=>{
    const m=example(),depth=pick([int(585,600),int(610,660)]);
    m.roomEnvelope.revealDepthMm.left=depth;
    const c=build(m,pick(['-Z','+Z']));
    assert.equal(c.ok,depth<=600);
    assert.equal(c.recipe.hingeClearances[0].gapMm,1);
    assert.equal(c.verdict.issues.some(i=>i.ids?.includes('wall/left')),depth>600);
  });
});

test('H7 finite lintel replay preserves a tighter independent ceiling in both frames',()=>{
  const ex=example();
  ex.runs[0].levels[0].cabinet.doors.mode='overlay-lift';
  delete ex.kinematics.hingeKinematics;
  for (const facing of ['+Z','-Z']) {
    ex.roomEnvelope.revealDepthMm.top=600;
    assert.equal(build(ex,facing).ok,true);
    const cap=build(ex,facing,{ceilingYMm:820});
    assert.ok(cap.verdict.issues.some(i=>i.code==='door-vs-ceiling'));
    assert.ok(cap.kinematics.liftSweeps[0].ceilingClearanceMm<0);
    ex.roomEnvelope.revealDepthMm.top=700;
    const r=build(ex,facing);
    assert.ok(r.verdict.issues.some(i=>i.ids?.includes('wall/top')));
    r.recipe.roomEnvelope.survey.revealDepthMm.top=600;
    assert.throws(()=>validateMeasuredDraftRecipe(r.recipe),/verdict/);
  }
});
