import {property} from '../fixtures/property.mjs';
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
    const draftSpec = { ...spec, frontEdgeBandThicknessMm: 1, carcassJoinery: 'dowel8x30' };
    const toolDraft = await call('tools/call', { name: listed.name, arguments: draftSpec });
    const draft = JSON.parse(toolDraft.result.content[0].text).fabricationDraft;
    assert.equal(draft.frontBands.length, 6);
    assert.equal(draft.dowelJoints.length, 8);
    const invalidDowel = await call('tools/call', { name: listed.name,
      arguments: { ...draftSpec, panelThicknessMm: 15 } });
    assert.equal(invalidDowel.result.isError, true);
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

test('front bands reduce core depths without changing the finished envelope, including inset shelves', () => {
  const nominal = planCabinet(spec);
  assert.equal(nominal.fabricationDraft, undefined);
  for (const frontEdgeBandThicknessMm of [0.5, 1, 2]) {
    const plan = planCabinet({ ...spec, frontEdgeBandThicknessMm });
    const draft = plan.fabricationDraft;
    assert.deepEqual(plan.panels, nominal.panels);
    assert.deepEqual(plan.overallMm, nominal.overallMm);
    assert.deepEqual(plan.cutList, nominal.cutList);
    assert.deepEqual(draft.coreCutList.map(p => p.faceDepthMm),
      [560, 560, 540].map(depth => depth - frontEdgeBandThicknessMm));
    assert.deepEqual(draft.frontBands.map(b => b.lengthMm), [720, 720, 768, 768, 768, 768]);
    assert.deepEqual(draft.dowelJoints, []);
    for (const { id, originMm, sizeMm } of plan.panels) {
      const band = draft.frontBands.find(b => b.panelId === id);
      const core = draft.partCores.find(c => c.panelId === id);
      assert.equal(band.widthMm, 16);
      assert.equal(core.originMm.z, originMm.z + band.thicknessMm);
      assert.equal(core.sizeMm.z, sizeMm.z - band.thicknessMm);
      assert.equal(core.originMm.z + core.sizeMm.z, originMm.z + sizeMm.z);
    }
  }
});

test('each dowel has two coaxial blind holes entirely within the corresponding cores', () => {
  const sample = planCabinet({ ...spec, carcassJoinery: 'dowel8x30', frontEdgeBandThicknessMm: 1 });
  const first = sample.fabricationDraft.dowelJoints[0];
  assert.deepEqual(first, { id: 'left-bottom-front', dowel: { diameterMm: 8, lengthMm: 30 }, holes: [
    { panelId: 'side-left', entryMm: { x: 16, y: 8, z: 40 },
      direction: { x: -1, y: 0, z: 0 }, diameterMm: 8, depthMm: 12 },
    { panelId: 'bottom', entryMm: { x: 16, y: 8, z: 40 },
      direction: { x: 1, y: 0, z: 0 }, diameterMm: 8, depthMm: 20 }
  ]});
  for (const t of [16, 17, 18, 38, 100]) {
    const result = planCabinet({ widthMm: 2 * t + 44, heightMm: 4 * t + 10, depthMm: 120,
      panelThicknessMm: t, shelfCount: 2, frontEdgeBandThicknessMm: 2, carcassJoinery: 'dowel8x30' });
    const { partCores, dowelJoints } = result.fabricationDraft;
    assert.equal(dowelJoints.length, 8);
    assert.equal(new Set(dowelJoints.map(joint => joint.id)).size, 8);
    const holeBoxes = [];
    for (const { dowel, holes } of dowelJoints) {
      const [a, b] = holes;
      assert.deepEqual(a.entryMm, b.entryMm);
      assert.equal(a.direction.x, -b.direction.x);
      assert.equal(a.depthMm + b.depthMm - dowel.lengthMm, 2);
      for (const h of holes) {
        const panel = partCores.find(c => c.panelId === h.panelId);
        assert.ok(panel && !h.panelId.startsWith('shelf'));
        const r = h.diameterMm / 2;
        const entry = h.entryMm.x;
        const tip = entry + h.direction.x * h.depthMm;
        const faceMin = panel.originMm.x;
        const faceMax = faceMin + panel.sizeMm.x;
        assert.equal(entry, h.direction.x === 1 ? faceMin : faceMax);
        assert.ok(tip >= faceMin + 4 && tip <= faceMax - 4);
        for (const axis of ['y', 'z']) {
          assert.ok(h.entryMm[axis] - r >= panel.originMm[axis]);
          assert.ok(h.entryMm[axis] + r <= panel.originMm[axis] + panel.sizeMm[axis]);
        }
        const lo = { x: Math.min(entry, tip), y: h.entryMm.y - r, z: h.entryMm.z - r };
        const hi = { x: Math.max(entry, tip), y: h.entryMm.y + r, z: h.entryMm.z + r };
        for (const box of holeBoxes.filter(box => box.panelId === h.panelId)) {
          assert.ok(['x', 'y', 'z'].some(dim => box.hi[dim] <= lo[dim] || hi[dim] <= box.lo[dim]));
        }
        holeBoxes.push({ panelId: h.panelId, lo, hi });
      }
    }
    assert.equal(holeBoxes.length, 16);
  }
  const noBand = planCabinet({ ...spec, carcassJoinery: 'dowel8x30' }).fabricationDraft;
  assert.equal(noBand.frontBands.length, 0);
  assert.equal(noBand.dowelJoints.length, 8);
});

test('rejects unsupported features and geometry too small for banding or blind holes', () => {
  for (const overrides of [
    { panelThicknessMm: 15 }, { widthMm: 75 }, { depthMm: 119, shelfFrontInsetMm: 0 }
  ]) assert.throws(() => planCabinet({ ...spec, carcassJoinery: 'dowel8x30', ...overrides }), CabinetGeometryError);
  assert.throws(() => planCabinet({ ...spec, shelfFrontInsetMm: 559, frontEdgeBandThicknessMm: 1 }),
    CabinetGeometryError);
  for (const overrides of [
    { frontEdgeBandThicknessMm: 0 }, { frontEdgeBandThicknessMm: 1.5 }, { carcassJoinery: 'screw' }
  ]) assert.throws(() => planCabinet({ ...spec, ...overrides }), { name: 'ZodError' });
});

test('optional overlays preserve carcass and produce correct front gaps and separate core cuts',()=>{
  const input={...spec,widthMm:901,back:'overlay6',doors:'overlay-double16',frontEdgeBandThicknessMm:1,carcassJoinery:'dowel8x30'};
  const a=planCabinet(input), b=planCabinet({...spec,widthMm:901,frontEdgeBandThicknessMm:1,carcassJoinery:'dowel8x30'});
  assert.deepEqual(a.panels.slice(0,b.panels.length),b.panels);
  assert.deepEqual(a.fabricationDraft.dowelJoints,b.fabricationDraft.dowelJoints);
  assert.deepEqual(a.overallMm,{x:901,y:720,z:584});
  const [back,left,right]=a.panels.slice(-3);
  assert.deepEqual(back.sizeMm,{x:901,y:720,z:6});
  assert.equal(back.originMm.z,560);
  assert.equal(left.originMm.z,-18);
  assert.equal(left.originMm.x,2);
  assert.equal(right.originMm.x-left.originMm.x-left.sizeMm.x,2);
  assert.equal(right.originMm.x+right.sizeMm.x,899);
  assert.equal(left.sizeMm.y,716);
  assert.equal(a.fabricationDraft.doorBands.length,8);
  assert.equal(a.fabricationDraft.frontBands.length,6);
  assert.deepEqual(a.fabricationDraft.partCores.find(p=>p.panelId==='back').sizeMm,back.sizeMm);
  assert.equal(a.fabricationDraft.partCores.find(p=>p.panelId==='door-left').sizeMm.x,left.sizeMm.x-2);
  assert.equal(a.fabricationDraft.coreCutList.find(p=>p.part==='door-left').faceLengthMm,714);
  for(const p of a.panels) for(const q of a.panels) if(p.id!==q.id) {
    assert.ok(['x','y','z'].some(k=>p.originMm[k]+p.sizeMm[k]<=q.originMm[k]||
      q.originMm[k]+q.sizeMm[k]<=p.originMm[k]));
  }
  assert.ok(a.exclusions.includes('hinge selection and drilling'));
});

test('property: banded carcasses keep finished geometry and paired blind bore invariants',()=>{
  property('cabinet-fabrication',96,r=>{
    const t=r.int(16,38),widthMm=r.int(2*t+80,1400),heightMm=r.int(400,1800),depthMm=r.int(180,700),shelfCount=r.int(0,5),
      input={widthMm,heightMm,depthMm,panelThicknessMm:t,shelfCount,shelfFrontInsetMm:shelfCount?r.int(0,40):0};
    const plain=planCabinet(input),band=r.pick([0.5,1,2]),p=planCabinet({...input,frontEdgeBandThicknessMm:band,carcassJoinery:'dowel8x30'});
    assert.deepEqual(p.panels,plain.panels);assert.deepEqual(p.overallMm,plain.overallMm);
    const draft=p.fabricationDraft;
    assert.equal(draft.dowelJoints.length,8);
    for(const panel of p.panels){
      const core=draft.partCores.find(x=>x.panelId===panel.id);
      assert.equal(core.sizeMm.z,panel.sizeMm.z-band);
    }
    for(const {holes,dowel} of draft.dowelJoints){
      const [a,b]=holes;assert.deepEqual(a.entryMm,b.entryMm);
      assert.equal(a.direction.x,-b.direction.x);assert.equal(a.depthMm+b.depthMm,dowel.lengthMm+2);
      for(const h of holes){
        const core=draft.partCores.find(x=>x.panelId===h.panelId),tip=h.entryMm.x+h.direction.x*h.depthMm;
        assert.ok(tip>=core.originMm.x+4&&tip<=core.originMm.x+core.sizeMm.x-4);
        for(const axis of ['y','z'])assert.ok(h.entryMm[axis]-h.diameterMm/2>=core.originMm[axis]&&h.entryMm[axis]+h.diameterMm/2<=core.originMm[axis]+core.sizeMm[axis]);
      }
    }
  });
});
