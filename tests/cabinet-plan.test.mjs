import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { CabinetGeometryError, planCabinet } from '../dist/cabinet-plan.js';

const spec = { widthMm: 800, heightMm: 720, depthMm: 560, panelThicknessMm: 16,
  shelfCount: 2, shelfFrontInsetMm: 20 };

test('nominal cut list and cabinet-frame positions for an independently calculated example', () => {
  const result = planCabinet(spec);
  assert.deepEqual(result.openingHeightsMm, [219, 219, 218]);
  assert.deepEqual(result.cutList, [
    { part: 'side', quantity: 2, faceLengthMm: 720, faceDepthMm: 560, thicknessMm: 16 },
    { part: 'top-bottom', quantity: 2, faceLengthMm: 768, faceDepthMm: 560, thicknessMm: 16 },
    { part: 'shelf', quantity: 2, faceLengthMm: 768, faceDepthMm: 540, thicknessMm: 16 }
  ]);
  assert.deepEqual(result.panels.map(p => p.originMm), [
    { x: 0, y: 0, z: 0 }, { x: 784, y: 0, z: 0 }, { x: 16, y: 0, z: 0 },
    { x: 16, y: 704, z: 0 }, { x: 16, y: 235, z: 20 }, { x: 16, y: 470, z: 20 }
  ]);
});

test('cases with zero to 32 shelves fit without panel intersections', () => {
  const axes = ['x', 'y', 'z'];
  for (let shelfCount = 0; shelfCount <= 32; shelfCount++) {
    for (const t of [1, 16, 38]) {
      const wallHeights = [(shelfCount + 2) * t + shelfCount + 1, 2501];
      for (const heightMm of wallHeights) {
        const result = planCabinet({ ...spec, shelfCount, shelfFrontInsetMm: shelfCount ? 20 : 0,
          heightMm, panelThicknessMm: t });
        const { overallMm, openingHeightsMm, panels, cutList } = result;
        assert.equal(panels.length, 4 + shelfCount);
        assert.equal(cutList.reduce((n, item) => n + item.quantity, 0), panels.length);
        assert.equal(openingHeightsMm.length, shelfCount + 1);
        assert.ok(Math.min(...openingHeightsMm) >= 1);
        assert.ok(Math.max(...openingHeightsMm) - Math.min(...openingHeightsMm) <= 1);
        assert.equal(openingHeightsMm.reduce((a, b) => a + b, 0) + (shelfCount + 2) * t, heightMm);
        for (const [i, a] of panels.entries()) {
          for (const axis of axes) {
            assert.ok(a.originMm[axis] >= 0);
            assert.ok(a.sizeMm[axis] > 0);
            assert.ok(a.originMm[axis] + a.sizeMm[axis] <= overallMm[axis]);
          }
          for (const b of panels.slice(i + 1)) {
            assert.ok(axes.some(axis =>
              a.originMm[axis] + a.sizeMm[axis] <= b.originMm[axis] ||
              b.originMm[axis] + b.sizeMm[axis] <= a.originMm[axis]
            ), a.id + ' intersects ' + b.id);
          }
        }
      }
    }
  }
  const { shelfFrontInsetMm: _, ...noInset } = spec;
  assert.equal(planCabinet(noInset).panels.at(-1).sizeMm.z, 560);
});

test('rejects unusable geometry and malformed specs', () => {
  for (const overrides of [
    { widthMm: 32 }, { heightMm: 66 }, { shelfFrontInsetMm: 560 },
    { shelfCount: 0 }
  ]) assert.throws(() => planCabinet({ ...spec, ...overrides }), CabinetGeometryError);
  for (const overrides of [
    { widthMm: 800.5 }, { heightMm: '720' }, { depthMm: Infinity },
    { thicknessMm: 16 }, { shelfCount: 33 }, { shelfFrontInsetMm: -1 }
  ]) assert.throws(() => planCabinet({ ...spec, ...overrides }), { name: 'ZodError' });
});

test('real MCP stdio builds an offline draft with no bridge token or files', async () => {
  const home = await mkdtemp(join(tmpdir(), 'bazis-cabinet-plan-'));
  const child = spawn(process.execPath, ['dist/server.js'], {
    env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: ['pipe', 'pipe', 'pipe']
  });
  const done = once(child, 'close');
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let nextId = 0;
  async function call(method, params = {}) {
    const id = ++nextId;
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    const line = await lines.next();
    assert.equal(line.done, false);
    const reply = JSON.parse(line.value);
    assert.equal(reply.id, id);
    return reply;
  }
  const watchdog = setTimeout(() => child.kill(), 8000);
  try {
    await call('initialize', { protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'cabinet-test', version: '1' } });
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const listed = (await call('tools/list')).result.tools.find(t => t.name === 'bazis_plan_cabinet');
    assert.equal(listed.annotations.readOnlyHint, true);
    const result = await call('tools/call', { name: listed.name, arguments: spec });
    assert.deepEqual(JSON.parse(result.result.content[0].text), planCabinet(spec));
    const invalid = await call('tools/call', { name: listed.name, arguments: { ...spec, widthMm: 32 } });
    assert.equal(invalid.result.isError, true);
    assert.equal(JSON.parse(invalid.result.content[0].text).code, 'INVALID_CABINET_GEOMETRY');
    const ping = await call('tools/call', { name: 'bazis_ping', arguments: {} });
    assert.equal(JSON.parse(ping.result.content[0].text).code, 'TOKEN_CONFIG');
    assert.deepEqual(await readdir(home), []);
  } finally {
    clearTimeout(watchdog);
    child.kill();
    await done;
    await rm(home, { recursive: true, force: true });
  }
});
