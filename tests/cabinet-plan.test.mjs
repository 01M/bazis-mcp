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

const drawer = {
  id: 'd1', runner: 'blum-movento-760h', nominalLengthMm: 350, boxBottomYmm: 30, boxHeightMm: 140,
  sideThicknessMm: 16, frontBackThicknessMm: 16, bottomThicknessMm: 16, bottomRecessMm: 13,
  front: { mode: 'overlay', bottomYmm: 2, heightMm: 220, thicknessMm: 24 }
};

test('one MOVENTO cabinet has eleven cuts and a four-edged facade without doors', () => {
  const input = { widthMm: 600, heightMm: 800, depthMm: 374, panelThicknessMm: 16, shelfCount: 0,
    back: { mode: 'inset', thicknessMm: 10 }, drawers: [drawer] };
  const plan = planCabinet({ ...input, frontEdgeBandThicknessMm: 1 });
  assert.deepEqual(plan.cutList, planCabinet(input).cutList);
  assert.equal(plan.cutList.reduce((n, r) => n + r.quantity, 0), 11);
  const draft = plan.fabricationDraft;
  assert.deepEqual(draft.coreCutList.filter(c => c.part.startsWith('d1-')).map(c =>
    [c.part, c.quantity, c.faceLengthMm, c.faceDepthMm, c.thicknessMm]), [
    ['d1-facade', 1, 218, 594, 24],
    ['d1-side-left', 1, 340, 140, 16], ['d1-side-right', 1, 340, 140, 16],
    ['d1-front', 1, 526, 111, 16], ['d1-back', 1, 526, 111, 16], ['d1-bottom', 1, 526, 340, 16]
  ]);
  assert.equal(draft.doorBands.length, 4);
  assert.equal(draft.frontBands.length, 4);
  assert.deepEqual(draft.partCores.find(c => c.panelId === 'd1-facade').originMm, { x: 3, y: 3, z: -26 });
});

test('cabinet report agrees with actual door gaps and rejects ambiguous physical IDs or empty partition cores', () => {
  const doors = { mode: 'overlay-single-left', thicknessMm: 18 };
  const plan = planCabinet({ ...spec, doors });
  const door = plan.panels.find(p => p.role === 'door');
  assert.equal(plan.overlayDraft.doorGapMm, door.originMm.x);
  assert.equal(plan.overlayDraft.doorStandOffMm, -door.originMm.z - door.sizeMm.z);
  const sections = [{ id: 'front', openingWidthMm: 352, shelfCount: 0 },
    { id: 'drawers', openingWidthMm: 400, shelfCount: 0 }];
  const base = { widthMm: 800, heightMm: 720, depthMm: 560, panelThicknessMm: 16, sections };
  assert.throws(() => planCabinet({ ...base, sections: [
    { ...sections[0], doors }, { ...sections[1], drawers: [{ ...drawer, id: 'door-left' }] }
  ] }), /Duplicate physical panel/);
  assert.throws(() => planCabinet({ ...base, depthMm: 11,
    back: { mode: 'inset', thicknessMm: 10 }, frontEdgeBandThicknessMm: 1 }), /positive core on partition/);
});

test('renaming drawer parts and varying section geometry conserves all cuts, core volumes and edge widths', () => {
  property('cabinet-section-cuts', 96, r => {
    const t = r.int(14, 24), a = r.int(300, 600), b = r.int(300, 600), band = r.pick([0.5, 1, 2]);
    const mode = r.pick(['inset', 'overlay', undefined]), thicknessMm = r.int(12, 24);
    const dr = { ...drawer, runner: r.pick(['blum-movento-760h', 'blum-tandem-560h']),
      nominalLengthMm: r.pick([350, 400, 450]), sideThicknessMm: r.int(11, 16),
      bottomThicknessMm: r.int(4, 20), frontBackThicknessMm: r.int(8, 32), boxFrontZmm: 30,
      front: mode && { ...drawer.front, mode, bottomYmm: 35, thicknessMm } };
    const left = { id: 's-1', openingWidthMm: a, shelfCount: r.int(0, 3),
      doors: r.pick([undefined, { mode: 'overlay-double', thicknessMm: 18 }]) };
    const base = { widthMm: a + b + 3 * t, heightMm: 820, depthMm: 560, panelThicknessMm: t,
      countertop: { thicknessMm: r.int(25, 50), frontMm: r.int(0, 50) },
      shelfThicknessMm: r.int(12, 28), frontEdgeBandThicknessMm: band };
    const build = id => planCabinet({ ...base, sections: [left,
      { id: 'right', openingWidthMm: b, shelfCount: 0, drawers: [{ ...dr, id }] }] });
    const p = build(r.pick(['door', 'door-left', 'top', 'filler', 'side', 'shelf']));
    const draft = p.fabricationDraft;
    const volume = s => s.x * s.y * s.z;
    const check = (cuts, parts) => {
      assert.equal(new Set(cuts.map(c => c.part)).size, cuts.length);
      assert.equal(cuts.reduce((n, c) => n + c.quantity, 0), p.panels.length);
      assert.equal(cuts.reduce((v, c) => v + c.quantity * c.faceLengthMm * c.faceDepthMm * c.thicknessMm, 0),
        parts.reduce((v, part) => v + volume(part.sizeMm), 0));
    };
    check(p.cutList, p.panels);
    check(draft.coreCutList, draft.partCores);
    assert.deepEqual(draft.partCores.map(c => c.panelId), p.panels.map(part => part.id));
    const shape = plan => plan.fabricationDraft.partCores.map(({ originMm, sizeMm }) => [originMm, sizeMm]);
    assert.deepEqual(shape(p), shape(build('other')));
    const fronts = p.panels.filter(part => ['door', 'drawer-facade'].includes(part.role));
    assert.equal(draft.doorBands?.length ?? 0, fronts.length * 4);
    for (const edge of [...draft.frontBands, ...(draft.doorBands ?? [])]) {
      const { role, sizeMm } = p.panels.find(part => part.id === edge.panelId);
      const stock = edge.edge !== 'front' ? sizeMm.z : ['side', 'partition'].includes(role) ? sizeMm.x : sizeMm.y;
      assert.equal(edge.widthMm, stock);
    }
  });
});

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
    const sectioned={widthMm:800,heightMm:720,depthMm:560,panelThicknessMm:16,
      sections:[{id:'a',openingWidthMm:320,shelfCount:1},{id:'b',openingWidthMm:432,shelfCount:2}]};
    const sectionReply=await call('tools/call',{name:listed.name,arguments:sectioned});
    assert.deepEqual(JSON.parse(sectionReply.result.content[0].text),planCabinet(sectioned));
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

test('sectioned carcass shares one partition and reports explicit contact and opening identities',()=>{
  const input={widthMm:1000,heightMm:800,depthMm:400,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
    carcassJoinery:'dowel8x30',sections:[{id:'left',openingWidthMm:400,shelfCount:2,shelfFrontInsetMm:20},
      {id:'right',openingWidthMm:552,shelfCount:1}]};
  const p=planCabinet(input),{sectionLayout:l}=p;
  assert.equal(p.panels.length,8);assert.equal(p.openingHeightsMm,undefined);
  assert.deepEqual(p.panels.find(x=>x.id==='partition-1'),{id:'partition-1',role:'partition',
    originMm:{x:416,y:16,z:0},sizeMm:{x:16,y:768,z:400}});
  assert.equal(l.sections[0].rightPanelId,l.sections[1].leftPanelId);
  assert.deepEqual(l.sections.map(s=>s.openings.map(o=>o.clearSizeMm)),[
    [{x:400,y:246,z:380},{x:400,y:245,z:380},{x:400,y:245,z:380}],
    [{x:552,y:376,z:400},{x:552,y:376,z:400}]]);
  assert.equal(l.unresolvedContacts.length,8);assert.equal(l.attachmentVerified,false);
  assert.equal(p.fabricationDraft.dowelJoints.length,8);
  assert.ok(p.fabricationDraft.dowelJoints.every(j=>j.holes.every(h=>!h.panelId.startsWith('section-')&&!h.panelId.startsWith('partition-'))));
  assert.equal(p.fabricationDraft.frontBands.find(b=>b.panelId==='partition-1').lengthMm,768);
  assert.equal(p.cutList.reduce((n,r)=>n+r.quantity,0),p.panels.length);
  for(const bad of [{...input,shelfCount:0},{...input,shelfFrontInsetMm:2},{...input,doors:'overlay-double16'},
    {...input,sections:[input.sections[0],{...input.sections[1],id:'left'}]},
    {...input,widthMm:1001},{...input,heightMm:45},
    {...input,sections:[{...input.sections[0],shelfFrontInsetMm:399},input.sections[1]]}])
    assert.throws(()=>planCabinet(bad),CabinetGeometryError);
});
test('property: section openings partition exact carcass space and every unresolved contact matches a real shared face',()=>{
  property('shared-carcass',128,r=>{
    const n=r.int(2,4),t=r.int(16,30),D=r.int(250,700),H=r.int(500,1800);
    const sections=Array.from({length:n},(_,i)=>({id:'s'+i,openingWidthMm:r.int(160,450),shelfCount:r.int(0,5)}))
      .map(s=>({...s,shelfFrontInsetMm:s.shelfCount?r.int(0,40):0}));
    const W=sections.reduce((a,b)=>a+b.openingWidthMm,0)+(n+1)*t;
    const input={widthMm:W,heightMm:H,depthMm:D,panelThicknessMm:t,sections,frontEdgeBandThicknessMm:1};
    const p=planCabinet(input),l=p.sectionLayout,axes=['x','y','z'];
    assert.equal(p.panels.length,4+n-1+sections.reduce((a,s)=>a+s.shelfCount,0));
    assert.equal(p.panels.filter(a=>a.role==='partition').length,n-1);
    assert.equal(new Set(p.panels.map(a=>a.id)).size,p.panels.length);
    assert.equal(p.cutList.reduce((a,b)=>a+b.quantity,0),p.panels.length);
    let x=t;
    for(const [i,s] of l.sections.entries()){
      const request=sections[i];assert.equal(s.id,request.id);
      if(i>0)assert.equal(l.sections[i-1].rightPanelId,s.leftPanelId);
      assert.equal(s.openings.length,request.shelfCount+1);
      assert.equal(s.openings.reduce((a,o)=>a+o.clearSizeMm.y,0)+(request.shelfCount+2)*t,H);
      let y=t;
      assert.deepEqual(s.shelfPanelIds,Array.from({length:request.shelfCount},(_,j)=>'section-'+s.id+'-shelf-'+(j+1)));
      for(const [j,o] of s.openings.entries()){
        assert.equal(o.lowerPanelId,j===0?'bottom':s.shelfPanelIds[j-1]);
        assert.equal(o.upperPanelId,j===request.shelfCount?'top':s.shelfPanelIds[j]);
        const floor=p.panels.find(p=>p.id===o.lowerPanelId),ceiling=p.panels.find(p=>p.id===o.upperPanelId);
        assert.ok(floor&&ceiling);
        assert.equal(floor.originMm.y+floor.sizeMm.y,o.minMm.y);
        assert.equal(ceiling.originMm.y,o.maxMm.y);
        assert.equal(o.minMm.x,x);assert.equal(o.minMm.y,y);assert.equal(o.maxMm.x,x+request.openingWidthMm);
        assert.equal(o.clearSizeMm.z,D-(request.shelfCount?request.shelfFrontInsetMm:0));
        assert.deepEqual(o.clearSizeMm,Object.fromEntries(axes.map(a=>[a,o.maxMm[a]-o.minMm[a]])));
        y=o.maxMm.y+t;
      }
      x+=request.openingWidthMm+t;
    }
    assert.equal(x,W);
    for(const [i,a] of p.panels.entries())for(const b of p.panels.slice(i+1))
      assert.ok(axes.some(k=>a.originMm[k]+a.sizeMm[k]<=b.originMm[k]||b.originMm[k]+b.sizeMm[k]<=a.originMm[k]),a.id+' overlaps '+b.id);
    for(const c of l.unresolvedContacts){
      const a=p.panels.find(p=>p.id===c.a),b=p.panels.find(p=>p.id===c.b);
      assert.equal(c.attachment,'unresolved');assert.equal(c.minMm[c.axis],c.maxMm[c.axis]);assert.equal(c.planeMm,c.minMm[c.axis]);
      assert.ok([a.originMm[c.axis],a.originMm[c.axis]+a.sizeMm[c.axis]].includes(c.planeMm));
      assert.ok([b.originMm[c.axis],b.originMm[c.axis]+b.sizeMm[c.axis]].includes(c.planeMm));
      for(const k of axes.filter(k=>k!==c.axis)){
        assert.equal(c.minMm[k],Math.max(a.originMm[k],b.originMm[k]));
        assert.equal(c.maxMm[k],Math.min(a.originMm[k]+a.sizeMm[k],b.originMm[k]+b.sizeMm[k]));
        assert.ok(c.maxMm[k]>c.minMm[k]);
      }
    }
    assert.equal(l.unresolvedContacts.length,2*(p.panels.length-4));
    assert.equal(l.attachmentVerified,false);assert.equal(p.fabricationDraft.dowelJoints.length,0);
    assert.throws(()=>planCabinet({...input,widthMm:W+1}),CabinetGeometryError);
  });
});

test('plinth, grooved back and multi-section shared carcass with doors and drawers compose cleanly', () => {
  // 1) Plinth (both between-sides and under-sides) + grooved back + overlay doors.
  const specPlinthGroove = {
    widthMm: 800, heightMm: 900, depthMm: 450, panelThicknessMm: 16, shelfCount: 1,
    plinth: { heightMm: 100, frontInsetMm: 50, thicknessMm: 16, sideMode: 'between-sides' },
    back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 16, grooveDepthMm: 8, grooveWidthMm: 4.5, clearanceMm: 1 },
    doors: { mode: 'overlay-double', thicknessMm: 18, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
  };
  const plan = planCabinet(specPlinthGroove);
  assert.equal(plan.backGrooves.length, 4);
  assert.equal(plan.exclusions.includes('plinth'), false);
  assert.equal(plan.exclusions.includes('back grooves'), false);
  const bottom = plan.panels.find(p => p.id === 'bottom');
  const plinth = plan.panels.find(p => p.id === 'plinth');
  const back = plan.panels.find(p => p.id === 'back');
  const shelf = plan.panels.find(p => p.id === 'shelf-1');
  const doorL = plan.panels.find(p => p.id === 'door-left');
  assert.deepEqual(bottom.originMm, { x: 16, y: 100, z: 0 });
  assert.deepEqual(plinth.originMm, { x: 16, y: 0, z: 50 });
  assert.deepEqual(plinth.sizeMm, { x: 768, y: 100, z: 16 });
  // Groove Z: 450 - 16 - 4.5 = 429.5 .. 434; backZ centered = 429.75; usableDepth = 429.5
  assert.equal(shelf.sizeMm.z, 429.5);
  assert.equal(back.originMm.x, 16 - 8 + 1);
  assert.equal(back.originMm.y, 100 + 16 - 8 + 1);
  assert.equal(back.originMm.z, 429.75);
  assert.equal(back.sizeMm.x, 768 + 14);
  assert.equal(back.sizeMm.y, (900 - 100 - 32) + 14);
  // Doors cover above plinth: y = 102, height = 800 - 4 = 796.
  assert.equal(doorL.originMm.y, 102);
  assert.equal(doorL.sizeMm.y, 796);

  // Under-sides plinth raises sides to Y = 100 and spans full width.
  const underPlan = planCabinet({ ...specPlinthGroove, plinth: { heightMm: 100, frontInsetMm: 50, sideMode: 'under-sides' } });
  assert.equal(underPlan.panels.find(p => p.id === 'side-left').originMm.y, 100);
  assert.equal(underPlan.panels.find(p => p.id === 'side-left').sizeMm.y, 800);
  assert.equal(underPlan.panels.find(p => p.id === 'plinth').sizeMm.x, 800);

  // Reject unsafe groove wall (< 4 mm remaining), unsafe rear lip (< 4 mm), or clearance >= grooveDepth.
  assert.throws(() => planCabinet({
    ...specPlinthGroove,
    back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 16, grooveDepthMm: 13 }
  }), /at least 4 mm remaining panel wall/);
  assert.throws(() => planCabinet({
    ...specPlinthGroove,
    back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 3, grooveDepthMm: 8 }
  }), /at least 4 mm rear lip/);
  assert.throws(() => planCabinet({
    ...specPlinthGroove,
    back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 16, grooveDepthMm: 8, clearanceMm: 8 }
  }), /strictly smaller than groove depth/);

  // 2) Shared-carcass multi-section cabinet with plinth, grooved back, per-section clearHeights and per-section MOVENTO drawer!
  const sectioned = planCabinet({
    widthMm: 1048, heightMm: 900, depthMm: 450, panelThicknessMm: 16,
    plinth: { heightMm: 100, frontInsetMm: 50 },
    back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 16, grooveDepthMm: 8 },
    sections: [
      { id: 'left', openingWidthMm: 500, shelfCount: 2, clearHeights: [240, 240, 256] },
      {
        id: 'right', openingWidthMm: 500, shelfCount: 1, clearHeights: [450, 302],
        drawers: [{
          id: 'drw1', runner: 'blum-movento-760h', nominalLengthMm: 350,
          boxBottomYmm: 130, boxHeightMm: 150, sideThicknessMm: 16, frontBackThicknessMm: 16,
          bottomThicknessMm: 16, bottomRecessMm: 13, boxFrontZmm: 22,
          front: { mode: 'inset', bottomYmm: 120, heightMm: 180, thicknessMm: 18, gapMm: 2, perimeterGapMm: 1.5 }
        }]
      }
    ]
  });
  const part1 = sectioned.panels.find(p => p.id === 'partition-1');
  assert.deepEqual(part1.originMm, { x: 516, y: 116, z: 0 });
  assert.deepEqual(part1.sizeMm, { x: 16, y: 768, z: 430 });
  const drwSideL = sectioned.panels.find(p => p.id === 'drw1-side-left');
  // Right section starts at X = 532, openingWidth = 500, SKW = 458, outerW = 490, sideClear = 5 -> X = 537.
  assert.equal(drwSideL.originMm.x, 537);
  assert.equal(sectioned.panels.find(p => p.id === 'section-left-shelf-1').originMm.y, 116 + 240);
  // Drawer exceeding usable depth before grooved back must fail closed.
  assert.throws(() => planCabinet({
    widthMm: 1048, heightMm: 900, depthMm: 380, panelThicknessMm: 16,
    plinth: { heightMm: 100, frontInsetMm: 50 },
    back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 16, grooveDepthMm: 8 },
    sections: [
      { id: 'left', openingWidthMm: 500, shelfCount: 0 },
      {
        id: 'right', openingWidthMm: 500, shelfCount: 0,
        drawers: [{
          id: 'drw1', runner: 'blum-movento-760h', nominalLengthMm: 350,
          boxBottomYmm: 130, boxHeightMm: 150, sideThicknessMm: 16, frontBackThicknessMm: 16,
          bottomThicknessMm: 16, bottomRecessMm: 13, boxFrontZmm: 22
        }]
      }
    ]
  }), /exceeds available cabinet depth/);
});
