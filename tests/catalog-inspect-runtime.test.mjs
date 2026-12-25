import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  bundleCatalogInspectScript,
  prepareCatalogInspectDirectory
} from '../scripts/Prepare-CatalogInspect.mjs';

const winPath = path.win32;
const vec = (x, y, z) => ({ x, y, z });
const arr = v => [v.x, v.y, v.z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

test('read-only catalog inspector probes local .f3d/.fr3d assets without saving B3D and restores pinned anchor', () => {
  const tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bazis-cat-inspect-')));
  try {
    const fixtureBytes = Buffer.from('BZ85 synthetic pinned catalog-inspect fixture');
    const fixturePin = {
      bytes: fixtureBytes.length,
      sha256: crypto.createHash('sha256').update(fixtureBytes).digest('hex')
    };
    const flipperFile = path.join(tmpDir, 'flipper.fr3d');
    const tipOnFile = path.join(tmpDir, 'tipon.f3d');
    fs.writeFileSync(flipperFile, Buffer.from('FR3D FLIPPER mock bytes'));
    fs.writeFileSync(tipOnFile, Buffer.from('F3D TIP-ON mock bytes'));

    const outDir = path.join(tmpDir, 'run');
    const manifest = prepareCatalogInspectDirectory({
      outDir,
      items: [
        { catalogId: 'flipper', filename: flipperFile, probeMode: 'shelfSupport' },
        { catalogId: 'tipon', filename: tipOnFile, probeMode: 'auto' }
      ],
      fixtureBytes,
      expectedFixture: fixturePin,
      expiresMinutes: 120
    });

    assert.equal(manifest.itemCount, 2);
    assert.equal(manifest.engineeringApproved, false);
    assert.equal(manifest.productionApproved, false);
    assert.ok(fs.existsSync(manifest.scriptPath));
    assert.ok(fs.existsSync(manifest.startModelPath));

    const runtimeSource = fs.readFileSync(new URL('../bridge/catalog-inspect-runtime.js', import.meta.url), 'utf8');
    const grant = {
      schemaVersion: 1,
      mode: 'catalog-inspect',
      runDirectory: outDir,
      startModelPath: manifest.startModelPath,
      fixture: fixturePin,
      expiresAt: Date.now() + 60000,
      items: [
        {
          catalogId: 'flipper',
          filename: flipperFile,
          bytes: fs.statSync(flipperFile).size,
          sha256: manifest.items[0].sha256,
          probeMode: 'shelfSupport'
        },
        {
          catalogId: 'tipon',
          filename: tipOnFile,
          bytes: fs.statSync(tipOnFile).size,
          sha256: manifest.items[1].sha256,
          probeMode: 'auto'
        }
      ]
    };

    const bundled = bundleCatalogInspectScript(runtimeSource, null);
    let nextUid = 500;
    const datumMode = { face: 1, faceFace: 2, faceButt: 3, box: 6 };
    let savedAny = false;
    let committedAny = false;

    function makeFixtureModel() {
      const root = { kind: 'model', Objects: [], get Count() { return this.Objects.length; } };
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
      process: { platform: 'win32' },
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
      materialData: { SetupActiveMaterial() {} },
      objects3d: {
        PanelOrientation: { front: 0 },
        NewPanel(w, h, _o, owner) {
          const p = {
            kind: 'panel', UID: nextUid++, List: false, Name: '', Position: vec(0, 0, 0),
            axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
            Orient(z, y) { this.axes = [cross(arr(y), arr(z)), arr(y), arr(z)]; },
            Build() {},
            ToGlobal(v) { return vec(...add(arr(this.Position), arr(v))); }
          };
          owner.Objects.push(p);
          return p;
        },
        DeleteObject(o) {
          const i = doc.model.Objects.indexOf(o);
          if (i >= 0) doc.model.Objects.splice(i, 1);
        }
      },
      fastenerOperations: {
        datumMode,
        CreateFurnitureInfo(filename) {
          const isFlipper = filename.toLowerCase().endsWith('flipper.fr3d');
          return {
            FileName: filename,
            FindDatumMode: () => isFlipper ? datumMode.faceFace : datumMode.face
          };
        },
        MountFurniture(info, params) {
          const pos = arr(params.position);
          if (info.FindDatumMode() === datumMode.faceFace) {
            const c1 = {
              kind: 'fastener', UID: nextUid++, List: false, Name: 'FLIPPER Шток',
              Holes: { Count: 1, Items: [{ Position: vec(0, 7, 0), Direction: vec(-1, 0, 0), Diameter: 5, Depth: 13, DrillMode: 2 }] },
              TriCount: () => 40,
              ToGlobal: v => vec(...add(pos, arr(v)))
            };
            const c2 = {
              kind: 'fastener', UID: nextUid++, List: false, Name: 'FLIPPER Корпус',
              Holes: { Count: 1, Items: [{ Position: vec(6.5, 0, 0), Direction: vec(0, 1, 0), Diameter: 15, Depth: 11, DrillMode: 2 }] },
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
            kind: 'fastener', UID: nextUid++, List: false, Name: 'TIP-ON 956A1002',
            DatumMode: datumMode.face,
            Holes: { Count: 1, Items: [{ Position: vec(0, 0, 0), Direction: vec(0, 0, -1), Diameter: 10, Depth: 76, DrillMode: 2 }] },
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
                    const hit = (f.Name.includes('Шток') && b.Name === 'rig-side-left') ||
                      (f.Name.includes('Корпус') && b.Name === 'rig-shelf') ||
                      (f.Name.includes('TIP-ON') && b.Name === 'rig-top');
                    if (hit) {
                      items.push({
                        Fastener: f, Body: b,
                        Position: f.ToGlobal(h.Position),
                        Direction: h.Direction,
                        Diameter: h.Diameter, Depth: h.Depth, DrillMode: h.DrillMode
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
          assert.equal(fp, manifest.startModelPath);
          doc.filename = fp;
          doc.model = makeFixtureModel();
          return true;
        }
      }
    };

    vm.runInNewContext(bundled.script, ctx, { filename: 'Inspect-Catalog.js' });
    const report = ctx.runCatalogInspect(grant);

    assert.equal(savedAny, false);
    assert.equal(committedAny, false);
    assert.equal(report.status, 'CatalogInspectCompleted');
    assert.equal(report.anchorRestored, true);
    assert.equal(report.results.length, 2);
    assert.equal(report.results[0].ok, true);
    assert.equal(report.results[0].datumModeName, 'faceFace');
    assert.equal(report.results[0].isList, true);
    assert.equal(report.results[0].triangleCount, 128);
    assert.equal(report.results[0].calculatedBores.length, 2);
    assert.equal(report.results[1].ok, true);
    assert.equal(report.results[1].datumModeName, 'face');
    assert.equal(report.results[1].isList, false);
    assert.equal(report.results[1].calculatedBores.length, 1);
    assert.ok(fs.existsSync(path.join(outDir, 'catalog-inspect.json')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
