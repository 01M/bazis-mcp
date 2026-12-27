import test from 'node:test';
import assert from 'node:assert/strict';
import {rehearseAcceptance} from '../scripts/Prepare-ResidentAcceptance.mjs';

test('synthetic resident rehearsal verifies eight generated entrypoints without a live host',async()=>{
  const rev='1'.repeat(40);
  let checks=0;
  const result=await rehearseAcceptance(()=>{checks++;return rev;});
  assert.equal(checks,3);
  assert.equal(result.revision,rev);
  assert.equal(result.status,'SyntheticPreflightOnly');
  assert.equal(result.scriptChecks,8);
  assert.equal(result.startMode,'empty-seed');
  assert.deepEqual(result.omitted,['tipBottom','tipSide']);
  assert.equal(result.preflightOnly,true);
  assert.equal(result.edgeSideStatus,'unmapped');
  for (const key of ['engineeringApproved','productionApproved','attachmentVerified',
    'manufacturingBlankSizesVerified','nativeVerified','retryAllowed']) assert.equal(result[key],false);
  assert.deepEqual(result.scenarios.map(c=>c.panels),[7,8,5,10,10,37,37]);
  const ids=result.scenarios.map(r=>r.projectId);
  assert.equal(new Set(ids).size,7);
  for (const command of Object.values(result.preview)) {
    assert.deepEqual(command.match(/measured-[a-f0-9]{32}/g),ids);
    assert.match(command,/<temporary-lab>/);
  }
  assert.match(result.preview.review,/ --require-xml --strict-zero-width$/);
  assert.doesNotMatch(JSON.stringify(result),/resident-rehearsal-|\.fr3d|\.b3d|sha256/i);
  assert.equal(result.commands,undefined);
});

test('a revision change before publication blocks the rehearsal',async()=>{
  let reads=0;
  await assert.rejects(rehearseAcceptance(()=>(++reads).toString().repeat(40)),/Revision changed/);
});
