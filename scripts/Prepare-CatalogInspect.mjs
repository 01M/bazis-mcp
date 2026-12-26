// Prepare a read-only BAZIS Script API 9 catalog hardware inspection bundle
// for 1..16 local .f3d/.fr3d files using an isolated copy of the start model.
// Never commits or saves any B3D; keeps private paths strictly outside Git.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { PINNED_SYNTHETIC_FIXTURE } from './measured-draft-plan.mjs';
import {
  canonical as assertCanonical, findPinnedFixture, readPinnedFixture, localLabPath,
  ensureLocalLab, privateDirectory, readSingleLinkFile, requireLocal
} from './local-files.mjs';
import { emptySeedPin, readEmptySeed } from './empty-seed.mjs';

const GRANT_MARKER = 'const catalogInspectGrant = null; // BAZIS_CATALOG_INSPECT_GRANT';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function bundleCatalogInspectScript(runtimeSource, grant) {
  const normalized = runtimeSource.replace(/\r\n?/g, '\n');
  if (normalized.split(GRANT_MARKER).length !== 2) {
    throw new Error('Missing or ambiguous catalog inspect grant marker.');
  }
  const script = normalized.replace(
    GRANT_MARKER,
    () => `const catalogInspectGrant = ${JSON.stringify(grant)}; // BAZIS_CATALOG_INSPECT_GRANT`
  );
  new vm.Script(script, { filename: 'Inspect-Catalog.js' });
  return { script, scriptSha256: sha256(Buffer.from(script, 'utf8')) };
}

export function prepareCatalogInspectDirectory({
  outDir,
  items,
  fixtureBytes,
  expectedFixture,
  emptySeedBytes,
  expiresMinutes = 480,
  runtimeSource = fs.readFileSync(new URL('../bridge/catalog-inspect-runtime.js', import.meta.url), 'utf8')
}) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 16) {
    throw new Error('Expected 1..16 catalog inspect items.');
  }
  if (!Number.isInteger(expiresMinutes) || expiresMinutes < 1 || expiresMinutes > 480) {
    throw new Error('expiresMinutes must be an integer between 1 and 480.');
  }
  const empty = emptySeedBytes !== undefined;
  let anchor;
  if (empty) {
    if (fixtureBytes !== undefined || expectedFixture !== undefined) throw Error('Conflicting catalog anchor modes.');
    anchor = { emptySeed: emptySeedPin(emptySeedBytes) };
  } else {
    const pin = expectedFixture ?? PINNED_SYNTHETIC_FIXTURE;
    if (!Buffer.isBuffer(fixtureBytes) || fixtureBytes.length !== pin.bytes || sha256(fixtureBytes) !== pin.sha256) {
      throw new Error('Fixture digest mismatch; never substitute a customer B3D.');
    }
    anchor = { fixture: { bytes: pin.bytes, sha256: pin.sha256 } };
  }

  const seen = new Set();
  const pinnedItems = items.map(item => {
    const id = item?.catalogId;
    const filename = item?.filename;
    if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || seen.has(id)) {
      throw new Error('Invalid or duplicate catalogId: ' + String(id));
    }
    seen.add(id);
    if (typeof filename !== 'string' || !/\.(f3d|fr3d)$/i.test(filename)) {
      throw new Error('Invalid local catalog filename for ' + id);
    }
    requireLocal(filename);
    if (empty) privateDirectory(path.dirname(filename));
    const buf = readSingleLinkFile(filename, 64 * 1024 * 1024, { nativeSpelling: empty });
    if (buf.length <= 4) throw new Error('Invalid catalog file state for ' + id);
    return {
      catalogId: id,
      filename,
      bytes: buf.length,
      sha256: sha256(buf),
      probeMode: item.probeMode ?? 'auto',
      ...(item.boxSize ? { boxSize: item.boxSize } : {}),
      ...(item.position ? { position: item.position } : {}),
      ...(item.rotationAngle !== undefined ? { rotationAngle: item.rotationAngle } : {})
    };
  });

  if (empty) {
    const lab = ensureLocalLab();
    outDir ??= path.join(lab, 'catalog-' + crypto.randomUUID().replaceAll('-', ''));
    if (path.dirname(outDir) !== lab || !/^catalog-[a-f0-9]{32}$/.test(path.basename(outDir)) ||
        path.resolve(outDir) !== outDir) throw Error('Expected a direct private catalog-<32hex> directory.');
  }
  const resolvedOut = path.resolve(outDir);
  assertCanonical(path.dirname(resolvedOut));
  fs.mkdirSync(resolvedOut);
  assertCanonical(resolvedOut);

  const startModelPath = path.join(resolvedOut, 'Start-CatalogInspect.b3d');
  const scriptPath = path.join(resolvedOut, 'Inspect-Catalog.js');
  const expiresAt = Date.now() + expiresMinutes * 60 * 1000;
  const grant = {
    schemaVersion: 1,
    mode: 'catalog-inspect',
    runDirectory: resolvedOut,
    startModelPath,
    ...anchor,
    expiresAt,
    items: pinnedItems
  };

  const bundled = bundleCatalogInspectScript(runtimeSource, grant);
  fs.writeFileSync(startModelPath, empty ? emptySeedBytes : fixtureBytes, { flag: 'wx' });
  if (empty && !readSingleLinkFile(startModelPath,anchor.emptySeed.bytes,{exactSize:true}).equals(emptySeedBytes))
    throw Error('Catalog seed copy differs.');
  fs.writeFileSync(scriptPath, bundled.script, { flag: 'wx' });

  const manifest = {
    schemaVersion: 1,
    mode: 'catalog-inspect',
    runDirectory: resolvedOut,
    startModelPath,
    scriptPath,
    scriptSha256: bundled.scriptSha256,
    ...anchor,
    ...(empty ? { grantSha256: sha256(JSON.stringify(grant)) } : {}),
    expiresAt,
    itemCount: pinnedItems.length,
    items: pinnedItems.map(({ catalogId, bytes, sha256: digest, probeMode }) => ({
      catalogId, bytes, sha256: digest, probeMode
    })),
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
  fs.writeFileSync(path.join(resolvedOut, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx' });
  return manifest;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const argv = process.argv.slice(2);
  const args = new Map();
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i], value = argv[i + 1];
    if (!['--items', '--out', '--fixture', '--empty-seed', '--expires-minutes'].includes(flag) || args.has(flag)) {
      throw new Error('Unknown or repeated argument: ' + flag);
    }
    if (!value?.trim() || value.startsWith('--')) throw Error('Missing value for ' + flag);
    args.set(flag, value);
  }
  const itemsPath = args.get('--items'), outDir = args.get('--out');
  const fixturePath = args.get('--fixture'), seed = args.get('--empty-seed');
  if (seed && fixturePath) throw Error('Conflicting catalog anchor modes.');
  if (!itemsPath || (!seed && !outDir)) {
    throw new Error('Usage: node scripts/Prepare-CatalogInspect.mjs --items <ITEMS_JSON> (--empty-seed <B3D> | --out <NEW_PRIVATE_DIR> [--fixture <B3D>]) [--expires-minutes 480]');
  }
  const file = path.resolve(itemsPath);
  if (seed) privateDirectory(path.dirname(file));
  const data = seed ? readSingleLinkFile(file, 1024 * 1024) : fs.readFileSync(file);
  const items = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, ''));
  const manifest = prepareCatalogInspectDirectory({
    outDir,
    items,
    ...(seed ? { emptySeedBytes: readEmptySeed(seed) } : {
      fixtureBytes: fixturePath ? readPinnedFixture(fixturePath, PINNED_SYNTHETIC_FIXTURE)
        : findPinnedFixture(localLabPath(), PINNED_SYNTHETIC_FIXTURE)
    }),
    expiresMinutes: Number(args.get('--expires-minutes') ?? 480)
  });
  console.log(JSON.stringify(manifest, null, 2));
}
