// Prepare a standalone, syntax-verified native BAZIS Script API 9 draft from
// any measured-design JSON and optional private shop ProductionProfile JSON.
// Use a private copy of an explicit empty seed or the legacy pinned fixture.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import { planMeasured } from './measured-design.mjs';
import { compilePanelLab } from './panel-lab.mjs';
import {
  PINNED_SYNTHETIC_FIXTURE,
  compileMeasuredDraftRecipe
} from './measured-draft-plan.mjs';
import { prepareMeasuredDraftDirectory, requireMeasuredMaterials } from './measured-draft-bundle.mjs';
import { currentCleanRevision } from './product-worker-bundle.mjs';
import { validateRecipeMaterialsAgainstCatalog } from './workshop-catalog.mjs';
import { findPinnedFixture, readPinnedFixture, localLabPath, ensureLocalLab } from './local-files.mjs';
import { readEmptySeed } from './empty-seed.mjs';
import { parseMeasuredDraftArgs } from './measured-draft-args.mjs';

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8').replace(/^\uFEFF/, ''));
}

export function compileMeasuredInput(input,options) {
  const plan = planMeasured(input,options);
  // Retain the effective external drill grid for independent package replay.
  if (options?.joinery) {
    const donors=groups=>JSON.stringify(groups.filter(g=>g.donor));
    if (plan.joinery && donors(plan.joinery)!==donors(options.joinery))
      throw Error('External joinery differs from planned donor groups');
    plan.joinery=options.joinery;
  }
  return {plan,...compileMeasuredDraftRecipe(plan,options)};
}

export function prepareMeasuredArgs(argv, readRevision=currentCleanRevision) {
  const args = parseMeasuredDraftArgs(argv);
  const shopProfile = args.shopProfile ? readJson(args.shopProfile) : null;
  const emptySeedBytes = args.emptySeed ? readEmptySeed(args.emptySeed) : undefined;
  let outDir = args.out;
  let projectId = 'measured-' + crypto.randomUUID().replaceAll('-', '');
  let revision = null;
  if (args.resident || args.emptySeed) {
    revision = readRevision({includeUntracked:Boolean(args.emptySeed)});
    const labDir = args.emptySeed ? ensureLocalLab() : localLabPath();
    if (outDir) {
      const resolved = path.resolve(outDir);
      const base = path.basename(resolved);
      if (path.dirname(resolved).toLowerCase() !== labDir.toLowerCase() || !/^measured-[a-f0-9]{32}$/.test(base) ||
          (args.emptySeed && outDir !== resolved)) {
        throw new Error('Resident or empty-seed --out must be a direct LOCALAPPDATA\\BazisMcpLab\\measured-<32hex> child.');
      }
      projectId = base;
      outDir = resolved;
    } else {
      outDir = path.join(labDir, projectId);
    }
  }
  const lab = args.panelLab ? compilePanelLab(projectId) : null;

  const veneerOption = args.veneer !== null
    ? {
        frontMm: args.veneer,
        backMm: args.veneer,
        ...(args.veneerMaterial ? { material: args.veneerMaterial } : {})
      }
    : null;

  const frontEdgeBandOption = args.noBand
    ? null
    : {
        thicknessMm: args.band,
        ...(args.bandMaterial ? { material: args.bandMaterial } : {})
      };

  const options = {
    projectId,
    ...(args.material ? { materialName: args.material } : {}),
    ...(args.panelMaterials ? { materialByPanel: readJson(args.panelMaterials) } : {}),
    ...(args.joinery ? { joinery: readJson(args.joinery) } : {}),
    frontEdgeBand: frontEdgeBandOption,
    veneer: veneerOption,
    removableShelfSideGapMm: args.shelfGap,
    ...(args.groupByGeometry ? { comparePanelNames: false } : {}),
    ...(args.displayNames ? { displayNames: args.displayNames } : {}),
    ...(args.displayNameByPanel ? { displayNameByPanel: readJson(args.displayNameByPanel) } : {}),
    ...(args.displayNameByAssembly ? { displayNameByAssembly: readJson(args.displayNameByAssembly) } : {}),
    ...(args.animate ? { animateOpenings: true } : {}),
    frontFacing: args.frontFacing,
    shopProfile
  };
  if (args.emptySeed && !lab) requireMeasuredMaterials(options);
  const { plan, recipe, compliance, kinematics } = lab ?? compileMeasuredInput(readJson(args.input), options);

  const fixtureBytes = args.emptySeed ? undefined : args.fixture === null
    ? findPinnedFixture(localLabPath(), PINNED_SYNTHETIC_FIXTURE) : readPinnedFixture(args.fixture, PINNED_SYNTHETIC_FIXTURE);
  const materialCatalogReport = args.materialCatalog
    ? validateRecipeMaterialsAgainstCatalog(recipe, readJson(args.materialCatalog))
    : null;
  const manifest = prepareMeasuredDraftDirectory({
    outDir,
    catalogManifest: args.catalogManifest ? readJson(args.catalogManifest) : [],
    plan,
    recipe,
    compliance,
    kinematics: kinematics ?? null,
    materialCatalogReport,
    fixtureBytes,
    emptySeedBytes,
    expiresMinutes: args.expiresMinutes,
    complianceOverride: args.allowComplianceWarnings,
    allowPartial: args.allowPartial,
    resident: args.resident,
    revision
  });

  return manifest;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(prepareMeasuredArgs(process.argv.slice(2)), null, 2));
}
