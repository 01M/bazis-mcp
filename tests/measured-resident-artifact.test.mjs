import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { planMeasured } from '../scripts/measured-design.mjs';
import { compileMeasuredDraftRecipe } from '../scripts/measured-draft-plan.mjs';
import { prepareMeasuredDraftDirectory } from '../scripts/measured-draft-bundle.mjs';
import { prepareResidentHost, newRun, hash } from '../scripts/local-preparation.mjs';
import { verifyResidentSource } from '../scripts/resident-source-evidence.mjs';
import { exactSnapshotFromRecipe } from '../fixtures/measured-snapshot.mjs';
import {
  verifyPreparedMeasuredDraft,
  verifyMeasuredDraftArtifact
} from '../scripts/measured-resident-artifact.mjs';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

test('resident host source embeds measured draft library and passes AST formatting check while catching token edits', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), 'bazis-res-meas-host-')));
  try {
    const revision = 'a'.repeat(40);
    const dir = newRun(root, 'host-');
    const hostManifest = prepareResidentHost(dir, Buffer.from('BZ85 anchor'), revision);
    const original = fs.readFileSync(hostManifest.ScriptPath, 'utf8');
    assert.ok(original.includes('function runMeasuredDraftBuild('));
    assert.ok(original.includes('const measuredDraftPlan = (() => {'));

    // Editor whitespace reformatting inside embedded runMeasuredDraftBuild passes AST verification
    const formatted = original.replace(
      'function runMeasuredDraftBuild(grant, ioOverride, residentAuthorized) {',
      'function runMeasuredDraftBuild( grant, ioOverride, residentAuthorized )\r\n{'
    );
    fs.writeFileSync(hostManifest.ScriptPath, formatted);
    assert.equal(verifyResidentSource(dir, hostManifest, revision), hash(formatted));

    // Any executable token change inside embedded runMeasuredDraftBuild fails closed
    fs.writeFileSync(hostManifest.ScriptPath, formatted.replace('MAX_TTL_MS = 8 * 60 * 60 * 1000', 'MAX_TTL_MS = 9 * 60 * 60 * 1000'));
    assert.throws(() => verifyResidentSource(dir, hostManifest, revision), /source token differs/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('verifyPreparedMeasuredDraft and verifyMeasuredDraftArtifact independently verify resident bundles and reject tampering', () => {
  const lab = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), 'bazis-res-meas-art-')));
  try {
    const revision = 'c'.repeat(40);
    const projectId = 'measured-' + 'd'.repeat(32);
    const outDir = path.join(lab, projectId);
    const fixtureBytes = Buffer.from('BZ85 synthetic resident fixture bytes');
    const expectedFixture = { bytes: fixtureBytes.length, sha256: sha256(fixtureBytes) };
    const plan = planMeasured({
      source: 'synthetic resident measured artifact',
      width: 600,
      height: 800,
      depth: 400,
      runs: [{
        id: 'r1',
        width: 600,
        levels: [{
          id: 'cab',
          height: 800,
          cabinet: { panelThicknessMm: 16, depthMm: 400, shelfCount: 1, clearHeights: [376, 376] }
        }]
      }]
    });
    const { recipe, compliance } = compileMeasuredDraftRecipe(plan, {
      projectId,
      frontEdgeBand: { thicknessMm: 1 }
    });
    const manifest = prepareMeasuredDraftDirectory({
      outDir,
      plan,
      recipe,
      compliance,
      fixtureBytes,
      expectedFixture,
      expiresMinutes: 30,
      resident: true,
      revision
    });

    // Unconsumed prepared package passes verification (including whitespace reformatted Build-MeasuredDraft.js)
    const prepared = verifyPreparedMeasuredDraft(lab, outDir, revision, { unconsumed: true, expectedFixture });
    assert.equal(prepared.grantSha256, manifest.grantSha256);

    const rawScript = fs.readFileSync(manifest.scriptPath, 'utf8');
    fs.writeFileSync(manifest.scriptPath, rawScript.replace('\n', '\r\n'));
    assert.doesNotThrow(() => verifyPreparedMeasuredDraft(lab, outDir, revision, { unconsumed: true, expectedFixture }));
    fs.writeFileSync(manifest.scriptPath, rawScript);

    // Wrong revision fails closed
    assert.throws(() => verifyPreparedMeasuredDraft(lab, outDir, 'e'.repeat(40), { unconsumed: true, expectedFixture }));

    // Simulate completed native execution artifacts
    fs.writeFileSync(path.join(outDir, 'draft-attempted'), '1', { flag: 'wx' });
    // Now unconsumed check MUST reject!
    assert.throws(() => verifyPreparedMeasuredDraft(lab, outDir, revision, { unconsumed: true, expectedFixture }), /expired or consumed/);

    const outputBytes = Buffer.from('BZ85 verified resident output model');
    const outputFile = { bytes: outputBytes.length, sha256: sha256(outputBytes) };
    fs.writeFileSync(path.join(outDir, 'candidate.b3d'), outputBytes, { flag: 'wx' });
    fs.mkdirSync(path.dirname(manifest.outputPath));
    fs.writeFileSync(manifest.outputPath, outputBytes, { flag: 'wx' });
    const receipt = {
      schemaVersion: 1,
      status: 'MeasuredDraftReopened',
      projectId,
      outputPath: manifest.outputPath,
      file: outputFile,
      totals: recipe.totals,
      anchorRestored: true,
      inspection: exactSnapshotFromRecipe(recipe),
      engineeringApproved: false,
      productionApproved: false,
      manufacturingBlankSizesVerified: false,
      attachmentVerified: false
    };
    fs.writeFileSync(path.join(outDir, 'receipt.json'), JSON.stringify(receipt, null, 2), { flag: 'wx' });

    const verified = verifyMeasuredDraftArtifact(lab, outDir, revision, { expectedFixture });
    assert.equal(verified.measuredId, projectId);
    assert.equal(verified.independentReadbackVerified, true);
    assert.equal(verified.candidateSha256, outputFile.sha256);
    assert.equal(verified.outputSha256, outputFile.sha256);
    assert.equal(verified.engineeringApproved, false);
    assert.equal(verified.productionApproved, false);
    assert.equal(verified.manufacturingBlankSizesVerified, false);
    assert.equal(verified.attachmentVerified, false);

    // Tampered published B3D fails closed
    fs.writeFileSync(manifest.outputPath, Buffer.from('BZ85 tampered published model'));
    assert.throws(() => verifyMeasuredDraftArtifact(lab, outDir, revision, { expectedFixture }), /bytes differ/);
    fs.writeFileSync(manifest.outputPath, outputBytes);

    // Tampered readback geometry (shifted panel) fails independent readback verification
    const badReceipt = structuredClone(receipt);
    badReceipt.inspection.assemblies[0].panels[0].boundsMaxMm[0] += 5;
    fs.writeFileSync(path.join(outDir, 'receipt.json'), JSON.stringify(badReceipt, null, 2));
    assert.throws(() => verifyMeasuredDraftArtifact(lab, outDir, revision, { expectedFixture }), /Independent measured draft readback failed/);

    // Non-false approval flag fails closed
    const badApproval = structuredClone(receipt);
    badApproval.productionApproved = true;
    fs.writeFileSync(path.join(outDir, 'receipt.json'), JSON.stringify(badApproval, null, 2));
    assert.throws(() => verifyMeasuredDraftArtifact(lab, outDir, revision, { expectedFixture }), /approval boundary/);
    fs.writeFileSync(path.join(outDir, 'receipt.json'), JSON.stringify(receipt, null, 2));

    // Executable token change in Build-MeasuredDraft.js fails closed
    fs.writeFileSync(manifest.scriptPath, rawScript.replace('COORD_EPS = 0.001', 'COORD_EPS = 0.01'));
    assert.throws(() => verifyMeasuredDraftArtifact(lab, outDir, revision, { expectedFixture }), /source token differs/);
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }
});
