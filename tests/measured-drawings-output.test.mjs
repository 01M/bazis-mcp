// Real --recipe publication, runnable without dist, Zod, BAZIS or an MCP server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { property } from '../fixtures/property.mjs';
import { compileMeasuredDraftRecipe } from '../scripts/measured-draft-plan.mjs';
import { generateMeasuredDrawingsDirectory } from '../scripts/Generate-MeasuredDrawings.mjs';

const cli = fileURLToPath(new URL('../scripts/Generate-MeasuredDrawings.mjs', import.meta.url));

function temporary(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'drawing-output-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function compile(status) {
  const side = { panelId: 'side-left', faceSizeMm: [360,800,16], ownerOriginMm: [16,0,0],
    localX: [0,0,1], localY: [0,1,0], localZ: [-1,0,0], worldMinMm: [0,0,0],
    worldMaxMm: [16,800,360], frontPlaneZ: 0 };
  return compileMeasuredDraftRecipe({
    source: 'synthetic drawing', width: 600, height: 800, depth: 360,
    transfer: [{ id: 'one/cab', spec: { widthMm: 600, heightMm: 800, depthMm: 360, panelThicknessMm: 16 },
      layout: { blockOriginMm: [0,0,0], placements: [side] } }],
    unresolved: status === 'partial' ? ['two/other'] : [],
    constraints: status === 'blocked' ? [{ id: 'one/cab/check/x', status: 'overrun' }] : []
  }).recipe;
}

test('drawing CLI keeps negative project and sheet results distinct in JSON and exit status', t => {
  const root = temporary(t);
  const title = path.join(root, 'long-title.json');
  const shop = path.join(root, 'profile.json');
  fs.writeFileSync(title, JSON.stringify({ productName: 'W'.repeat(500) }));
  fs.writeFileSync(shop, JSON.stringify({ sheetSizeMm: [2750,1830], trimMm:0, kerfMm:0 }));
  for (const [status, badTitle] of [['partial',false],['blocked',false],['complete',true],['complete',false]]) {
    const recipe = compile(status);
    const target = path.join(root, status + badTitle);
    const input = target + '.json';
    fs.writeFileSync(input, JSON.stringify(recipe));
    const result = spawnSync(process.execPath, [cli, '--recipe', input, '--out', target, '--shop-profile', shop,
      ...(badTitle ? ['--title-block', title] : [])], { encoding: 'utf8', timeout: 10000 });
    const expected = status === 'complete' && !badTitle;
    assert.equal(result.status, expected ? 0 : 2, result.stderr);
    const summary = JSON.parse(result.stdout);
    const report = JSON.parse(fs.readFileSync(path.join(target, 'drawings-report.json'), 'utf8'));
    assert.deepEqual(summary.verification, report.verification);
    assert.equal(report.cutting.lengthMm, 2750);
    assert.equal(fs.existsSync(path.join(target,'workshop.json')),expected);
    if (expected) {
      assert.equal(report.workshopFile,'workshop.json');
      const rows=JSON.parse(fs.readFileSync(path.join(target,'workshop.json'),'utf8'));
      assert.equal(rows.projectId,recipe.projectId);
      assert.equal(rows.panels[0].identity,recipe.assemblies[0].panels[0].identity);
      assert.equal(rows.productionApproved,false);
      assert.equal(rows.total.sheetCount,1);
    }
    for (const data of [summary, report]) {
      assert.equal(data.ok, expected);
      assert.deepEqual(data.verdict, recipe.verdict);
      assert.equal(data.verification.ok, !badTitle);
      assert.equal(data.productionApproved, false);
    }
    assert.ok(fs.existsSync(path.join(target, report.albumHtml)));
    assert.ok(report.sheetFiles.every(f => fs.existsSync(path.join(target, f.svg))));
  }
});

test('an incomplete stock profile publishes neither sheet maps nor utilization in workshop.json', t => {
  const outDir=path.join(temporary(t),'missing-kerf');
  const report=generateMeasuredDrawingsDirectory({recipe:compile('complete'),outDir,
    shopProfile:{sheetSizeMm:[2750,1830],trimMm:0},includePdf:false});
  assert.equal(report.ok,true);
  assert.equal(report.cutting,null);
  assert.ok(report.sheetFiles.every(s=>!['cutting','cut-list'].includes(s.kind)));
  const workshop=JSON.parse(fs.readFileSync(path.join(outDir,'workshop.json'),'utf8'));
  assert.equal(workshop.total,null);
  assert.deepEqual(workshop.sheets,[]);
  assert.equal(workshop.panels.length,1);
});

test('a drawing revision cannot overwrite an existing destination or reuse its sheets', t => {
  const root = temporary(t);
  const recipe = compile('complete'), outDir = path.join(root, 'first');
  const empty = path.join(root, 'empty');
  fs.mkdirSync(empty);
  assert.throws(() => generateMeasuredDrawingsDirectory({ recipe, outDir: empty }), /new output directory/);
  assert.deepEqual(fs.readdirSync(empty), []);
  const first = generateMeasuredDrawingsDirectory({ recipe, outDir });
  const original = fs.readFileSync(path.join(outDir, 'drawings-report.json'));
  assert.throws(() => generateMeasuredDrawingsDirectory({ recipe: compile('partial'), outDir, includeDxf: false }),
    /new output directory/);
  assert.deepEqual(fs.readFileSync(path.join(outDir, 'drawings-report.json')), original);
  assert.ok(fs.existsSync(path.join(outDir, first.sheetFiles[0].dxf)));
  let seq = 0;
  property('drawing-output-reuse', 8, ({ pick }) => {
    const dest = path.join(root, 'existing-' + seq++);
    fs.mkdirSync(dest);
    const file = pick([null, 'album.html', 'sheets', 'dxf', 'drawings-report.json']);
    if (file) fs.writeFileSync(path.join(dest, file), 'earlier');
    assert.throws(() => generateMeasuredDrawingsDirectory({ recipe, outDir: dest }), /new output directory/);
    assert.deepEqual(fs.readdirSync(dest), file ? [file] : []);
    if (file) assert.equal(fs.readFileSync(path.join(dest, file), 'utf8'), 'earlier');
  });
});

test('exclusive drawing writes leave no partial album after a late conflict', t => {
  const root = temporary(t), outDir = path.join(root, 'new');
  const write = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (file, data, options) => {
    if (path.basename(file) === 'drawings-report.json') write(file, 'interrupted');
    return write(file, data, options);
  });
  assert.throws(() => generateMeasuredDrawingsDirectory({ recipe: compile('complete'), outDir }), { code: 'EEXIST' });
  assert.deepEqual(fs.readdirSync(root), []);
});
