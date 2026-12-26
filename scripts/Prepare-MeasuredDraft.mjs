// Prepare a standalone, syntax-verified native BAZIS Script API 9 draft from
// any measured-design JSON and optional private shop ProductionProfile JSON.
// Uses ONLY the exact pinned synthetic fixture as an isolated initial document;
// never reads or modifies customer B3D models.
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
import { prepareMeasuredDraftDirectory } from './measured-draft-bundle.mjs';
import { currentCleanRevision } from './product-worker-bundle.mjs';
import { validateRecipeMaterialsAgainstCatalog } from './workshop-catalog.mjs';
import { findPinnedFixture, readPinnedFixture, localLabPath } from './local-files.mjs';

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

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error('Missing value for ' + flag);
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
  if(args.panelLab && argv.some((s,i)=>!['--panel-lab','--out','--fixture','--expires-minutes','--resident'].includes(s)
      && !['--out','--fixture','--expires-minutes'].includes(argv[i-1])))
    throw Error('Panel lab accepts only --out, --fixture, --expires-minutes and --resident');
  if ((!args.input && !args.panelLab) || (!args.out && !args.resident)) {
    throw new Error(
      'Usage: node scripts/Prepare-MeasuredDraft.mjs (--input <MEASURED_JSON> | --panel-lab) (--out <NEW_PRIVATE_DIR> | --resident) ' +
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

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = parseArgs(process.argv.slice(2));
  const shopProfile = args.shopProfile ? readJson(args.shopProfile) : null;
  let outDir = args.out;
  let projectId = 'measured-' + crypto.randomUUID().replaceAll('-', '');
  let revision = null;
  if (args.resident) {
    const labDir = localLabPath();
    if (outDir) {
      const resolved = path.resolve(outDir);
      const base = path.basename(resolved);
      if (path.dirname(resolved).toLowerCase() !== labDir.toLowerCase() || !/^measured-[a-f0-9]{32}$/.test(base)) {
        throw new Error('Resident --out must be a direct LOCALAPPDATA\\BazisMcpLab\\measured-<32hex> child.');
      }
      projectId = base;
      outDir = resolved;
    } else {
      outDir = path.join(labDir, projectId);
    }
    revision = currentCleanRevision();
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

  const { plan, recipe, compliance, kinematics } = lab ?? compileMeasuredInput(readJson(args.input), {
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
  });

  const fixtureBytes = args.fixture === null ? findPinnedFixture(localLabPath(), PINNED_SYNTHETIC_FIXTURE)
    : readPinnedFixture(args.fixture, PINNED_SYNTHETIC_FIXTURE);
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
    expectedFixture: PINNED_SYNTHETIC_FIXTURE,
    expiresMinutes: args.expiresMinutes,
    complianceOverride: args.allowComplianceWarnings,
    allowPartial: args.allowPartial,
    resident: args.resident,
    revision
  });

  console.log(JSON.stringify(manifest, null, 2));
}
