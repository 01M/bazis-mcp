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
      '[--panel-materials <JSON>] [--veneer <MM>] [--veneer-material <NAME>] [--band <MM>|--no-band] [--removable-shelf-side-gap <MM> | --shelf-gap <MM>] ' +
      '[--display-names ru] [--display-name-by-panel <JSON>] [--display-name-by-assembly <JSON>] ' +
      '[--group-by-geometry] [--animate] [--front-plus-z|--front-minus-z] [--expires-minutes <1..480>] [--allow-compliance-warnings] [--allow-partial] [--resident]'
    );
  }
  return args;
}
