import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {catalogBytes, fittingSite} from '../fixtures/measured-fittings.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';
import {fileEvidence, hash} from '../scripts/local-preparation.mjs';
import {readMeasuredPackage} from '../scripts/measured-resident-artifact.mjs';
import {verifyFormatting} from '../scripts/resident-source-evidence.mjs';

test('BOM-only and line-ending changes still require syntactically valid JavaScript', () => {
  const valid = 'const x = 1;\n', bad = 'const x = ;\n';
  for (const rewrite of [s => '\uFEFF' + s, s => s.replaceAll('\n', '\r\n')]) {
    assert.doesNotThrow(() => verifyFormatting(Buffer.from(valid), Buffer.from(rewrite(valid))));
    assert.throws(() => verifyFormatting(Buffer.from(bad), Buffer.from(rewrite(bad))), SyntaxError);
  }
});

test('standalone reconstruction verifies source before following even a pinned catalog', t => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'source-check-')));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const filename = path.join(root, 'test.f3d');
  fs.writeFileSync(filename, catalogBytes);
  const site = fittingSite();
  site.panelIds = site.panelIds.map(id => 'r/' + id);
  site.bores[0].panelId = site.panelIds[0];
  const plan = planMeasured({orderScope:'diagnostic',source:'synthetic catalog', width:600, height:800, depth:380, fittings:[site],
    runs:[{id:'r', width:600, levels:[{id:'a', height:800, cabinet:{depthMm:380,
      panelThicknessMm:16, shelfCount:1, clearHeights:[376,376]}}]}]});
  const {recipe, compliance} = compileMeasuredDraftRecipe(plan, {removableShelfSideGapMm:1.25});
  const outDir = path.join(root, 'work'), fixtureBytes = Buffer.from('synthetic pinned fixture');
  const expectedFixture = fileEvidence(fixtureBytes);
  const m = prepareMeasuredDraftDirectory({outDir, plan, recipe, compliance, fixtureBytes, expectedFixture,
    catalogManifest:[{catalogId:site.catalogId, filename}]});
  const source = fs.readFileSync(m.scriptPath,'utf8');
  let last;
  const inspect = () => readMeasuredPackage(outDir, {expectedFixture, stage:name => {last = name;}});
  const clean = inspect();
  assert.equal(clean.grant.catalog[0].filename, filename);
  clean.stable();
  fs.writeFileSync(filename, 'changed catalog');
  assert.throws(inspect, /Catalog SHA-256 mismatch/);
  assert.equal(last, 'catalog');
  const edited = source.replace('MAX_TTL_MS = 8 *', 'MAX_TTL_MS = 9 *');
  assert.notEqual(source, edited);
  fs.writeFileSync(m.scriptPath, edited);
  fs.writeFileSync(path.join(outDir,'manifest.json'), JSON.stringify({...m,scriptSha256:hash(edited)}));
  assert.throws(inspect, /source token differs/);
  assert.equal(last, 'source');
  fs.writeFileSync(filename, catalogBytes);
  fs.writeFileSync(path.join(outDir,'manifest.json'), JSON.stringify(m));
  fs.writeFileSync(m.scriptPath, source.replaceAll('\n', '\r\n'));
  assert.deepEqual(inspect().grant, clean.grant);
});
