// Read-only independent verifier for resident-mode measured drafts:
// reconstructs the trusted bundle from the current checkout, verifies exact
// SHA-256 / AST formatting, pinned synthetic fixture, catalog pins, candidate
// and published B3D bytes, and independent measured readback semantics.
import fs from 'node:fs';
import path from 'node:path';
import { check, canonical, read, same, hash, fileEvidence } from './local-preparation.mjs';
import { verifyFormatting } from './resident-source-evidence.mjs';
import { equivalent } from './reference-plan.mjs';
import {
  MEASURED_IDENTITY_KEY,
  PINNED_SYNTHETIC_FIXTURE,
  validateMeasuredDraftRecipe,
  verifyMeasuredDraftReadback
} from './measured-draft-plan.mjs';
import {
  bundleMeasuredDraftScript,
  loadMeasuredDraftSources
} from './measured-draft-bundle.mjs';

const UNCONSUMED_MARKERS = [
  'draft-attempted',
  'host-claimed',
  'host-request.json',
  'host-native-complete.json',
  'host-measured-acceptance.json',
  'host-measured-rejected.json',
  'host-complete.json',
  'resident-result.json',
  'receipt.json',
  'failure.json',
  'candidate.b3d',
  'export'
];

export function verifyPreparedMeasuredDraft(
  lab,
  dir,
  revision,
  { unconsumed = false, expectedFixture = PINNED_SYNTHETIC_FIXTURE } = {}
) {
  const id = path.basename(dir);
  check(same(path.dirname(dir), lab) && /^measured-[a-f0-9]{32}$/.test(id),
    'Wrong resident measured draft directory.');
  canonical(lab);
  canonical(dir);

  const readJson = (f, max = 128 * 1024 * 1024) =>
    JSON.parse(read(f, max, { singleLink: true }).toString('utf8'));
  const manifest = readJson(path.join(dir, 'manifest.json'));
  check(
    manifest.schemaVersion === 1 &&
    manifest.resident === true &&
    manifest.revision === revision &&
    manifest.projectId === id &&
    same(manifest.runDirectory, dir) &&
    same(manifest.startModelPath, path.join(dir, 'Start-MeasuredDraft.b3d')) &&
    same(manifest.scriptPath, path.join(dir, 'Build-MeasuredDraft.js')) &&
    same(manifest.outputPath, path.join(dir, 'export', `${id}.b3d`)) &&
    Number.isSafeInteger(manifest.expiresAt) &&
    /^[a-f0-9]{64}$/.test(manifest.grantSha256 ?? '') &&
    manifest.engineeringApproved === false &&
    manifest.productionApproved === false &&
    manifest.manufacturingBlankSizesVerified === false &&
    manifest.attachmentVerified === false,
    'Wrong measured draft manifest or checkout.'
  );

  const grantBytes = read(path.join(dir, 'measured-grant.json'), 128 * 1024 * 1024, { singleLink: true });
  const grantSha256 = hash(grantBytes);
  check(grantSha256 === manifest.grantSha256, 'Measured draft grant digest differs.');
  const grant = JSON.parse(grantBytes.toString('utf8'));
  check(
    grant.schemaVersion === 1 &&
    grant.mode === 'measured-carcass-draft' &&
    grant.identityKey === MEASURED_IDENTITY_KEY &&
    same(grant.runDirectory, dir) &&
    same(grant.startModelPath, manifest.startModelPath) &&
    same(grant.outputPath, manifest.outputPath) &&
    grant.expiresAt === manifest.expiresAt &&
    grant.recipe?.projectId === id &&
    equivalent(grant.fixture, expectedFixture) &&
    equivalent(manifest.fixture, expectedFixture),
    'Measured draft grant identity or fixture pin differs.'
  );
  validateMeasuredDraftRecipe(grant.recipe);

  const startData = read(grant.startModelPath, 64 * 1024 * 1024, { singleLink: true });
  check(startData.subarray(0, 4).toString('ascii') === 'BZ85' && equivalent(fileEvidence(startData), expectedFixture),
    'Pinned synthetic fixture bytes differ.');

  if (grant.recipe.fittings) {
    check(Array.isArray(grant.catalog) && grant.catalog.length === new Set(grant.recipe.fittings.map(f => f.catalogId)).size,
      'Measured draft catalog inventory differs.');
    const pinById = new Map(grant.recipe.fittings.map(f => [f.catalogId, f.sha256]));
    for (const item of grant.catalog) {
      check(pinById.get(item.catalogId) === item.sha256, 'Measured draft catalog digest differs from recipe.');
      const catBytes = read(item.filename, 64 * 1024 * 1024, { singleLink: true });
      check(equivalent(fileEvidence(catBytes), { bytes: item.bytes, sha256: item.sha256 }),
        'Pinned catalog file bytes differ.');
    }
  } else {
    check(grant.catalog === undefined, 'Unexpected catalog entries for fitting-free draft.');
  }

  const rebuilt = bundleMeasuredDraftScript({ ...loadMeasuredDraftSources(), grant });
  check(
    rebuilt.implementationSha256 === manifest.implementationSha256 &&
    rebuilt.scriptSha256 === manifest.scriptSha256,
    'Trusted measured draft reconstruction differs.'
  );
  const expectedScript = Buffer.from(rebuilt.script, 'utf8');
  const actualScript = read(manifest.scriptPath, 16 * 1024 * 1024, { singleLink: true });
  if (!expectedScript.equals(actualScript)) {
    verifyFormatting(expectedScript, actualScript);
  }

  if (unconsumed) {
    check(
      grant.expiresAt > Date.now() &&
      grant.expiresAt <= Date.now() + 3600000 &&
      !UNCONSUMED_MARKERS.some(name => fs.existsSync(path.join(dir, name))),
      'Measured draft expired or consumed.'
    );
  }

  return { manifest, grant, grantSha256 };
}

export function verifyMeasuredDraftArtifact(
  lab,
  dir,
  revision,
  { expectedFixture = PINNED_SYNTHETIC_FIXTURE } = {}
) {
  const { manifest, grant, grantSha256 } = verifyPreparedMeasuredDraft(lab, dir, revision, {
    unconsumed: false,
    expectedFixture
  });
  const id = manifest.projectId;
  check(read(path.join(dir, 'draft-attempted'), 16, { singleLink: true }).toString('utf8') === '1',
    'Missing exclusive measured draft attempt marker.');

  const receiptPath = path.join(dir, 'receipt.json');
  const candidatePath = path.join(dir, 'candidate.b3d');
  const outputPath = grant.outputPath;

  const receiptBytes = read(receiptPath, 256 * 1024 * 1024, { singleLink: true });
  const receipt = JSON.parse(receiptBytes.toString('utf8'));
  check(
    receipt.schemaVersion === 1 &&
    receipt.status === 'MeasuredDraftReopened' &&
    receipt.projectId === id &&
    same(receipt.outputPath, outputPath) &&
    receipt.anchorRestored === true &&
    receipt.engineeringApproved === false &&
    receipt.productionApproved === false &&
    receipt.manufacturingBlankSizesVerified === false &&
    receipt.attachmentVerified === false,
    'Measured draft receipt status or approval boundary invalid.'
  );

  const verdict = verifyMeasuredDraftReadback(grant.recipe, receipt.inspection);
  check(verdict.ok === true,
    'Independent measured draft readback failed: ' + JSON.stringify(verdict.issues.slice(0, 5)));

  const candidateBytes = read(candidatePath, 64 * 1024 * 1024, { singleLink: true });
  const outputBytes = read(outputPath, 64 * 1024 * 1024, { singleLink: true });
  check(
    candidateBytes.subarray(0, 4).toString('ascii') === 'BZ85' &&
    outputBytes.subarray(0, 4).toString('ascii') === 'BZ85' &&
    candidateBytes.equals(outputBytes) &&
    equivalent(fileEvidence(candidateBytes), receipt.file) &&
    equivalent(fileEvidence(outputBytes), receipt.file),
    'Measured draft candidate or published B3D bytes differ from receipt.'
  );

  check(
    read(receiptPath, 256 * 1024 * 1024, { singleLink: true }).equals(receiptBytes) &&
    read(candidatePath, 64 * 1024 * 1024, { singleLink: true }).equals(candidateBytes) &&
    read(outputPath, 64 * 1024 * 1024, { singleLink: true }).equals(outputBytes),
    'Measured draft evidence changed during verification.'
  );

  return {
    measuredId: id,
    revision,
    grantSha256,
    receiptSha256: hash(receiptBytes),
    candidateSha256: hash(candidateBytes),
    outputSha256: hash(outputBytes),
    panels: grant.recipe.totals.panels,
    bands: grant.recipe.totals.bands,
    fittings: grant.recipe.totals.fittings ?? 0,
    independentReadbackVerified: true,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
}
