import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { property } from '../fixtures/property.mjs';
import {
  bundleCatalogInspectScript,
  prepareCatalogInspectDirectory
} from '../scripts/Prepare-CatalogInspect.mjs';

const vec = (x, y, z) => ({ x, y, z });
const arr = v => [v.x, v.y, v.z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

test('read-only catalog inspector probes local .f3d/.fr3d assets without saving B3D and restores pinned anchor', () => {
  exerciseInspector(false);
});

test('catalog empty seed binds the private CLI copy and checks zero roots and bytes on entry and restore', () => {
  exerciseInspector(true);
  exerciseInspector(true, 'roots');
  exerciseInspector(true, 'beforeLoad');
  exerciseInspector(true, 'bytes');
});

function exerciseInspector(empty, restoreFault) {
  const tmpDir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bazis-cat-inspect-')));
  try {
    const fixtureBytes = Buffer.from(empty ? 'BZ85 empty scratch document' : 'BZ85 synthetic pinned catalog-inspect fixture');
    const fixturePin = {
      bytes: fixtureBytes.length,
      sha256: crypto.createHash('sha256').update(fixtureBytes).digest('hex')
    };
    const flipperFile = path.join(tmpDir, 'flipper.fr3d');
    const tipOnFile = path.join(tmpDir, 'tipon.f3d');
    const kpushFile = path.join(tmpDir, 'kpush.f3d');
    fs.writeFileSync(flipperFile, Buffer.from('FR3D FLIPPER mock bytes'));
    fs.writeFileSync(tipOnFile, Buffer.from('F3D TIP-ON faceEdge mock bytes'));
    fs.writeFileSync(kpushFile, Buffer.from('F3D KPUSH face mock bytes'));

    const items = [
      { catalogId: 'flipper', filename: flipperFile, probeMode: 'shelfSupport' },
      { catalogId: 'flipper_r', filename: flipperFile, probeMode: 'shelfSupportRight' },
      { catalogId: 'tipon_edge', filename: tipOnFile, probeMode: 'auto' },
      { catalogId: 'tipon_single', filename: tipOnFile, probeMode: 'faceEdgeSingle' },
      { catalogId: 'kpush', filename: kpushFile, probeMode: 'ejectorEdge' },
      { catalogId: 'conn_bot', filename: flipperFile, probeMode: 'connectorBottom' },
      { catalogId: 'conn_top_r', filename: flipperFile, probeMode: 'connectorTopRight' },
      { catalogId: 'face_conn_br', filename: kpushFile, probeMode: 'faceConnectorBottomRight' }
    ];
    const seedPath = path.join(tmpDir, 'empty-seed.b3d');
    let manifest;
    if (empty) {
      const itemsPath = path.join(tmpDir, 'items.json');
      fs.writeFileSync(itemsPath, JSON.stringify(items));
      fs.writeFileSync(seedPath, fixtureBytes);
      const cli = fileURLToPath(new URL('../scripts/Prepare-CatalogInspect.mjs', import.meta.url));
      const run = (...args) => execFileSync(process.execPath, [cli, '--items', itemsPath, '--empty-seed', seedPath, ...args],
        { env: { ...process.env, LOCALAPPDATA: tmpDir }, encoding: 'utf8', stdio: 'pipe' });
      assert.equal(fs.existsSync(path.join(tmpDir, 'BazisMcpLab')), false);
      manifest = JSON.parse(run());
      if (!restoreFault) {
        assert.throws(() => run('--fixture', seedPath), /Conflicting catalog anchor/);
        assert.throws(() => prepareCatalogInspectDirectory({ items, fixtureBytes, emptySeedBytes: fixtureBytes }), /Conflicting/);
        assert.throws(() => run('--out', path.join(tmpDir, 'outside')), /direct private/);
        assert.equal(fs.existsSync(path.join(tmpDir, 'outside')), false);
      }
      assert.equal(path.dirname(manifest.runDirectory), path.join(tmpDir, 'BazisMcpLab'));
      assert.match(path.basename(manifest.runDirectory), /^catalog-[a-f0-9]{32}$/);
      assert.deepEqual(manifest.emptySeed, fixturePin);
      assert.ok(!Object.hasOwn(manifest, 'fixture'));
      assert.deepEqual(fs.readFileSync(manifest.startModelPath), fixtureBytes);
    } else {
      manifest = prepareCatalogInspectDirectory({
        outDir: path.join(tmpDir, 'run'), items, fixtureBytes, expectedFixture: fixturePin, expiresMinutes: 120
      });
    }
    const outDir = manifest.runDirectory;

    assert.equal(manifest.itemCount, 8);
    assert.equal(manifest.engineeringApproved, false);
    assert.equal(manifest.productionApproved, false);
    assert.ok(fs.existsSync(manifest.scriptPath));
    assert.ok(fs.existsSync(manifest.startModelPath));

    const runtimeSource = fs.readFileSync(new URL('../bridge/catalog-inspect-runtime.js', import.meta.url), 'utf8');
    const preparedScript = fs.readFileSync(manifest.scriptPath, 'utf8');
    const grant = empty ? JSON.parse(/const catalogInspectGrant = (.*); \/\/ BAZIS_CATALOG_INSPECT_GRANT/.exec(preparedScript)[1]) : {
      schemaVersion: 1,
      mode: 'catalog-inspect',
      runDirectory: outDir,
      startModelPath: manifest.startModelPath,
      fixture: fixturePin,
      expiresAt: Date.now() + 60000,
      items: [
        { catalogId: 'flipper', filename: flipperFile, bytes: fs.statSync(flipperFile).size, sha256: manifest.items[0].sha256, probeMode: 'shelfSupport' },
        { catalogId: 'flipper_r', filename: flipperFile, bytes: fs.statSync(flipperFile).size, sha256: manifest.items[1].sha256, probeMode: 'shelfSupportRight' },
        { catalogId: 'tipon_edge', filename: tipOnFile, bytes: fs.statSync(tipOnFile).size, sha256: manifest.items[2].sha256, probeMode: 'auto' },
        { catalogId: 'tipon_single', filename: tipOnFile, bytes: fs.statSync(tipOnFile).size, sha256: manifest.items[3].sha256, probeMode: 'faceEdgeSingle' },
        { catalogId: 'kpush', filename: kpushFile, bytes: fs.statSync(kpushFile).size, sha256: manifest.items[4].sha256, probeMode: 'ejectorEdge' },
        { catalogId: 'conn_bot', filename: flipperFile, bytes: fs.statSync(flipperFile).size, sha256: manifest.items[5].sha256, probeMode: 'connectorBottom' },
        { catalogId: 'conn_top_r', filename: flipperFile, bytes: fs.statSync(flipperFile).size, sha256: manifest.items[6].sha256, probeMode: 'connectorTopRight' },
        { catalogId: 'face_conn_br', filename: kpushFile, bytes: fs.statSync(kpushFile).size, sha256: manifest.items[7].sha256, probeMode: 'faceConnectorBottomRight' }
      ]
    };

    const bundled = bundleCatalogInspectScript(runtimeSource, null);
    let nextUid = 500;
    let activeThickness = 16;
    const datumMode = { face: 1, faceFace: 2, faceButt: 3, faceEdge: 4, box: 6 };
    const mountCalls = [];
    let savedAny = false;
    let committedAny = false;
    let loads = 0, deletes = 0;

    function makeFixtureModel() {
      const root = { kind: 'model', Objects: [], get Count() { return this.Objects.length; } };
      if (empty) return root;
      root.Objects.push({ kind: 'frame', UID: 105, List: false, Name: 'Габаритная рамка' });
      root.Objects.push({
        kind: 'block', UID: 106, List: true, Name: 'BAZIS Lab',
        Objects: [{ kind: 'panel', UID: 107, List: false, Name: 'Тестовая панель' }],
        get Count() { return this.Objects.length; }
      });
      return root;
    }

    const doc = { filename: manifest.startModelPath, model: makeFixtureModel() };
    const ctx = {
      require: name => {
        if (name === 'fs') return fs;
        if (name === 'path') return path;
        if (name === 'crypto') return crypto;
        throw new Error('Unexpected require: ' + name);
      },
      process: { platform: 'win32', env: { LOCALAPPDATA: tmpDir } },
      console,
      Date,
      Math,
      Map,
      Set,
      Array,
      JSON,
      Object,
      Number,
      String,
      Boolean,
      Error,
      apiVersion: { GetRealScriptApiVersion: () => 9 },
      geometry3d: { VectorMake: (x, y, z) => vec(x, y, z) },
      currentFileData: doc,
      objectTypeChecker: {
        ObjectIsLimits: o => o?.kind === 'frame',
        ObjectIsBlock: o => o?.kind === 'block',
        ObjectIsPanel: o => o?.kind === 'panel',
        ObjectIsFastener: o => o?.kind === 'fastener'
      },
      materialData: { SetupActiveMaterial(_n, t) { activeThickness = t; } },
      objects3d: {
        PanelOrientation: { front: 0 },
        NewPanel(w, h, _o, owner) {
          const p = {
            kind: 'panel', UID: nextUid++, List: false, Name: '', Position: vec(0, 0, 0),
            thickness: activeThickness,
            axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
            Orient(z, y) { this.axes = [cross(arr(y), arr(z)), arr(y), arr(z)]; },
            Build() {
              const pts = [];
              const orig = arr(this.Position);
              for (const lx of [0, w]) for (const ly of [0, h]) for (const lz of [0, this.thickness]) {
                pts.push([0, 1, 2].map(k => orig[k] + lx * this.axes[0][k] + ly * this.axes[1][k] + lz * this.axes[2][k]));
              }
              this.GabMin = vec(...[0, 1, 2].map(k => Math.min(...pts.map(pt => pt[k]))));
              this.GabMax = vec(...[0, 1, 2].map(k => Math.max(...pts.map(pt => pt[k]))));
            },
            ToGlobal(v) { return vec(...add(arr(this.Position), arr(v))); }
          };
          owner.Objects.push(p);
          return p;
        },
        DeleteObject(o) {
          deletes++;
          if (restoreFault === 'beforeLoad' && deletes === items.length) {
            fs.writeFileSync(manifest.startModelPath, changedBytes(4, 1));
          }
          const i = doc.model.Objects.indexOf(o);
          if (i >= 0) doc.model.Objects.splice(i, 1);
        }
      },
      fastenerOperations: {
        datumMode,
        CreateFurnitureInfo(filename) {
          const lower = filename.toLowerCase();
          const dm = lower.endsWith('flipper.fr3d') ? datumMode.faceFace
            : lower.endsWith('tipon.f3d') ? datumMode.faceEdge : datumMode.face;
          return { FileName: filename, FindDatumMode: () => dm };
        },
        MountFurniture(info, params) {
          const pos = arr(params.position);
          const dm = info.FindDatumMode();
          mountCalls.push({ dm, p1: params.panel1?.Name ?? null, p2: params.panel2?.Name ?? null, pos });
          if (dm === datumMode.faceFace) {
            const c1 = {
              kind: 'fastener', UID: nextUid++, List: false, Name: 'FLIPPER Шток',
              Holes: { Count: 1, Items: [{ Position: vec(0, 7, 0), Direction: vec(-1, 0, 0), Diameter: 5, Depth: 9, DrillMode: 0 }] },
              TriCount: () => 40,
              ToGlobal: v => vec(...add(pos, arr(v)))
            };
            const c2 = {
              kind: 'fastener', UID: nextUid++, List: false, Name: 'FLIPPER Корпус',
              Holes: { Count: 1, Items: [{ Position: vec(6.5, 0, 0), Direction: vec(0, 1, 0), Diameter: 15, Depth: 12, DrillMode: 2 }] },
              TriCount: () => 88,
              ToGlobal: v => vec(...add(pos, arr(v)))
            };
            const asm = {
              kind: 'furnAsm', UID: nextUid++, List: true, Name: 'FLIPPER + шток евровинт',
              DatumMode: datumMode.faceFace,
              Objects: [c1, c2], get Count() { return this.Objects.length; },
              GabMin: vec(...pos), GabMax: vec(...add(pos, [15, 15, 15]))
            };
            params.furnOwner.Objects.push(asm);
            return asm;
          }
          const rigid = {
            kind: 'fastener', UID: nextUid++, List: false, Name: dm === datumMode.faceEdge ? 'TIP-ON 956A1002' : 'K-PUSH 57004020IJ',
            DatumMode: dm,
            Holes: { Count: 1, Items: [{ Position: vec(0, 0, 0), Direction: vec(0, 0, -1), Diameter: 10, Depth: dm === datumMode.faceEdge ? 76 : 50, DrillMode: 2 }] },
            TriCount: () => 64,
            ToGlobal: v => vec(...add(pos, arr(v))),
            GabMin: vec(...pos), GabMax: vec(...add(pos, [10, 10, 76]))
          };
          params.furnOwner.Objects.push(rigid);
          return rigid;
        },
        NewHoleDrilling() {
          const bodies = [], fasters = [];
          return {
            AddBody(b) { bodies.push(b); },
            AddFastener(f) { fasters.push(f); },
            DrillHoles() {},
            Bodies: {
              FindBodyInfo(b) {
                const items = [];
                for (const f of fasters) {
                  for (const h of f.Holes.Items) {
                    const hit = (f.Name.includes('Шток') && (b.Name === 'rig-side-left' || b.Name === 'rig-side-right')) ||
                      (f.Name.includes('Корпус') && b.Name === 'rig-shelf') ||
                      ((f.Name.includes('TIP-ON') || f.Name.includes('K-PUSH')) && b.Name === 'rig-bottom');
                    if (hit) {
                      items.push({
                        Fastener: f, Body: b,
                        Position: f.ToGlobal(h.Position),
                        Direction: h.Direction,
                        Diameter: h.Diameter, Depth: h.Depth, DrillMode: h.DrillMode === 0 ? 2 : h.DrillMode
                      });
                    }
                  }
                }
                return items.length ? { Holes: { Count: items.length, Items: items } } : null;
              }
            }
          };
        }
      },
      historyOperations: { CommitCurrentChanges() { committedAny = true; } },
      modelIOOperations: {
        SaveModelToFile() { savedAny = true; },
        LoadModelFromFile(fp) {
          loads++;
          assert.equal(fp, manifest.startModelPath);
          doc.filename = fp;
          doc.model = makeFixtureModel();
          if (restoreFault === 'roots') doc.model.Objects.push({ kind: 'frame', UID: 105 });
          if (restoreFault === 'bytes') fs.writeFileSync(fp, changedBytes(fixtureBytes.length - 1, 1));
          return true;
        }
      }
    };

    function changedBytes(offset, mask) {
      const bad = Buffer.from(fixtureBytes);
      bad[offset] ^= mask;
      return bad;
    }

    vm.runInNewContext(bundled.script, ctx, { filename: 'Inspect-Catalog.js' });
    if (empty && !restoreFault) {
      ctx[Symbol.for('bazis-mcp.resident-host')] = {};
      assert.throws(() => ctx.runCatalogInspect(grant), /resident host/);
      delete ctx[Symbol.for('bazis-mcp.resident-host')];
      assert.throws(() => ctx.runCatalogInspect({ ...grant, fixture: fixturePin }), /one catalog anchor/);
      assert.throws(() => ctx.runCatalogInspect({ ...grant, startModelPath: seedPath }), /private catalog path/);
      assert.throws(() => ctx.runCatalogInspect({ ...grant, runDirectory: path.join(tmpDir, path.basename(outDir)) }), /private catalog path/);
      assert.throws(() => ctx.runCatalogInspect({ ...grant, expiresAt: Date.now() + 10000 }), /manifest or grant/);
      const manifestPath = path.join(outDir, 'manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, fixture: fixturePin }));
      assert.throws(() => ctx.runCatalogInspect(grant), /manifest or grant/);
      const bad = changedBytes(0, 128);
      const invalid = { ...grant, emptySeed: { bytes: bad.length, sha256: crypto.createHash('sha256').update(bad).digest('hex') } };
      fs.writeFileSync(manifest.startModelPath, bad);
      fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, emptySeed: invalid.emptySeed,
        grantSha256: crypto.createHash('sha256').update(JSON.stringify(invalid)).digest('hex') }));
      assert.throws(() => ctx.runCatalogInspect(invalid), /seed header/);
      fs.writeFileSync(manifest.startModelPath, fixtureBytes);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest));
      doc.model.Objects.push({ UID: 107, kind: 'panel', visible: false });
      assert.throws(() => ctx.runCatalogInspect(grant), /zero root/);
      property('catalog-empty-seed', 12, r => {
        doc.model.Objects = Array.from({ length: r.int(1, 9) }, () => ({
          UID: r.int(1, 9999), kind: r.pick(['frame', 'panel', 'block']), visible: r.pick([false, true])
        }));
        assert.throws(() => ctx.runCatalogInspect(grant), /zero root/);
        doc.model.Objects = [];
        fs.writeFileSync(manifest.startModelPath, changedBytes(r.int(4, fixtureBytes.length - 1), r.int(1, 255)));
        assert.throws(() => ctx.runCatalogInspect(grant), /Digest mismatch/);
        fs.writeFileSync(manifest.startModelPath, fixtureBytes);
      });
      assert.equal(fs.existsSync(path.join(outDir, 'inspect-attempted')), false);
      assert.equal(loads + deletes + mountCalls.length, 0);
    }
    let report;
    if (empty) {
      let continued = 0, cancelled = 0;
      ctx.execution = { ContinueExecution() { continued++; }, CancelExecution() { cancelled++; } };
      ctx.setTimeout = run => run();
      ctx.console = { error(...messages) { assert.fail(messages.join(' ')); } };
      vm.runInNewContext(preparedScript, ctx, { filename: 'Inspect-Catalog.js' });
      assert.deepEqual([continued, cancelled], [1, 1]);
      report = JSON.parse(fs.readFileSync(path.join(outDir, 'catalog-inspect.json'), 'utf8'));
    } else report = ctx.runCatalogInspect(grant);

    assert.equal(savedAny, false);
    assert.equal(committedAny, false);
    assert.equal(loads, restoreFault === 'beforeLoad' ? 0 : 1);
    assert.equal(deletes, items.length + (empty ? 0 : 2));
    assert.deepEqual([report.engineeringApproved, report.productionApproved, report.manufacturingBlankSizesVerified,
      report.attachmentVerified], [false, false, false, false]);
    if (empty) assert.deepEqual(fs.readFileSync(seedPath), fixtureBytes);
    if (restoreFault) {
      assert.equal(report.status, 'CatalogInspectAnchorFailed');
      assert.equal(report.anchorRestored, false);
      assert.equal(report.recovery.status, 'not-verified');
      assert.match(report.recovery.message, restoreFault === 'roots' ? /zero root/ : /Digest mismatch/);
      return;
    }
    if (empty) assert.equal(doc.model.Count, 0);
    assert.equal(report.status, 'CatalogInspectCompleted');
    assert.equal(report.anchorRestored, true);
    // Verify right-handed +Z rig geometry bounds (horizontal panels must span X=[16..584], Z=[0..380]).
    const rigBounds = JSON.parse(JSON.stringify(report.rigBounds));
    assert.deepEqual(rigBounds['side-left'], { min: [0, 0, 0], max: [16, 800, 380] });
    assert.deepEqual(rigBounds['side-right'], { min: [584, 0, 0], max: [600, 800, 380] });
    assert.deepEqual(rigBounds.bottom, { min: [16, 0, 0], max: [584, 16, 380] });
    assert.deepEqual(rigBounds.shelf, { min: [16, 400, 0], max: [584, 416, 380] });
    assert.deepEqual(rigBounds.top, { min: [16, 784, 0], max: [584, 800, 380] });
    assert.deepEqual(rigBounds.door, { min: [2, 2, 382], max: [598, 798, 404] });
    assert.equal(report.results.length, 8);
    assert.equal(report.results[0].ok, true);
    assert.equal(report.results[0].datumModeName, 'faceFace');
    assert.equal(report.results[0].isList, true);
    assert.equal(report.results[0].triangleCount, 128);
    assert.equal(report.results[1].ok, true);
    assert.equal(mountCalls[1].p2, 'rig-side-right');
    assert.equal(report.results[2].ok, true);
    assert.equal(report.results[2].datumModeName, 'faceEdge');
    assert.equal(mountCalls[2].p1, 'rig-bottom');
    assert.equal(mountCalls[2].p2, 'rig-door');
    assert.equal(report.results[3].ok, true);
    assert.equal(mountCalls[3].p1, 'rig-bottom');
    assert.equal(mountCalls[3].p2, null);
    assert.equal(report.results[4].ok, true);
    assert.equal(report.results[4].datumModeName, 'face');
    assert.equal(mountCalls[4].p1, 'rig-bottom');
    assert.equal(report.results[5].ok, true);
    assert.equal(mountCalls[5].p1, 'rig-bottom');
    assert.equal(mountCalls[5].p2, 'rig-side-left');
    assert.equal(report.results[6].ok, true);
    assert.equal(mountCalls[6].p1, 'rig-top');
    assert.equal(mountCalls[6].p2, 'rig-side-right');
    assert.equal(report.results[7].ok, true);
    assert.equal(mountCalls[7].p1, 'rig-side-right');
    assert.ok(fs.existsSync(path.join(outDir, 'catalog-inspect.json')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
