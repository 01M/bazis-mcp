// Prepare a read-only BAZIS Script API 9 catalog hardware inspection bundle
// for 1..16 local .f3d/.fr3d files using the pinned synthetic fixture.
// Never commits or saves any B3D; keeps private paths strictly outside Git.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { PINNED_SYNTHETIC_FIXTURE } from './measured-draft-plan.mjs';

const GRANT_MARKER = 'const catalogInspectGrant = null; // BAZIS_CATALOG_INSPECT_GRANT';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function assertCanonical(target) {
  const resolved = path.resolve(target);
  if (!path.isAbsolute(target) || resolved.toLowerCase() !== target.toLowerCase()) {
    throw new Error('Noncanonical path: ' + target);
  }
  for (let cursor = target; ; cursor = path.dirname(cursor)) {
    if (fs.lstatSync(cursor).isSymbolicLink()) {
      throw new Error('Symlink or junction in path: ' + cursor);
    }
    if (path.dirname(cursor) === cursor) break;
  }
  if (fs.realpathSync(target).toLowerCase() !== target.toLowerCase()) {
    throw new Error('Noncanonical realpath: ' + target);
  }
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
  expectedFixture = PINNED_SYNTHETIC_FIXTURE,
  expiresMinutes = 480,
  runtimeSource = fs.readFileSync(new URL('../bridge/catalog-inspect-runtime.js', import.meta.url), 'utf8')
}) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 16) {
    throw new Error('Expected 1..16 catalog inspect items.');
  }
  if (!Number.isInteger(expiresMinutes) || expiresMinutes < 1 || expiresMinutes > 480) {
    throw new Error('expiresMinutes must be an integer between 1 and 480.');
  }
  const actualFixture = { bytes: fixtureBytes.length, sha256: sha256(fixtureBytes) };
  if (actualFixture.bytes !== expectedFixture.bytes || actualFixture.sha256 !== expectedFixture.sha256) {
    throw new Error('Fixture digest mismatch; never substitute a customer B3D.');
  }

  const seen = new Set();
  const pinnedItems = items.map(item => {
    const id = item?.catalogId;
    const filename = item?.filename;
    if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || seen.has(id)) {
      throw new Error('Invalid or duplicate catalogId: ' + String(id));
    }
    seen.add(id);
    if (typeof filename !== 'string' || !path.isAbsolute(filename) || !/\.(f3d|fr3d)$/i.test(filename) ||
        /^[/\\]{2}/.test(filename) || filename.slice(2).includes(':')) {
      throw new Error('Invalid local catalog filename for ' + id);
    }
    assertCanonical(filename);
    const st = fs.statSync(filename);
    if (!st.isFile() || st.nlink !== 1 || st.size <= 4 || st.size > 64 * 1024 * 1024) {
      throw new Error('Invalid catalog file state for ' + id);
    }
    const buf = fs.readFileSync(filename);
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
    fixture: actualFixture,
    expiresAt,
    items: pinnedItems
  };

  const bundled = bundleCatalogInspectScript(runtimeSource, grant);
  fs.writeFileSync(startModelPath, fixtureBytes, { flag: 'wx' });
  fs.writeFileSync(scriptPath, bundled.script, { flag: 'wx' });

  const manifest = {
    schemaVersion: 1,
    mode: 'catalog-inspect',
    runDirectory: resolvedOut,
    startModelPath,
    scriptPath,
    scriptSha256: bundled.scriptSha256,
    fixture: actualFixture,
    expiresAt,
    itemCount: pinnedItems.length,
    items: pinnedItems.map(({ catalogId, bytes, sha256: digest, probeMode }) => ({
      catalogId, bytes, sha256: digest, probeMode
    })),
    engineeringApproved: false,
    productionApproved: false
  };
  fs.writeFileSync(path.join(resolvedOut, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx' });
  return manifest;
}

function findFixture(explicitPath) {
  if (explicitPath) return fs.readFileSync(path.resolve(explicitPath));
  const lab = path.join(process.env.LOCALAPPDATA ?? '', 'BazisMcpLab');
  for (const entry of fs.readdirSync(lab, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^cabinet-[a-f0-9]{32}$/i.test(entry.name)) continue;
    const p = path.join(lab, entry.name, 'model.b3d');
    if (!fs.existsSync(p)) continue;
    const buf = fs.readFileSync(p);
    if (buf.length === PINNED_SYNTHETIC_FIXTURE.bytes && sha256(buf) === PINNED_SYNTHETIC_FIXTURE.sha256) return buf;
  }
  throw new Error('Pinned synthetic fixture not found; pass --fixture.');
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const argv = process.argv.slice(2);
  let itemsPath = null, outDir = null, fixturePath = null, expiresMinutes = 480;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--items') itemsPath = argv[++i];
    else if (argv[i] === '--out') outDir = argv[++i];
    else if (argv[i] === '--fixture') fixturePath = argv[++i];
    else if (argv[i] === '--expires-minutes') expiresMinutes = Number(argv[++i]);
    else throw new Error('Unknown argument: ' + argv[i]);
  }
  if (!itemsPath || !outDir) {
    throw new Error('Usage: node scripts/Prepare-CatalogInspect.mjs --items <ITEMS_JSON> --out <NEW_PRIVATE_DIR> [--fixture <B3D>] [--expires-minutes 480]');
  }
  const items = JSON.parse(fs.readFileSync(path.resolve(itemsPath), 'utf8').replace(/^\uFEFF/, ''));
  const manifest = prepareCatalogInspectDirectory({
    outDir,
    items,
    fixtureBytes: findFixture(fixturePath),
    expiresMinutes
  });
  console.log(JSON.stringify(manifest, null, 2));
}
