import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {compileHardwareBindings,calibrationFromMount} from '../scripts/measured-hardware-bindings.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';

const faces = ['+Z', '-Z'];
const hands = ['left', 'right'];
// Synthetic 70T calibration. It deliberately differs from the 71B drill pattern.
const calibration = {cupOffsetMm: 8.5, pilotOffsetMm: 18, pilotPitchMm: 45, platePitchMm: 32};
const hinge = (side, article = '71B3550') => ({
  id: 'hinge-' + side, article, catalogId: 'blum-' + article, panelId: 'one/body/door-' + side,
  sha256: (article === '71B3550' ? 'a' : 'b').repeat(64),
  ...(article === '70T3550' ? {calibration: {...calibration}} : {})
});
const flipper = {id: 'support', article: 'FLIPPER', catalogId: 'flipper',
  panelId: 'one/body/shelf-1', sha256: 'c'.repeat(64)};

function cabinet({frontFacing = '+Z', x = 0, y = 0, z = 0, width = 900, height = 800,
  depth = 400, door = 16, wall = 16, shelf = 16, gap = 2, overlap = 14} = {}) {
  const plus = frontFacing === '+Z';
  const rear = plus ? z : z + depth;
  const front = plus ? z + depth - door - gap : z + door + gap;
  const backOfDoor = plus ? z + depth - door : z + door;
  const floor = y + Math.floor(height * 0.4);
  const panels = [];
  function add(panelId, x0, x1, y0, y1, z0, z1, thickness) {
    panels.push({panelId, identity: 'one/body/' + panelId, finishedThicknessMm: thickness,
      coreThicknessMm: thickness, worldMinMm: [x0, y0, Math.min(z0,z1)],
      worldMaxMm: [x1, y1, Math.max(z0,z1)]});
  }
  add('side-left', x, x + wall, y, y + height, rear, front, wall);
  add('side-right', x + width - wall, x + width, y, y + height, rear, front, wall);
  add('door-left', x + wall - overlap, x + width/2 - 1, y + 2, y + height - 2,
    backOfDoor, plus ? z + depth : z, door);
  add('door-right', x + width/2 + 1, x + width - wall + overlap, y + 2, y + height - 2,
    backOfDoor, plus ? z + depth : z, door);
  // Both shelf edges are recessed, so using the side's depth would move the supports.
  add('shelf-1', x + wall, x + width - wall, floor, floor + shelf,
    plus ? rear + 13 : rear - 13, plus ? front - 9 : front + 9, shelf);
  return {id: 'one/body', blockOriginMm: [x,y,z], panels, spec: {
    widthMm: width, heightMm: height, depthMm: Math.abs(front - rear), panelThicknessMm: wall,
    shelfCount: 1, shelfThicknessMm: shelf,
    doors: {mode: 'overlay-double', thicknessMm: door, gapMm: gap, perimeterGapMm: wall - overlap}
  }};
}

function compile(options, bindings) {
  const assemblies = [cabinet(options)];
  const frame = {frontFacing: options.frontFacing ?? '+Z'};
  const fittings = compileHardwareBindings(assemblies, bindings, frame);
  assert.equal(validateFittingLayout(fittings, assemblies, frame), fittings.reduce((n,f) => n + f.bores.length, 0));
  return fittings;
}

function checkSite(fittings, binding, suffix, wall, xyz, holes) {
  const id = binding.id + '-' + suffix;
  const site = fittings.find(f => f.id === id);
  assert.ok(site, id);
  assert.equal(site.catalogId, binding.catalogId);
  assert.equal(site.sha256, binding.sha256);
  assert.equal(site.assembly, 'composite');
  assert.equal(site.datumMode, 'faceFace');
  assert.equal(site.meshPolicy, 'required');
  assert.deepEqual(site.panelIds, [wall, binding.panelId]);
  assert.deepEqual(site.position, xyz);
  assert.equal(site.bores.length, holes.length);
  for (const hole of holes) {
    assert.deepEqual(site.bores.find(b => b.panelId === hole.panelId && b.d === hole.d && b.at[1] === hole.at[1]), hole);
  }
  return site;
}

function checkHinge(fittings, binding, suffix, side, x, y, z, direction, cup, pilot, pilotPitch, platePitch) {
  const sign = side === 'left' ? 1 : -1;
  const wall = 'one/body/side-' + side;
  const doorBore = (at, d, t) => ({panelId: binding.panelId, at, axis: [0,0,direction], d, t, drillMode: 2});
  const site = checkSite(fittings, binding, suffix, wall, [x,y,z], [
    doorBore([x + sign * cup, y, z], 35, 13),
    ...[-1,1].map(k => doorBore([x + sign * pilot, y + k * pilotPitch/2, z], 2, 10)),
    ...[-1,1].map(k => ({panelId: wall, at: [x, y + k * platePitch/2, z - direction * 37],
      axis: [-sign,0,0], d: 2, t: 10, drillMode: 2}))
  ]);
  assert.equal(site.kind, 'hinge');
  assert.equal(site.mechanism, binding.article === '71B3550' ? 'sprung' : 'unsprung');
  assert.deepEqual(site.requiredMemberPatterns, [binding.article, '173L6100']);
}

test('outer hinge bindings follow both door hands and the 900 to 920 resize', () => {
  const bindings = hands.map(side => hinge(side));
  for (const frontFacing of faces) for (const door of [16,18]) {
    const plus = frontFacing === '+Z';
    const before = compile({frontFacing, door}, bindings);
    const after = compile({frontFacing, door, width: 920}, bindings);
    assert.equal(before.length, 4);
    assert.equal(after.length, 4);
    for (const [i,side] of hands.entries()) for (const [suffix,y] of [['bottom',100],['top',700]]) {
      const z = plus ? 400 - door : door;
      checkHinge(before, bindings[i], suffix, side, i ? 884 : 16, y, z, plus ? 1 : -1, 6.5,16,45,32);
      checkHinge(after, bindings[i], suffix, side, i ? 904 : 16, y, z, plus ? 1 : -1, 6.5,16,45,32);
    }
  }
});

test('calibrated unsprung hinges use the measured cup and pilot coordinates', () => {
  const bindings = hands.map(side => hinge(side, '70T3550'));
  for (const frontFacing of faces) for (const height of [861,1205,1206,1504]) {
    const options = {frontFacing, x: 65, y: 120, z: 8, door: 22, height};
    const fittings = compile(options, bindings);
    assert.equal(fittings.length, 6);
    for (const [i,side] of hands.entries()) {
      for (const [suffix,y] of [['bottom',220], ['middle',120 + height/2], ['top',120 + height - 100]]) {
        checkHinge(fittings, bindings[i], suffix, side, i ? 949 : 81, y,
          frontFacing === '+Z' ? 386 : 30, frontFacing === '+Z' ? 1 : -1, 8.5,18,45,32);
      }
    }
  }
});

test('FLIPPER bindings follow the actual shelf edges and drilling modes', () => {
  for (const frontFacing of faces) for (const overrides of [{}, {frontInsetMm: 50, rearInsetMm: 64}]) {
    const binding = {...flipper, ...overrides};
    const fittings = compile({frontFacing, x: 48, y: 96, z: 10}, [binding]);
    assert.equal(fittings.length, 4);
    const plus = frontFacing === '+Z';
    const front = plus ? 383 - (binding.frontInsetMm ?? 37) : 37 + (binding.frontInsetMm ?? 37);
    const rear = plus ? 23 + (binding.rearInsetMm ?? 37) : 397 - (binding.rearInsetMm ?? 37);
    for (const side of hands) for (const [edge,z] of [['front',front],['rear',rear]]) {
      const wall = 'one/body/side-' + side, s = side === 'left' ? 1 : -1;
      const x = side === 'left' ? 64 : 932;
      const site = checkSite(fittings, binding, side + '-' + edge, wall, [x,416,z], [
        {panelId: wall, at: [x,423,z], axis: [-s,0,0], d: 5, t: 9, drillMode: 0, calculatedDrillMode: 2},
        {panelId: flipper.panelId, at: [x + s*6.5,416,z], axis: [0,1,0], d: 15, t: 12, drillMode: 2, edgeOpen: true}
      ]);
      assert.equal(site.kind, 'shelfSupport');
      assert.deepEqual(site.requiredMemberPatterns, ['2574 20','2574 36']);
    }
  }
});

test('hardware bindings reject unsupported doors, carriers and ambiguous calibration', () => {
  const b = hinge('left'), t = hinge('right', '70T3550');
  const tall = {height: 1205, door: 22};
  for (const options of [{height: 399}, {height: 861}, {door: 17}, {wall: 18},
    {gap: 3}, {overlap: 13}, {width: 1208}]) {
    assert.throws(() => compile(options, [b]));
  }
  for (const changes of [{height: 860}, {height: 2105}, {door: 18}]) {
    assert.throws(() => compile({...tall, ...changes}, [t]));
  }
  for (const bad of [undefined, {...calibration, cupOffsetMm: 6, pilotOffsetMm: 15.5},
    {...calibration, cupOffsetMm: 11, pilotOffsetMm: 20.5}, {...calibration, pilotOffsetMm: 17},
    {...calibration, pilotPitchMm: 46}, {...calibration, platePitchMm: 33}, {...calibration, cupOffsetMm: NaN}]) {
    assert.throws(() => compile(tall, [{...t, calibration: bad}]));
  }
  for (const changes of [{article: 'unknown'}, {panelId: 'other/body/door-left'}, {sha256: 'invalid'},
    {panelId: flipper.panelId}, {position: [16,100,384]}, {endOffsetMm: 59.999}, {endOffsetMm: 359}]) {
    assert.throws(() => compile({}, [{...b, ...changes}]));
  }
  assert.throws(() => compile({}, [b,b]));
  assert.throws(() => compile({}, [b,{...b,id: 'alternate'}]));
  assert.throws(() => compile({}, [b,{...hinge('right'),sha256: 'd'.repeat(64)}]));
  assert.throws(() => compileHardwareBindings([cabinet(),cabinet()], [b], {frontFacing: '+Z'}));
  assert.throws(() => compileHardwareBindings([cabinet()], [b], {}));
  assert.throws(() => compile({shelf: 17}, [flipper]));
  assert.throws(() => compile({wall: 17}, [flipper]));
  assert.throws(() => compile({}, [{...flipper, frontInsetMm: -1}]));
  assert.throws(() => compile({}, [{...flipper, frontInsetMm: 370}]));
  const gapped = cabinet();
  gapped.panels.find(p => p.panelId === 'shelf-1').worldMinMm[0] += 1;
  assert.throws(() => compileHardwareBindings([gapped], [flipper], {frontFacing: '+Z'}));

  const assembly = cabinet();
  assembly.spec.sections = [{id: 'a', doors: assembly.spec.doors}, {id: 'b'}];
  delete assembly.spec.doors;
  const door = assembly.panels.find(p => p.panelId === 'door-left');
  door.panelId = 'door-right-a';
  door.identity = 'one/body/door-right-a';
  assembly.panels.push({panelId: 'partition-1', identity: 'one/body/partition-1',
    worldMinMm: [442,0,0], worldMaxMm: [458,800,382], finishedThicknessMm: 16, coreThicknessMm: 16});
  assert.throws(() => compileHardwareBindings([assembly], [{...b, panelId: door.identity}], {frontFacing: '+Z'}), /half-overlay hinge on partition/);
});

test('only named manual sites on the original mounting pair replace automatic hinges', () => {
  const assembly = cabinet({height: 400, width: 1206});
  const binding = {...hinge('right'), endOffsetMm: 60};
  const resolve = (b, manual) => compileHardwareBindings([assembly], [b], {frontFacing: '+Z', manual});
  const original = resolve(binding, []);
  const bottom = original.find(f => f.id === 'hinge-right-bottom');
  const top = original.find(f => f.id === 'hinge-right-top');
  assert.equal(bottom.position[1], 62);
  assert.equal(top.position[1], 338);
  const replacement = structuredClone(bottom);
  replacement.position[1] += 10;
  for (const b of replacement.bores) b.at[1] += 10;
  const named = {...binding, manualSites: [replacement.id]};
  assert.deepEqual(resolve(named, [replacement]), [top]);
  assert.equal(validateFittingLayout([replacement,top], [assembly], {frontFacing: '+Z'}), 10);
  const stalePilot=structuredClone(replacement);
  stalePilot.bores[1].at[0]+=0.5;
  assert.throws(()=>resolve(named,[stalePilot]),/drilling pattern/);
  assert.throws(() => resolve(binding, [replacement]));
  assert.throws(() => resolve(named, []));
  for (const changes of [
    {panelIds: ['one/body/side-left', binding.panelId]}, {catalogId: 'other'}, {sha256: 'd'.repeat(64)},
    {requiredMemberPatterns: ['70T3550','173L6100']}, {assembly: 'rigid'}, {datumMode: 'face'},
    {mechanism: 'unsprung'}, {meshPolicy: 'drilling-only'}
  ]) {
    assert.throws(() => resolve(named, [{...replacement, ...changes}]), JSON.stringify(Object.keys(changes)));
  }
  assert.throws(() => resolve({...binding, manualSites: ['unknown']}, [{...replacement, id: 'unknown'}]));
});

test('four hinge spacing survives manual edits and both plate pilots stay on the side',()=>{
  const b={...hinge('left','70T3550'),gapMm:3,endOffsetMm:780,
    calibration:{...calibration,cupOffsetMm:6.5,pilotOffsetMm:16}};
  const opts={height:1804,door:22,gap:3};
  const asm=cabinet(opts);
  const bind=(changes={},manual=[])=>compileHardwareBindings([asm],[{...b,...changes}],{frontFacing:'+Z',manual});
  const sites=bind();
  assert.deepEqual(sites.map(f=>f.position[1]),[782,1022,862,942]);
  assert.throws(()=>bind({endOffsetMm:780.001}),/spacing/);
  for (const overlap of [13.999,16.001]) assert.throws(()=>compile({...opts,overlap},[b]),/overlay/);
  for (const wall of [15,17,19]) assert.throws(()=>compile({...opts,wall},[b]),/side/);
  for (const f of sites) {
    const item=structuredClone(f),dy=f.id.endsWith('top')?-1:1;
    item.position[1]+=dy;
    for (const h of item.bores) h.at[1]+=dy;
    assert.throws(()=>bind({manualSites:[f.id]},[item]),/spacing/);
  }
  const side=asm.panels[0];
  side.worldMaxMm[1]=1037;
  assert.throws(()=>bind(),/plate outside/);
  side.worldMaxMm[1]=1804;
  side.worldMinMm[1]=767;
  assert.throws(()=>bind(),/plate outside/);
});

test('section shelf supports require exactly one adjacent carrier on each face', () => {
  const assembly = cabinet();
  const shelf = assembly.panels.find(p => p.panelId === 'shelf-1');
  shelf.panelId = 'section-a-shelf-1';
  shelf.identity = 'one/body/' + shelf.panelId;
  shelf.worldMaxMm[0] = 442;
  const binding = {...flipper, panelId: shelf.identity};
  const partition = {panelId: 'partition-1', identity: 'one/body/partition-1',
    worldMinMm: [442,0,0], worldMaxMm: [458,800,382], finishedThicknessMm: 16, coreThicknessMm: 16};
  const resolve = () => compileHardwareBindings([assembly], [binding], {frontFacing: '+Z'});
  assert.throws(resolve);
  assembly.panels.push(partition);
  const fittings = resolve();
  assert.equal(validateFittingLayout(fittings, [assembly], {frontFacing: '+Z'}), 8);
  const right = fittings.find(f => f.id === 'support-right-front');
  assert.deepEqual(right.panelIds, [partition.identity, shelf.identity]);
  assert.deepEqual(right.position, [442,320,336]);
  assert.deepEqual(right.bores[0].axis, [1,0,0]);
  assembly.panels.push({...partition, panelId: 'partition-2', identity: 'one/body/partition-2'});
  assert.throws(resolve);
});

test('seeded local anchors preserve identities and every bore under widening and depth reflection', () => {
  property('measured-hardware-anchors', 48, ({int,pick}) => {
    const tall = pick([true,false]);
    const width = int(650,1100), depth = int(250,580);
    const height = tall ? int(861,1205) : int(400,860);
    const door = tall ? 22 : pick([16,18]);
    const origin = {x: int(0,800), y: int(0,500), z: int(0,300)};
    const options = {...origin, width, height, depth, door};
    const cup = tall ? pick([6.5,8,8.5,10.5]) : 6.5;
    const hinges = hands.map(side => hinge(side, tall ? '70T3550' : '71B3550'));
    if (tall) for (const h of hinges) {
      h.calibration.cupOffsetMm = cup;
      h.calibration.pilotOffsetMm = cup + 9.5;
    }
    const bindings = [...hinges, {...flipper, frontInsetMm: int(30,60), rearInsetMm: int(30,60)}];
    const original = structuredClone(bindings);
    const positive = compile({...options, frontFacing: '+Z'}, bindings);
    const negative = compile({...options, frontFacing: '-Z'}, bindings);
    assert.equal(positive.length, tall ? 10 : 8);
    assert.equal(negative.length, positive.length);
    const manual = pick(positive);
    const target = bindings.find(b => b.panelId === manual.panelIds[1]);
    const override = {...target, manualSites: [manual.id]};
    const substitute = {...manual, sha256: 'f'.repeat(64)};
    assert.throws(() => compileHardwareBindings([cabinet(options)], [override], {
      frontFacing: '+Z', manual: [substitute]
    }));
    for (const f of positive) {
      const reflected = structuredClone(f);
      for (const p of [reflected.position, ...reflected.bores.map(b => b.at)]) p[2] = 2*origin.z + depth - p[2];
      for (const b of reflected.bores) if (b.axis[2]) b.axis[2] *= -1;
      assert.deepEqual(negative.find(n => n.id === f.id), reflected);
    }
    for (const frontFacing of faces) {
      const before = frontFacing === '+Z' ? positive : negative;
      const resized = compile({...options, frontFacing, width: width + 20}, bindings);
      assert.equal(resized.length, before.length);
      for (const f of before) {
        const next = structuredClone(f);
        if (f.panelIds[0] === 'one/body/side-right') {
          next.position[0] += 20;
          for (const b of next.bores) b.at[0] += 20;
        }
        assert.deepEqual(resized.find(r => r.id === f.id), next);
      }
      const z = frontFacing === '+Z' ? origin.z + depth - door : origin.z + door;
      checkHinge(before, hinges[1], 'top', 'right', origin.x + width - 16, origin.y + height - 100, z,
        frontFacing === '+Z' ? 1 : -1, cup, cup + 9.5, 45, 32);
    }
    assert.deepEqual(bindings, original);
  });
});

test('calibration extraction rejects a single displaced pilot and a different catalog pin',()=>{
  property('unsprung source calibration',24,({int,pick})=>{
    const frontFacing=pick(faces), hand=pick(hands), x=int(0,600), cupOffsetMm=int(65,105)/10;
    const assemblies=[cabinet({x,frontFacing,door:22,height:1100})];
    const binding=hinge(hand,'70T3550');
    Object.assign(binding.calibration,{cupOffsetMm,pilotOffsetMm:(Math.round(cupOffsetMm*10)+95)/10});
    const fittings=compileHardwareBindings(assemblies,[binding],{frontFacing});
    const source=pick(fittings);
    const {calibration:expected,...target}=binding;
    const extract=()=>calibrationFromMount({assemblies,fittings,frontFacing},target,source.id);
    assert.deepEqual(extract(),expected);
    source.bores.reverse();
    assert.deepEqual(extract(),expected);
    const pilot=source.bores.find(h=>h.d===2 && h.panelId===binding.panelId);
    pilot.at[0]+=0.125;
    assert.throws(extract);
    pilot.at[0]-=0.125;
    source.sha256='f'.repeat(64);
    assert.throws(extract);
  });
});
