import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { checker } from '../fixtures/synthetic.mjs';

const require = createRequire(import.meta.url);
const script = await readFile(new URL('../bridge/bazis-bridge.js', import.meta.url), 'utf8');
const marker = 'const localGrant = null; // BAZIS_LOCAL_GRANT';
const sha256 = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
const local = 'C:\\Users\\test\\AppData\\Local';
const filename = local + '\\BazisMcpLab\\write-' + 'a'.repeat(32) + '\\model.b3d';
const now = 1800000000000;
const grant = { filename, sha256, scope: 'create-pair-preview', expiresAt: now + 600000 };

function baseline() {
  const panel = {
    UID: 107, kind: 'panel', Name: 'Тестовая панель', Designation: 'LAB.01.001',
    ArtPos: '', MaterialName: 'МДФ тестовый 16 мм\rLAB-MDF16', Thickness: 16,
    Bent: false, TextureOrientation: 0, IsAssemblyUnit: false,
    Position: { x: 0, y: 0, z: 0 }, GSize: { x: 600, y: 400, z: 16.5 },
    GabMin: { x: 0, y: 0, z: 0 }, GabMax: { x: 600, y: 400, z: 16.5 },
    Contour: { Count: 4 }, Butts: { Count: 0 }, Cuts: { Count: 0 }, Plastics: { Count: 1 }
  };
  return { Count: 2, Objects: [
    { UID: 105, kind: 'dimensionalFrame', Name: 'Габаритная рамка' },
    { UID: 106, kind: 'block', Name: 'BAZIS Lab', List: true, Count: 1, Objects: [panel] }
  ] };
}

// Synthetic filesystem and digest: tests the preflight decisions, not native
// B3D parsing or Windows filesystem enforcement. No live port is opened.
function launch(opts = {}) {
  const logs = [];
  let started = false;
  const crypto = require('crypto');
  const model = baseline();
  opts.change?.(model);
  const context = {
    Buffer, TextDecoder, setTimeout, clearTimeout,
    Date: { now: () => now },
    process: { platform: 'win32', env: { LOCALAPPDATA: local }, hrtime: process.hrtime },
    console: { log: x => logs.push(x), error: x => logs.push(x) },
    currentFileData: { filename: opts.filename ?? filename, model },
    objectTypeChecker: checker,
    apiVersion: { GetRealScriptApiVersion: () => 9 },
    execution: { ContinueExecution() {}, CancelExecution() {} },
    require(name) {
      if (name === 'fs') return {
        readFileSync: p => p === filename ? Buffer.alloc(31158) : 'a'.repeat(64),
        lstatSync: p => ({ isSymbolicLink: () => opts.link === p }),
        realpathSync: p => opts.realpath ?? p,
        statSync: () => ({ isFile: () => true, size: 31158, nlink: opts.nlink ?? 1 })
      };
      if (name === 'crypto') return {
        ...crypto, createHash: () => ({ update() { return this; }, digest: () => opts.digest ?? sha256 })
      };
      if (name === 'http') return { createServer() {
        started = true;
        return { once() {}, setTimeout() {}, listen(_opts, cb) { cb(); } };
      } };
      return require(name);
    }
  };
  const source = opts.default ? script : script.replace(marker, () =>
    'const localGrant = ' + JSON.stringify({ ...grant, ...opts.grant }) + '; // BAZIS_LOCAL_GRANT');
  try {
    runInNewContext(source, context);
    return { started, logs };
  } catch (error) {
    return { started, logs, error: error.message };
  }
}

test('ordinary bridge remains read-only without any grant or preflight', () => {
  const result = launch({ default: true, filename: 'C:\\other.b3d', digest: 'bad' });
  assert.equal(result.started, true);
  assert.ok(!result.logs.some(x => x.includes('preflight passed')));
});

test('prepared grant permits only successful preflight, not mutation', () => {
  const result = launch();
  assert.equal(result.started, true);
  assert.ok(result.logs.includes('Local write-lab preflight passed; mutations remain disabled.'));
});

test('invalid laboratory grants fail before listening', () => {
  for (const opts of [
    { grant: { expiresAt: now - 1 } },
    { grant: { expiresAt: now + 900001 } },
    { grant: { scope: 'arbitrary-write' } },
    { grant: { sha256: '0'.repeat(64) } },
    { filename: 'C:\\other.b3d' },
    { link: filename },
    { realpath: 'C:\\other.b3d' },
    { nlink: 2 },
    { digest: '0'.repeat(64) },
    { change: model => { model.Objects[1].Objects[0].Name = 'Changed'; } },
    { change: model => { model.Objects[1].Objects[0].GSize.x = 601; } }
  ]) {
    const result = launch(opts);
    assert.equal(result.started, false, JSON.stringify(opts));
    assert.match(result.error, /preflight rejected/);
  }
});
