import {property} from '../fixtures/property.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { checker } from '../fixtures/synthetic.mjs';
import { EventEmitter } from 'node:events';
import { validResult } from '../dist/response-contract.js';

const require = createRequire(import.meta.url);
const script = await readFile(new URL('../bridge/bazis-bridge.js', import.meta.url), 'utf8');
const marker = 'const localGrant = null; // BAZIS_LOCAL_GRANT';
const sha256 = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
const local = 'C:\\Users\\test\\AppData\\Local';
const filename = local + '\\BazisMcpLab\\write-' + 'a'.repeat(32) + '\\model.b3d';
const now = 1800000000000;
const grant = { filename, sha256, scope: 'create-panel-in-block', expiresAt: now + 600000 };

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
  let clock = now;
  let consumed = opts.consumed ?? false;
  let saveConsumed = false;
  let saves = 0;
  const files = new Map();
  const run = require('path').win32.dirname(filename);
  const outputDir = run + '\\mcp-export-Ab12Cd';
  const writeMarker = run + '\\write-attempted';
  const saveMarker = run + '\\save-attempted';
  let handler;
  let commits = 0;
  let rollbacks = 0;
  const native = { model, filename: opts.filename ?? filename };
  opts.change?.(model);
  const context = {
    Buffer, TextDecoder, setTimeout, clearTimeout,
    Date: { now: () => clock },
    process: { platform: 'win32', arch: 'x64', version: 'v22.14.0', env: { LOCALAPPDATA: local }, hrtime: process.hrtime },
    console: { log: x => logs.push(x), error: x => logs.push(x) },
    currentFileData: native,
    materialData: { SetupActiveMaterial() {} },
    modelIOOperations: { SaveModelToFile(p) {
      saves++;
      if (opts.failSave) throw new Error('injected save failure');
      files.set(p, Buffer.from(opts.badHeader ? 'BAD!' : 'BZ85synthetic output'));
    } },
    objects3d: {
      PanelOrientation: { front: 0 },
      NewBlock(name, owner) {
        const block = { UID: 108, kind: 'block', Name: name, List: true, Count: 0, Objects: [] };
        owner.Objects.push(block); owner.Count++;
        return block;
      },
      NewPanel(width, height, _orientation, owner) {
        if (opts.failCreate) throw new Error('injected panel failure');
        const panel = { ...baseline().Objects[1].Objects[0], UID: 109,
          GSize: { x: width, y: height, z: 16 },
          GabMax: { x: width, y: height, z: 16 },
          Plastics: { Count: 0 }, Build() {} };
        owner.Objects.push(panel); owner.Count++;
        return panel;
      }
    },
    historyOperations: {
      CommitCurrentChanges() {
        commits++;
        if (opts.failCommit) throw new Error('injected commit uncertainty');
      },
      RevertCurrentChanges() {
        rollbacks++;
        if (opts.failRollback) throw new Error('injected rollback uncertainty');
        Object.assign(model, baseline());
      }
    },
    objectTypeChecker: checker,
    apiVersion: { GetRealScriptApiVersion: () => 9 },
    execution: { ContinueExecution() {}, CancelExecution() {} },
    require(name) {
      if (name === 'fs') return {
        existsSync: p => p === writeMarker ? consumed : p === saveMarker ? saveConsumed : files.has(p),
        openSync: (p, flag) => {
          assert.equal(flag, 'wx');
          if (p === saveMarker) {
            if (saveConsumed) throw new Error('save marker exists');
            saveConsumed = true;
          } else {
            assert.equal(p, writeMarker);
            if (consumed || opts.failMarker) throw new Error('marker failed');
            consumed = true;
          }
          return 1;
        },
        mkdtempSync: () => outputDir,
        linkSync: (from, to) => {
          if (opts.failPublish || files.has(to)) throw new Error('publication failed');
          files.set(to, files.get(from));
        },
        unlinkSync: p => files.delete(p),
        fsyncSync() {}, closeSync() {},
        readFileSync: p => p === filename ? Buffer.alloc(31158) : files.get(p) ?? 'a'.repeat(64),
        lstatSync: p => ({ isSymbolicLink: () => opts.link === p }),
        realpathSync: p => opts.realpath ?? p,
        statSync: p => ({ isFile: () => true, size: p === writeMarker || p === saveMarker ? 0 : files.get(p)?.length ?? 31158, nlink: opts.nlink ?? 1 })
      };
      if (name === 'crypto') return {
        ...crypto, createHash: algorithm => {
          const real = crypto.createHash(algorithm);
          let fixture = false;
          return {
            update(value) { fixture ||= Buffer.isBuffer(value) && value.length === 31158; real.update(value); return this; },
            digest(encoding) { return fixture ? opts.digest ?? sha256 : real.digest(encoding); }
          };
        }
      };
      if (name === 'http') return { createServer(_options, callback) {
        started = true;
        handler = callback;
        return { once() {}, setTimeout() {}, listen(_opts, cb) { cb(); } };
      } };
      return require(name);
    }
  };
  const source = opts.default ? script : script.replace(marker, () =>
    'const localGrant = ' + JSON.stringify({ ...grant, ...opts.grant }) + '; // BAZIS_LOCAL_GRANT');
  try {
    runInNewContext(source, context);
    function rpc(method, params = {}) {
      const req = new EventEmitter();
      Object.assign(req, { url: '/rpc', method: 'POST', headers: {
        authorization: 'Bearer ' + 'a'.repeat(64), 'content-type': 'application/json'
      } });
      const res = new EventEmitter();
      let status, payload;
      res.writeHead = value => { status = value; };
      res.end = body => { payload = JSON.parse(body); res.emit('close'); };
      handler(req, res);
      req.emit('data', Buffer.from(JSON.stringify({ version: 3, method, params })));
      req.emit('end');
      return { status, ...payload };
    }
    return { started, logs, rpc, native,
      setClock(value) { clock = value; },
      saveState() { return { saveConsumed, saves, files: [...files.keys()] }; },
      state() { return { consumed, commits, rollbacks, roots: model.Count }; } };
  } catch (error) {
    return { started, logs, error: error.message };
  }
}

test('ordinary bridge remains read-only without any grant or preflight', () => {
  const result = launch({ default: true, filename: 'C:\\other.b3d', digest: 'bad' });
  assert.equal(result.started, true);
  assert.ok(!result.logs.some(x => x.includes('preflight passed')));
});

test('prepared grant passes startup checks', () => {
  const result = launch();
  assert.equal(result.started, true);
  assert.ok(result.logs.includes('Local write-lab preflight passed; one compound creation attempt authorized.'));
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
    { consumed: true },
    { digest: '0'.repeat(64) },
    { change: model => { model.Objects[1].Objects[0].Name = 'Changed'; } },
    { change: model => { model.Objects[1].Objects[0].GSize.x = 601; } }
  ]) {
    const result = launch(opts);
    assert.equal(result.started, false, JSON.stringify(opts));
    assert.match(result.error, /preflight rejected/);
  }
});

function args(session, changes = {}) {
  const { modelContext } = session.rpc('model').result;
  return { modelContext, blockName: 'MCP Lab', panelName: 'MCP Panel',
    width: 320, height: 200, ...changes };
}

test('compound creation commits once, rotates context and denies repeat', () => {
  const s = launch();
  assert.equal(s.rpc('environment').result.readOnly, false);
  const input = args(s);
  const reply = s.rpc('createPanelInBlock', input);
  assert.equal(reply.status, 200, JSON.stringify(reply));
  assert.equal(validResult('createPanelInBlock', input, reply.result), true);
  assert.equal(reply.result.blockUid, '108');
  assert.equal(reply.result.panel.uid, '109');
  assert.equal(reply.result.saved, false);
  assert.deepEqual(s.state(), { consumed: true, commits: 1, rollbacks: 0, roots: 3 });
  assert.equal(s.rpc('environment').result.readOnly, true);
  assert.equal(s.rpc('tree', { modelContext: input.modelContext }).error.code, 'MODEL_CONTEXT_CHANGED');
  assert.equal(s.rpc('tree', { modelContext: reply.result.modelContext }).result.total, 5);
  assert.equal(s.rpc('createPanelInBlock', args(s)).error.code, 'WRITE_NOT_AUTHORIZED');
  assert.equal(launch({ consumed: true }).started, false);
});

test('authorization, input, context and live preflight deny before native effects', () => {
  for (const [options, change, overrides, code] of [
    [{ default: true }, () => {}, {}, 'WRITE_NOT_AUTHORIZED'],
    [{}, () => {}, { width: 0 }, 'INVALID_REQUEST'],
    [{}, () => {}, { modelContext: '0'.repeat(64) }, 'MODEL_CONTEXT_CHANGED'],
    [{}, s => s.setClock(now + 600001), {}, 'WRITE_NOT_AUTHORIZED'],
    [{}, s => { s.native.model.Objects[1].Objects[0].GSize.x = 601; }, {}, 'WRITE_NOT_AUTHORIZED'],
    [{ failMarker: true }, () => {}, {}, 'WRITE_NOT_AUTHORIZED']
  ]) {
    const s = launch(options);
    const input = args(s, overrides);
    change(s);
    assert.equal(s.rpc('createPanelInBlock', input).error.code, code);
    assert.deepEqual(s.state(), { consumed: false, commits: 0, rollbacks: 0, roots: 2 });
  }
});

test('verified rollback consumes grant; uncertain outcomes never retry or revert a commit', () => {
  for (const [options, expected, state] of [
    [{ failCreate: true }, 'WRITE_ROLLED_BACK', { consumed: true, commits: 0, rollbacks: 1, roots: 2 }],
    [{ failCreate: true, failRollback: true }, 'WRITE_OUTCOME_UNKNOWN', { consumed: true, commits: 0, rollbacks: 1, roots: 3 }],
    [{ failCommit: true }, 'WRITE_OUTCOME_UNKNOWN', { consumed: true, commits: 1, rollbacks: 0, roots: 3 }]
  ]) {
    const s = launch(options);
    assert.equal(s.rpc('createPanelInBlock', args(s)).error.code, expected);
    assert.deepEqual(s.state(), state);
    assert.equal(s.rpc('createPanelInBlock', args(s)).error.code, 'WRITE_NOT_AUTHORIZED');
  }
});

const saveGrant = { scope: 'create-panel-in-block-and-save' };
test('separate save grant publishes once and preserves committed context', () => {
  const s = launch({ grant: saveGrant });
  assert.equal(s.rpc('saveLabModel', { modelContext: args(s).modelContext }).error.code, 'SAVE_NOT_AUTHORIZED');
  const created = s.rpc('createPanelInBlock', args(s));
  assert.equal(created.status, 200);
  assert.equal(s.rpc('environment').result.readOnly, false);
  const input = { modelContext: created.result.modelContext };
  const saved = s.rpc('saveLabModel', input);
  assert.equal(saved.status, 200, JSON.stringify(saved));
  assert.equal(validResult('saveLabModel', input, saved.result), true);
  assert.equal(saved.result.relativePath, 'mcp-export-Ab12Cd/result.b3d');
  assert.equal(s.saveState().saves, 1);
  assert.equal(s.saveState().saveConsumed, true);
  assert.equal(s.saveState().files.length, 1);
  assert.equal(s.rpc('environment').result.readOnly, true);
  assert.equal(s.rpc('saveLabModel', input).error.code, 'SAVE_NOT_AUTHORIZED');
  assert.equal(s.rpc('panels', input).result.total, 2);
});
test('save refuses missing grant, stale context, changed projection and expired scope', () => {
  for (const [options, change, error] of [
    [{}, () => {}, 'SAVE_NOT_AUTHORIZED'],
    [{ grant: saveGrant }, s => { s.native.model.Objects[2].Objects[0].GSize.x++; }, 'SAVE_NOT_AUTHORIZED'],
    [{ grant: saveGrant }, s => s.setClock(now + 600001), 'SAVE_NOT_AUTHORIZED']
  ]) {
    const s = launch(options);
    const created = s.rpc('createPanelInBlock', args(s));
    assert.equal(created.status, 200);
    change(s);
    assert.equal(s.rpc('saveLabModel', { modelContext: created.result.modelContext }).error.code, error);
    assert.equal(s.saveState().saves, 0);
  }
  const ordinary = launch({ default: true });
  assert.equal(ordinary.rpc('saveLabModel', { modelContext: args(ordinary).modelContext }).error.code, 'SAVE_NOT_AUTHORIZED');
  assert.equal(ordinary.saveState().saves, 0);
  const s = launch({ grant: saveGrant });
  const old = args(s);
  s.rpc('createPanelInBlock', old);
  assert.equal(s.rpc('saveLabModel', { modelContext: old.modelContext }).error.code, 'MODEL_CONTEXT_CHANGED');
  assert.equal(s.saveState().saves, 0);
});
test('native save and publication failures consume permission without retry', () => {
  for (const opts of [{ failSave: true }, { badHeader: true }, { failPublish: true }]) {
    const s = launch({ grant: saveGrant, ...opts });
    const created = s.rpc('createPanelInBlock', args(s));
    const input = { modelContext: created.result.modelContext };
    assert.equal(s.rpc('saveLabModel', input).error.code, 'SAVE_OUTCOME_UNKNOWN');
    assert.equal(s.saveState().saveConsumed, true);
    assert.equal(s.rpc('saveLabModel', input).error.code, 'SAVE_NOT_AUTHORIZED');
    assert.equal(s.saveState().saves, 1);
    assert.equal(s.state().commits, 1);
  }
});

test('property: laboratory construction and separate save permissions are consumed exactly once, including failures',()=>{
  property('lab-one-shot',64,r=>{
    const scenario=r.pick(['success','create-only','expired','rollback','rollback-unknown','commit-unknown','save-unknown']);
    const save=scenario!=='create-only',options={...(save?{grant:saveGrant}:{}),
      ...(scenario==='rollback'?{failCreate:true}:scenario==='rollback-unknown'?{failCreate:true,failRollback:true}:
        scenario==='commit-unknown'?{failCommit:true}:scenario==='save-unknown'?r.pick([{failSave:true},{badHeader:true},{failPublish:true}]):{})};
    const s=launch(options);assert.equal(s.started,true);
    const input=args(s,{width:r.int(100,1200),height:r.int(100,1200)});
    for(let i=0,n=r.int(1,4);i<n;i++){
      assert.equal(s.rpc('saveLabModel',{modelContext:input.modelContext}).error.code,'SAVE_NOT_AUTHORIZED');
      assert.deepEqual(s.state(),{consumed:false,commits:0,rollbacks:0,roots:2});
    }
    if(scenario==='expired')s.setClock(now+600000+r.int(1,10000));
    const reply=s.rpc('createPanelInBlock',input);
    if(['expired','rollback','rollback-unknown','commit-unknown'].includes(scenario)){
      assert.equal(reply.error.code,scenario==='expired'?'WRITE_NOT_AUTHORIZED':scenario==='rollback'?'WRITE_ROLLED_BACK':'WRITE_OUTCOME_UNKNOWN');
      const observed=s.state();
      assert.equal(observed.consumed,scenario!=='expired');
      assert.equal(observed.commits,Number(scenario==='commit-unknown'));
      assert.equal(observed.rollbacks,Number(scenario.startsWith('rollback')));
      for(let i=0,n=r.int(1,4);i<n;i++)assert.equal(s.rpc('createPanelInBlock',args(s)).error.code,'WRITE_NOT_AUTHORIZED');
      assert.deepEqual(s.state(),observed);assert.equal(s.saveState().saves,0);return;
    }
    assert.equal(reply.status,200,JSON.stringify(reply));assert.equal(validResult('createPanelInBlock',input,reply.result),true);
    assert.deepEqual(s.state(),{consumed:true,commits:1,rollbacks:0,roots:3});
    assert.notEqual(reply.result.modelContext,input.modelContext);
    const current={modelContext:reply.result.modelContext};
    assert.equal(s.rpc('createPanelInBlock',args(s)).error.code,'WRITE_NOT_AUTHORIZED');
    if(save)assert.equal(s.rpc('saveLabModel',{modelContext:input.modelContext}).error.code,'MODEL_CONTEXT_CHANGED');
    assert.equal(s.saveState().saves,0);
    const result=s.rpc('saveLabModel',current);
    if(scenario==='success'){
      assert.equal(result.status,200);assert.equal(validResult('saveLabModel',current,result.result),true);
      assert.equal(s.saveState().files.length,1);
    }else assert.equal(result.error.code,save?'SAVE_OUTCOME_UNKNOWN':'SAVE_NOT_AUTHORIZED');
    const before=s.saveState();
    assert.equal(before.saveConsumed,save);assert.equal(before.saves,Number(save));
    for(let i=0,n=r.int(1,6);i<n;i++)assert.equal(s.rpc('saveLabModel',current).error.code,'SAVE_NOT_AUTHORIZED');
    assert.deepEqual(s.saveState(),before);assert.equal(s.state().commits,1);
  });
});
