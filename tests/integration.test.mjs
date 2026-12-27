import {propertyAsync} from '../fixtures/property.mjs';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, realpath, rm, rmdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';
import { createBridgeClient } from '../dist/bridge-client.js';
import { checker, syntheticModel } from '../fixtures/synthetic.mjs';

const require = createRequire(import.meta.url);
const execFileAsync = promisify(execFile);
const secret = 'a'.repeat(64);
const request = (method, params = {}) => ({ version: 3, method, params });

async function rpc(endpoint, value, authenticated = true) {
  const headers = { 'content-type': 'application/json' };
  if (authenticated) headers.authorization = 'Bearer ' + secret;
  return fetch(endpoint, { method: 'POST', headers,
    body: typeof value === 'string' ? value : JSON.stringify(value),
    signal: AbortSignal.timeout(6000) });
}

test('native script with synthetic BAZIS API', { timeout: 20000 }, async t => {
  const script = await readFile(new URL('../bridge/bazis-bridge.js', import.meta.url), 'utf8');
  const currentFileData = { model: syntheticModel(), filename: 'C:\\scratch\\synthetic.b3d' };
  let listener;
  let testPort = 0;
  let continued = 0;
  let cancelled = 0;
  const context = {
    Buffer, TextDecoder, process, setTimeout, clearTimeout, console: { log() {}, error() {} },
    require(name) {
      if (name === 'fs') return { readFileSync: () => secret };
      if (name === 'http') return { createServer(...args) {
        listener = createServer(...args);
        const nativeListen = listener.listen.bind(listener);
        // Override only inside the synthetic VM; the actual bridge stays fixed at 18765.
        listener.listen = (options, ...rest) => nativeListen({ ...options, port: testPort }, ...rest);
        return listener;
      } };
      return require(name);
    },
    currentFileData, objectTypeChecker: checker,
    apiVersion: { GetRealScriptApiVersion: () => 9 },
    execution: { ContinueExecution() { continued++; }, CancelExecution() { cancelled++; } }
  };
  runInNewContext(script, context);
  t.after(() => {
    listener.closeAllConnections();
    if (listener.listening) return new Promise(resolve => listener.close(resolve));
  });
  await once(listener, 'listening');
  testPort = listener.address().port;
  const endpoint = `http://127.0.0.1:${testPort}/rpc`;
  const client = createBridgeClient(async () => secret, 5000, testPort);

  await t.test('lifecycle, instance guard and exclusive port binding', async () => {
    assert.equal(continued, 1);
    assert.throws(() => runInNewContext(script, context), /already active/);
    const active = listener;
    runInNewContext(script, { ...context, execution: {
      ContinueExecution() {},
      CancelExecution() { cancelled++; }
    } });
    const duplicate = listener;
    listener = active;
    const [error] = await once(duplicate, 'error');
    assert.equal(error.code, 'EADDRINUSE');
    assert.equal(cancelled, 1);
    cancelled = 0;
    assert.equal((await client('ping', {})).ready, true);
    assert.equal((await client('environment', {})).api, 9);
    const { modelContext } = await client('model', {});
    await assert.rejects(client('createPanelInBlock', { modelContext, blockName: 'Test', panelName: 'Panel', width: 320, height: 200 }), { code: 'WRITE_NOT_AUTHORIZED' });
    await assert.rejects(client('buildPreparedCabinet',{modelContext}),{code:'WRITE_NOT_AUTHORIZED'});
    await assert.rejects(client('savePreparedCabinet',{modelContext}),{code:'SAVE_NOT_AUTHORIZED'});
    await assert.rejects(client('buildPreparedCabinet',{modelContext,spec:{}}),{code:'INVALID_REQUEST'});
    assert.equal((await client('environment',{})).readOnly,true);
    await assert.rejects(client('productWorker',{}),{code:'WORKER_NOT_AUTHORIZED'});
    await assert.rejects(client('submitProduct',{jobId:'test',widthMm:850}),{code:'WORKER_NOT_AUTHORIZED'});
    await assert.rejects(client('planProject',{projectId:'layout-'+'a'.repeat(32)}),{code:'WORKER_NOT_AUTHORIZED'});
    await assert.rejects(client('submitProject',{projectId:'layout-'+'a'.repeat(32),jobId:'test'}),{code:'WORKER_NOT_AUTHORIZED'});
  });

  await t.test('authentication, version, shapes, invalid JSON and body limit', async () => {
    for (const [payload, auth, status, code] of [
      [request('ping'), false, 401, 'UNAUTHORIZED'],
      [{ ...request('ping'), version: 0 }, true, 409, 'PROTOCOL_MISMATCH'],
      [request('tree', { limit: 101, modelContext: '0'.repeat(64) }), true, 400, 'INVALID_REQUEST'],
      [request('tree'), true, 400, 'INVALID_REQUEST'],
      [request('ping', { extra: true }), true, 400, 'INVALID_REQUEST'],
      [request('object', { uid: 3 }), true, 400, 'INVALID_REQUEST'],
      ['{', true, 400, 'INVALID_JSON'],
      [' '.repeat(4097), true, 413, 'REQUEST_TOO_LARGE']
    ]) {
      const response = await rpc(endpoint, payload, auth);
      assert.equal(response.status, status);
      assert.equal((await response.json()).error.code, code);
    }
    const chunks = new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(3000));
      controller.enqueue(new Uint8Array(2000));
      controller.close();
    } });
    const response = await fetch(endpoint, {
      method: 'POST', duplex: 'half', body: chunks,
      headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' }
    });
    assert.equal(response.status, 413);
    await response.body.cancel();
  });

  await t.test('tree traversal, lookup, panel filtering and concurrent requests', async () => {
    const info = await client('model', {});
    const modelContext = info.modelContext;
    assert.match(modelContext, /^[0-9a-f]{64}$/);
    const [first, second, object, panels] = await Promise.all([
      client('tree', { limit: 2, modelContext }), client('tree', { offset: 2, modelContext }),
      client('object', { uid: '3', modelContext }), client('panels', { offset: 1, modelContext })
    ]);
    assert.deepEqual(info, { filename: 'synthetic.b3d', rootObjects: 2, modelContext });
    assert.equal(first.modelContext, modelContext);
    assert.deepEqual(first.items.map(item => [item.uid, item.parentUid]), [['1', null], ['2', '1']]);
    assert.deepEqual(second.items.map(item => item.uid), ['3', '4']);
    assert.equal(first.nextOffset, 2);
    assert.equal(second.total, 4);
    assert.equal(second.nextOffset, null);
    assert.equal(object.panel.thickness, 16);
    assert.deepEqual(object.geometrySemantics, { lengthUnit: 'mm', positionFrame: 'ownerLocal', sizeFrame: 'objectLocal', boundsFrame: 'global' });
    assert.equal(panels.total, 2);
    assert.deepEqual(panels.items.map(item => item.uid), ['4']);
    await assert.rejects(client('object', { uid: '99', modelContext }), { code: 'OBJECT_NOT_FOUND' });
  });

  await t.test('context rejects a different full filename, changed structure and observed switch-back', async () => {
    const initial = await client('model', {});
    // Same basename, same UIDs, same object counts, different directory.
    const filename = currentFileData.filename;
    currentFileData.filename = 'D:\\other\\synthetic.b3d';
    for (const [method, params] of [['tree', { offset: 2 }], ['panels', {}], ['object', { uid: '3' }]]) {
      await assert.rejects(client(method, { ...params, modelContext: initial.modelContext }),
        { code: 'MODEL_CONTEXT_CHANGED' });
    }
    const second = await client('model', {});
    assert.notEqual(initial.modelContext, second.modelContext);
    currentFileData.filename = filename;
    await assert.rejects(client('tree', { modelContext: initial.modelContext }), { code: 'MODEL_CONTEXT_CHANGED' });
    const third = await client('model', {});
    currentFileData.model.Objects[0].Objects[1].Name = 'Renamed';
    await assert.rejects(client('tree', { modelContext: third.modelContext }), { code: 'MODEL_CONTEXT_CHANGED' });
    currentFileData.model = syntheticModel();
    const fourth = await client('model', {});
    assert.notEqual(fourth.modelContext, initial.modelContext);
    assert.equal((await client('tree', { modelContext: fourth.modelContext })).total, 4);
  });

  await t.test('model resolved per request and native errors sanitized', async () => {
    const old = await client('model', {});
    currentFileData.model = null;
    await assert.rejects(client('tree', { modelContext: old.modelContext }), { code: 'NO_MODEL' });
    currentFileData.model = { Count: 0, Objects: [] };
    const empty = await client('model', {});
    assert.notEqual(empty.modelContext, old.modelContext);
    assert.equal((await client('tree', { modelContext: empty.modelContext })).total, 0);
    currentFileData.model = { get Count() { throw new Error('confidential'); } };
    await assert.rejects(client('model', {}), { code: 'NATIVE_ERROR', message: 'A BAZIS API read failed.' });
  });

  await t.test('invalid native geometry and feature counts fail explicitly', async () => {
    for (const change of [
      panel => { panel.Position.x = NaN; },
      panel => { panel.GSize.z = -1; },
      panel => { panel.GabMax.x = -1; },
      panel => { panel.Thickness = Infinity; },
      panel => { panel.Cuts.Count = -1; },
      panel => { panel.TextureOrientation = 1.5; }
    ]) {
      currentFileData.model = syntheticModel();
      change(currentFileData.model.Objects[0].Objects[1]);
      const { modelContext } = await client('model', {});
      await assert.rejects(client('object', { uid: '3', modelContext }), { code: 'NATIVE_ERROR' });
      await assert.rejects(client('panels', { modelContext }), { code: 'NATIVE_ERROR' });
    }
    currentFileData.model = syntheticModel();
    const { modelContext } = await client('model', {});
    assert.equal((await client('object', { uid: '3', modelContext })).panel.thickness, 16);
  });

  await t.test('partial read failures preserve other fields and sanitize diagnostics', async () => {
    currentFileData.model = syntheticModel();
    const panel = currentFileData.model.Objects[0].Objects[1];
    Object.defineProperty(panel, 'Cuts', { get() { throw new Error('confidential path'); } });
    delete panel.Position;
    const { modelContext } = await client('model', {});
    const object = await client('object', { uid: '3', modelContext });
    assert.equal(object.panel.cuts, null);
    assert.equal(object.position, null);
    assert.equal(object.panel.thickness, 16);
    assert.ok(object.readIssues.some(x => x.field === 'panel.cuts' && x.code === 'READ_FAILED'));
    assert.ok(object.readIssues.some(x => x.field === 'position' && x.code === 'UNAVAILABLE'));
    assert.ok(!JSON.stringify(object).includes('confidential'));
    const page = await client('panels', { modelContext });
    assert.equal(page.total, 2);
    assert.equal(page.items[1].panel.cuts, 0);
    currentFileData.model = syntheticModel();
  });

  await t.test('PowerShell token setup and native smoke script against synthetic data',
    { skip: process.platform !== 'win32' }, async () => {
      const profile = await mkdtemp(join(tmpdir(), 'bazis-mcp-pwsh-'));
      const tokenPath = join(profile, '.bazis-mcp-token');
      const run = (script, ...args) => execFileAsync('pwsh', [
        '-NoProfile', '-File', 'scripts/' + script, ...args
      ], { timeout: 8000, env: { ...process.env, USERPROFILE: profile } });
      try {
        await run('New-BridgeToken.ps1');
        const generated = await readFile(tokenPath, 'utf8');
        assert.ok(/^[0-9a-f]{64}$/.test(generated));
        await run('New-BridgeToken.ps1');
        assert.ok(generated === await readFile(tokenPath, 'utf8'));
        await writeFile(tokenPath, secret);
        currentFileData.model = syntheticModel();
        const model = await run('Test-NativeBridge.ps1', '-Port', String(testPort), '-ExpectedObjects', '4', '-ExpectedPanels', '2');
        assert.match(model.stdout, /Model checks passed/);
        await assert.rejects(run('Test-NativeBridge.ps1', '-Port', String(testPort), '-Mode', 'Ping', '-ExpectWritable'), /Unexpected BAZIS environment/);
        currentFileData.model = null;
        const noModel = await run('Test-NativeBridge.ps1', '-Port', String(testPort), '-Mode', 'NoModel');
        assert.match(noModel.stdout, /No-model handling passed/);
      } finally {
        const resolved = await realpath(profile);
        assert.equal(dirname(resolved), await realpath(tmpdir()));
        await rm(resolved, { recursive: true, force: true });
      }
    });

  await t.test('shutdown and restart release the port', async () => {
    currentFileData.model = syntheticModel();
    const previous = await client('model', {});
    for (let i = 1; i <= 2; i++) {
      const closed = once(listener, 'close');
      assert.deepEqual(await client('shutdown', {}), { stopping: true });
      await closed;
      await delay(0);
      assert.equal(cancelled, i);
      if (i === 1) {
        runInNewContext(script, context);
        await once(listener, 'listening');
        await assert.rejects(client('tree', { modelContext: previous.modelContext }), { code: 'MODEL_CONTEXT_CHANGED' });
      }
    }
    await assert.rejects(client('ping', {}), { code: 'BRIDGE_UNAVAILABLE' });
  });
});

test('TypeScript client and real MCP stdio process against a mock bridge', { timeout: 20000 }, async t => {
  const send = (res, body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(body);
  };
  const mock = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const { method, params } = JSON.parse(Buffer.concat(chunks).toString());
    if (req.headers.authorization !== 'Bearer ' + secret) return send(res, '{}', 401);
    if(method==='submitProduct'){
      if(params.depthMm<340)return send(res,JSON.stringify({version:3,ok:false,error:{code:'INVALID_PRODUCT_DEPTH',message:'Outside local depth range.'}}),400);
      return send(res,JSON.stringify({version:3,ok:false,error:{code:'INTERNAL_ERROR',message:'Outcome not established.'}}),500);
    }
    if (method === 'hang') return;
    if (method === 'disconnect') return req.socket.destroy();
    if (method === 'invalid') return send(res, '{');
    if (method === 'large') return send(res, ' '.repeat(1024 * 1024 + 1));
    if (method === 'version') return send(res, '{"version":99,"ok":true,"result":{}}');
    if (method === 'model') return send(res, JSON.stringify({ version: 3, ok: true, result: { filename: 'bad.b3d', rootObjects: -1 } }));
    send(res, JSON.stringify({ version: 3, ok: true, result: { ready: true } }));
  });
  mock.listen(0, '127.0.0.1');
  t.after(() => {
    mock.closeAllConnections();
    return new Promise(resolve => mock.close(resolve));
  });
  await once(mock, 'listening');
  const testPort = mock.address().port;
  const client = createBridgeClient(async () => secret, 5000, testPort);

  await t.test('timeout, disconnect, incompatible version, malformed and oversized response, auth', async () => {
    await assert.rejects(createBridgeClient(async () => secret, 80, testPort)('hang', {}), { code: 'TIMEOUT' });
    await assert.rejects(client('disconnect', {}), { code: 'BRIDGE_UNAVAILABLE' });
    // Unknown/malformed success for a save is not permission to retry.
    await assert.rejects(client('saveLabModel', { modelContext: 'a'.repeat(64) }), { code: 'SAVE_OUTCOME_UNKNOWN' });
    await assert.rejects(client('version', {}), { code: 'PROTOCOL_MISMATCH' });
    await assert.rejects(client('invalid', {}), { code: 'INVALID_RESPONSE' });
    await assert.rejects(client('large', {}), { code: 'INVALID_RESPONSE' });
    await assert.rejects(client('model', {}), { code: 'INVALID_RESPONSE' });
    await assert.rejects(client('panels', {}), { code: 'INVALID_RESPONSE' });
    await assert.rejects(createBridgeClient(async () => 'wrong', 5000, testPort)('ping', {}), { code: 'UNAUTHORIZED' });
  });

  await t.test('property: admission errors preserve the confirmed invalid depth distinction',async()=>{
    await propertyAsync('bridge-admission-error',24,async r=>{
      const jobId='job-'+r.int(1,100000),widthMm=r.int(760,780);
      await assert.rejects(client('submitProduct',{jobId,widthMm,depthMm:r.int(1,339)}),{code:'INVALID_PRODUCT_DEPTH'});
      await assert.rejects(client('submitProduct',{jobId,widthMm,depthMm:r.int(340,360)}),{code:'JOB_OUTCOME_UNKNOWN'});
    });
  });
  await t.test('MCP legacy initialize, discovery and tool calls over real stdio', async () => {
    const home = await mkdtemp(join(tmpdir(), 'bazis-mcp-test-'));
    await writeFile(join(home, '.bazis-mcp-token'), secret);
    // Exercise real stdio with a test-only injected loopback port.
    const launcher = `import { serveStdio } from '@modelcontextprotocol/server/stdio';\nimport { createServer } from './dist/mcp-server.js';\nimport { createBridgeClient } from './dist/bridge-client.js';\nawait serveStdio(() => createServer(createBridgeClient(undefined, 5000, ${testPort})));`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', launcher], {
      env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: ['pipe', 'pipe', 'pipe']
    });
    child.stderr.resume();
    const exited = once(child, 'close');
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let id = 0;
    async function call(method, params = {}) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
      const line = await lines.next();
      assert.equal(line.done, false);
      const reply = JSON.parse(line.value);
      assert.equal(reply.id, id);
      return reply;
    }
    const watchdog = setTimeout(() => child.kill(), 8000);
    try {
      const init = await call('initialize', { protocolVersion: '2025-11-25', capabilities: {},
        clientInfo: { name: 'integration-test', version: '1' } });
      assert.equal(init.result.protocolVersion, '2025-11-25');
      child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
      const list = (await call('tools/list')).result.tools;
      assert.deepEqual(list.map(tool => tool.name).sort(), [
        'bazis_build_prepared_cabinet', 'bazis_build_project', 'bazis_check_order_revision', 'bazis_check_production_rules', 'bazis_compare_measured_variants', 'bazis_create_panel_in_block', 'bazis_edit_measured_project', 'bazis_generate_measured_drawings', 'bazis_get_environment', 'bazis_get_job', 'bazis_get_model_info', 'bazis_get_model_tree',
        'bazis_get_object', 'bazis_list_panels', 'bazis_ping', 'bazis_plan_cabinet', 'bazis_plan_drawer', 'bazis_plan_furniture', 'bazis_plan_measured_project', 'bazis_plan_product', 'bazis_plan_project', 'bazis_prepare_measured_draft', 'bazis_product_job', 'bazis_product_worker', 'bazis_review_order', 'bazis_save_lab_model', 'bazis_save_prepared_cabinet', 'bazis_shutdown_product_worker', 'bazis_submit_product', 'bazis_verify_measured_xml'
      ]);
      assert.equal(list.find(t=>t.name==='bazis_edit_measured_project').annotations.readOnlyHint,true);
      const edited=await call('tools/call',{name:'bazis_edit_measured_project',arguments:{
        measured:{source:'synthetic',width:500,height:800,depth:400,runs:[{id:'a',width:500,levels:[
          {id:'b',height:800,cabinet:{depthMm:400,panelThicknessMm:16,shelfCount:0}}]}]},
        operations:[{op:'addShelf',moduleId:'a/b'}]}});
      const change=JSON.parse(edited.result.content[0].text);
      assert.equal(change.diff.panels.added.length,1);
      assert.equal(change.productionApproved,false);
      const ping = await call('tools/call', { name: 'bazis_ping', arguments: {} });
      assert.deepEqual(JSON.parse(ping.result.content[0].text), { ready: true });
      const drawer = await call('tools/call', {name:'bazis_plan_drawer',arguments:{
        runner:'blum-tandem-560h',openingWidthMm:568,openingDepthMm:500,openingHeightMm:200,
        nominalLengthMm:450,sideThicknessMm:16,frontBackThicknessMm:16,boxHeightMm:140,
        bottomThicknessMm:8,bottomRecessMm:13,grooveDepthMm:5,grooveClearanceMm:0.2,boxBottomYmm:20,boxFrontZmm:0
      }});
      const draft=JSON.parse(drawer.result.content[0].text);
      assert.equal(draft.boxWidthMm,558);
      assert.equal(draft.boxDepthMm,440);
      assert.equal(draft.panels.length,5);
      const furniture = await call('tools/call', {name:'bazis_plan_furniture',arguments:{
        cabinet:{widthMm:1000,heightMm:800,depthMm:450,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
          sections:[{id:'left',openingWidthMm:400,shelfCount:2,shelfFrontInsetMm:20},{id:'right',openingWidthMm:552,shelfCount:1}]},
        fronts:[{sectionId:'left',hingeSide:'left',policy:'outer-overlay-71B3550-candidate'}],
        drawers:[{family:'movento',openingId:'right-opening-1',componentId:'a'.repeat(64)}],back:'overlay6'
      }});
      assert.equal(furniture.result.isError??false,false);
      const intent=JSON.parse(furniture.result.content[0].text);
      assert.equal(intent.carcass.panels.length,8);
      assert.equal(intent.fronts[0].hinges.length,2);
      assert.equal(intent.drawers[0].sourceBindingVerified,false);
      assert.equal(intent.nativeBuildReady,false);
      const rules = await call('tools/call', {
        name: 'bazis_check_production_rules',
        arguments: {
          project: {
            overallDimensions: [{ id: 'W', nominalMm: 2400, actualMm: 2403 }],
            openingGaps: [{ id: 'door-1', kind: 'door', gapMm: 2.0 }],
            drawingScales: ['1:20']
          },
          shopProfile: { allowedCoreThicknessesMm: [16, 18] }
        }
      });
      assert.equal(rules.result.isError ?? false, false);
      const compliance = JSON.parse(rules.result.content[0].text);
      assert.equal(compliance.ok, true);
      assert.equal(compliance.productionApproved, false);
      const badRules = await call('tools/call', {
        name: 'bazis_check_production_rules',
        arguments: {
          project: {},
          mirroredBevels: [{
            first: { id: 'a', artPos: '1', frontFace: 0, bevelHigh: true },
            second: { id: 'b', artPos: '2', frontFace: 1, bevelHigh: true }
          }]
        }
      });
      assert.equal(badRules.result.isError, true);
      assert.equal(JSON.parse(badRules.result.content[0].text).code, 'INVALID_PRODUCTION_RULES_INPUT');
      const invalidResult = await call('tools/call', { name: 'bazis_get_model_info', arguments: {} });
      assert.equal(invalidResult.result.isError, true);
      assert.equal(JSON.parse(invalidResult.result.content[0].text).code, 'INVALID_RESPONSE');
      const invalid = await call('tools/call', { name: 'bazis_get_model_tree', arguments: { limit: 999 } });
      assert.ok(invalid.error || invalid.result.isError);
    } finally {
      clearTimeout(watchdog);
      child.kill();
      await exited;
      await rm(join(home, '.bazis-mcp-token'), { force: true });
      await rmdir(home);
    }
  });
});

async function preparedCabinetBridge(){
  // Adapter contract test: the runtime stub intentionally does NOT emulate
  // native panel, band, drilling or filesystem operations.
  const source=await readFile(new URL('../bridge/bazis-bridge.js',import.meta.url),'utf8');
  const slot='const cabinetRuntime = null; // BAZIS_PREPARED_CABINET';
  assert.equal(source.split(slot).length,2);
  let built=0,saved=0,preflights=0,listener;
  const stub={
    preflight(){preflights++},
    canBuild(){return built===0},
    canSave(){return built===1&&saved===0},
    buildPrepared(){built++; return {blockUid:'108',objects:18,panelCount:7,bandsApplied:6,
      totalBandLengthMm:4512,nativeCalculatedHoles:16}},
    savePrepared(){saved++;return {relativePath:'export/result.b3d',bytes:40000,sha256:'c'.repeat(64)}}
  };
  runInNewContext(source.replace(slot,'const cabinetRuntime = stub;'),{
    stub,Buffer,TextDecoder,process,setTimeout,clearTimeout,console:{log(){},error(){}},
    require(name){
      if(name==='fs')return {readFileSync:()=>secret};
      if(name==='http')return {createServer(...args){
        listener=createServer(...args);
        const listen=listener.listen.bind(listener);
        listener.listen=(options,...rest)=>listen({...options,port:0},...rest);
        return listener;
      }};
      return require(name);
    },
    currentFileData:{model:syntheticModel(),filename:'C:\\scratch\\synthetic.b3d'},
    objectTypeChecker:checker,apiVersion:{GetRealScriptApiVersion:()=>9},
    execution:{ContinueExecution(){},CancelExecution(){}}
  });
  await once(listener,'listening');
  const client=createBridgeClient(async()=>secret,5000,listener.address().port);
  const close=()=>{listener.closeAllConnections();if(listener.listening)return new Promise(resolve=>listener.close(resolve));};
  return {client,close,state:()=>({built,saved,preflights})};
}
test('prepared cabinet bridge routing requires fresh context and separate one-shot save', {timeout:10000}, async t=>{
  const f=await preparedCabinetBridge(),{client}=f;
  t.after(f.close);
  assert.equal(f.state().preflights,1);
  assert.equal((await client('environment',{})).readOnly,false);
  const old=(await client('model',{})).modelContext;
  await assert.rejects(client('savePreparedCabinet',{modelContext:old}),{code:'SAVE_NOT_AUTHORIZED'});
  await assert.rejects(client('buildPreparedCabinet',{modelContext:'f'.repeat(64)}),{code:'MODEL_CONTEXT_CHANGED'});
  assert.equal(f.state().built,0);
  const build=await client('buildPreparedCabinet',{modelContext:old});
  assert.equal(build.nativeCalculatedHoles,16);
  assert.notEqual(build.modelContext,old);
  await assert.rejects(client('buildPreparedCabinet',{modelContext:build.modelContext}),{code:'WRITE_NOT_AUTHORIZED'});
  await assert.rejects(client('savePreparedCabinet',{modelContext:old}),{code:'MODEL_CONTEXT_CHANGED'});
  assert.equal(f.state().saved,0);
  assert.equal((await client('savePreparedCabinet',{modelContext:build.modelContext})).relativePath,'export/result.b3d');
  assert.equal(f.state().built,1);assert.equal(f.state().saved,1);
  await assert.rejects(client('savePreparedCabinet',{modelContext:build.modelContext}),{code:'SAVE_NOT_AUTHORIZED'});
  assert.equal((await client('environment',{})).readOnly,true);
});

test('property: prepared cabinet routing follows a separate build/save state machine',{timeout:30000},async()=>{
  await propertyAsync('prepared-cabinet-sequence',16,async r=>{
    const f=await preparedCabinetBridge(),{client}=f;
    try{
      const original=(await client('model',{})).modelContext;
      let current=original,built=0,saved=0;
      const commands=Array.from({length:r.int(3,10)},()=>r.pick(['build','save','stale-build','stale-save','read']));
      commands.push('build','save','build','save');
      for(const cmd of commands){
        if(cmd==='read'){assert.equal((await client('model',{})).modelContext,current);continue;}
        const method=cmd.endsWith('build')?'buildPreparedCabinet':'savePreparedCabinet';
        const stale=cmd.startsWith('stale'),context=stale?'f'.repeat(64):current;
        assert.notEqual(current,'f'.repeat(64));
        const denied=method==='buildPreparedCabinet'?(built?'WRITE_NOT_AUTHORIZED':stale?'MODEL_CONTEXT_CHANGED':null):
          (!built||saved?'SAVE_NOT_AUTHORIZED':stale?'MODEL_CONTEXT_CHANGED':null);
        if(denied)await assert.rejects(client(method,{modelContext:context}),{code:denied});
        else{
          const reply=await client(method,{modelContext:context});
          if(method==='buildPreparedCabinet'){built++;assert.notEqual(reply.modelContext,original);assert.equal(reply.saved,false);current=reply.modelContext;}
          else{saved++;assert.equal(reply.modelContext,current);assert.equal(reply.saved,true);assert.equal(reply.reopenRequired,true);}
        }
        assert.deepEqual(f.state(),{built,saved,preflights:1});
      }
      assert.equal(built,1);assert.equal(saved,1);assert.equal((await client('environment',{})).readOnly,true);
    }finally{await f.close();}
  });
});

test('v5 worker queue reaches both real MCP job tools through authenticated HTTP and strict response contract',{timeout:20000},async()=>{
 const {hingedSectionFixture}=await import('../fixtures/hinged-section-native.mjs');
 const plan={...hingedSectionFixture().plan,projectId:'layout-'+'a'.repeat(32)};
 const bridge=await readFile(new URL('../bridge/bazis-bridge.js',import.meta.url),'utf8');
 const worker=await readFile(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
 let listener,abort,allowed=false,builds=0,closed=0;
 const hostConfig={grant:{},canDispatch:()=>allowed,onAbortReady:f=>{abort=f;},onReady(){},onError:e=>{throw e;},onClosed(){closed++;}};
 const context={hostConfig,Buffer,TextDecoder,process,setTimeout,clearTimeout,console:{log(){},error(){}},
  require(name){
   if(name==='fs')return {readFileSync:()=>secret};
   if(name==='http')return {createServer(...args){
    listener=createServer(...args);const listen=listener.listen.bind(listener);
    listener.listen=(options,...rest)=>listen({...options,port:0},...rest);return listener;
   }};
   return require(name);
  },
  currentFileData:{model:syntheticModel(),filename:'C:\\scratch\\synthetic.b3d'},
  objectTypeChecker:checker,apiVersion:{GetRealScriptApiVersion:()=>9},execution:{ContinueExecution(){},CancelExecution(){}}
 };
 runInNewContext(worker,context);
 // Exercise the real queue and HTTP bridge; only the native geometry builder
 // is stubbed here. Native adapters are separately covered by their own suite.
 context.createProductWorker=(_grant,ErrorType,canDispatch)=>context.createProductQueue({
  workerId:'movento-worker-'+'b'.repeat(32),projectPlans:[plan,{...plan,projectId:'layout-'+'c'.repeat(32)}],maxJobs:2,expiresAt:Date.now()+60000
 },{canDispatch,now:()=>Date.now(),schedule:f=>setTimeout(f,10),record(){},log(){},
  build(){builds++;return {outputRelativePath:'project-'+'d'.repeat(32)+'/export/result.b3d',sha256:'e'.repeat(64),bytes:1000,diagnostic:null,
   fixtureFree:true,positionsVerified:true,attachmentVerified:true,physicalMeshVerified:false,frontAttachmentVerified:true,motionClearanceVerified:false};}
 },ErrorType);
 runInNewContext(bridge.replace('\nstartBazisBridge();','\nstartBazisBridge(hostConfig);'),context);
 await once(listener,'listening');const port=listener.address().port;
 const client=createBridgeClient(async()=>secret,5000,port);
 let child,exited,watchdog,home;
 try{
  await assert.rejects(client('submitProject',{projectId:plan.projectId,jobId:'one'}),{code:'WORKER_NOT_IDLE'});
  assert.equal(builds,0);allowed=true;
  home=await mkdtemp(join(tmpdir(),'bazis-v5-mcp-'));await writeFile(join(home,'.bazis-mcp-token'),secret);
  const launcher=`import { serveStdio } from '@modelcontextprotocol/server/stdio';\nimport { createServer } from './dist/mcp-server.js';\nimport { createBridgeClient } from './dist/bridge-client.js';\nawait serveStdio(() => createServer(createBridgeClient(undefined, 5000, ${port}))); `;
  child=spawn(process.execPath,['--input-type=module','-e',launcher],{env:{...process.env,HOME:home,USERPROFILE:home},stdio:['pipe','pipe','pipe']});
  child.stderr.resume();exited=once(child,'close');watchdog=setTimeout(()=>child.kill(),10000);
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();let seq=0;
  async function call(method,params={}){
   child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++seq,method,params})+'\n');
   const line=await lines.next();assert.equal(line.done,false);const reply=JSON.parse(line.value);assert.equal(reply.id,seq);assert.equal(reply.error,undefined);return reply.result;
  }
  async function tool(name,args){const reply=await call('tools/call',{name,arguments:args});assert.equal(reply.isError??false,false,JSON.stringify(reply));return JSON.parse(reply.content[0].text);}
  await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'v5-test',version:'1'}});
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const args={projectId:plan.projectId,jobId:'one'};
  assert.equal((await tool('bazis_plan_project',{projectId:plan.projectId})).schemaVersion,5);
  assert.equal((await tool('bazis_build_project',args)).state,'queued');
  let job;for(let i=0;i<30;i++){job=await tool('bazis_get_job',{jobId:'one'});if(job.state==='verified')break;await delay(20);}
  assert.equal(job.state,'verified');assert.equal(job.frontAttachmentVerified,true);assert.equal(job.motionClearanceVerified,false);
  assert.deepEqual(await tool('bazis_product_job',{jobId:'one'}),job);
  assert.deepEqual(await tool('bazis_build_project',args),job);assert.equal(builds,1);
  allowed=false;await assert.rejects(client('productWorker',{}),{code:'WORKER_NOT_IDLE'});
  const stopped=once(listener,'close');abort();await stopped;
  assert.equal(listener.listening,false);assert.equal(closed,0);
  await assert.rejects(client('productWorker',{}),{code:'BRIDGE_UNAVAILABLE'});
 }finally{
  clearTimeout(watchdog);if(child){child.kill();await exited;}
  if(listener.listening){listener.closeAllConnections();await new Promise(resolve=>listener.close(resolve));}
  if(home)await rm(home,{recursive:true,force:true});
 }
});
