import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProductionRules, ProductionRulesError } from '../dist/production-rules.js';

const root = fileURLToPath(new URL('../', import.meta.url));

test('checkProductionRules runs GOST, shop profile and mirrored bevel checks through one source of truth', async () => {
  const report = await checkProductionRules({
    project: {
      overallDimensions: [{ id: 'width', nominalMm: 2400, actualMm: 2402 }],
      openingGaps: [{ id: 'door-left', kind: 'door', gapMm: 2.0 }],
      compartments: [{ id: 'wardrobe', type: 'long-clothing', depthMm: 560, railToBottomMm: 1400 }],
      drawingScales: ['1:25'],
      panels: [{ id: 'side-left', lengthMm: 2400, widthMm: 580, coreMm: 16, frontVeneerMm: 0.5, backVeneerMm: 0.5 }]
    },
    shopProfile: {
      allowedCoreThicknessesMm: [16, 18, 22],
      maxSheetLengthMm: 2800,
      maxSheetWidthMm: 2070
    },
    mirroredBevels: [
      {
        first: { id: 'trim-bottom', artPos: '29', frontFace: 0, bevelHigh: true },
        second: { id: 'trim-top', artPos: '33', frontFace: 1, bevelHigh: false }
      }
    ]
  });
  assert.equal(report.ok, true);
  assert.deepEqual(report.gostIssues, []);
  assert.deepEqual(report.shopIssues, []);
  assert.deepEqual(report.mirroredBevelIssues, []);
  assert.equal(report.productionApproved, false);
  assert.equal(report.engineeringApproved, false);

  const failing = await checkProductionRules({
    project: {
      openingGaps: [{ id: 'drawer-1', kind: 'inset-drawer', gapMm: 2.0 }],
      drawingScales: ['1:8']
    },
    mirroredBevels: [
      {
        first: { id: 'trim-bottom', artPos: '29', frontFace: 0, bevelHigh: true },
        second: { id: 'trim-top', artPos: '29', frontFace: 0, bevelHigh: false }
      }
    ]
  });
  assert.equal(failing.ok, false);
  assert.equal(failing.gostIssues.length, 2);
  assert.equal(failing.mirroredBevelIssues.length, 2);
  assert.ok(failing.unverified.includes('SHOP_PROFILE_NOT_CONFIGURED'));

  await assert.rejects(
    checkProductionRules({
      project: {},
      mirroredBevels: [
        {
          first: { id: 'a', artPos: '1', frontFace: 0, bevelHigh: true },
          second: { id: 'b', artPos: '2', frontFace: 1, bevelHigh: true }
        }
      ]
    }),
    ProductionRulesError
  );
});

test('Inspect-Measured CLI writes compliance-report.json with and without an optional shop profile', () => {
  const work = mkdtempSync(join(tmpdir(), 'bazis-measured-cli-'));
  try {
    const inputPath = join(work, 'input.json');
    const profilePath = join(work, 'shop-profile.json');
    writeFileSync(inputPath, JSON.stringify({
      source: 'synthetic cli check',
      width: 1000,
      height: 800,
      depth: 400,
      runs: [{
        id: 'main',
        width: 1000,
        levels: [{
          id: 'body',
          height: 800,
          cabinet: { panelThicknessMm: 16, shelfCount: 1, depthMm: 380 }
        }]
      }]
    }));
    writeFileSync(profilePath, JSON.stringify({
      allowedCoreThicknessesMm: [16, 18],
      maxSheetLengthMm: 2800,
      maxSheetWidthMm: 2070,
      maxUnsupportedShelfSpanMm: { '16': 800 }
    }));

    const outDefault = join(work, 'out-default');
    execFileSync(process.execPath, [join(root, 'scripts/Inspect-Measured.mjs'), inputPath, outDefault], { cwd: root });
    const defaultReport = JSON.parse(readFileSync(join(outDefault, 'compliance-report.json'), 'utf8'));
    assert.equal(defaultReport.ok, true);
    assert.equal(defaultReport.derivedPanels, 5);
    assert.equal(defaultReport.derivedShelves, 1);
    assert.ok(defaultReport.unverified.includes('SHOP_PROFILE_NOT_CONFIGURED'));
    assert.equal(defaultReport.productionApproved, false);

    const outWithShop = join(work, 'out-shop');
    execFileSync(process.execPath, [join(root, 'scripts/Inspect-Measured.mjs'), inputPath, outWithShop, profilePath], { cwd: root });
    const shopReport = JSON.parse(readFileSync(join(outWithShop, 'compliance-report.json'), 'utf8'));
    assert.equal(shopReport.ok, false);
    assert.ok(shopReport.shopIssues.some(i => i.code === 'UNSUPPORTED_SHELF_SPAN_EXCEEDED'));
    assert.equal(shopReport.productionApproved, false);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
