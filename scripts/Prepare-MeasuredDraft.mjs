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
import { findPinnedFixture, readPinnedFixture, localLabPath, ensureLocalLab,
  readSingleLinkFile, requireLocal, privateDirectory } from './local-files.mjs';
import { readEmptySeed } from './empty-seed.mjs';
import { parseMeasuredDraftArgs, validateOrderInput } from './measured-draft-args.mjs';

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8').replace(/^\uFEFF/, ''));
}

export function readOrderJson(filePath, maxMiB = 16) {
  const file = path.resolve(filePath);
  requireLocal(file);
  privateDirectory(path.dirname(file));
  return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(readSingleLinkFile(file, maxMiB * 1024 * 1024)));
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

// Preview and preparation compile the same passport intent. Only the local
// caller may choose the new project ID, even when reusing an earlier edit.
export function compileOrderInput(order, shopProfile, projectId, {revision, materialCatalog} = {}) {
  const input = validateOrderInput(order, shopProfile, {revision, materialCatalog});
  const options = {...input, shopProfile, projectId};
  const compiled = compileMeasuredInput(order.intent.measured, options);
  const catalog = materialCatalog === undefined ? options.materialCatalog : materialCatalog;
  const materialCatalogReport = catalog === undefined ? null : validateRecipeMaterialsAgainstCatalog(compiled.recipe, catalog);
  return {...compiled, options, materialCatalogReport};
}

function readPanelVeneers(file) {
  if (path.extname(file).toLowerCase() !== '.json') throw Error('Expected veneer JSON file.');
  const map = readOrderJson(file);
  const fields = ['material','faceVisibility','edgeMaterial','textureOrientation','materialWidthMm',
    'frontMm','backMm','veneerHiddenFacesApproved'];
  if (!map || typeof map !== 'object' || Array.isArray(map) || !Object.keys(map).length ||
      Object.entries(map).some(([id,row])=>!id.trim() || !row?.faceVisibility ||
        typeof row.material !== 'string' || !row.material.trim() || Object.keys(row).some(k=>!fields.includes(k))))
    throw Error('Invalid panel veneer map.');
  return map;
}

export function compileDraftArgs(args, projectId, shopProfile, revision) {
  if (args.order) {
    const compiled = compileOrderInput(readOrderJson(args.order), shopProfile, projectId, {
      revision, materialCatalog: args.materialCatalog ? readOrderJson(args.materialCatalog, 512) : undefined
    });
    requireMeasuredMaterials(compiled.options);
    if (compiled.materialCatalogReport?.materialCatalogVerified !== true)
      throw Error('An exact workshop material catalog match is required for --order.');
    return compiled;
  }
  if (args.panelLab) return compilePanelLab(projectId);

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
    ...(args.veneerByPanel ? {veneerByPanel:readPanelVeneers(args.veneerByPanel)} : {veneer:veneerOption}),
    removableShelfSideGapMm: args.shelfGap,
    ...(args.groupByGeometry ? { comparePanelNames: false } : {}),
    ...(args.displayNames ? { displayNames: args.displayNames } : {}),
    ...(args.displayNameByPanel ? { displayNameByPanel: readJson(args.displayNameByPanel) } : {}),
    ...(args.displayNameByAssembly ? { displayNameByAssembly: readJson(args.displayNameByAssembly) } : {}),
    ...(args.animate ? { animateOpenings: true } : {}),
    frontFacing: args.frontFacing,
    shopProfile
  };
  if (args.emptySeed) requireMeasuredMaterials(options);
  return compileMeasuredInput(readJson(args.input), options);
}

export function prepareMeasuredArgs(argv, readRevision=currentCleanRevision) {
  const args = parseMeasuredDraftArgs(argv);
  const read = args.order ? readOrderJson : readJson;
  const shopProfile = args.shopProfile ? read(args.shopProfile) : null;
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
  const compiled = compileDraftArgs(args, projectId, shopProfile, revision);
  const { plan, recipe, compliance, kinematics } = compiled;

  const fixtureBytes = args.emptySeed ? undefined : args.fixture === null
    ? findPinnedFixture(localLabPath(), PINNED_SYNTHETIC_FIXTURE) : readPinnedFixture(args.fixture, PINNED_SYNTHETIC_FIXTURE);
  const materialCatalogReport = args.order ? compiled.materialCatalogReport : args.materialCatalog
    ? validateRecipeMaterialsAgainstCatalog(recipe, readJson(args.materialCatalog))
    : null;
  const manifest = prepareMeasuredDraftDirectory({
    outDir,
    catalogManifest: args.catalogManifest ? read(args.catalogManifest) : [],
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
