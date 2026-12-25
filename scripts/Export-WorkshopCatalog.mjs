// Read-only local CLI to extract a private workshop material catalog JSON
// from a local BAZIS Firebird .FDB or XML material export. Keep outputs strictly outside Git.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseFdbMaterialStrings, parseMaterialXmlExport } from './workshop-catalog.mjs';

function parseArgs(argv) {
  const args = { fdb: null, xml: null, out: null };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error('Missing value for ' + flag);
      return argv[++i];
    };
    if (flag === '--fdb') args.fdb = next();
    else if (flag === '--xml') args.xml = next();
    else if (flag === '--out') args.out = next();
    else throw new Error('Unknown argument: ' + flag);
  }
  if ((!args.fdb && !args.xml) || (args.fdb && args.xml) || !args.out) {
    throw new Error('Usage: node scripts/Export-WorkshopCatalog.mjs (--fdb <FILE.fdb> | --xml <FILE.xml>) --out <PRIVATE_OUT.json>');
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const srcPath = path.resolve(args.fdb ?? args.xml);
const outPath = path.resolve(args.out);
const raw = fs.readFileSync(srcPath);
const sourceSha256 = crypto.createHash('sha256').update(raw).digest('hex');

const catalog = args.fdb
  ? parseFdbMaterialStrings(raw, { sourceSha256 })
  : parseMaterialXmlExport(raw.toString('utf8'), { sourceSha256 });

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(catalog, null, 2), 'utf8');

const byKind = {};
for (const m of catalog.materials) byKind[m.kind] = (byKind[m.kind] ?? 0) + 1;

console.log(JSON.stringify({
  status: 'WorkshopCatalogExported',
  sourceMode: catalog.sourceMode,
  sourceSha256,
  outPath,
  materialCount: catalog.materials.length,
  byKind,
  sheetLimitsConfirmed: false,
  engineeringApproved: false,
  productionApproved: false,
  manufacturingBlankSizesVerified: false
}, null, 2));
