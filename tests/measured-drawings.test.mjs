// Pure zero-dependency tests and seeded properties for ESKD 2D drawing packs,
// anti-collision dimension layout, independent verification, and SVG/HTML/DXF rendering.
// Runs inside the source-only mutation sandbox (no dist or node_modules).

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMeasuredDrawingPack,
  computeDrawingBom,
  pickStandardScale
} from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from '../scripts/measured-drawings-verify.mjs';
import {
  renderDrawingAlbumHtml,
  renderDrawingSheetDxf,
  renderDrawingSheetSvg
} from '../scripts/measured-drawings-render.mjs';
import { property } from '../fixtures/property.mjs';
import { doorPolygonXZ } from '../scripts/opening-kinematics.mjs';

function makeRichRecipe(opts = {}) {
  const W = opts.widthMm ?? 1000;
  const H = opts.heightMm ?? 900;
  const D = opts.depthMm ?? 480;
  const t = opts.panelThicknessMm ?? 16;
  const plinthH = opts.plinthHeightMm ?? 100;
  const frontPlusZ = opts.frontFacing !== '-Z';
  const grooveDepth = 8;
  const grooveW = 4;
  const grooveOffset = 12;
  const backZ = frontPlusZ ? grooveOffset : D - grooveOffset - grooveW;

  const sideOriginZ = frontPlusZ ? 0 : D;
  const sideLocalX = frontPlusZ ? [0, 0, 1] : [0, 0, -1];
  const sideLocalY = [0, 1, 0];
  const sideLocalZ = [1, 0, 0];

  const makeSide = (panelId, x, mirror = false) => ({
    panelId,
    identity: `m1/cab/${panelId}`,
    name: panelId === 'side-left' ? 'Боковина левая' : 'Боковина правая',
    designation: panelId === 'side-left' ? 'MD.01.001' : 'MD.01.002',
    material: opts.withVeneer ? 'МДФ под шпон' : 'МДФ 16 мм эмаль\rMDF-16-E',
    coreThicknessMm: opts.withVeneer ? t-1 : t,
    finishedThicknessMm: t,
    coreOffsetZMm: opts.withVeneer ? .5 : 0,
    standardCore: true,
    faceSizeMm: [D, H, t],
    panelOriginMm: [x+(opts.withVeneer?.5:0), 0, sideOriginZ],
    localX: sideLocalX,
    localY: sideLocalY,
    localZ: sideLocalZ,
    worldMinMm: [x, 0, 0],
    worldMaxMm: [x + t, H, D],
    frontPlaneZ: frontPlusZ ? D : 0,
    textureOrientation: 0,
    frontFace: mirror ? 1 : 0,
    appliedSideGapMm: 0,
    bands: [
      { edge: 'front', thicknessMm: 2, lengthMm: H, widthMm: 19, material: 'Кромка ПВХ 2 мм\rPVC-2', sign: 'E2', clipPanel: true }
    ],
    plastics: opts.withVeneer ? [
      { side: 0, thicknessMm: 0.5, material: 'Шпон дуб 0.5 мм\rVEN-05', textureOrientation: 0 },
      { side: 1, thicknessMm: 0.5, material: 'Шпон дуб 0.5 мм\rVEN-05', textureOrientation: 0 }
    ] : [],
    grooves: [
      {
        name: 'Паз под заднюю стенку',
        sign: 'П4x8',
        axis: 1,
        centerMm: grooveOffset + grooveW / 2,
        startMm: plinthH + t - grooveDepth,
        endMm: H - t + grooveDepth,
        widthMm: grooveW,
        depthMm: grooveDepth,
        highFace: !mirror,
        stopped: false,
        worldMinMm: [mirror ? x : x + t - grooveDepth, plinthH + t - grooveDepth, backZ],
        worldMaxMm: [mirror ? x + grooveDepth : x + t, H - t + grooveDepth, backZ + grooveW]
      }
    ]
  });

  const innerW = W - 2 * t;
  const makeHoriz = (panelId, y, name, extra = {}) => ({
    panelId,
    identity: `m1/cab/${panelId}`,
    name,
    designation: `MD.01.${panelId}`,
    material: 'МДФ 16 мм эмаль\rMDF-16-E',
    coreThicknessMm: t,
    finishedThicknessMm: t,
    coreOffsetZMm: 0,
    standardCore: true,
    faceSizeMm: [innerW, D, t],
    panelOriginMm: [t, y, 0],
    localX: [1, 0, 0],
    localY: [0, 0, 1],
    localZ: [0, 1, 0],
    worldMinMm: [t, y, 0],
    worldMaxMm: [W - t, y + t, D],
    frontPlaneZ: frontPlusZ ? D : 0,
    textureOrientation: 0,
    frontFace: 0,
    appliedSideGapMm: 0,
    bands: [
      { edge: 'front', thicknessMm: 2, lengthMm: innerW, widthMm: 19, material: 'Кромка ПВХ 2 мм\rPVC-2', sign: 'E2', clipPanel: true }
    ],
    plastics: [],
    ...extra
  });

  const backPanel = {
    panelId: 'back',
    identity: 'm1/cab/back',
    name: 'Задняя стенка',
    designation: 'MD.01.back',
    material: 'МДФ 4 мм\rMDF-4',
    coreThicknessMm: 4,
    finishedThicknessMm: 4,
    coreOffsetZMm: 0,
    standardCore: true,
    faceSizeMm: [innerW + 2 * grooveDepth, H - plinthH - 2 * t + 2 * grooveDepth, 4],
    panelOriginMm: [t - grooveDepth, plinthH + t - grooveDepth, backZ],
    localX: [1, 0, 0],
    localY: [0, 1, 0],
    localZ: [0, 0, 1],
    worldMinMm: [t - grooveDepth, plinthH + t - grooveDepth, backZ],
    worldMaxMm: [W - t + grooveDepth, H - t + grooveDepth, backZ + 4],
    frontPlaneZ: frontPlusZ ? D : 0,
    textureOrientation: 0,
    frontFace: 0,
    appliedSideGapMm: 0,
    bands: [],
    plastics: []
  };

  const plinthPanel = {
    panelId: 'plinth',
    identity: 'm1/cab/plinth',
    name: 'Цоколь',
    designation: 'MD.01.plinth',
    material: 'МДФ 16 мм эмаль\rMDF-16-E',
    coreThicknessMm: t,
    finishedThicknessMm: t,
    coreOffsetZMm: 0,
    standardCore: true,
    faceSizeMm: [innerW, plinthH, t],
    panelOriginMm: [t, 0, frontPlusZ ? D - 50 - t : 50],
    localX: [1, 0, 0],
    localY: [0, 1, 0],
    localZ: [0, 0, 1],
    worldMinMm: [t, 0, frontPlusZ ? D - 50 - t : 50],
    worldMaxMm: [W - t, plinthH, frontPlusZ ? D - 50 : 50 + t],
    frontPlaneZ: frontPlusZ ? D : 0,
    textureOrientation: 0,
    frontFace: 0,
    appliedSideGapMm: 0,
    bands: [],
    plastics: []
  };

  const doorLeft = {
    panelId: 'door-left',
    identity: 'm1/cab/door-left',
    name: 'Дверь левая',
    designation: 'MD.01.door-l',
    material: 'МДФ 18 мм фасад\rMDF-18-F',
    coreThicknessMm: 18,
    finishedThicknessMm: 18,
    coreOffsetZMm: 0,
    standardCore: true,
    faceSizeMm: [Math.round(W / 2) - 3, H - plinthH - 4, 18],
    panelOriginMm: [2, plinthH + 2, frontPlusZ ? D + 2 : -20],
    localX: [1, 0, 0],
    localY: [0, 1, 0],
    localZ: [0, 0, 1],
    worldMinMm: [2, plinthH + 2, frontPlusZ ? D + 2 : -20],
    worldMaxMm: [Math.round(W / 2) - 1, H - 2, frontPlusZ ? D + 20 : -2],
    frontPlaneZ: frontPlusZ ? D + 20 : -20,
    textureOrientation: 0,
    frontFace: 0,
    appliedSideGapMm: 0,
    bands: [
      { edge: 'bottom', thicknessMm: 2, lengthMm: Math.round(W / 2) - 3, widthMm: 22, material: 'Кромка ПВХ 2 мм\rPVC-2', sign: 'E2', clipPanel: true },
      { edge: 'top', thicknessMm: 2, lengthMm: Math.round(W / 2) - 3, widthMm: 22, material: 'Кромка ПВХ 2 мм\rPVC-2', sign: 'E2', clipPanel: true },
      { edge: 'left', thicknessMm: 2, lengthMm: H - plinthH - 4, widthMm: 22, material: 'Кромка ПВХ 2 мм\rPVC-2', sign: 'E2', clipPanel: true },
      { edge: 'right', thicknessMm: 2, lengthMm: H - plinthH - 4, widthMm: 22, material: 'Кромка ПВХ 2 мм\rPVC-2', sign: 'E2', clipPanel: true }
    ],
    plastics: []
  };

  // Two identical shelves -> must deduplicate onto 1 panel drilling sheet with qty: 2!
  const shelf1 = makeHoriz('shelf-1', plinthH + 250, 'Полка съёмная');
  const shelf2 = makeHoriz('shelf-2', plinthH + 500, 'Полка съёмная');
  const bottom = makeHoriz('bottom', plinthH, 'Дно', {
    grooves: [
      {
        name: 'Паз под заднюю стенку',
        sign: 'П4x8',
        axis: 0,
        centerMm: backZ + grooveW / 2,
        startMm: 0,
        endMm: innerW,
        widthMm: grooveW,
        depthMm: grooveDepth,
        highFace: true,
        stopped: false,
        worldMinMm: [t, plinthH + t - grooveDepth, backZ],
        worldMaxMm: [W - t, plinthH + t, backZ + grooveW]
      }
    ]
  });
  const top = makeHoriz('top', H - t, 'Крыша', opts.withMitre ? {
    mitreCuts: [{ axis: 1, max: true, high: true, name: 'Запил 45°', sign: 'СП45' }]
  } : {});

  const panels = [
    makeSide('side-left', 0, false),
    makeSide('side-right', W - t, true),
    bottom,
    top,
    shelf1,
    shelf2,
    backPanel,
    plinthPanel,
    ...(opts.withDoor ? [doorLeft] : [])
  ];

  // Include tight-spaced edge/face/through bores (e.g., 8.5 mm edge + 32 mm pitch) to test collision-free layout!
  const tightBores = [
    { panelId: 'm1/cab/side-left', at: [t, plinthH + 8.5, 64], axis: [-1, 0, 0], d: 8, t: 10, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [t, plinthH + 8.5, 96], axis: [-1, 0, 0], d: 5, t: 12, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [t, plinthH + 8.5, D - 64], axis: [-1, 0, 0], d: 8, t: 10, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [t, H - 8.5, 64], axis: [-1, 0, 0], d: 8, t: 10, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [t, H - 8.5, D - 64], axis: [-1, 0, 0], d: 8, t: 10, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [0, plinthH + 120, 77], axis: [1, 0, 0], d: 8, t: 16, drillMode: 1 },
    { panelId: 'm1/cab/bottom', at: [t, plinthH + 8, 64], axis: [1, 0, 0], d: 8, t: 22, drillMode: 2 },
    { panelId: 'm1/cab/bottom', at: [t, plinthH + 8, D - 64], axis: [1, 0, 0], d: 8, t: 22, drillMode: 2 }
  ];

  const fittings = [
    {
      fittingId: 'pad-1',
      kind: 'connector',
      name: 'PAD Скрытая стяжка-шкант',
      catalogId: 'pad_connector',
      requiredMemberPatterns: ['2 16230 10 BL'],
      bores: tightBores.slice(0, 6)
    },
    {
      fittingId: 'target-1',
      kind: 'connector',
      name: 'TARGET J10 Стяжка винтовая',
      catalogId: 'target_j10',
      requiredMemberPatterns: ['TARGETJ10/P16/M6'],
      bores: tightBores.slice(6)
    }
  ];

  return {
    schemaVersion: 2,
    purpose: 'measured-carcass-draft',
    projectId: 'measured-' + 'a'.repeat(32),
    source: 'synthetic-drawing-fixture',
    frontFacing: frontPlusZ ? '+Z' : '-Z',
    projectBoundsMm: { width: W, height: H, depth: D + (opts.withDoor ? 20 : 0) },
    unresolved: [],
    assemblies: [
      {
        id: 'm1',
        blockName: 'Тумба 1',
        blockOriginMm: [0, 0, 0],
        spec: {
          widthMm: W,
          heightMm: H,
          depthMm: D,
          panelThicknessMm: t,
          plinth: { heightMm: plinthH, setbackMm: 50, sideMode: 'between-sides' }
        },
        panels
      }
    ],
    fittings,
    totals: {
      assemblies: 1,
      panels: panels.length,
      bands: panels.reduce((s, p) => s + p.bands.length, 0),
      totalBandLengthMm: panels.reduce((s, p) => s + p.bands.reduce((bs, b) => bs + b.lengthMm, 0), 0),
      veneers: panels.reduce((s, p) => s + p.plastics.length, 0),
      fittings: fittings.length,
      calculatedHoles: tightBores.length
    },
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false,
    nativeVerified: false
  };
}

function swingExample(hingeSide, angle, frontFacing, paperFormat = 'A3') {
  const recipe = makeRichRecipe({ withDoor: true, frontFacing });
  const panel = recipe.assemblies[0].panels.at(-1);
  const panelId = 'door-' + hingeSide + '-kitchen';
  Object.assign(panel, { panelId, identity: 'm1/' + panelId, role: 'door', hingeSide, openingAngleDeg: angle });
  const pack = buildMeasuredDrawingPack(recipe, { includePanelSheets: false, paperFormat });
  const sheet = pack.sheets.find(s => s.kind === 'overview');
  return { recipe, panel, pack, sheet, arc: sheet.primitives.arcs[0] };
}

test('overview SVG and DXF follow the true angle and rear hinge on both sides and front planes', () => {
  function check(side, angle, facing, paper) {
    const { recipe, panel, pack, sheet, arc } = swingExample(side, angle, facing, paper);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe, pack).issues, []);
    assert.equal(sheet.primitives.arcs.length, 1);
    const { originX, planTopY } = sheet.sourceCoverage;
    const sc = sheet.scaleRatio, D = recipe.projectBoundsMm.depth;
    const left = side === 'left';
    const lo = panel.worldMinMm.slice(), hi = panel.worldMaxMm.slice();
    if (facing === '+Z') [lo[2], hi[2]] = [D - hi[2], D - lo[2]];
    const at = deg => {
      const points = doorPolygonXZ({ minMm: lo, maxMm: hi, hingeSide: side }, deg);
      const [x, z] = points[left ? 2 : 3];
      return [originX + x * sc, planTopY + (D - z) * sc];
    };
    const end = at(angle), closed = at(0);
    const expected = left ? [...closed, ...end] : [...end, ...closed];
    const svg = renderDrawingSheetSvg(sheet);
    const path = /<path d="M ([\d.-]+) ([\d.-]+) A ([\d.]+) ([\d.]+) 0 0 1 ([\d.-]+) ([\d.-]+)"/.exec(svg);
    assert.ok(path);
    const [x1, y1, rx, ry, x2, y2] = path.slice(1).map(Number);
    assert.equal(rx, arc.r);
    assert.equal(ry, arc.r);
    for (const [i, actual] of [x1, y1, x2, y2].entries()) assert.ok(Math.abs(actual - expected[i]) < 0.011);
    const dxf = renderDrawingSheetDxf(sheet);
    const record = dxf.split('\n0\nARC\n')[1].split('\n').slice(0, 14);
    const field = code => Number(record[record.findIndex((s,i) => !(i % 2) && s === code) + 1]);
    assert.equal(record[1], 'KINEMATICS');
    assert.equal(field('10'), arc.cx);
    assert.ok(Math.abs(field('20') - (sheet.paperMm[1] - arc.cy)) < 0.001);
    assert.equal(field('40'), arc.r);
    assert.equal(field('50'), left ? 360 - angle : 180);
    assert.equal(field('51'), left ? 0 : (180 + angle) % 360);
  }
  for (const side of ['left', 'right']) for (const front of ['+Z', '-Z']) {
    for (const angle of [1, 38.25, 110, 150, 180]) check(side, angle, front, 'A4');
  }
  property('drawing-door-angles', 24, ({ pick, int }) =>
    check(pick(['left', 'right']), int(4,720) / 4, pick(['+Z', '-Z']), pick(['A3', 'A4'])));
});

test('an old drawing needs unambiguous per-door evidence and a drawer never gets a sweep', () => {
  const recipe = makeRichRecipe({ withDoor: true });
  const asm = recipe.assemblies[0], door = asm.panels.at(-1), id = door.identity;
  const read = kinematics => {
    const pack = buildMeasuredDrawingPack(recipe, { includePanelSheets: false, kinematics });
    assert.deepEqual(verifyMeasuredDrawingPack(recipe, pack, { kinematics }).issues, []);
    return pack.sheets.find(s => s.kind === 'overview').primitives;
  };
  assert.deepEqual(read().arcs, []);
  assert.deepEqual(read({ doors: 1 }).arcs, []);
  const kin = { doors: [{ id, effectiveAngleDeg: 31 }] };
  assert.equal(read(kin).arcs[0].endDeg, 31);
  assert.deepEqual(read({ doors: [{ ...kin.doors[0], pivotOffsetMm: [7,0] }] }).arcs, []);
  asm.animatedBlocks = [{ id, salonType: 'doorLeft', panelIdentities: [id],
    animation: { kind: 'rotate', doorAngleDeg: 163.5, doorShiftMm: 0 } }];
  assert.equal(read().arcs[0].endDeg, 163.5);
  assert.deepEqual(read(kin).arcs, []);
  asm.animatedBlocks[0].salonType = 'doorRight';
  assert.deepEqual(read().arcs, []);
  door.panelId = 'door-left-facade';
  asm.spec.drawers = [{ id: 'door-left' }];
  const drawer = read(kin);
  assert.deepEqual(drawer.arcs, []);
  assert.ok(!drawer.lines.some(l => l.layer === 'KINEMATICS'));
});

test('independent verifier detects forged door symbols even if BOM agrees', () => {
  function corrupt(side, angle, key) {
    const { recipe, pack, sheet, arc } = swingExample(side, angle, '+Z');
    const original = JSON.stringify(recipe);
    if (key === 'missing') sheet.primitives.arcs.length = 0;
    else if (key === 'extra') sheet.primitives.arcs.push({ ...arc });
    else if (key === 'triangle') sheet.primitives.lines.find(l => l.doorId).x2 += 1;
    else if (key === 'doorId') arc.doorId = 'other';
    else arc[key] += 1;
    pack.bom.panels.at(-1).openingAngleDeg = arc.endDeg - arc.startDeg;
    const result = verifyMeasuredDrawingPack(recipe, pack);
    assert.ok(result.issues.some(i => i.code.startsWith('DOOR_')), key);
    assert.equal(JSON.stringify(recipe), original);
  }
  const keys = ['missing','extra','doorId','triangle','cx','cy','r','startDeg','endDeg'];
  for (const key of keys) corrupt('right', 120, key);
  property('drawing-door-tamper', 18, ({ int, pick }) =>
    corrupt(pick(['left', 'right']), int(1,180), pick(keys)));
});

test('builds complete A3 ESKD album + deduplicated panel drilling sheets and passes independent verification with zero overlaps', () => {
  const recipe = makeRichRecipe({ withDoor: true, withVeneer: true, withMitre: true });
  const receipt = {
    projectId: recipe.projectId,
    inspection: {
      assemblies: [{
        panels: recipe.assemblies[0].panels.map((p, idx) => ({
          identity: p.identity,
          articlePosition: p.panelId.startsWith('shelf-') ? '5' : String(idx + 1)
        }))
      }]
    }
  };
  const pack = buildMeasuredDrawingPack(recipe, {
    receipt,
    paperFormat: 'A3',
    includePanelSheets: true,
    titleBlock: {
      company: 'SYNTHETIC SHOP',
      orderNumber: 'ORD-001',
      customer: 'Test Client',
      productName: 'Тестовая тумба',
      designer: 'Инженер'
    }
  });
  const verdict = verifyMeasuredDrawingPack(recipe, pack, { receipt });
  assert.equal(verdict.ok, true, JSON.stringify(verdict.issues, null, 2));
  assert.equal(verdict.labelOverlaps, 0);
  assert.equal(verdict.outOfBounds, 0);
  assert.equal(verdict.nonStandardScales, 0);
  assert.equal(pack.engineeringApproved, false);
  assert.equal(pack.productionApproved, false);
  assert.equal(pack.manufacturingBlankSizesVerified, false);
  assert.equal(pack.attachmentVerified, false);

  // Two identical shelves (shelf-1 & shelf-2) deduplicate onto 1 panel sheet with qty: 2!
  assert.equal(pack.bom.totals.panels, 9);
  assert.equal(pack.bom.totals.uniqueProfiles, 8);
  const shelfSheet = pack.sheets.find(s => s.kind === 'panel' && s.sourceCoverage.qty === 2);
  assert.ok(shelfSheet, 'Expected deduplicated shelf sheet with qty=2');
  assert.deepEqual(shelfSheet.sourceCoverage.panelIdentities, ['m1/cab/shelf-1', 'm1/cab/shelf-2']);
  assert.deepEqual(shelfSheet.sourceCoverage.positions, ['5']);

  // Verify SVG, HTML album, and DXF R12 outputs are well-formed and finite.
  const albumHtml = renderDrawingAlbumHtml(pack);
  assert.match(albumHtml, /@page\s*\{\s*size:\s*420mm\s+297mm/);
  assert.ok(!/NaN|Infinity|undefined/.test(albumHtml), 'Album HTML must not contain NaN/Infinity/undefined');

  const panelSheet = pack.sheets.find(s => s.kind === 'panel' && s.sourceCoverage.boreCount === 6);
  assert.ok(panelSheet);
  const svg = renderDrawingSheetSvg(panelSheet);
  assert.match(svg, /^<svg[^>]+viewBox="0 0 420 297"/);
  assert.ok(!/NaN|Infinity/.test(svg));

  const dxf = renderDrawingSheetDxf(panelSheet);
  assert.match(dxf, /^0\nSECTION\n2\nHEADER\n/);
  assert.match(dxf, /2\nAC1009\n|1\nAC1009\n/);
  assert.match(dxf, /2\nTABLES\n[\s\S]*2\nLAYER\n[\s\S]*CONTOUR[\s\S]*BORE_FACE[\s\S]*GROOVE/);
  assert.match(dxf, /2\nENTITIES\n[\s\S]*0\nCIRCLE\n[\s\S]*0\nLINE\n[\s\S]*0\nTEXT\n/);
  assert.match(dxf, /0\nEOF\n$/);
  assert.ok(!/NaN|Infinity/.test(dxf));

  // Verify Y-up coordinate flip in DXF: frame top (SVG y=5) maps to DXF y=292.
  const dxfLines = dxf.split('\n');
  let frameY = null;
  for (let i = 0; i < dxfLines.length - 1; i += 2) {
    if (dxfLines[i] === '8' && dxfLines[i + 1] === 'FRAME') {
      for (let j = i + 2; j < Math.min(dxfLines.length - 1, i + 16); j += 2) {
        if (dxfLines[j] === '20') {
          frameY = Number(dxfLines[j + 1]);
          break;
        }
      }
      if (frameY !== null) break;
    }
  }
  assert.equal(frameY, 292);
});

test('independent verifier rejects non-standard scale, label overlap, out-of-frame, missing bore/groove, BOM drift and non-false approval', () => {
  const recipe = makeRichRecipe();
  const basePack = buildMeasuredDrawingPack(recipe, { paperFormat: 'A3', includePanelSheets: true });
  assert.equal(verifyMeasuredDrawingPack(recipe, basePack).ok, true);

  // 1. Non-standard ESKD scale (1:3)
  {
    const bad = structuredClone(basePack);
    bad.sheets.find(s => s.kind === 'overview').scale = '1:3';
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.issues.some(i => i.code === 'NON_STANDARD_ESKD_SCALE'));
  }

  // 2. Overlapping dimension labels
  {
    const bad = structuredClone(basePack);
    const sh = bad.sheets.find(s => s.kind === 'panel' && s.sourceCoverage.boreCount > 0);
    const first = sh.labels.find(l => l.checked);
    sh.labels.push({ ...first, id: 'injected-overlap', text: '999' });
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.labelOverlaps > 0);
    assert.ok(v.issues.some(i => i.code === 'LABEL_OVERLAP'));
  }

  // 3. Out-of-frame label
  {
    const bad = structuredClone(basePack);
    const sh = bad.sheets.find(s => s.kind === 'overview');
    sh.labels.push({ id: 'oob', text: 'OOB', x: 5, y: 10, w: 12, h: 4, fontMm: 3, align: 'left', layer: 'TEXT', kind: 'note', checked: true });
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.outOfBounds > 0);
    assert.ok(v.issues.some(i => i.code === 'LABEL_OUT_OF_FRAME'));
  }

  // 4. Missing bore on panel drilling sheet
  {
    const bad = structuredClone(basePack);
    const sh = bad.sheets.find(s => s.kind === 'panel' && s.sourceCoverage.boreCount > 0);
    sh.sourceCoverage.bores.pop();
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.issues.some(i => i.code === 'PANEL_SHEET_BORES_MISMATCH'));
  }

  // 5. Missing groove on panel drilling sheet
  {
    const bad = structuredClone(basePack);
    const sh = bad.sheets.find(s => s.kind === 'panel' && s.sourceCoverage.grooveCount > 0);
    sh.sourceCoverage.grooves.pop();
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.issues.some(i => i.code === 'PANEL_SHEET_GROOVES_MISMATCH'));
  }

  // 6. Tampered BOM board area
  {
    const bad = structuredClone(basePack);
    bad.bom.totals.totalBoardAreaM2 += 0.25;
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.issues.some(i => i.code === 'BOM_BOARD_AREA_MISMATCH'));
  }

  // 7. Non-false approval flag
  {
    const bad = structuredClone(basePack);
    bad.engineeringApproved = true;
    const v = verifyMeasuredDrawingPack(recipe, bad);
    assert.equal(v.ok, false);
    assert.ok(v.issues.some(i => i.code === 'APPROVAL_FLAG_NOT_FALSE'));
  }
});

test('tight bore spacing (8.5 mm edge + 32 mm pitch) produces zero overlapping dimension labels', () => {
  const recipe = makeRichRecipe({ widthMm: 800, heightMm: 1000, depthMm: 450 });
  // Add dense BLUM-style cluster (9.5 mm / 10 mm tight bore offsets) that requires the overlap solver.
  const cluster = [
    { panelId: 'm1/cab/side-left', at: [16, 140, 37], axis: [-1, 0, 0], d: 5, t: 12, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [16, 149.5, 37], axis: [-1, 0, 0], d: 5, t: 12, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [16, 159, 37], axis: [-1, 0, 0], d: 5, t: 12, drillMode: 2 },
    { panelId: 'm1/cab/side-left', at: [16, 140, 46.5], axis: [-1, 0, 0], d: 5, t: 12, drillMode: 2 }
  ];
  recipe.fittings[0].bores.push(...cluster);
  recipe.totals.calculatedHoles += cluster.length;

  const pack = buildMeasuredDrawingPack(recipe, { paperFormat: 'A3', includePanelSheets: true });
  const verdict = verifyMeasuredDrawingPack(recipe, pack);
  assert.equal(verdict.ok, true, JSON.stringify(verdict.issues));
  assert.equal(verdict.labelOverlaps, 0);
  assert.equal(verdict.outOfBounds, 0);
});

test('pickStandardScale always returns a GOST 2.302-68 reduction scale fitting the viewport', () => {
  for (const [w, h] of [[400, 300], [1000, 900], [2800, 2600], [6888, 3545]]) {
    const s = pickStandardScale(w, h, 240, 160);
    assert.ok(w * s.ratio <= 240 + 1e-6);
    assert.ok(h * s.ratio <= 160 + 1e-6);
  }
});

test('property: drawing-pack-completeness preserves exact BOM, bores, grooves, GOST scales and zero label overlaps across generated cabinets', () => {
  property('drawing-pack-completeness', 32, r => {
    const widthMm = r.int(500, 1600);
    const heightMm = r.int(600, 2200);
    const depthMm = r.int(320, 650);
    const panelThicknessMm = r.pick([16, 18, 19, 25]);
    const plinthHeightMm = r.pick([60, 80, 100, 120]);
    const paperFormat = r.pick(['A3', 'A4']);
    const frontFacing = r.pick(['+Z', '-Z']);
    const withMitre = r.pick([true, false]);
    const recipe = makeRichRecipe({
      widthMm,
      heightMm,
      depthMm,
      panelThicknessMm,
      plinthHeightMm,
      frontFacing,
      withDoor: r.pick([true, false]),
      withVeneer: r.pick([true, false]),
      withMitre
    });
    const pack = buildMeasuredDrawingPack(recipe, { paperFormat, includePanelSheets: true });
    const verdict = verifyMeasuredDrawingPack(recipe, pack);
    assert.equal(verdict.ok, true, JSON.stringify(verdict.issues));
    assert.equal(verdict.labelOverlaps, 0);
    assert.equal(verdict.outOfBounds, 0);
    assert.equal(verdict.nonStandardScales, 0);
    assert.equal(pack.bom.totals.panels, recipe.assemblies[0].panels.length);
    // Identical shelves (and unmitred top) must deduplicate cleanly.
    const expectedUnique = recipe.assemblies[0].panels.length - (withMitre ? 1 : 2);
    assert.equal(pack.bom.totals.uniqueProfiles, expectedUnique);
  });
});

test('property: drawing-tight-bore-collision-free keeps zero overlapping labels across tight edge offsets and pitches', () => {
  property('drawing-tight-bore-collision-free', 32, r => {
    const W = r.int(600, 1200);
    const H = r.int(700, 1400);
    const D = r.int(360, 560);
    const recipe = makeRichRecipe({ widthMm: W, heightMm: H, depthMm: D });
    const edgeA = r.int(6, 15) + 0.5;
    const pitch = r.pick([16, 24, 32]);
    const count = r.int(2, 5);
    const extra = [];
    for (let i = 0; i < count; i++) {
      extra.push({
        panelId: 'm1/cab/side-left',
        at: [16, 150 + i * pitch, edgeA + (i % 2) * pitch],
        axis: [-1, 0, 0],
        d: 5,
        t: 12,
        drillMode: 2
      });
    }
    recipe.fittings[0].bores.push(...extra);
    recipe.totals.calculatedHoles += extra.length;
    const pack = buildMeasuredDrawingPack(recipe, { paperFormat: 'A3', includePanelSheets: true });
    const verdict = verifyMeasuredDrawingPack(recipe, pack);
    assert.equal(verdict.ok, true, JSON.stringify(verdict.issues));
    assert.equal(verdict.labelOverlaps, 0);
    assert.equal(verdict.outOfBounds, 0);
  });
});

test('guillotine stock coverage, grain, trim and kerf survive independent replay',()=>{
  property('cut sheets',15,({int})=>{
    const recipe=makeRichRecipe();
    const shopProfile={sheetSizeMm:[2800,2070],kerfMm:int(2,6),trimMm:int(5,25)};
    const pack=buildMeasuredDrawingPack(recipe,{shopProfile});
    const verify=()=>verifyMeasuredDrawingPack(recipe,pack,{shopProfile});
    assert.deepEqual(verify().issues,[]);
    const sheets=pack.cutting.sheets;
    assert.equal(pack.cutting.sheetCount,sheets.length);
    assert.ok(pack.cutting.wastePercent>0 && pack.cutting.wastePercent<100);
    assert.equal(pack.sheets.filter(s=>s.kind==='views').length,1);
    assert.ok(pack.sheets[1].tables.filter(t=>t.id.startsWith('spec-panels')).length>=2);
    const map=pack.sheets.find(s=>s.kind==='cutting');
    assert.match(renderDrawingSheetDxf(map),/CUT_PART/);
    assert.match(renderDrawingSheetSvg(map),/<rect/);
    const [a,b]=sheets.find(sh=>sh.parts.length>1).parts;
    b.x=a.x+a.w+shopProfile.kerfMm-1;
    b.y=a.y;
    assert.ok(verify().issues.some(i=>i.code==='CUT_OVERLAP'));
    b.x=a.x;
    b.rotate=!b.rotate;
    assert.ok(verify().issues.some(i=>i.code==='CUT_PART'));
  });
});

test('narrow cards rotate in local XY and retain unrotated machining evidence',()=>{
  const recipe=makeRichRecipe();
  const panel=recipe.assemblies[0].panels[0];
  panel.faceSizeMm[0]=200;
  const pack=buildMeasuredDrawingPack(recipe);
  const card=pack.sheets.find(s=>s.kind==='panel' && s.sourceCoverage.panelIdentities.includes(panel.identity));
  assert.equal(card.sourceCoverage.rotated,true);
  assert.equal(card.sourceCoverage.finishedSizeMm[0],200);
  assert.ok(pack.sheets.some(s=>s.tables.some(t=>t.rows.some(row=>row[0]?.includes(' отв. Ø')))));
  assert.throws(()=>buildMeasuredDrawingPack(recipe,{shopProfile:{sheetSizeMm:[100,100],trimMm:0,kerfMm:0}}),/Oversize/);
});

test('stock summary and final dimension strokes clear narrow labels',()=>{
  const recipe=makeRichRecipe();
  const pack=buildMeasuredDrawingPack(recipe,{shopProfile:{sheetSizeMm:[2800,2070],grain:'none',kerfMm:4,trimMm:10}});
  for(const sheet of pack.sheets) {
    if(sheet.kind==='cutting') {
      const row=sheet.tables.find(t=>t.id==='cut-summary').rows[0];
      assert.equal(Number(row[2]),sheet.primitives.rects.filter(r=>r.layer==='CUT_PART').length);
      assert.equal(row[5],'4 / 10 мм');
    }
    for(const l of sheet.labels.filter(l=>l.kind==='dimension'))
      for(const line of sheet.primitives.lines.filter(a=>a.layer==='DIMENSION')) {
        const {x1,x2,y1,y2}=line;
        if(x1===x2 || y1===y2) assert.ok(Math.max(x1,x2)<=l.x || Math.min(x1,x2)>=l.x+l.w ||
          Math.max(y1,y2)<=l.y || Math.min(y1,y2)>=l.y+l.h);
      }
    assert.ok(sheet.labels.filter(l=>l.kind==='stamp').every(l=>!l.text.endsWith('…')));
  }
});
