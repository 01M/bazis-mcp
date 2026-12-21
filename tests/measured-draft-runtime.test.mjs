import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import {catalogBytes,fittingSite,localVertices,pin} from '../fixtures/measured-fittings.mjs';
import { property } from '../fixtures/property.mjs';
import {
  MEASURED_IDENTITY_KEY,
  compileMeasuredDraftRecipe
} from '../scripts/measured-draft-plan.mjs';
import {
  bundleMeasuredDraftScript,
  loadMeasuredDraftSources
} from '../scripts/measured-draft-bundle.mjs';

const winPath = path.win32;
const vec = (x, y, z) => ({ x, y, z });
const arr = v => [v.x, v.y, v.z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

function makeAssemblyTransfer({ id, originMm, widthMm, heightMm, depthMm, panelThicknessMm, clearHeights }) {
  const t = panelThicknessMm;
  const [bx, by, bz] = originMm;
  const placements = [];
  const addPanel = (panelId, x, y, z, dx, dy, dz, side) => {
    placements.push({
      panelId,
      faceSizeMm: side ? [dz, dy, dx] : [dx, dz, dy],
      ownerOriginMm: side ? [x + dx, y, z] : [x, y, z + dz],
      localX: side ? [0, 0, 1] : [1, 0, 0],
      localY: side ? [0, 1, 0] : [0, 0, -1],
      localZ: side ? [-1, 0, 0] : [0, 1, 0],
      worldMinMm: [bx + x, by + y, bz + z],
      worldMaxMm: [bx + x + dx, by + y + dy, bz + z + dz],
      frontPlaneZ: bz + z
    });
  };
  addPanel('side-left', 0, 0, 0, t, heightMm, depthMm, true);
  addPanel('side-right', widthMm - t, 0, 0, t, heightMm, depthMm, true);
  addPanel('bottom', t, 0, 0, widthMm - 2 * t, t, depthMm, false);
  addPanel('top', t, heightMm - t, 0, widthMm - 2 * t, t, depthMm, false);
  let y = t;
  for (let i = 0; i < clearHeights.length - 1; i++) {
    y = Math.round((y + clearHeights[i]) * 1000) / 1000;
    addPanel('shelf-' + (i + 1), t, y, 0, widthMm - 2 * t, t, depthMm, false);
    y = Math.round((y + t) * 1000) / 1000;
  }
  return {
    id,
    spec: { widthMm, heightMm, depthMm, panelThicknessMm, shelfCount: clearHeights.length - 1 },
    layout: { blockOriginMm: [bx, by, bz], placements }
  };
}

function createSyntheticBazisHarness({ recipe, fault = '', clearDesignationsOnArrange = true, clearOnCheck = false }) {
  const sources = loadMeasuredDraftSources();
  const runDirectory = 'C:\\Lab\\BazisMcpLab\\measured-' + 'b'.repeat(32);
  const startModelPath = winPath.join(runDirectory, 'Start-MeasuredDraft.b3d');
  const outputPath = winPath.join(runDirectory, 'export', recipe.projectId + '.b3d');
  const candidatePath = winPath.join(runDirectory, 'candidate.b3d');

  const files = new Map();
  const folders = new Set([runDirectory]);
  const reports = new Map();
  const events = [];
  const fixtureBytes = Buffer.from('BZ85 synthetic pinned measured-draft fixture');
  const fixtureDigest = {
    bytes: fixtureBytes.length,
    sha256: crypto.createHash('sha256').update(fixtureBytes).digest('hex')
  };
  files.set(startModelPath, fixtureBytes);
  const filename=winPath.join(runDirectory,'demo.f3d');
  if (recipe.fittings) files.set(filename,fault==='changed-pin'?Buffer.from('changed catalog'):catalogBytes);
  const datumMode={face:1,faceFace:7,faceButt:3,box:5};
  function fastener(parent,mode,properties=[]) {
    const support=mode===datumMode.face || mode===datumMode.faceFace;
    const pos=[16,support?390:8,40];
    const holes=(support?[-1]:[-1,1]).map(x=>({
      Position:vec(0,0,0),Direction:vec(x,0,0),Diameter:6,Depth:8,DrillMode:2
    }));
    const triangles=[];
    if (mode!==datumMode.box && fault!=='no-mesh') {
      for(let i=0;i<localVertices.length;i+=3) triangles.push({
        Vertex1:vec(...localVertices[i]),Vertex2:vec(...localVertices[i+1]),Vertex3:vec(...localVertices[i+2])
      });
    }
    return attach(parent,{kind:'fastener',UID:nextUid++,Owner:parent,List:false,Name:'demo',DatumMode:mode,
      properties:new Map(properties),Holes:{Count:holes.length,Items:holes},ToGlobal:p=>vec(...add(pos,arr(p))),
      GabMin:vec(8,pos[1]-3,37),GabMax:vec(24,pos[1]+3,43),
      TriListsCount:1,TriCount:()=>triangles.length,TriLists:[{Count:triangles.length,Triangles:triangles}]});
  }

  let nextUid = 300;
  let activeMaterial = { name: 'МДФ тестовый 16 мм\rLAB-MDF16', t: 16 };

  function makeList(kind, Name, UID, parent) {
    return {
      kind,
      Name,
      UID,
      Owner: parent,
      List: true,
      Objects: [],
      Position: vec(0, 0, 0),
      properties: new Map(),
      get Count() { return this.Objects.length; },
      ToGlobal(v) {
        const local = vec(...add(arr(this.Position), arr(v)));
        return this.Owner ? this.Owner.ToGlobal(local) : local;
      }
    };
  }

  function attach(parent, obj) {
    parent.Objects.push(obj);
    return obj;
  }

  function makePanel(w, h, coreT, parent, uid = nextUid++) {
    const o = {
      kind: 'panel',
      Name: '',
      UID: uid,
      Owner: parent,
      List: false,
      Position: vec(0, 0, 0),
      properties: new Map(),
      Designation: '',
      ArtPos: '',
      MaterialName: activeMaterial.name,
      Thickness: coreT,
      TextureOrientation: 0,
      FrontFace: 0,
      Bent: false,
      Cuts: { Count: 0 },
      Butts: {
        Butts: [],
        get Count() { return this.Butts.length; }
      },
      Plastics: {
        Plastics: [],
        get Count() { return this.Plastics.length; }
      },
      axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      Orient(zVec, yVec) {
        this.axes = [cross(arr(yVec), arr(zVec)), arr(yVec), arr(zVec)];
      },
      Build() {},
      ToGlobal(v) {
        const c = arr(v);
        const p = arr(this.Position);
        const world = p.map((coord, axis) =>
          coord + c[0] * this.axes[0][axis] + c[1] * this.axes[1][axis] + c[2] * this.axes[2][axis]
        );
        return this.Owner.ToGlobal(vec(...world));
      },
      frontVeneerMm() {
        return this.Plastics.Plastics.filter(pl => pl.Side === 0).reduce((s, pl) => s + pl.Thickness, 0);
      },
      backVeneerMm() {
        return this.Plastics.Plastics.filter(pl => pl.Side === 1).reduce((s, pl) => s + pl.Thickness, 0);
      },
      get GSize() {
        return vec(w, h, this.Thickness + this.frontVeneerMm() + this.backVeneerMm());
      },
      corners() {
        const zLo = -this.backVeneerMm();
        const zHi = this.Thickness + this.frontVeneerMm();
        return [0, w].flatMap(x => [0, h].flatMap(y => [zLo, zHi].map(z => arr(this.ToGlobal(vec(x, y, z))))));
      },
      get GabMin() {
        const pts = this.corners();
        return vec(...[0, 1, 2].map(i => Math.min(...pts.map(pt => pt[i]))));
      },
      get GabMax() {
        const pts = this.corners();
        return vec(...[0, 1, 2].map(i => Math.max(...pts.map(pt => pt[i]))));
      }
    };
    const pts = [[0, 0], [w, 0], [w, h], [0, h]];
    o.Contour = {
      Count: 4,
      Objects: pts.map((pt, i) => ({
        IsLine: () => true,
        AsLine: () => ({
          Pos1: { x: pt[0], y: pt[1] },
          Pos2: { x: pts[(i + 1) % 4][0], y: pts[(i + 1) % 4][1] }
        })
      }))
    };
    return attach(parent, o);
  }

  function makePinnedFixtureModel() {
    const root = makeList('model', 'model', 0, null);
    attach(root, { kind: 'frame', Name: 'Габаритная рамка', UID: 105, List: false, Owner: root });
    const block = attach(root, makeList('block', 'BAZIS Lab', 106, root));
    activeMaterial = { name: 'МДФ тестовый 16 мм\rLAB-MDF16', t: 16 };
    const panel = makePanel(600, 400, 16, block, 107);
    panel.Name = 'Тестовая панель';
    panel.Designation = 'LAB.01.001';
    panel.Plastics.Plastics.push({ Material: 'Fixture Veneer', Thickness: 0.5, Side: 0, TextureOrientation: 0 });
    return root;
  }

  function serializeModel(model) {
    return JSON.stringify({
      fittings:model.Objects.filter(o=>o.kind==='fastener').map(o=>({properties:[...o.properties],mode:o.DatumMode})),
      assemblies: model.Objects.filter(o=>o.List).map(b => ({
        name: b.Name,
        position: arr(b.Position),
        properties: [...b.properties],
        panels: b.Objects.map(o => ({
          name: o.Name,
          designation: o.Designation,
          artPos: o.ArtPos,
          material: o.MaterialName,
          coreThickness: o.Thickness,
          w: arr(o.GSize)[0],
          h: arr(o.GSize)[1],
          position: arr(o.Position),
          axes: o.axes,
          textureOrientation: o.TextureOrientation,
          frontFace: o.FrontFace,
          properties: [...o.properties],
          bands: o.Butts.Butts,
          plastics: o.Plastics.Plastics
        }))
      }))
    });
  }

  function deserializeModel(json, corrupt = false) {
    const data = JSON.parse(json);
    const root = makeList('model', 'model', 0, null);
    for (const asm of data.assemblies) {
      const block = attach(root, makeList('block', asm.name, nextUid++, root));
      block.Position = vec(...asm.position);
      block.properties = new Map(asm.properties);
      for (const p of asm.panels) {
        activeMaterial = { name: p.material, t: p.coreThickness };
        const o = makePanel(p.w, p.h, p.coreThickness, block);
        o.Name = p.name;
        o.Designation = p.designation;
        o.ArtPos = p.artPos;
        o.Position = vec(...p.position);
        o.axes = p.axes;
        o.TextureOrientation = p.textureOrientation;
        o.FrontFace = p.frontFace;
        o.properties = new Map(p.properties);
        o.Butts.Butts = structuredClone(p.bands);
        o.Plastics.Plastics = structuredClone(p.plastics);
      }
    }
    for (const f of data.fittings) fastener(root,f.mode,f.properties);
    if (corrupt && root.Objects[0]?.Objects[0]) {
      root.Objects[0].Objects[0].Position.x += 2;
    }
    return root;
  }

  const nativeDoc = {
    filename: fault === 'wrong-active-doc' ? 'C:\\Customer\\order.b3d' : startModelPath,
    model: fault === 'customer-model'
      ? (() => {
          const m = makeList('model', 'model', 0, null);
          attach(m, makeList('block', 'Customer Closet', 999, m));
          return m;
        })()
      : makePinnedFixtureModel()
  };

  const mockFs = {
    lstatSync: () => ({ isSymbolicLink: () => false }),
    realpathSync: f => f,
    statSync: f => ({ isFile: () => files.has(f), size: files.get(f)?.length ?? 0, nlink: 1 }),
    existsSync: f => files.has(f) || folders.has(f),
    readFileSync: f => {
      assert.ok(files.has(f), 'Missing mock file: ' + f);
      return files.get(f);
    },
    writeFileSync(f, data, opts) {
      if (opts?.flag === 'wx') assert.ok(!files.has(f), 'File already exists: ' + f);
      const buf = Buffer.isBuffer(data) ? Buffer.from(data) : Buffer.from(String(data), 'utf8');
      files.set(f, buf);
      if (f.endsWith('.json')) reports.set(winPath.basename(f), JSON.parse(buf.toString('utf8')));
    },
    mkdirSync(f) {
      folders.add(f);
    },
    linkSync(src, dst) {
      assert.ok(files.has(src) && !files.has(dst));
      files.set(dst, Buffer.from(files.get(src)));
    },
    unlinkSync(f) {
      files.delete(f);
    }
  };

  if (fault === 'preexisting-attempt') {
    files.set(winPath.join(runDirectory, 'draft-attempted'), Buffer.from('1'));
  }

  const grant = {
    schemaVersion: 1,
    mode: 'measured-carcass-draft',
    identityKey: MEASURED_IDENTITY_KEY,
    runDirectory,
    catalog:[{catalogId:'demo',filename,bytes:catalogBytes.length,sha256:pin}],
    startModelPath,
    outputPath,
    fixture: fault === 'fixture-digest-mismatch'
      ? { bytes: fixtureDigest.bytes, sha256: 'f'.repeat(64) }
      : fixtureDigest,
    expiresAt: fault === 'expired' ? Date.now() - 1000 : Date.now() + 30 * 60 * 1000,
    recipe
  };

  const bundled = bundleMeasuredDraftScript({ ...sources, grant: null });
  const ctx = {
    require: name => name === 'fs' ? mockFs : name === 'path' ? path : name === 'crypto' ? crypto : null,
    process: { platform: 'win32', env: { LOCALAPPDATA: 'C:\\Lab' } },
    console,
    Date,
    currentFileData: nativeDoc,
    apiVersion: { GetRealScriptApiVersion: () => 9 },
    geometry3d: { VectorMake: vec },
    objectTypeChecker: {
      ObjectIsFastener: o=>o.kind==='fastener',
      ObjectIsPanel: o => o.kind === 'panel',
      ObjectIsBlock: o => o.kind === 'block',
      ObjectIsLimits: o => o.kind === 'frame'
    },
    objects3d: {
      PanelOrientation: { front: 1 },
      DeleteObject(o) {
        events.push('delete:' + o.UID);
        o.Owner.Objects.splice(o.Owner.Objects.indexOf(o), 1);
      },
      NewBlock(name, parent) {
        events.push('block:' + name);
        return attach(parent, makeList('block', name, nextUid++, parent));
      },
      NewPanel(w, h, _orient, parent) {
        events.push('panel');
        return makePanel(w, h, activeMaterial.t, parent);
      }
    },
    materialData: {
      SetupActiveMaterial(name, t) {
        activeMaterial = { name, t };
      },
      CreateButtMaterialData(Material, Thickness, Width, _a, Sign, Overhung, ClipPanel, Allowance) {
        return { Material, Thickness, Width, Sign, Overhung, ClipPanel, Allowance };
      },
      CreateMaterialData(Material, Thickness, MaterialWidth = 0) {
        return { Material, Thickness, MaterialWidth };
      }
    },
    panelOperations: {
      faceType: { front: 0, back: 1 },
      AddButt(panel, ElemIndex, data) {
        events.push('butt');
        panel.Butts.Butts.push({ ...data, ElemIndex, CutIndex: -1 });
      },
      AddPlastic(panel, isFront, data) {
        events.push('plastic:' + (isFront ? 'front' : 'back'));
        const entry = {
          Material: data.Material,
          Thickness: data.Thickness,
          MaterialWidth: data.MaterialWidth ?? 0,
          Side: isFront ? 0 : 1,
          TextureOrientation: 0
        };
        panel.Plastics.Plastics.push(entry);
        return entry;
      }
    },
    objectData: {
      GetObjectUserProperties: o => o.properties,
      AddObjectUserProperties(o, map) {
        for (const [k, v] of map) o.properties.set(k, v);
      }
    },
    fastenerOperations: {
      datumMode,
      CreateFurnitureInfo(file) {
        assert.equal(file,filename);
        const spec=recipe.fittings[0].datumMode;
        const mode=typeof spec==='number'?spec:datumMode[spec];
        return {FileName:file,FindDatumMode:()=>fault==='bad-datum'?99:mode};
      },
      MountFurniture(info,params) {
        events.push('mount');
        const mode=info.FindDatumMode();
        const keys=mode===5?['boxSize']:mode===1?['panel1','rotationAngle']:['panel1','panel2'];
        assert.deepEqual(Object.keys(params).sort(),[...keys,'position','furnOwner'].sort());
        if (mode===datumMode.faceFace) { assert.equal(params.panel1.Name,'shelf-1'); assert.equal(params.panel2.Name,'side-left'); } else { if (params.panel1) assert.equal(params.panel1.Name,'side-left'); if (params.panel2) assert.equal(params.panel2.Name,'bottom'); }
        // panel2 checked above according to live API 9 faceFace vs faceButt order.
        const result=fastener(params.furnOwner,mode);
        if (fault==='profile') attach(params.furnOwner,{kind:'profile',UID:nextUid++});
        return result;
      },
      NewHoleDrilling() {
        const mounted=[];
        const bodies = [];
        let drilled = false;
        return {
          AddBody: o => bodies.push(o),
          AddFastener: o=>mounted.push(o),
          DrillHoles() { events.push('drill-check'); drilled = true; },
          Bodies: {
            FindBodyInfo(o) {
              assert.equal(drilled, true);
              assert.ok(bodies.includes(o));
              if (mounted.length) {
                const f=mounted[0],support=f.DatumMode===1 || f.DatumMode===datumMode.faceFace;
                const hits=[];
                if (o.Name==='side-left' || (!support && o.Name==='bottom')) {
                  hits.push({Fastener:f,Body:o,Position:vec(16,support?390:8,40),
                    Direction:vec(o.Name==='side-left'?-1:1,0,0),Diameter:6,Depth:8,DrillMode:2});
                  if (fault==='wrong-owner') hits[0].Fastener={UID:1};
                  if (fault==='lost-bore' && nativeDoc.filename===candidatePath) hits.length=0;
                  if (fault==='changed-bore' && nativeDoc.filename===outputPath) hits[0].Depth++;
                }
                if (fault==='null-shelf' && o.Name==='shelf-1') return null;
                if (fault==='null-side' && o.Name==='side-left') return null;
                if (fault==='missing-empty' && !hits.length) return undefined;
                if (fault==='malformed-shelf' && o.Name==='shelf-1') return {};
                return {Holes:{Count:hits.length,Items:hits}};
              }
              return { Holes: { Count: fault === 'unexpected-hole' && o === bodies[0] ? 1 : 0 } };
            }
          }
        };
      }
    },
    arrangePositions: {
      ArrangeMode: { allObjects: 1, check: 2 },
      ArrangeAccuarcy: { thousandth: 3 },
      NewArranger() {
        const parameters = { options: { LoadFromSettings() {} } };
        return {
          parameters,
          errors: [],
          ArrangeObjects() {
            events.push(parameters.arrangeMode === 1 ? 'arrange:all' : 'arrange:check');
            if (fault === 'numbering-fail') return false;
            if (parameters.arrangeMode === 1) {
              let pos = 1;
              for (const blk of nativeDoc.model.Objects) {
                if (!blk.List) continue;
                for (const o of blk.Objects) {
                  if (o.kind !== 'panel') continue;
                  o.ArtPos = String(pos++);
                  if (clearDesignationsOnArrange) o.Designation = '';
                }
              }
            } else {
              const panels = nativeDoc.model.Objects.flatMap(block => block.Objects ?? []);
              if (clearOnCheck) for (const panel of panels) panel.Designation = '';
              if (fault === 'check-artpos') panels[0].ArtPos = 'changed';
              if (fault === 'check-replaced') panels[0].Designation = 'foreign';
              if (fault === 'check-uid') panels[0].UID = panels[1].UID;
            }
            return true;
          }
        };
      }
    },
    historyOperations: {
      CommitCurrentChanges(label) {
        events.push('commit:' + label);
        if (fault === 'commit-corrupt' && nativeDoc.model.Objects[0]?.Objects[0]) {
          nativeDoc.model.Objects[0].Objects[0].Position.y += 1;
        }
      }
    },
    modelIOOperations: {
      SaveModelToFile(filepath) {
        events.push('save:' + winPath.basename(filepath));
        const serialized = serializeModel(nativeDoc.model);
        files.set(filepath, Buffer.from(serialized, 'utf8'));
      },
      LoadModelFromFile(filepath) {
        const base = winPath.basename(filepath);
        events.push('load:' + base);
        if (!files.has(filepath)) return false;
        nativeDoc.filename = filepath;
        if (filepath === startModelPath) {
          nativeDoc.model = makePinnedFixtureModel();
          return true;
        }
        const corrupt =
          (fault === 'candidate-reload-corrupt' && filepath === candidatePath) ||
          (fault === 'published-reload-corrupt' && filepath === outputPath);
        nativeDoc.model = deserializeModel(files.get(filepath).toString('utf8'), corrupt);
        const fitting=nativeDoc.model.Objects.find(o=>o.kind==='fastener');
        if(fitting && fault==='shift-mesh' && filepath===candidatePath) fitting.TriLists[0].Triangles[0].Vertex1.x+=0.1;
        if(fitting && fault==='lost-identity' && filepath===outputPath) fitting.properties.clear();
        return true;
      }
    }
  };

  vm.runInNewContext(bundled.script, ctx, { filename: 'Build-MeasuredDraft.js' });
  return {
    run: () => ctx.runMeasuredDraftBuild(grant),
    files,
    reports,
    events,
    nativeDoc,
    startModelPath,
    candidatePath,
    outputPath
  };
}

test('bundler normalizes LF/CRLF identically and rejects tampered marker', () => {
  const sources = loadMeasuredDraftSources();
  const toLf = text => text.replace(/\r\n?/g, '\n');
  const lfSources = Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, toLf(v)]));
  const crlfSources = Object.fromEntries(Object.entries(lfSources).map(([k, v]) => [k, v.replace(/\n/g, '\r\n')]));
  const raw = bundleMeasuredDraftScript({ ...sources, grant: null });
  const lf = bundleMeasuredDraftScript({ ...lfSources, grant: null });
  const crlf = bundleMeasuredDraftScript({ ...crlfSources, grant: null });
  assert.equal(raw.scriptSha256, lf.scriptSha256);
  assert.equal(lf.scriptSha256, crlf.scriptSha256);
  assert.equal(raw.implementationSha256, lf.implementationSha256);
  assert.equal(lf.implementationSha256, crlf.implementationSha256);
  assert.throws(() => bundleMeasuredDraftScript({ ...sources, runtimeSource: 'function x() {}', grant: null }));
});

test('bundled native runtime builds multi-assembly veneered carcass, restores designations after ArrangeObjects, reloads candidate and published B3D, and restores anchor', () => {
  const plan = {
    source: 'synthetic native multi-assembly build',
    width: 1200,
    height: 900,
    depth: 400,
    transfer: [
      makeAssemblyTransfer({
        id: 'left/low',
        originMm: [0, 0, 26],
        widthMm: 600,
        heightMm: 900,
        depthMm: 374,
        panelThicknessMm: 17,
        clearHeights: [424.5, 424.5]
      }),
      makeAssemblyTransfer({
        id: 'right/low',
        originMm: [600, 0, 26],
        widthMm: 600,
        heightMm: 900,
        depthMm: 374,
        panelThicknessMm: 17,
        clearHeights: [866]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan, {
    projectId: 'measured-' + 'c'.repeat(32),
    veneer: { frontMm: 0.5, backMm: 0.5 },
    removableShelfSideGapMm: 1.25
  });

  const harness = createSyntheticBazisHarness({ recipe, clearDesignationsOnArrange: true });
  const receipt = harness.run();

  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.designationsRestoredCount, 9);
  assert.equal(receipt.totals.panels, 9);
  assert.equal(receipt.totals.veneers, 18);
  assert.equal(receipt.engineeringApproved, false);
  assert.equal(receipt.productionApproved, false);
  assert.equal(receipt.manufacturingBlankSizesVerified, false);
  assert.equal(receipt.attachmentVerified, false);

  // Anchor fixture must be cleanly restored as the active model after completion.
  assert.equal(harness.nativeDoc.filename, harness.startModelPath);
  assert.equal(harness.nativeDoc.model.Count, 2);
  assert.equal(harness.files.has(harness.candidatePath), true);
  assert.equal(harness.files.has(harness.outputPath), true);
  assert.equal(harness.reports.get('receipt.json').status, 'MeasuredDraftReopened');
  assert.deepEqual(harness.events.filter(e => e.startsWith('delete:')), ['delete:106', 'delete:105']);
  assert.deepEqual(
    harness.events.filter(e => e.startsWith('load:')),
    ['load:candidate.b3d', 'load:' + recipe.projectId + '.b3d', 'load:Start-MeasuredDraft.b3d']
  );
});

test('native runtime rejects unauthorized document, customer model, digest mismatch, expiry and replay before any mutation', () => {
  const plan = {
    source: 'synthetic guard test',
    width: 600,
    height: 800,
    depth: 380,
    transfer: [
      makeAssemblyTransfer({
        id: 'a/low',
        originMm: [0, 0, 0],
        widthMm: 600,
        heightMm: 800,
        depthMm: 380,
        panelThicknessMm: 16,
        clearHeights: [768]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan);

  for (const fault of ['wrong-active-doc', 'customer-model', 'fixture-digest-mismatch', 'expired', 'preexisting-attempt']) {
    const harness = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => harness.run(), undefined, fault);
    assert.equal(harness.events.length, 0, `No native mutation allowed before preflight rejection: ${fault}`);
    assert.equal(harness.files.has(harness.outputPath), false, fault);
  }
});

test('native runtime faults restore anchor fixture, write failure receipt with retryAllowed=false and never leave unverified published B3D', () => {
  const plan = {
    source: 'synthetic fault recovery test',
    width: 600,
    height: 800,
    depth: 380,
    transfer: [
      makeAssemblyTransfer({
        id: 'a/low',
        originMm: [0, 0, 0],
        widthMm: 600,
        heightMm: 800,
        depthMm: 380,
        panelThicknessMm: 16,
        clearHeights: [376, 376]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan);

  for (const fault of ['check-artpos', 'check-replaced', 'check-uid', 'unexpected-hole', 'numbering-fail', 'commit-corrupt', 'candidate-reload-corrupt', 'published-reload-corrupt']) {
    const harness = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => harness.run(), undefined, fault);
    assert.equal(harness.files.has(harness.outputPath), false, `Published output must not survive fault: ${fault}`);
    assert.equal(harness.nativeDoc.filename, harness.startModelPath, `Anchor filename must be restored: ${fault}`);
    assert.equal(harness.nativeDoc.model.Count, 2, `Anchor fixture must be restored: ${fault}`);
    const failure = harness.reports.get('failure.json');
    assert.equal(failure.status, 'MeasuredDraftFailed', fault);
    assert.equal(failure.retryAllowed, false, fault);
    assert.equal(failure.recovery.status, 'reopened-anchor-verified', fault);
    if (fault === 'published-reload-corrupt') {
      assert.equal(failure.publication, 'unverified-output-removed');
    }
  }
});

test('measured draft restores blank Designation after every check without changing ArtPos', () => {
  const transfer = [makeAssemblyTransfer({ id: 'a/low', originMm: [0, 0, 0],
    widthMm: 600, heightMm: 800, depthMm: 380, panelThicknessMm: 16, clearHeights: [768] })];
  const { recipe } = compileMeasuredDraftRecipe({ source: 'check regression', width: 600,
    height: 800, depth: 380, transfer });
  const receipt = createSyntheticBazisHarness({ recipe, clearOnCheck: true }).run();
  assert.deepEqual(Array.from(receipt.numberingEvidence, e => e.restored), [4, 4, 4, 4]);
  assert.ok(receipt.numberingEvidence.every(e => e.verified));
});

test('property: bundled measured-draft native runtime preserves generated multi-assembly models and fails closed on faults', () => {
  property('measured-draft-native', 24, r => {
    const asmCount = r.int(1, 2);
    const heightMm = r.int(600, 1200);
    const depthMm = r.int(320, 480);
    const veneerMm = r.pick([0, 0.5]);
    const coreMm = r.pick([16, 18]);
    const finishedMm = coreMm + 2 * veneerMm;
    const shelfGapMm = r.pick([0, 1.25]);

    const transfer = [];
    let x = 0;
    for (let i = 0; i < asmCount; i++) {
      const widthMm = r.int(400, 700);
      const shelfCount = r.int(0, 2);
      const clearTotal = Math.round((heightMm - (shelfCount + 2) * finishedMm) * 1000);
      const n = shelfCount + 1;
      const each = Math.floor(clearTotal / n);
      const clearHeights = Array.from({ length: n }, (_, k) =>
        (each + (k === n - 1 ? clearTotal - each * n : 0)) / 1000
      );
      transfer.push(makeAssemblyTransfer({
        id: `m${i + 1}/low`,
        originMm: [x, 0, 0],
        widthMm,
        heightMm,
        depthMm,
        panelThicknessMm: finishedMm,
        clearHeights
      }));
      x += widthMm;
    }

    const { recipe } = compileMeasuredDraftRecipe(
      { source: 'seeded native runtime test', width: x, height: heightMm, depth: depthMm, transfer },
      { veneer: veneerMm > 0 ? { frontMm: veneerMm, backMm: veneerMm } : null, removableShelfSideGapMm: shelfGapMm }
    );

    const clearOnCheck = r.pick([true, false]);
    const okHarness = createSyntheticBazisHarness({ recipe, clearOnCheck, clearDesignationsOnArrange: r.pick([true, false]) });
    const receipt = okHarness.run();
    assert.equal(receipt.status, 'MeasuredDraftReopened');
    assert.equal(receipt.anchorRestored, true);
    assert.equal(receipt.totals.panels, recipe.totals.panels);
    assert.deepEqual(Array.from(receipt.numberingEvidence.slice(1), e => e.restored),
      Array(3).fill(clearOnCheck ? recipe.totals.panels : 0));

    const faultHarness = createSyntheticBazisHarness({
      recipe,
      fault: r.pick(['unexpected-hole', 'candidate-reload-corrupt', 'published-reload-corrupt'])
    });
    assert.throws(() => faultHarness.run());
    assert.equal(faultHarness.files.has(faultHarness.outputPath), false);
    assert.equal(faultHarness.nativeDoc.filename, faultHarness.startModelPath);
  });
});

function withFitting(kind,mode) {
  const transfer=[makeAssemblyTransfer({id:'a',originMm:[0,0,0],widthMm:600,heightMm:800,
    depthMm:380,panelThicknessMm:16,clearHeights:[376,376]})];
  return compileMeasuredDraftRecipe({source:'synthetic catalog',width:600,height:800,depth:380,
    transfer,fittings:[fittingSite(kind,mode)]},{removableShelfSideGapMm:1.25}).recipe;
}
test('mounted rigid catalog sites survive both loads in face, faceButt and box modes',()=>{
  for(const [kind,mode] of [['shelfSupport','face'],['connector','faceButt'],['dowel','box']]) {
    const recipe=withFitting(kind,mode);
    const harness=createSyntheticBazisHarness({recipe,clearOnCheck:true});
    const result=harness.run();
    assert.equal(result.inspection.placement[0].physicalMeshVerified,kind!=='dowel');
    assert.equal(result.inspection.bores.length,kind==='shelfSupport'?1:2);
    assert.equal(result.anchorRestored,true);
    assert.equal(result.attachmentVerified,false);
    assert.equal(harness.events.filter(e=>e.startsWith('load:')).length,3);
  }
});
test('catalog pin, mount inventory, bore associations and reload faults fail closed',()=>{
  const recipe=withFitting('shelfSupport','face');
  for(const fault of ['changed-pin','bad-datum','profile','no-mesh','wrong-owner','lost-bore','changed-bore','shift-mesh','lost-identity']){
    const h=createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>h.run(),undefined,fault);
    assert.equal(h.files.has(h.outputPath),false);
    if(fault==='bad-datum') assert.equal(h.events.includes('mount'),false);
    if(fault==='changed-pin') assert.equal(h.events.length,0);
    else {
      const report=h.reports.get('failure.json');
      assert.equal(report.recovery.status,'reopened-anchor-verified');
      if(fault==='lost-bore'||fault==='shift-mesh') assert.equal(report.stage,'reload-candidate');
      if(fault==='changed-bore'||fault==='lost-identity') assert.equal(report.stage,'reload-published');
    }
  }
});

test('seeded fitting reloads bind every bore to the reopened model',()=>{
  property('measured-fitting-reload',12,r=>{
    const [kind,mode]=r.pick([['shelfSupport','face'],['dowel','box'],['connector','faceButt']]);
    const recipe=withFitting(kind,mode);
    const clearOnCheck=r.pick([true,false]);
    const success=createSyntheticBazisHarness({recipe,clearOnCheck,fault:r.pick(['null-shelf','missing-empty'])}).run();
    const expected=recipe.fittings[0].bores;
    assert.equal(success.inspection.bores.length,expected.length);
    for(const bore of expected) {
      const match=success.inspection.bores.find(h=>h.panelId===bore.panelId);
      assert.equal(match.fittingId,'mount');
      assert.deepEqual(Array.from(match.axis),bore.axis);
      assert.deepEqual(Array.from(match.at),bore.at);
    }
    const fault=r.pick(['lost-bore','changed-bore','lost-identity']);
    const h=createSyntheticBazisHarness({recipe,clearOnCheck,fault});
    assert.throws(()=>h.run());
    assert.equal(h.reports.get('failure.json').stage,fault==='lost-bore'?'reload-candidate':'reload-published');
    assert.equal(h.files.has(h.outputPath),false);
  });
});

test('absent body info skips undrilled shelves but cannot hide required bores',()=>{
  const recipe=withFitting('shelfSupport','face');
  const ok=createSyntheticBazisHarness({recipe,fault:'null-shelf'}).run();
  assert.equal(ok.status,'MeasuredDraftReopened');
  assert.equal(ok.inspection.calculatedHoles,1);
  assert.equal(ok.inspection.bores[0].panelId,'a/side-left');
  for(const [fault,error] of [['null-side',/calculated bore mismatch/],
    ['malformed-shelf',/Missing or invalid calculated body evidence/]]) {
    const h=createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>h.run(),error);
    assert.equal(h.files.has(h.outputPath),false);
    assert.equal(h.reports.get('failure.json').recovery.status,'reopened-anchor-verified');
  }
});

test('numeric support datum pins resolve through native enums without guessing',()=>{
  const recipe=withFitting('shelfSupport','face');
  const named=withFitting('shelfSupport','face');
  delete named.fittings[0].rotationAngle;
  named.fittings[0].datumMode='faceFace';
  assert.equal(createSyntheticBazisHarness({recipe:named}).run().inspection.fittings[0].resolvedDatumMode,'faceFace');
  const site=recipe.fittings[0];
  site.datumMode=7;
  const h=createSyntheticBazisHarness({recipe});
  assert.equal(h.run().inspection.fittings[0].resolvedDatumMode,'faceFace');
  site.datumMode=98;
  const invalid=createSyntheticBazisHarness({recipe});
  assert.throws(()=>invalid.run(),/Unknown or ambiguous support datum/);
  assert.equal(invalid.events.includes('mount'),false);
});

test('fitting verification failures record compact native bore and datum diagnostics without dumping mesh vertices',()=>{
  const recipe=withFitting('shelfSupport','face');
  recipe.fittings[0].bores[0].drillMode=0;
  const h=createSyntheticBazisHarness({recipe});
  assert.throws(()=>h.run(),/native hole mismatch mount/);
  assert.equal(h.files.has(h.outputPath),false);
  const report=h.reports.get('failure.json');
  assert.equal(report.status,'MeasuredDraftFailed');
  assert.equal(report.stage,'pre-numbering-readback');
  assert.equal(report.recovery.status,'reopened-anchor-verified');
  assert.ok(report.diagnostic,'Expected compact fitting diagnostic in failure.json');
  assert.equal(report.diagnostic.datumModes.face,1);
  assert.equal(report.diagnostic.observedFittings.length,1);
  assert.equal(report.diagnostic.observedFittings[0].vertices,undefined);
  assert.ok(report.diagnostic.observedFittings[0].triangleCount>0);
  assert.equal(report.diagnostic.observedFittings[0].definitions[0].drillMode,2);
  assert.equal(report.diagnostic.observedFittings[0].rawDefinitions.length,1);
  assert.equal(report.diagnostic.calculatedBores.length,1);
  assert.equal(report.diagnostic.expectedFittings[0].bores[0].drillMode,0);
});
