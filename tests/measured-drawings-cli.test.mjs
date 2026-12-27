// End-to-end CLI and real stdio MCP tests for ESKD 2D measured drawings.
// Kept separate from tests/measured-drawings.test.mjs so the pure suite runs in
// the source-only mutation sandbox without dist/ or node_modules/.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cliPath = path.join(root, 'scripts', 'Generate-MeasuredDrawings.mjs');
const serverPath = path.join(root, 'dist', 'server.js');

function sampleMeasured() {
  return {
    source: 'synthetic-cli-drawings',
    width: 1000,
    height: 900,
    depth: 420,
    runs: [
      {
        id: 'm1',
        width: 1000,
        levels: [
          {
            id: 'cab',
            height: 900,
            cabinet: {
              panelThicknessMm: 16,
              depthMm: 420,
              plinth: { heightMm: 100, frontInsetMm: 50 },
              back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 12, grooveDepthMm: 8 },
              sections: [
                { id: 'left', openingWidthMm: 476, shelfCount: 1, clearHeights: [376, 376] },
                { id: 'right', openingWidthMm: 476, shelfCount: 2, clearHeights: [245, 245, 246] }
              ]
            }
          }
        ]
      }
    ]
  };
}

test('Generate-MeasuredDrawings.mjs CLI generates verified A3 SVG/HTML/DXF album from measured JSON', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bazis-drawings-cli-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const inputFile = path.join(tmp, 'input.json');
  const titleFile = path.join(tmp, 'title.json');
  const outDir = path.join(tmp, 'out');
  fs.writeFileSync(inputFile, JSON.stringify(sampleMeasured()), 'utf8');
  fs.writeFileSync(titleFile, JSON.stringify({
    company: 'TEST WORKSHOP',
    orderNumber: 'T-2026',
    productName: 'Тумба с пазом и секциями'
  }), 'utf8');

  const res = spawnSync(process.execPath, [
    cliPath,
    '--input', inputFile,
    '--title-block', titleFile,
    '--out', outDir,
    '--paper', 'A3'
  ], { encoding: 'utf8', timeout: 20000 });
  assert.equal(res.status, 0, res.stderr || res.stdout);

  const summary = JSON.parse(res.stdout);
  assert.equal(summary.ok, true, JSON.stringify(summary.issues));
  assert.equal(summary.paperFormat, 'A3');
  assert.equal(summary.labelOverlaps, 0);
  assert.equal(summary.outOfBounds, 0);
  assert.equal(summary.nonStandardScales, 0);
  assert.equal(summary.engineeringApproved, false);
  assert.equal(summary.productionApproved, false);
  assert.equal(summary.manufacturingBlankSizesVerified, false);
  assert.equal(summary.attachmentVerified, false);

  assert.ok(fs.existsSync(path.join(outDir, 'album.html')));
  assert.ok(fs.existsSync(path.join(outDir, 'drawings-report.json')));
  const report = JSON.parse(fs.readFileSync(path.join(outDir, 'drawings-report.json'), 'utf8'));
  assert.equal(report.verification.ok, true);
  for (const sf of report.sheetFiles) {
    assert.ok(fs.existsSync(path.join(outDir, sf.svg)), `Missing SVG ${sf.svg}`);
    assert.ok(fs.existsSync(path.join(outDir, sf.dxf)), `Missing DXF ${sf.dxf}`);
  }
});

test('one shop snapshot controls design admission and stock while an unanimated door retains its limiter', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drawing-shop-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const input = path.join(tmp, 'input.json'), shop = path.join(tmp, 'shop.json');
  const once = path.join(tmp, 'read-once.mjs'), out = path.join(tmp, 'out');
  const measured = sampleMeasured();
  measured.depth = 438;
  measured.runs[0].levels[0].cabinet = { depthMm: 420, panelThicknessMm: 16,
    shelfCount: 0, doors: 'overlay-double16' };
  measured.kinematics = { doorLimiters: { 'm1/cab/door-left': 32.5 } };
  fs.writeFileSync(input, JSON.stringify(measured));
  fs.writeFileSync(shop, JSON.stringify({ sheetSizeMm: [2800,2070], trimMm:0, kerfMm:0, allowedCoreThicknessesMm: [18] }));
  fs.writeFileSync(once, [
    "import fs from 'node:fs';",
    "const read = fs.readFileSync; let calls = 0;",
    "fs.readFileSync = (file, ...args) => {",
    "  if (file === process.env.DRAWING_PROFILE && ++calls > 1) throw Error('Repeated profile read');",
    "  return read(file, ...args);",
    "};"
  ].join('\n'));
  const result = spawnSync(process.execPath, ['--import', pathToFileURL(once).href, cliPath,
    '--input', input, '--shop-profile', shop, '--out', out], {
    env: { ...process.env, DRAWING_PROFILE: shop }, encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 2, result.stderr || result.stdout);
  const report = JSON.parse(fs.readFileSync(path.join(out, 'drawings-report.json'), 'utf8'));
  assert.equal(report.verdict.complianceOk, false);
  assert.equal(report.verification.ok, true, JSON.stringify(report.verification.issues));
  assert.equal(report.cutting.lengthMm, 2800);
  const dxf = fs.readFileSync(path.join(out, report.sheetFiles.find(s => s.kind === 'overview').dxf), 'utf8');
  assert.match(dxf, /\n50\n327\.5\n51\n0\n/);
  assert.match(dxf, /\n50\n180\n51\n290\n/);
});

test('real MCP stdio bazis_generate_measured_drawings produces verified read-only ESKD drawings and optional SVG/DXF', { timeout: 20000 }, async t => {
  const child = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout });
  const pending = new Map();
  lines.on('line', line => {
    const msg = JSON.parse(line);
    const resolve = pending.get(msg.id);
    if (resolve) {
      pending.delete(msg.id);
      resolve(msg);
    }
  });
  let seq = 1;
  const call = (method, params = {}) => new Promise(resolve => {
    const id = seq++;
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

  await call('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'drawings-test', version: '0.1.0' }
  });

  const resp = await call('tools/call', {
    name: 'bazis_generate_measured_drawings',
    arguments: {
      measured: sampleMeasured(),
      paperFormat: 'A3',
      includePanelSheets: true,
      includeSvg: true,
      includeDxf: true
    }
  });
  assert.equal(resp.result.isError ?? false, false, resp.result.content[0].text);
  const out = JSON.parse(resp.result.content[0].text);
  assert.equal(out.ok, true, JSON.stringify(out.verification.issues));
  assert.equal(out.verification.labelOverlaps, 0);
  assert.equal(out.verification.outOfBounds, 0);
  assert.equal(out.engineeringApproved, false);
  assert.equal(out.productionApproved, false);
  assert.equal(out.manufacturingBlankSizesVerified, false);
  assert.equal(out.attachmentVerified, false);
  assert.ok(out.sheets.length >= 6);
  assert.match(out.sheets[0].svg, /^<svg /);
  assert.match(out.sheets[0].dxf, /^0\nSECTION\n2\nHEADER\n/);

  // Passing both recipe and measured must be rejected by Zod schema.
  const bad = await call('tools/call', {
    name: 'bazis_generate_measured_drawings',
    arguments: {
      measured: sampleMeasured(),
      recipe: {}
    }
  });
  assert.equal(bad.result.isError, true);
});
