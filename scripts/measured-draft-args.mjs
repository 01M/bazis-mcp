import {isDeepStrictEqual as equal} from 'node:util';
import {validateObservation} from './order-revision.mjs';

// A local order supplies design intent only. The caller owns the target,
// execution mode, seed, fittings manifest and lifetime of every new package.
const compilerKeys = new Set([
  'projectId','preset','shopProfile','materialCatalog','materialName','materialByPanel',
  'joinery','frontEdgeBand','veneerByPanel','veneer','doorVeneer','drawerVeneer','removableShelfSideGapMm',
  'comparePanelNames','displayNames','displayNameByPanel','displayNameByAssembly','designationPrefix',
  'animateOpenings','kinematics','frontFacing','panelCurves','mitreCuts','complianceExtras'
]);

export function validateOrderInput(order, shopProfile, {revision, materialCatalog} = {}) {
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!record(order) || !record(shopProfile)) throw Error('Expected order and shop profile objects.');
  const {catalogVersion, shopProfileVersion, ...metadata} = order;
  for (const version of [catalogVersion, shopProfileVersion]) {
    if (typeof version !== 'string' || !version || version.trim() !== version || version.length > 160)
      throw Error('Expected catalog and shop profile versions.');
  }
  // No release exists yet. The evidence slots must remain unpopulated.
  const empty = {catalog:null, shopProfile:null, recipe:null, receipt:null, b3d:null, xml:null, album:null};
  if (Object.keys(empty).some(key => Object.hasOwn(metadata, key))) throw Error('Unexpected order evidence.');
  validateObservation({...metadata, ...empty});
  if (revision !== undefined && order.codeRevision !== revision) throw Error('Measured code revision differs.');
  const {measured, options = {}} = order.intent;
  if (Object.keys(order.intent).some(key => key !== 'measured' && key !== 'options') ||
      !record(options) || Object.keys(options).some(key => !compilerKeys.has(key)))
    throw Error('Expected measured intent and compiler options only.');
  for (const key of ['comparePanelNames','animateOpenings']) {
    if (Object.hasOwn(options,key) && typeof options[key] !== 'boolean')
      throw Error('Expected a boolean for '+key);
  }
  if (measured.orderScope !== undefined && measured.orderScope !== 'full-order')
    throw Error('A real order requires full-order scope.');
  if (Object.hasOwn(options, 'shopProfile') && !equal(options.shopProfile, shopProfile))
    throw Error('Intent shop profile differs.');
  if (Object.hasOwn(options, 'materialCatalog') && materialCatalog !== undefined && !equal(options.materialCatalog, materialCatalog))
    throw Error('Intent catalog differs.');
  return options;
}

export function parseMeasuredDraftArgs(argv) {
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
    shelfGap: undefined,
    expiresMinutes: 60,
    groupByGeometry: false,
    animate: false,
    allowPartial: false,
    allowComplianceWarnings: false,
    resident: false
  };

  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] === '--shelf-gap' ? '--removable-shelf-side-gap' : argv[i];
    if (seen.has(flag)) throw Error('Duplicate option: ' + flag);
    seen.add(flag);
    const next = () => {
      if (!argv[i+1]?.trim() || argv[i+1].startsWith('--')) throw new Error('Missing value for ' + flag);
      return argv[++i];
    };
    switch (flag) {
      case '--panel-lab': args.panelLab = true; break;
      case '--input': args.input = next(); break;
      case '--order': args.order = next(); break;
      case '--out': args.out = next(); break;
      case '--catalog-manifest': args.catalogManifest = next(); break;
      case '--material-catalog': args.materialCatalog = next(); break;
      case '--joinery': args.joinery = next(); break;
      case '--shop-profile': args.shopProfile = next(); break;
      case '--fixture': args.fixture = next(); break;
      case '--empty-seed': args.emptySeed = next(); break;
      case '--material': args.material = next(); break;
      case '--panel-materials': args.panelMaterials = next(); break;
      case '--veneer-by-panel': args.veneerByPanel = next(); break;
      case '--veneer': args.veneer = Number(next()); break;
      case '--veneer-material': args.veneerMaterial = next(); break;
      case '--band': args.band = Number(next()); break;
      case '--band-material': args.bandMaterial = next(); break;
      case '--no-band': args.noBand = true; break;
      case '--removable-shelf-side-gap': args.shelfGap = Number(next()); break;
      case '--expires-minutes': args.expiresMinutes = Number(next()); break;
      case '--group-by-geometry': args.groupByGeometry = true; break;
      case '--display-names':
        args.displayNames = next();
        if (args.displayNames !== 'ru') throw Error('Expected --display-names ru');
        break;
      case '--display-name-by-panel': args.displayNameByPanel = next(); break;
      case '--display-name-by-assembly': args.displayNameByAssembly = next(); break;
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
  if (args.veneerByPanel && (!args.input || args.panelLab || args.order || args.veneer !== null || args.veneerMaterial))
    throw Error('--veneer-by-panel requires --input and conflicts with --veneer / --veneer-material.');
  if (args.order) {
    const allowed = ['--order','--shop-profile','--empty-seed','--catalog-manifest',
      '--material-catalog','--out','--expires-minutes','--resident'];
    if (!args.shopProfile || !args.emptySeed || [...seen].some(flag => !allowed.includes(flag)))
      throw Error('--order requires --shop-profile and --empty-seed, without design overrides.');
  }
  if (args.emptySeed && args.fixture) throw Error('Choose one start document.');
  if ((seen.has('--front-minus-z') && seen.has('--front-plus-z')) ||
      (args.noBand && (seen.has('--band') || args.bandMaterial)) ||
      (args.veneerMaterial && args.veneer === null) || (args.panelMaterials && args.material))
    throw Error('Conflicting facing, material or finish options.');
  if (args.panelLab && [...seen].some(flag=>!['--panel-lab','--out','--empty-seed','--fixture','--expires-minutes','--resident'].includes(flag)))
    throw Error('Panel lab accepts only --out, --empty-seed or --fixture, --expires-minutes and --resident');
  if (args.emptySeed && !seen.has('--band')) args.band = undefined;
  if ((!args.input && !args.panelLab && !args.order) || (!args.out && !args.resident && !args.emptySeed)) {
    throw new Error(
      'Usage: node scripts/Prepare-MeasuredDraft.mjs --order <ORDER_JSON> --shop-profile <SHOP_JSON> --empty-seed <B3D> ' +
      '[--material-catalog <JSON>] [--catalog-manifest <JSON>] [--out <NEW_PRIVATE_DIR>] [--resident] [--expires-minutes <N>]\n' +
      'Or: node scripts/Prepare-MeasuredDraft.mjs (--input <MEASURED_JSON> | --panel-lab) (--empty-seed <B3D> | --out <NEW_PRIVATE_DIR> | --resident) ' +
      '[--shop-profile <SHOP_JSON>] [--catalog-manifest <CATALOG_JSON>] [--fixture <PINNED_FIXTURE_B3D>] [--material <NAME>] ' +
      '[--panel-materials <JSON>] [--veneer-by-panel <JSON> | --veneer <MM> [--veneer-material <NAME>]] [--band <MM>|--no-band] [--removable-shelf-side-gap <MM> | --shelf-gap <MM>] ' +
      '[--display-names ru] [--display-name-by-panel <JSON>] [--display-name-by-assembly <JSON>] ' +
      '[--group-by-geometry] [--animate] [--front-plus-z|--front-minus-z] [--expires-minutes <1..480>] [--allow-compliance-warnings] [--allow-partial] [--resident]'
    );
  }
  return args;
}
