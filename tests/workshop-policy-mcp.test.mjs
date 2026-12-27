import test from 'node:test';
import assert from 'node:assert/strict';
import {compactRdExample} from '../fixtures/compact-rd.mjs';
import {cornerProject} from '../fixtures/corner.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {verifyPackagePolicy} from '../scripts/measured-package-evidence.mjs';
import {generateMeasuredDrawings,planMeasuredProject} from '../dist/measured-tools.js';

test('H08 two valid corner packages without motion overrides cannot exchange pull projections',()=>{
  const project=cornerProject();
  project.runs[0].levels[0].cabinet.doors={mode:'overlay-single-right',thicknessMm:16};
  delete project.corner.runs[0].levels[0].cabinet.doors;
  const plans=[0,40].map(value=>{
    project.corner.handleMm.A=value;
    return structuredClone(planMeasured(project,{frontFacing:'+Z'}));
  });
  for (const [i,plan] of plans.entries()) {
    const c=compileMeasuredDraftRecipe(plan);
    assert.equal(c.ok,true);
    assert.equal(plan.kinematics,undefined);
    const m={ok:true,totals:c.recipe.totals,unresolved:[],verdict:c.verdict,partialAccepted:false,
      complianceOk:true,complianceOverride:false,gostIssueCount:0,shopIssueCount:0,
      kinematicsOk:true,kinematicsConflictCount:0};
    const check=p=>verifyPackagePolicy(...JSON.parse(JSON.stringify([m,c.recipe,p,c.compliance,c.kinematics])));
    check(plan);
    assert.throws(()=>check(plans[1-i]),/Corner handle/);
  }
});

test('S05 H07 MCP replays door warnings and rejects a tightened specification on imported recipes',async()=>{
  const ex=compactRdExample();
  const result=await planMeasuredProject(ex);
  assert.equal(result.ok,true);
  const recipe=JSON.parse(JSON.stringify(result.recipe)),layout='compact-rd';
  const imported=await generateMeasuredDrawings({recipe,layout});
  const direct=await generateMeasuredDrawings({...ex,layout});
  assert.equal(imported.ok,true);
  assert.deepEqual(imported.compliance.gostWarnings,direct.compliance.gostWarnings);
  assert.deepEqual(imported.compliance.unverified,direct.compliance.unverified);
  assert.deepEqual(imported.compliance.craftEngineering.warnings,direct.compliance.craftEngineering.warnings);
  const preview=await generateMeasuredDrawings({recipe,layout,compact:true});
  assert.deepEqual(preview.openQuestions,(await generateMeasuredDrawings({...ex,layout,compact:true})).openQuestions);
  for (const code of ['catalogCalibrationRequired','DOOR_HARDWARE_NOT_MOUNTED',
    'EDGE_BORE_DRIFT_SENSITIVE','DEFAULT_GOST_GAP_EXCEEDED'])
    assert.ok(preview.openQuestions.some(q=>q.code===code),code);
  for (const field of ['centerSpec','openingSpec']) {
    const changed=structuredClone(recipe);
    const max={basis:'drawing',customSpecMaxMm:field==='centerSpec'?2.999:.999};
    changed.assemblies[0].spec.doors[field]=field==='centerSpec'?max:{left:max};
    await assert.rejects(generateMeasuredDrawings({recipe:changed,layout}),/door gap/);
  }
});

test('H04 MCP calculates an exposed KON and dowels without inventing a finish preset',async()=>{
  const cabinet={depthMm:360,panelThicknessMm:16,shelfCount:0};
  const measured={source:'synthetic',width:600,height:800,depth:360,
    runs:[{id:'row',width:600,levels:[{id:'unit',height:800,cabinet}]}],
    workshopHardware:{joints:[{identity:'row/unit/bottom',receiverId:'row/unit/side-left',
      article:'KON 7x50',offsetsMm:[55],dowelOffsetsMm:[87]}]}};
  const shopProfile={machiningPolicy:{driftMm:1,tipMm:0,minWallMm:{particleboard:3.001}}};
  const result=await planMeasuredProject({measured,shopProfile});
  assert.equal(result.ok,false);
  assert.equal(result.appliedDefaults,undefined);
  assert.ok(result.verdict.issues.some(i=>i.code==='VISIBLE_CONFIRMAT'));
  assert.ok(result.verdict.issues.some(i=>i.code==='BORE_WALL_BELOW_MIN' && i.remainingMm===3));
  assert.ok(result.compliance.unverified.includes('catalogCalibrationRequired'));
});
