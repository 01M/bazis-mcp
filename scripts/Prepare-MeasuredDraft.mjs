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

function parseArgs(argv) {
  const args = {
    input: null,
    out: null,
    shopProfile: null,
    catalogManifest: null,
    materialCatalog: null,
    joinery: null,
    fixture: null,
    material: null,
    veneer: null,
    veneerMaterial: null,
    band: 1,
    bandMaterial: null,
    noBand: false,
    shelfGap: 0,
    expiresMinutes: 60,
    groupByGeometry: false,
    animate: false,
    allowPartial: false,
    allowComplianceWarnings: false,
    resident: false
  };

  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (seen.has(flag)) throw Error('Duplicate option: ' + flag);
    seen.add(flag);
    const next = () => {
      if (!argv[i+1]?.trim() || argv[i+1].startsWith('--')) throw new Error('Missing value for ' + flag);
      return argv[++i];
    };
    switch (flag) {
      case '--panel-lab': args.panelLab = true; break;
      case '--input': args.input = next(); break;
      case '--out': args.out = next(); break;
      case '--catalog-manifest': args.catalogManifest = next(); break;
      case '--material-catalog': args.materialCatalog = next(); break;
      case '--joinery': args.joinery = next(); break;
      case '--shop-profile': args.shopProfile = next(); break;
      case '--fixture': args.fixture = next(); break;
      case '--empty-seed': args.emptySeed = next(); break;
      case '--material': args.material = next(); break;
      case '--panel-materials': args.panelMaterials = next(); break;
      case '--veneer': args.veneer = Number(next()); break;
      case '--veneer-material': args.veneerMaterial = next(); break;
      case '--band': args.band = Number(next()); break;
      case '--band-material': args.bandMaterial = next(); break;
      case '--no-band': args.noBand = true; break;
      case '--shelf-gap': args.shelfGap = Number(next()); break;
      case '--expires-minutes': args.expiresMinutes = Number(next()); break;
      case '--group-by-geometry': args.groupByGeometry = true; break;
      case '--animate': args.animate = true; break;
      case '--front-plus-z': args.frontFacing = '+Z'; break;
      case '--front-minus-z': args.frontFacing = '-Z'; break;
      case '--allow-partial': args.allowPartial = true; break;
      case '--allow-compliance-warnings': args.allowComplianceWarnings = true; break;
      case '--resident': args.resident = true; break;
      default:
        throw new Error('Unknown argument: ' + flag);
    }
  }
  if (args.emptySeed && args.fixture) throw Error('Choose one start document.');
  if ((seen.has('--front-minus-z') && seen.has('--front-plus-z')) ||
      (args.noBand && (seen.has('--band') || args.bandMaterial)) ||
      (args.veneerMaterial && args.veneer === null) || (args.panelMaterials && args.material))
    throw Error('Conflicting facing, material or finish options.');
  if (args.panelLab && [...seen].some(flag=>!['--panel-lab','--out','--empty-seed','--fixture','--expires-minutes','--resident'].includes(flag)))
    throw Error('Panel lab accepts only --out, --empty-seed or --fixture, --expires-minutes and --resident');
  if (args.emptySeed && !seen.has('--band')) args.band = undefined;
  if ((!args.input && !args.panelLab) || (!args.out && !args.resident && !args.emptySeed)) {
    throw new Error(
      'Usage: node scripts/Prepare-MeasuredDraft.mjs (--input <MEASURED_JSON> | --panel-lab) (--empty-seed <B3D> | --out <NEW_PRIVATE_DIR> | --resident) ' +
      '[--shop-profile <SHOP_JSON>] [--catalog-manifest <CATALOG_JSON>] [--fixture <PINNED_FIXTURE_B3D>] [--material <NAME>] ' +
      '[--panel-materials <JSON>] [--veneer <MM>] [--veneer-material <NAME>] [--band <MM>|--no-band] [--shelf-gap <MM>] ' +
      '[--group-by-geometry] [--animate] [--front-plus-z|--front-minus-z] [--expires-minutes <1..480>] [--allow-compliance-warnings] [--allow-partial] [--resident]'
    );
  }
  return args;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8').replace(/^\uFEFF/, ''));
}

export function compileMeasuredInput(input,options) {
  const plan = planMeasured(input,options);
  return {plan,...compileMeasuredDraftRecipe(plan,options)};
}

export function prepareMeasuredArgs(argv, readRevision=currentCleanRevision) {
  const args = parseArgs(argv);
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
