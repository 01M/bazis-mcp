import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {donorBytes, geometryPair} from '../fixtures/measured-geometry.mjs';
import {catalogBytes} from '../fixtures/measured-fittings.mjs';
import {fileEvidence} from '../scripts/local-preparation.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';
import {readMeasuredPackage} from '../scripts/measured-resident-artifact.mjs';

function standalone(t, kind) {
  const root = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'measured-geometry-')));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const fixtureBytes = Buffer.from('synthetic measured start');
  const catalogManifest = [];
  function catalog(catalogId, name, bytes) {
    const filename = join(root, name);
    fs.writeFileSync(filename, bytes, {flag: 'wx'});
    catalogManifest.push({catalogId, filename});
  }
  catalog('joint_sample', 'joint.b3d', donorBytes);
  if (kind === 'shelf') catalog('support_sample', 'support.f3d', catalogBytes);
  return {outDir: join(root, 'draft'), fixtureBytes, expectedFixture: fileEvidence(fixtureBytes), catalogManifest};
}

for (const kind of ['shelf', 'origin']) for (const front of ['+Z', '-Z']) for (const i of [0, 1]) {
  const label = `${kind} ${front} recipe ${i}`;
  const mismatch = /different planned geometry/;

  test(`${label} rejects plan ${1-i} before creating a package`, t => {
    const args = standalone(t, kind);
    const compiled = geometryPair(kind, i, front);
    const {plan} = geometryPair(kind, 1-i, front);
    assert.throws(() => prepareMeasuredDraftDirectory({...args, ...compiled, plan}), mismatch);
    assert.equal(fs.existsSync(args.outDir), false);
  });

  test(`${label} accepts plan ${i} and rejects replacement with plan ${1-i} on disk`, t => {
    const args = standalone(t, kind);
    const compiled = geometryPair(kind, i, front);
    prepareMeasuredDraftDirectory({...args, ...compiled});
    const inspect = () => readMeasuredPackage(args.outDir, {expectedFixture: args.expectedFixture});
    const clean = inspect();
    clean.stable();
    for (const key of ['engineeringApproved', 'productionApproved', 'manufacturingBlankSizesVerified', 'attachmentVerified'])
      assert.equal(clean.manifest[key], false);

    // Only replace plan.json. Keep the valid grant, recipe, source and catalog untouched.
    const {plan} = geometryPair(kind, 1-i, front);
    fs.writeFileSync(join(args.outDir, 'plan.json'), JSON.stringify(plan, null, 2));
    assert.throws(inspect, mismatch);
  });
}
