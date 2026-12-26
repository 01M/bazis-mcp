import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import {
  compileMeasuredDraftRecipe,
  validateMeasuredDraftRecipe,
  verifyMeasuredDraftReadback
} from '../scripts/measured-draft-plan.mjs';

function makeAssemblyTransfer({
  id,
  originMm = [0, 0, 0],
  widthMm = 600,
  heightMm = 800,
  depthMm = 360,
  panelThicknessMm = 16,
  clearHeights = null,
  doors = undefined
}) {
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
  const addDoor = (panelId, x, y, z, dx, dy, dz) => {
    placements.push({
      panelId,
      faceSizeMm: [dx, dy, dz],
      ownerOriginMm: [x, y, z],
      localX: [1, 0, 0],
      localY: [0, 1, 0],
      localZ: [0, 0, 1],
      vertical: true,
      worldMinMm: [bx + x, by + y, bz + z],
      worldMaxMm: [bx + x + dx, by + y + dy, bz + z + dz],
      frontPlaneZ: bz + z
    });
  };

  addPanel('side-left', 0, 0, 0, t, heightMm, depthMm, true);
  addPanel('side-right', widthMm - t, 0, 0, t, heightMm, depthMm, true);
  addPanel('bottom', t, 0, 0, widthMm - 2 * t, t, depthMm, false);
  addPanel('top', t, heightMm - t, 0, widthMm - 2 * t, t, depthMm, false);

  const openings = clearHeights ?? [heightMm - 2 * t];
  const shelfCount = openings.length - 1;
  let yCursor = t;
  for (let i = 0; i < shelfCount; i++) {
    yCursor = Math.round((yCursor + openings[i]) * 1000) / 1000;
    addPanel('shelf-' + (i + 1), t, yCursor, 0, widthMm - 2 * t, t, depthMm, false);
    yCursor = Math.round((yCursor + t) * 1000) / 1000;
  }

  if (doors) {
    const legacy = doors === 'overlay-double16';
    const d = legacy
      ? { mode: 'overlay-double', thicknessMm: 16, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
      : { mode: doors.mode, thicknessMm: doors.thicknessMm, gapMm: doors.gapMm ?? 2, perimeterGapMm: doors.perimeterGapMm ?? 2, centerGapMm: doors.centerGapMm ?? 2 };
    const perimUm = Math.round(d.perimeterGapMm * 1000);
    const centerUm = Math.round(d.centerGapMm * 1000);
    const frontZ = -(Math.round(d.gapMm * 1000) + d.thicknessMm * 1000) / 1000;
    const dh = (widthMm >= 0 ? (heightMm * 1000 - 2 * perimUm) / 1000 : 0);
    if (d.mode === 'overlay-double') {
      const spanUm = widthMm * 1000 - 2 * perimUm - centerUm;
      const leftUm = legacy ? Math.floor(spanUm / 2000) * 1000 : Math.floor(spanUm / 2);
      const rightUm = spanUm - leftUm;
      addDoor('door-left', perimUm / 1000, perimUm / 1000, frontZ, leftUm / 1000, dh, d.thicknessMm);
      addDoor('door-right', (perimUm + leftUm + centerUm) / 1000, perimUm / 1000, frontZ, rightUm / 1000, dh, d.thicknessMm);
    } else {
      const pid = d.mode === 'overlay-single-left' ? 'door-left' : 'door-right';
      addDoor(pid, perimUm / 1000, perimUm / 1000, frontZ, (widthMm * 1000 - 2 * perimUm) / 1000, dh, d.thicknessMm);
    }
  }

  return {
    id,
    spec: { widthMm, heightMm, depthMm, panelThicknessMm, shelfCount, ...(doors ? { doors } : {}) },
    layout: { blockOriginMm: [bx, by, bz], placements }
  };
}



test('readback binds the local frame, four real edges and finish to the panel', () => {
  function exercise(width, depth, frontFacing) {
    const { recipe } = compileMeasuredDraftRecipe({source:'panel evidence', width:width+35, height:800, depth:depth+25,
      transfer:[makeAssemblyTransfer({id:'a/base',widthMm:width,depthMm:depth,originMm:[35,0,25]})]}, {frontFacing});
    const base = exactSnapshotFromRecipe(recipe);
    const verify = snapshot => verifyMeasuredDraftReadback(recipe, snapshot);
    assert.equal(verify(base).ok, true);
    for (const [code, change] of [
      ['PANEL_TEXTURE_MISMATCH', p => p.textureOrientation = 1],
      ['PANEL_FRONT_FACE_MISMATCH', p => delete p.frontFace],
      ['BAND_DATA_MISMATCH', p => delete p.bands[0].edge],
      ['PANEL_FRAME_MISMATCH', p => [p.frameMm[1],p.frameMm[2]] = [p.frameMm[2],p.frameMm[1]]],
      ['PANEL_CONTOUR_MISMATCH', p => {
        // Trapezoid with the same four segments, extents and front band.
        for (const edge of p.outlineMm) for (const v of edge) if (v[1] === 800 &&
          v[0] === (frontFacing === '+Z' ? 0 : depth)) v[1] -= 5;
      }],
      ['PANEL_CONTOUR_MISMATCH', p => p.outlineMm[3] = p.outlineMm[1]]
    ]) {
      const bad = structuredClone(base);
      change(bad.assemblies[0].panels[0]);
      assert.ok(verify(bad).issues.some(i => i.code === code), code);
    }
  }
  exercise(600, 800, '+Z');
  property('panel evidence against equal counts and extents', 12, r =>
    exercise(r.int(500,900), r.int(320,650), r.pick(['+Z','-Z'])));
});

test('a pinned veneer roll width must survive panel readback', () => {
  function exercise(materialWidthMm) {
    const {recipe} = compileMeasuredDraftRecipe({source:'roll',width:600,height:800,depth:360,
      transfer:[makeAssemblyTransfer({id:'a/base',panelThicknessMm:17})]},
      {veneer:{frontMm:1,materialWidthMm}});
    const snapshot = exactSnapshotFromRecipe(recipe);
    assert.equal(verifyMeasuredDraftReadback(recipe,snapshot).ok,true);
    const veneer = snapshot.assemblies[0].panels[0].veneers[0];
    for (const width of [0,materialWidthMm-1,undefined]) {
      veneer.materialWidthMm = width;
      assert.ok(verifyMeasuredDraftReadback(recipe,snapshot).issues.some(i=>i.code==='VENEER_DATA_MISMATCH'));
    }
  }
  exercise(1200);
  property('explicit veneer stock',10,r=>exercise(r.int(900,1500)));
});

test('front band length and datum follow the actual edge even with matching totals', () => {
  function exercise(depth, frontFacing) {
    const {recipe} = compileMeasuredDraftRecipe({source:'front edge',width:600,height:800,depth,
      transfer:[makeAssemblyTransfer({id:'a/base',depthMm:depth})]}, {frontFacing});
    const [side,,bottom] = recipe.assemblies[0].panels;
    side.bands[0].lengthMm -= 10;
    bottom.bands[0].lengthMm += 10;
    assert.throws(() => validateMeasuredDraftRecipe(recipe), /band length/);
    side.bands[0].lengthMm += 10;
    bottom.bands[0].lengthMm -= 10;
    bottom.frontPlaneZ = depth - bottom.frontPlaneZ;
    assert.throws(() => validateMeasuredDraftRecipe(recipe), /front band datum/);
  }
  exercise(400, '-Z');
  property('opposite edge and balanced length errors', 12, r => exercise(r.int(300,600),r.pick(['+Z','-Z'])));
});

test('compiles multi-assembly fractional shelves, removable shelf gap, two-sided veneers and shop checks', () => {
  const plan = {
    source: 'synthetic multi-carcass test',
    width: 1200,
    height: 1000,
    depth: 400,
    unresolved: ['right/top-zone'],
    transfer: [
      makeAssemblyTransfer({
        id: 'left/base',
        originMm: [0, 0, 26],
        widthMm: 600,
        heightMm: 1000,
        depthMm: 374,
        panelThicknessMm: 17,
        clearHeights: [310.5, 310.5, 311]
      }),
      makeAssemblyTransfer({
        id: 'right/base',
        originMm: [600, 0, 26],
        widthMm: 600,
        heightMm: 1000,
        depthMm: 374,
        panelThicknessMm: 17,
        clearHeights: [474.5, 474.5]
      })
    ]
  };

  const shopProfile = {
    name: 'Synthetic shop',
    allowedCoreThicknessesMm: [16, 18, 22, 24],
    minRemovableShelfSideGapMm: 1.0,
    maxSheetLengthMm: 2750,
    maxSheetWidthMm: 2050
  };

  const { recipe, compliance } = compileMeasuredDraftRecipe(plan, {
    projectId: 'measured-' + 'a'.repeat(32),
    veneer: { frontMm: 0.5, backMm: 0.5 },
    removableShelfSideGapMm: 1.25,
    shopProfile
  });

  assert.equal(compliance.ok, true);
  assert.equal(recipe.engineeringApproved, false);
  assert.equal(recipe.productionApproved, false);
  assert.equal(recipe.manufacturingBlankSizesVerified, false);
  assert.equal(recipe.attachmentVerified, false);
  assert.equal(recipe.totals.assemblies, 2);
  assert.equal(recipe.totals.panels, 11);
  assert.equal(recipe.totals.bands, 11);
  assert.equal(recipe.totals.veneers, 22);
  assert.deepEqual(recipe.unresolved, ['right/top-zone']);

  const leftShelf1 = recipe.assemblies[0].panels.find(p => p.panelId === 'shelf-1');
  // Nominal shelf width = 600 - 34 = 566 mm; minus 2 * 1.25 = 563.5 mm.
  assert.equal(leftShelf1.faceSizeMm[0], 563.5);
  assert.equal(leftShelf1.coreThicknessMm, 16);
  assert.equal(leftShelf1.finishedThicknessMm, 17);
  assert.equal(leftShelf1.coreOffsetZMm, 0.5);
  assert.equal(leftShelf1.standardCore, true);
  assert.equal(leftShelf1.appliedSideGapMm, 1.25);
  assert.equal(leftShelf1.bands[0].lengthMm, 563.5);
  assert.equal(leftShelf1.bands[0].widthMm, 17);
  assert.equal(leftShelf1.worldMinMm[0], 18.25);
  assert.equal(leftShelf1.worldMaxMm[0], 581.75);
  // Horizontal panel localZ = [0, 1, 0], so core origin Y shifts +0.5 mm for 0.5 mm back veneer.
  assert.equal(leftShelf1.panelOriginMm[1], leftShelf1.worldMinMm[1] + 0.5);

  const calibrated = compileMeasuredDraftRecipe(
    {
      ...plan,
      transfer: [
        makeAssemblyTransfer({
          id: 'left/base',
          originMm: [0, 0, 26],
          widthMm: 600,
          heightMm: 1000,
          depthMm: 374,
          panelThicknessMm: 16,
          clearHeights: [968]
        })
      ]
    },
    {
      veneer: { frontMm: 0.5, backMm: 0.5 },
      shopProfile
    }
  );
  assert.equal(calibrated.recipe.assemblies[0].panels[0].coreThicknessMm, 15);
  assert.equal(calibrated.recipe.assemblies[0].panels[0].standardCore, false);
  assert.equal(calibrated.compliance.ok, false);
  assert.ok(calibrated.compliance.shopIssues.some(i => i.code === 'NON_STANDARD_CORE_THICKNESS'));
});

test('rejects overlapping panels across adjacent assemblies while permitting exact touching seams', () => {
  const touchingPlan = {
    source: 'synthetic touching modules',
    width: 1200,
    height: 800,
    depth: 400,
    transfer: [
      makeAssemblyTransfer({ id: 'left/low', originMm: [0, 0, 0], widthMm: 600, heightMm: 800, depthMm: 400 }),
      makeAssemblyTransfer({ id: 'right/low', originMm: [600, 0, 0], widthMm: 600, heightMm: 800, depthMm: 400 })
    ]
  };
  assert.doesNotThrow(() => compileMeasuredDraftRecipe(touchingPlan));

  const overlappingPlan = {
    ...touchingPlan,
    transfer: [
      makeAssemblyTransfer({ id: 'left/low', originMm: [0, 0, 0], widthMm: 600, heightMm: 800, depthMm: 400 }),
      makeAssemblyTransfer({ id: 'right/low', originMm: [599.5, 0, 0], widthMm: 600, heightMm: 800, depthMm: 400 })
    ]
  };
  assert.throws(() => compileMeasuredDraftRecipe(overlappingPlan), /Panel overlap/);
});

test('independent readback validator catches leftover fixture, unexpected drilling, shifted bounds, lost designation and missing finish', () => {
  const plan = {
    source: 'synthetic readback check',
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
        panelThicknessMm: 17,
        clearHeights: [374.5, 374.5]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan, {
    veneer: { frontMm: 0.5, backMm: 0.5 },
    removableShelfSideGapMm: 1.25
  });
  const base = exactSnapshotFromRecipe(recipe);
  const clean = verifyMeasuredDraftReadback(recipe, base);
  assert.equal(clean.ok, true);
  assert.equal(clean.checkedPanels, 5);
  assert.equal(clean.checkedBands, 5);
  assert.equal(clean.checkedVeneers, 10);

  const cases = [
    ['FIXTURE_NOT_REMOVED', s => { s.fixtureFree = false; }],
    ['UNEXPECTED_DRILLING', s => { s.calculatedHoles = 1; }],
    ['PANEL_DESIGNATION_MISMATCH', s => { s.assemblies[0].panels[0].designation = ''; }],
    ['MISSING_ARTICLE_POSITION', s => { s.assemblies[0].panels[0].articlePosition = ''; }],
    ['PANEL_BOUNDS_MISMATCH', s => { s.assemblies[0].panels[4].boundsMaxMm[0] += 0.25; }],
    ['BAND_DATA_MISMATCH', s => { s.assemblies[0].panels[4].bands[0].lengthMm += 2.5; }],
    ['VENEER_COUNT_MISMATCH', s => { s.assemblies[0].panels[0].veneers.pop(); }]
  ];

  for (const [expectedCode, mutate] of cases) {
    const mutated = structuredClone(base);
    mutate(mutated);
    const verdict = verifyMeasuredDraftReadback(recipe, mutated);
    assert.equal(verdict.ok, false, expectedCode);
    assert.ok(verdict.issues.some(i => i.code === expectedCode), `Expected ${expectedCode}, got ${JSON.stringify(verdict.issues)}`);
  }
});

test('property: compiled measured recipes preserve micrometre bounds, veneer offsets and fail closed on readback drift', () => {
  property('measured-draft-recipe', 48, r => {
    const asmCount = r.int(1, 3);
    const heightMm = r.int(500, 1400);
    const depthMm = r.int(300, 550);
    const veneerMm = r.pick([0, 0.5, 0.6]);
    const coreMm = r.pick([16, 18, 22]);
    const finishedMm = Math.round((coreMm + 2 * veneerMm) * 1000) / 1000;
    const shelfGapMm = r.pick([0, 1, 1.25]);

    const transfer = [];
    let xCursor = 0;
    for (let a = 0; a < asmCount; a++) {
      const widthMm = r.int(350, 750);
      const shelfCount = r.int(0, 3);
      const clearTotalUm = Math.round((heightMm - (shelfCount + 2) * finishedMm) * 1000);
      const openingsCount = shelfCount + 1;
      const baseOpeningUm = Math.floor(clearTotalUm / openingsCount);
      const clearHeights = Array.from({ length: openingsCount }, (_, idx) =>
        (baseOpeningUm + (idx === openingsCount - 1 ? clearTotalUm - baseOpeningUm * openingsCount : 0)) / 1000
      );
      transfer.push(makeAssemblyTransfer({
        id: `run-${a + 1}/base`,
        originMm: [xCursor, 0, 0],
        widthMm,
        heightMm,
        depthMm,
        panelThicknessMm: finishedMm,
        clearHeights
      }));
      xCursor += widthMm;
    }

    const plan = {
      source: 'seeded property elevation',
      width: xCursor,
      height: heightMm,
      depth: depthMm,
      transfer
    };

    const { recipe } = compileMeasuredDraftRecipe(plan, {
      veneer: veneerMm > 0 ? { frontMm: veneerMm, backMm: veneerMm } : null,
      removableShelfSideGapMm: shelfGapMm
    });
    assert.equal(validateMeasuredDraftRecipe(recipe), true);

    const snapshot = exactSnapshotFromRecipe(recipe);
    assert.equal(verifyMeasuredDraftReadback(recipe, snapshot).ok, true);

    // Mutate one random panel and assert the readback validator catches it.
    const bad = structuredClone(snapshot);
    const asmIdx = r.int(0, bad.assemblies.length - 1);
    const panelIdx = r.int(0, bad.assemblies[asmIdx].panels.length - 1);
    const kind = r.pick(['bounds', 'designation', 'holes', 'band']);
    if (kind === 'bounds') bad.assemblies[asmIdx].panels[panelIdx].boundsMinMm[1] += 0.05;
    else if (kind === 'designation') bad.assemblies[asmIdx].panels[panelIdx].designation = 'CORRUPTED';
    else if (kind === 'holes') bad.calculatedHoles = 1;
    else bad.assemblies[asmIdx].panels[panelIdx].bands[0].widthMm += 1;

    assert.equal(verifyMeasuredDraftReadback(recipe, bad).ok, false);
  });
});

test('uncoated rear and inset shelf depth are independently enforced',()=>{
  const entry=makeAssemblyTransfer({id:'a',clearHeights:[376,376]});
  entry.spec.back={mode:'inset',thicknessMm:8};
  const shelf=entry.layout.placements.at(-1);
  shelf.faceSizeMm[1]=shelf.ownerOriginMm[2]=shelf.worldMaxMm[2]=352;
  entry.layout.placements.push({panelId:'back',faceSizeMm:[568,768,8],ownerOriginMm:[16,16,352],
    localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],worldMinMm:[16,16,352],worldMaxMm:[584,784,360],frontPlaneZ:352});
  const create=()=>compileMeasuredDraftRecipe({source:'synthetic',width:600,height:800,depth:360,transfer:[entry]},
    {veneer:{frontMm:0.5,backMm:0.5},frontEdgeBand:{thicknessMm:1}}).recipe;
  const recipe=create();
  assert.equal(recipe.assemblies[0].panels.at(-1).plastics.length,0);
  entry.spec.shelfThicknessMm=25;
  assert.throws(create,/shelf thickness/);
  entry.spec.shelfThicknessMm=16;
  shelf.faceSizeMm[1]=shelf.ownerOriginMm[2]=shelf.worldMaxMm[2]=350;
  assert.throws(create,/shelf depth/);
  shelf.faceSizeMm[1]=shelf.ownerOriginMm[2]=shelf.worldMaxMm[2]=353;
  assert.throws(create,/overlap/);
});

test('overlay doors compile 4-edge banding, door veneer offsets, GOST opening gaps and reject malformed door geometry', () => {
  const entry = makeAssemblyTransfer({
    id: 'a/low',
    originMm: [0, 0, 26],
    widthMm: 600,
    heightMm: 800,
    depthMm: 374,
    panelThicknessMm: 17,
    clearHeights: [374.5, 374.5],
    doors: { mode: 'overlay-double', thicknessMm: 24, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
  });
  const { recipe, compliance } = compileMeasuredDraftRecipe(
    { source: 'synthetic doors', frontFacing: '-Z', width: 600, height: 800, depth: 400, transfer: [entry] },
    {
      veneer: { frontMm: 0.5, backMm: 0.5 },
      doorVeneer: { frontMm: 0.5, backMm: 0.5 },
      shopProfile: { allowedCoreThicknessesMm: [16, 23] }
    }
  );
  assert.equal(compliance.ok, true);
  assert.equal(recipe.totals.panels, 7);
  // 5 carcass panels (1 band each) + 2 doors (4 bands each) = 13 bands.
  assert.equal(recipe.totals.bands, 13);
  const doorLeft = recipe.assemblies[0].panels.find(p => p.panelId === 'door-left');
  assert.deepEqual(doorLeft.faceSizeMm, [297, 796, 24]);
  assert.equal(doorLeft.coreThicknessMm, 23);
  assert.equal(doorLeft.coreOffsetZMm, 0.5);
  assert.deepEqual(doorLeft.worldMinMm, [2, 2, 0]);
  assert.deepEqual(doorLeft.worldMaxMm, [299, 798, 24]);
  assert.deepEqual(doorLeft.bands.map(b => b.edge), ['left', 'right', 'bottom', 'top']);
  assert.equal(doorLeft.bands[0].lengthMm, 796);
  assert.equal(doorLeft.bands[2].lengthMm, 297);
  assert.equal(doorLeft.bands[0].widthMm, 24);

  // Separate doorVeneer: null leaves doors unveneered while carcass remains veneered.
  const noDoorVeneer = compileMeasuredDraftRecipe(
    { source: 'synthetic unveneered door', width: 600, height: 800, depth: 400, transfer: [entry] },
    { veneer: { frontMm: 0.5, backMm: 0.5 }, doorVeneer: null }
  ).recipe;
  assert.equal(noDoorVeneer.assemblies[0].panels.find(p => p.panelId === 'door-left').plastics.length, 0);
  assert.equal(noDoorVeneer.assemblies[0].panels.find(p => p.panelId === 'side-left').plastics.length, 2);

  // Readback accepts reordered 4-side bands when all 4 edges match, and catches wrong edge.
  const snap = exactSnapshotFromRecipe(recipe);
  const dSnap = snap.assemblies[0].panels.find(p => p.identity === 'a/low/door-left');
  dSnap.bands.reverse();
  assert.equal(verifyMeasuredDraftReadback(recipe, snap).ok, true);
  dSnap.bands[0].edge = 'left';
  const badVerdict = verifyMeasuredDraftReadback(recipe, snap);
  assert.equal(badVerdict.ok, false);
  assert.ok(badVerdict.issues.some(i => i.code === 'BAND_DATA_MISMATCH'));

  // Malformed recipe door: missing 4th edge or wrong thickness fails validation.
  const badBands = structuredClone(recipe);
  badBands.assemblies[0].panels.find(p => p.panelId === 'door-left').bands.pop();
  assert.throws(() => validateMeasuredDraftRecipe(badBands), /all four edges/);

  const badThick = makeAssemblyTransfer({
    id: 'a/low',
    originMm: [0, 0, 26],
    widthMm: 600,
    heightMm: 800,
    depthMm: 374,
    panelThicknessMm: 16,
    doors: { mode: 'overlay-single-left', thicknessMm: 24, gapMm: 2, perimeterGapMm: 2 }
  });
  badThick.spec.doors.thicknessMm = 20;
  assert.throws(
    () => compileMeasuredDraftRecipe({ source: 'mismatch', width: 600, height: 800, depth: 400, transfer: [badThick] }),
    /Incorrect door thickness/
  );

  // GOST 16371-2014 clause 5.2.2 catches perimeter or center gap > 2.0 mm.
  const wideGap = makeAssemblyTransfer({
    id: 'a/low',
    originMm: [0, 0, 26],
    widthMm: 600,
    heightMm: 800,
    depthMm: 374,
    panelThicknessMm: 16,
    doors: { mode: 'overlay-double', thicknessMm: 24, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2.5 }
  });
  const wideComp = compileMeasuredDraftRecipe(
    { source: 'wide gap', width: 600, height: 800, depth: 400, transfer: [wideGap] }
  ).compliance;
  assert.equal(wideComp.ok, false);
  assert.ok(wideComp.gostIssues.some(i => i.code === 'OPENING_GAP_EXCEEDED'));
});

test('property: overlay door modes close dimensions, 4-edge bands and GOST opening gap limits', () => {
  property('measured-doors-layout', 48, r => {
    const mode = r.pick(['overlay-single-left', 'overlay-single-right', 'overlay-double']);
    const widthMm = r.int(400, 1000);
    const heightMm = r.int(500, 1200);
    const doorT = r.pick([16, 18, 24]);
    const gapMm = r.pick([2, 2.5]);
    const perim = r.pick([1, 1.5, 2, 2.5]);
    const center = mode === 'overlay-double' ? r.pick([1.5, 2, 2.5]) : undefined;
    const doors = { mode, thicknessMm: doorT, gapMm, perimeterGapMm: perim, ...(center !== undefined ? { centerGapMm: center } : {}) };
    const offset = doorT + gapMm;
    const depthMm = 360;
    const entry = makeAssemblyTransfer({
      id: 'cab/low',
      originMm: [0, 0, offset],
      widthMm,
      heightMm,
      depthMm,
      panelThicknessMm: 16,
      doors
    });
    const { recipe, compliance } = compileMeasuredDraftRecipe(
      { source: 'seeded doors', frontFacing: '-Z', width: widthMm, height: heightMm, depth: depthMm + offset, transfer: [entry] }
    );
    const doorPanels = recipe.assemblies[0].panels.filter(p => p.panelId.startsWith('door-'));
    assert.equal(doorPanels.length, mode === 'overlay-double' ? 2 : 1);
    for (const d of doorPanels) {
      assert.equal(d.bands.length, 4);
      assert.equal(d.worldMinMm[2], 0);
      assert.equal(d.worldMaxMm[2], doorT);
    }
    const gostExpectedOk = perim <= 2 && (center === undefined || center <= 2);
    assert.equal(compliance.gostIssues.some(i => i.code === 'OPENING_GAP_EXCEEDED'), !gostExpectedOk);
    const snap = exactSnapshotFromRecipe(recipe);
    assert.equal(verifyMeasuredDraftReadback(recipe, snap).ok, true);
    const badSnap = structuredClone(snap);
    badSnap.assemblies[0].panels.find(p => p.identity.includes('/door-')).bands[0].lengthMm += 0.5;
    assert.equal(verifyMeasuredDraftReadback(recipe, badSnap).ok, false);
  });
});

function buildBevelMeshLocal(sizeMm, cuts, coreOffsetZMm = 0, uncutCorner = false) {
  const [w, h, t] = sizeMm;
  const zLo = -coreOffsetZMm;
  const zHi = t - coreOffsetZMm;
  const verts = [];
  for (const cut of cuts) {
    const span = sizeMm[1 - cut.axis];
    const edge = cut.max ? sizeMm[cut.axis] : 0;
    const inset = cut.max ? edge - t : edge + t;
    const zEdge = cut.high ? zLo : zHi;
    const zInset = cut.high ? zHi : zLo;
    const pt = (a, s, z) => (cut.axis === 0 ? [a, s, z] : [s, a, z]);
    const p00 = pt(edge, 0, zEdge);
    const p01 = pt(edge, span, zEdge);
    const p11 = pt(inset, span, zInset);
    const p10 = pt(inset, 0, zInset);
    verts.push(p00, p01, p11, p00, p11, p10);
    if (uncutCorner) {
      // Uncut 0.5 mm back-veneer corner violating the 45-degree bevel plane.
      const badZ = cut.high ? zHi : zLo;
      verts.push(pt(edge, 0, badZ), pt(edge, 1, badZ), pt(edge, 0, zEdge));
    }
  }
  return verts;
}

test('mitre bevels compile mirrored frontFace separation, skip bevelled front edge bands, check bevel mesh and kinematics', () => {
  const entry = makeAssemblyTransfer({
    id: 'a/low',
    originMm: [0, 0, 26],
    widthMm: 600,
    heightMm: 800,
    depthMm: 374,
    panelThicknessMm: 17,
    clearHeights: [766],
    doors: { mode: 'overlay-single-right', thicknessMm: 24, gapMm: 2, perimeterGapMm: 2 }
  });
  // Horizontal bottom and top panels: localY = [0, 0, -1], so front edge is axis=1, max=true (y=depthMm).
  const mitreCuts = [
    { panelId: 'a/low/bottom', axis: 1, max: true, high: false, mirrorGroup: 'horiz-45' },
    { panelId: 'a/low/top', axis: 1, max: true, high: true, mirrorGroup: 'horiz-45' }
  ];
  const { recipe, kinematics } = compileMeasuredDraftRecipe(
    { source: 'synthetic bevel + kinematics', width: 600, height: 800, depth: 400, transfer: [entry], mitreCuts },
    {
      veneer: { frontMm: 0.5, backMm: 0.5 },
      kinematics: {
        doorMaxAngleDeg: 110,
        drawers: [{ id: 'adj/drawer', minMm: [604, 100, 0], maxMm: [1000, 350, 24], travelMm: 350 }]
      }
    }
  );
  assert.equal(recipe.totals.mitreCuts, 2);
  assert.equal(recipe.mirroredBevelPairs.length, 1);
  const bot = recipe.assemblies[0].panels.find(p => p.panelId === 'bottom');
  const top = recipe.assemblies[0].panels.find(p => p.panelId === 'top');
  assert.equal(bot.frontFace, 0);
  assert.equal(top.frontFace, 1);
  assert.equal(bot.bands.length, 0);
  assert.equal(top.bands.length, 0);
  assert.equal(kinematics.ok, false);
  assert.equal(kinematics.simultaneousConflicts[0].kind, 'door-vs-drawer');

  // Enforcing kinematics throws without limiter and passes once limiter is applied.
  assert.throws(() => compileMeasuredDraftRecipe(
    { source: 'enforce clash', width: 600, height: 800, depth: 400, transfer: [entry] },
    {
      kinematics: {
        enforce: true,
        doorMaxAngleDeg: 110,
        drawers: [{ id: 'adj/drawer', minMm: [604, 100, 0], maxMm: [1000, 350, 24], travelMm: 350 }]
      }
    }
  ), /Opening kinematics conflict/);

  const lim = kinematics.simultaneousConflicts[0].maxSafeDoorLimiterDeg;
  const safeKin = compileMeasuredDraftRecipe(
    { source: 'enforce limited', width: 600, height: 800, depth: 400, transfer: [entry] },
    {
      kinematics: {
        enforce: true,
        doorMaxAngleDeg: 110,
        doorLimiters: { 'a/low/door-right': lim },
        drawers: [{ id: 'adj/drawer', minMm: [604, 100, 0], maxMm: [1000, 350, 24], travelMm: 350 }]
      }
    }
  ).kinematics;
  assert.equal(safeKin.ok, true);

  // Build valid bevel readback snapshot and verify both clean pass and negative faults.
  const snap = exactSnapshotFromRecipe(recipe);
  for (const p of snap.assemblies[0].panels) {
    const exp = recipe.assemblies[0].panels.find(e => e.identity === p.identity);
    if (exp.mitreCuts?.length) {
      p.cuts = exp.mitreCuts.length;
      p.cutDetails = exp.mitreCuts.map(c => ({ cutType: 2, name: c.name, sign: c.sign, trajectorySegments: 1, contourSegments: 3 }));
      p.bevelVertices = buildBevelMeshLocal(exp.faceSizeMm, exp.mitreCuts, exp.coreOffsetZMm, false);
    }
  }
  assert.equal(verifyMeasuredDraftReadback(recipe, snap).ok, true);

  // Uncut 0.5 mm back-veneer corner must fail readback.
  const uncutSnap = structuredClone(snap);
  const botSnap = uncutSnap.assemblies[0].panels.find(p => p.identity === 'a/low/bottom');
  botSnap.bevelVertices = buildBevelMeshLocal(bot.faceSizeMm, bot.mitreCuts, bot.coreOffsetZMm, true);
  const uncutVerdict = verifyMeasuredDraftReadback(recipe, uncutSnap);
  assert.equal(uncutVerdict.ok, false);
  assert.ok(uncutVerdict.issues.some(i => i.code === 'MITRE_BEVEL_MESH_INVALID'));

  // Collapsed ArtPos across mirrored pair must fail readback.
  const collapsedSnap = structuredClone(snap);
  const topSnap = collapsedSnap.assemblies[0].panels.find(p => p.identity === 'a/low/top');
  const bSnap = collapsedSnap.assemblies[0].panels.find(p => p.identity === 'a/low/bottom');
  topSnap.articlePosition = bSnap.articlePosition;
  const colVerdict = verifyMeasuredDraftReadback(recipe, collapsedSnap);
  assert.equal(colVerdict.ok, false);
  assert.ok(colVerdict.issues.some(i => i.code === 'MIRRORED_BEVEL_COLLAPSED'));
});

test('property: mitre bevel recipes preserve mirrored separation and reject uncut veneer corners', () => {
  property('measured-mitre-bevel-recipe', 32, r => {
    const w = r.int(400, 900);
    const h = r.int(500, 1200);
    const d = r.int(300, 500);
    const veneer = r.pick([0, 0.5]);
    const finished = 16 + 2 * veneer;
    const entry = makeAssemblyTransfer({ id: 'm/low', widthMm: w, heightMm: h, depthMm: d, panelThicknessMm: finished });
    const mitreCuts = [
      { panelId: 'm/low/bottom', axis: 1, max: true, high: false, mirrorGroup: 'pair-h' },
      { panelId: 'm/low/top', axis: 1, max: true, high: true, mirrorGroup: 'pair-h' }
    ];
    const { recipe } = compileMeasuredDraftRecipe(
      { source: 'seeded bevel', width: w, height: h, depth: d, transfer: [entry], mitreCuts },
      { veneer: veneer > 0 ? { frontMm: veneer, backMm: veneer } : null }
    );
    const snap = exactSnapshotFromRecipe(recipe);
    for (const p of snap.assemblies[0].panels) {
      const exp = recipe.assemblies[0].panels.find(e => e.identity === p.identity);
      if (exp.mitreCuts?.length) {
        p.cuts = exp.mitreCuts.length;
        p.cutDetails = exp.mitreCuts.map(c => ({ cutType: 2, name: c.name, sign: c.sign, trajectorySegments: 1, contourSegments: 3 }));
        p.bevelVertices = buildBevelMeshLocal(exp.faceSizeMm, exp.mitreCuts, exp.coreOffsetZMm, false);
      }
    }
    assert.equal(verifyMeasuredDraftReadback(recipe, snap).ok, true);
    const bad = structuredClone(snap);
    const bPanel = bad.assemblies[0].panels.find(p => p.identity === 'm/low/bottom');
    const bExp = recipe.assemblies[0].panels.find(e => e.identity === 'm/low/bottom');
    bPanel.bevelVertices = buildBevelMeshLocal(bExp.faceSizeMm, bExp.mitreCuts, bExp.coreOffsetZMm, true);
    assert.equal(verifyMeasuredDraftReadback(recipe, bad).ok, false);
  });
});

test('plan.kinematics enforces multi-module door-vs-drawer limiter without separate compiler option', () => {
  const left = makeAssemblyTransfer({
    id: 'left/cab', originMm: [0, 0, 20], widthMm: 600, heightMm: 800, depthMm: 380,
    panelThicknessMm: 16, clearHeights: [768],
    doors: { mode: 'overlay-double', thicknessMm: 18, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
  });
  const right = makeAssemblyTransfer({
    id: 'right/cab', originMm: [626, 0, 20], widthMm: 600, heightMm: 800, depthMm: 380,
    panelThicknessMm: 16, clearHeights: [768]
  });
  right.spec.drawers = [{ id: 'd1', runner: 'blum-movento-760h', nominalLengthMm: 350 }];
  right.layout.placements.push({
    panelId: 'd1-facade', faceSizeMm: [596, 220, 18], ownerOriginMm: [2, 2, -20],
    localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
    worldMinMm: [628, 2, 0], worldMaxMm: [1224, 222, 18], frontPlaneZ: 0
  });
  // Without 86-degree limiter, 110-degree door clashes with adjacent 350 mm pulling drawer and enforce rejects.
  assert.throws(() => compileMeasuredDraftRecipe({
    source: 'multi-module kinematics clash', width: 1226, height: 800, depth: 400,
    transfer: [left, right],
    kinematics: { enforce: true, doorMaxAngleDeg: 110 }
  }), /Opening kinematics conflict/);

  const safe = compileMeasuredDraftRecipe({
    source: 'multi-module kinematics safe', width: 1226, height: 800, depth: 400,
    transfer: [left, right],
    kinematics: { enforce: true, doorMaxAngleDeg: 110, doorLimiters: { 'left/cab/door-right': 86 } }
  });
  assert.equal(safe.kinematics.ok, true);
  assert.equal(safe.kinematics.conflicts.length, 0);

  // Native animation blocks sync door limiters & drawer travel and reject readback drift.
  const anim = compileMeasuredDraftRecipe({
    source: 'multi-module animated', frontFacing: '-Z', width: 1226, height: 800, depth: 400,
    transfer: [left, right],
    kinematics: { enforce: true, nativeAnimation: true, doorMaxAngleDeg: 110, doorLimiters: { 'left/cab/door-right': 86 } }
  }, { comparePanelNames: false });
  assert.equal(anim.recipe.numbering.comparePanelNames, false);
  assert.equal(anim.recipe.totals.animatedBlocks, 3);
  const leftDoorAnim = anim.recipe.assemblies[0].animatedBlocks.find(b => b.id === 'left/cab/door-left');
  const rightDoorAnim = anim.recipe.assemblies[0].animatedBlocks.find(b => b.id === 'left/cab/door-right');
  const drawerAnim = anim.recipe.assemblies[1].animatedBlocks[0];
  assert.equal(leftDoorAnim.animation.doorAngleDeg, 110);
  assert.equal(rightDoorAnim.animation.doorAngleDeg, 86);
  assert.deepEqual(drawerAnim.animation.axisEndMm, [0, 0, -350]);

  const snap = exactSnapshotFromRecipe(anim.recipe);
  snap.assemblies[0].animatedBlocks = anim.recipe.assemblies[0].animatedBlocks.map(ab => ({
    id: ab.id, name: ab.name, salonType: ab.salonType, hasAnimation: true, panelIdentities: ab.panelIdentities,
    animation: { axisStartMm: [0, 0, 0], axisEndMm: [0, 800, 0], doorAngleDeg: ab.animation.doorAngleDeg, doorShiftMm: 0, durationSec: 1 }
  }));
  snap.assemblies[1].animatedBlocks = anim.recipe.assemblies[1].animatedBlocks.map(ab => ({
    id: ab.id, name: ab.name, salonType: ab.salonType, hasAnimation: true, panelIdentities: ab.panelIdentities,
    animation: { axisStartMm: ab.animation.axisStartMm, axisEndMm: ab.animation.axisEndMm, doorAngleDeg: 0, doorShiftMm: 0, durationSec: 1 }
  }));
  assert.equal(verifyMeasuredDraftReadback(anim.recipe, snap).ok, true);

  const badAngle = structuredClone(snap);
  badAngle.assemblies[0].animatedBlocks[1].animation.doorAngleDeg = 110;
  assert.equal(verifyMeasuredDraftReadback(anim.recipe, badAngle).ok, false);

  const badSlide = structuredClone(snap);
  badSlide.assemblies[1].animatedBlocks[0].animation.axisEndMm = [0, 0, -300];
  assert.equal(verifyMeasuredDraftReadback(anim.recipe, badSlide).ok, false);

  const lostAnim = structuredClone(snap);
  lostAnim.assemblies[0].animatedBlocks[0].hasAnimation = false;
  assert.equal(verifyMeasuredDraftReadback(anim.recipe, lostAnim).ok, false);

  // Native +Z face-forward orientation mirrors Z into [0..depth] with rear at Z=0, front at Z=depth,
  // +Z drawer slide, and enforces the exact same 86-degree kinematics limiter.
  assert.throws(() => compileMeasuredDraftRecipe({
    source: 'plus-z kinematics clash', width: 1226, height: 800, depth: 400,
    transfer: [left, right],
    kinematics: { enforce: true, doorMaxAngleDeg: 110 }
  }, { frontFacing: '+Z' }), /Opening kinematics conflict/);

  const plusZ = compileMeasuredDraftRecipe({
    source: 'plus-z animated', width: 1226, height: 800, depth: 400,
    transfer: [left, right],
    kinematics: { enforce: true, nativeAnimation: true, doorMaxAngleDeg: 110, doorLimiters: { 'left/cab/door-right': 86 } }
  }, { frontFacing: '+Z', comparePanelNames: false });
  assert.equal(plusZ.kinematics.ok, true);
  assert.equal(plusZ.recipe.frontFacing, '+Z');
  assert.deepEqual(plusZ.recipe.assemblies[0].blockOriginMm, [0, 0, 0]);
  assert.deepEqual(plusZ.recipe.assemblies[0].panels.find(p => p.panelId === 'door-left').worldMaxMm, [299, 798, 400]);
  assert.deepEqual(plusZ.recipe.assemblies[1].animatedBlocks[0].animation.axisEndMm, [0, 0, 350]);
});


test('compileMeasuredDraftRecipe rejects MOVENTO 760H drawer finished sides exceeding 16 mm via spec.drawers.runner', () => {
  const desk = makeAssemblyTransfer({
    id: 'desk/body',
    originMm: [0, 0, 0],
    widthMm: 1104,
    heightMm: 800,
    depthMm: 560,
    panelThicknessMm: 33,
    clearHeights: [734]
  });
  desk.spec.drawers = [{ id: 'drw1', runner: 'blum-movento-760h', nominalLengthMm: 400 }];
  desk.layout.placements.push({
    panelId: 'drw1-side-left',
    faceSizeMm: [390, 82, 17],
    ownerOriginMm: [55, 678, 19],
    localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
    worldMinMm: [38, 678, 19], worldMaxMm: [55, 760, 409], frontPlaneZ: 19
  });
  assert.throws(
    () => compileMeasuredDraftRecipe(
      { source: 'thick movento drawer side', width: 1104, height: 800, depth: 560, transfer: [desk] },
      { drawerVeneer: { frontMm: 0.5, backMm: 0.5 } }
    ),
    /MOVENTO 760H drawer finished side exceeds 16 mm/
  );
  // 16 mm finished drawer side (no veneer overhang) compiles cleanly!
  desk.layout.placements.at(-1).faceSizeMm = [390, 82, 16];
  desk.layout.placements.at(-1).worldMinMm = [39, 678, 19];
  const ok = compileMeasuredDraftRecipe(
    { source: 'compliant movento drawer side', width: 1104, height: 800, depth: 560, transfer: [desk] }
  );
  assert.equal(ok.recipe.assemblies[0].panels.find(p => p.panelId === 'drw1-side-left').finishedThicknessMm, 16);
});

test('plinth and grooved back enforce wall thickness, groove containment, bottom elevation and groove mesh readback', () => {
  const buildGrooveMeshLocal = (sizeMm, groove, intrude = false) => {
    const lenAxis = groove.axis, crossAxis = 1 - groove.axis;
    const c0 = groove.centerMm - groove.widthMm / 2, c1 = groove.centerMm + groove.widthMm / 2;
    const l0 = groove.startMm, l1 = groove.endMm;
    const floorZ = groove.highFace ? sizeMm[2] - groove.depthMm : groove.depthMm;
    const pt = (cross, len, z) => { const v = [0, 0, z]; v[crossAxis] = cross; v[lenAxis] = len; return v; };
    const tris = [
      pt(c0, l0, floorZ), pt(c1, l0, floorZ), pt(c1, l1, floorZ),
      pt(c0, l0, floorZ), pt(c1, l1, floorZ), pt(c0, l1, floorZ)
    ];
    if (intrude) {
      const midZ = groove.highFace ? sizeMm[2] - groove.depthMm / 2 : groove.depthMm / 2;
      tris.push(pt(groove.centerMm, (l0 + l1) / 2, midZ), pt(c0, l0, floorZ), pt(c1, l0, floorZ));
    }
    return tris;
  };

  // Pure source-only transfer fixture (no dist/cabinet-plan import): 600x900x400 with 100mm plinth + 4mm grooved back.
  const t = 16, W = 600, H = 900, D = 400, plinthH = 100, gD = 8, gW = 4, rearOff = 16;
  const gMaxZ = D - rearOff, gMinZ = gMaxZ - gW; // 380..384
  const entry = {
    id: 'r1/cab',
    spec: {
      widthMm: W, heightMm: H, depthMm: D, panelThicknessMm: t, shelfCount: 0,
      plinth: { heightMm: plinthH, frontInsetMm: 50, thicknessMm: t, sideMode: 'between-sides' },
      back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: rearOff, grooveDepthMm: gD, grooveWidthMm: gW }
    },
    layout: {
      blockOriginMm: [0, 0, 0],
      placements: [
        {
          panelId: 'side-left', faceSizeMm: [D, H, t], ownerOriginMm: [t, 0, 0],
          localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
          worldMinMm: [0, 0, 0], worldMaxMm: [t, H, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: true,
            worldMinMm: [t - gD, plinthH + t - gD, gMinZ], worldMaxMm: [t, H - t + gD, gMaxZ] }]
        },
        {
          panelId: 'side-right', faceSizeMm: [D, H, t], ownerOriginMm: [W, 0, 0],
          localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
          worldMinMm: [W - t, 0, 0], worldMaxMm: [W, H, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: true,
            worldMinMm: [W - t, plinthH + t - gD, gMinZ], worldMaxMm: [W - t + gD, H - t + gD, gMaxZ] }]
        },
        {
          panelId: 'bottom', faceSizeMm: [W - 2 * t, D, t], ownerOriginMm: [t, plinthH, D],
          localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
          worldMinMm: [t, plinthH, 0], worldMaxMm: [W - t, plinthH + t, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: false,
            worldMinMm: [t, plinthH + t - gD, gMinZ], worldMaxMm: [W - t, plinthH + t, gMaxZ] }]
        },
        {
          panelId: 'top', faceSizeMm: [W - 2 * t, D, t], ownerOriginMm: [t, H - t, D],
          localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
          worldMinMm: [t, H - t, 0], worldMaxMm: [W - t, H, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: false,
            worldMinMm: [t, H - t, gMinZ], worldMaxMm: [W - t, H - t + gD, gMaxZ] }]
        },
        {
          panelId: 'plinth', faceSizeMm: [W - 2 * t, plinthH, t], ownerOriginMm: [t, 0, 50],
          localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
          worldMinMm: [t, 0, 50], worldMaxMm: [W - t, plinthH, 50 + t], frontPlaneZ: 50
        },
        {
          panelId: 'back', faceSizeMm: [W - 2 * t + 2 * gD, H - plinthH - 2 * t + 2 * gD, 4],
          ownerOriginMm: [t - gD, plinthH + t - gD, gMinZ],
          localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
          worldMinMm: [t - gD, plinthH + t - gD, gMinZ],
          worldMaxMm: [W - t + gD, H - t + gD, gMaxZ], frontPlaneZ: gMinZ
        }
      ]
    }
  };

  const { recipe } = compileMeasuredDraftRecipe(
    { source: 'plinth+grooved', width: W, height: H, depth: D, transfer: [entry] },
    { frontFacing: '+Z', edgeBand: null }
  );
  assert.equal(recipe.totals.grooves, 4);

  // Verify readback passes with valid groove floor meshes and fails closed on uncut cavity!
  const snap = exactSnapshotFromRecipe(recipe);
  for (const p of snap.assemblies[0].panels) {
    const exp = recipe.assemblies[0].panels.find(e => e.identity === p.identity);
    if (exp.grooves?.length) {
      p.cuts = exp.grooves.length;
      p.cutDetails = exp.grooves.map(g => ({ cutType: 2, name: g.name, sign: g.sign, trajectorySegments: 1, contourSegments: 4 }));
      p.bevelVertices = buildGrooveMeshLocal(exp.faceSizeMm, exp.grooves[0], false);
    }
  }
  const okVerdict = verifyMeasuredDraftReadback(recipe, snap);
  assert.equal(okVerdict.ok, true, JSON.stringify(okVerdict.issues));

  const uncutSnap = structuredClone(snap);
  const sl = uncutSnap.assemblies[0].panels.find(p => p.identity === 'r1/cab/side-left');
  const slExp = recipe.assemblies[0].panels.find(p => p.identity === 'r1/cab/side-left');
  sl.bevelVertices = buildGrooveMeshLocal(slExp.faceSizeMm, slExp.grooves[0], true);
  const uncutVerdict = verifyMeasuredDraftReadback(recipe, uncutSnap);
  assert.equal(uncutVerdict.ok, false);
  assert.ok(uncutVerdict.issues.some(i => i.code === 'GROOVE_MESH_INVALID'));

  // Remaining wall < 4 mm (13 mm deep groove in 16 mm panel -> 3 mm wall) MUST fail closed!
  const deepGroove = structuredClone(entry);
  deepGroove.layout.placements[0].grooves[0].depthMm = 13;
  deepGroove.layout.placements[0].grooves[0].worldMinMm[0] = t - 13;
  assert.throws(() => compileMeasuredDraftRecipe(
    { source: 'too-deep-groove', width: W, height: H, depth: D, transfer: [deepGroove] },
    { frontFacing: '+Z', edgeBand: null }
  ), /less than 4 mm remaining panel wall/);

  // Back protruding outside groove depth (overlap outside groove box) MUST fail closed!
  const protrudeBack = structuredClone(entry);
  protrudeBack.layout.placements[5].worldMinMm[0] = t - gD - 2;
  protrudeBack.layout.placements[5].ownerOriginMm[0] = t - gD - 2;
  protrudeBack.layout.placements[5].faceSizeMm[0] += 2;
  assert.throws(() => compileMeasuredDraftRecipe(
    { source: 'protrude-back', width: W, height: H, depth: D, transfer: [protrudeBack] },
    { frontFacing: '+Z', edgeBand: null }
  ), /Panel overlap/);

  // Tampering bottom panel to drop into plinth zone MUST fail validateMeasuredDraftRecipe!
  const droppedBottom = structuredClone(recipe);
  const botP = droppedBottom.assemblies[0].panels.find(p => p.panelId === 'bottom');
  botP.worldMinMm[1] -= 10;
  botP.worldMaxMm[1] -= 10;
  botP.panelOriginMm[1] -= 10;
  botP.grooves[0].worldMinMm[1] -= 10;
  botP.grooves[0].worldMaxMm[1] -= 10;
  assert.throws(() => validateMeasuredDraftRecipe(droppedBottom), /Bottom panel not elevated above plinth/);
});

test('resolved bindings detect geometrically valid but stale pilot, pin and site substitutions',()=>{
  property('resolved hardware evidence',12,({int,pick})=>{
    const width=int(820,1040),height=int(720,840);
    const transfer=makeAssemblyTransfer({id:'r/body',originMm:[0,0,18],widthMm:width,heightMm:height,
      depthMm:382,doors:'overlay-double16'});
    const hardwareBindings=[{id:'door',panelId:'r/body/door-right',article:'71B3550',
      catalogId:'hinge',sha256:'a'.repeat(64)}];
    const {recipe}=compileMeasuredDraftRecipe({source:'synthetic binding',width,height,depth:400,
      transfer:[transfer],hardwareBindings},{frontFacing:pick(['+Z','-Z'])});
    assert.doesNotThrow(()=>validateMeasuredDraftRecipe(JSON.parse(JSON.stringify(recipe))));
    for (const drift of [
      r=>r.fittings[0].bores[1].at[0]+=0.5,
      r=>r.hardwareBindings[0].sha256='c'.repeat(64),
      r=>r.hardwareBindings[0].endOffsetMm=99,
      r=>r.fittings[1].id='old-id'
    ]) {
      const bad=structuredClone(recipe);
      drift(bad);
      assert.throws(()=>validateMeasuredDraftRecipe(bad),/differs from binding/);
    }
  });
});

test('drawer slot ownership survives reserved names, common prefixes and changed animated membership', () => {
  function compile(ids) {
    const asm = makeAssemblyTransfer({id:'r/body',clearHeights:[768]});
    asm.spec.drawers = ids.map(id=>({id,runner:'blum-movento-760h',nominalLengthMm:300}));
    for (const [i,id] of ids.entries()) {
      const y = 30 + 250*i;
      asm.layout.placements.push({
        panelId:id+'-side-left',faceSizeMm:[290,140,16], ownerOriginMm:[54,y,20],
        localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],
        worldMinMm:[38,y,20],worldMaxMm:[54,y+140,310],frontPlaneZ:20
      });
    }
    const plan = {source:'moving panels',width:600,height:800,depth:360,transfer:[asm],
      kinematics:{nativeAnimation:true,obstacles:[{id:'between',minMm:[39,190,20],maxMm:[48,225,25]}]}};
    const detached = structuredClone(plan);
    delete detached.transfer[0].spec.drawers;
    Object.assign(detached.transfer[0].layout.placements.at(-1), {role:'drawer-side',drawerId:ids[1]});
    assert.throws(()=>compileMeasuredDraftRecipe(detached),/transfer role or owner/);
    const {recipe,compliance,kinematics} = compileMeasuredDraftRecipe(plan,{removableShelfSideGapMm:1});
    const orphan = structuredClone(recipe);
    delete orphan.assemblies[0].spec.drawers;
    assert.throws(()=>validateMeasuredDraftRecipe(orphan),/role or owner/);
    assert.equal(compliance.derivedShelves,0);
    assert.deepEqual(kinematics.conflicts,[]);
    const assembly = recipe.assemblies[0];
    assert.equal(assembly.animatedBlocks.length,2);
    for (const [i,id] of ids.entries()) {
      const part = assembly.panels.find(p=>p.panelId===id+'-side-left');
      assert.equal(part.role,'drawer-side');
      assert.equal(part.drawerId,id);
      assert.equal(part.appliedSideGapMm,0);
      assert.deepEqual(assembly.animatedBlocks[i].panelIdentities,[part.identity]);
    }
    return recipe;
  }
  for(const id of ['d','shelf','door','door-left','partition','side']){
    const recipe=compile([id,id+'-two']);
    const asm=recipe.assemblies[0];
    const [a,b]=asm.animatedBlocks;
    [a.panelIdentities,b.panelIdentities]=[b.panelIdentities,a.panelIdentities];
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/animated drawer/);
    [a.panelIdentities,b.panelIdentities]=[b.panelIdentities,a.panelIdentities];
    const panel=asm.panels.find(p=>p.drawerId===id);
    panel.drawerId=id+'-two';
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/role or owner/);
  }
  property('drawer-slot-membership',24,({pick,int})=>{
    const prefix=pick(['door-right','partition','shelf','section-x','d']);
    compile([prefix,prefix+'-'+int(1,99)]);
  });
});

test('a drawer sharing the door block name has a distinct motion and an independently checked angle', () => {
  const asm=makeAssemblyTransfer({id:'m',originMm:[0,0,20],clearHeights:[768],
    doors:{mode:'overlay-single-left',thicknessMm:18,gapMm:2}});
  asm.spec.drawers=[{id:'door-left',runner:'blum-movento-760h',nominalLengthMm:300}];
  asm.layout.placements.push({panelId:'door-left-side-left',faceSizeMm:[290,140,16],ownerOriginMm:[54,30,20],
    localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],worldMinMm:[38,30,40],worldMaxMm:[54,170,330],frontPlaneZ:40});
  const plan={source:'overlapping namespaces',width:600,height:800,depth:380,transfer:[asm],
    kinematics:{doorLimiters:{'m/door-left':86}}};
  const build=animateOpenings=>compileMeasuredDraftRecipe(plan,{animateOpenings}).recipe;
  const door=r=>r.assemblies[0].panels.find(p=>p.role==='door');
  assert.equal(door(build(false)).openingAngleDeg,86);
  const recipe=build(true);
  assert.deepEqual(recipe.assemblies[0].animatedBlocks.map(b=>b.id),['m/drawer/door-left','m/door-left']);
  door(recipe).openingAngleDeg=110;
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/animated door/);
  const incomplete=structuredClone(recipe);
  door(incomplete).openingAngleDeg=86;
  incomplete.assemblies[0].spec.drawers[0].boxBottomYmm=30;
  assert.throws(()=>validateMeasuredDraftRecipe(incomplete),/drawer parts/);
});

test('unfronted drawer motion never aliases another drawer facade',()=>{
  const asm=makeAssemblyTransfer({id:'m',originMm:[0,0,20],clearHeights:[768]});
  asm.spec.drawers=['d','d-facade'].map(id=>({id,runner:'blum-movento-760h',nominalLengthMm:300}));
  asm.layout.placements.push(
    {panelId:'d-facade',faceSizeMm:[596,220,18],ownerOriginMm:[2,2,-20],
      localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],worldMinMm:[2,2,0],worldMaxMm:[598,222,18],frontPlaneZ:0},
    {panelId:'d-facade-side-left',faceSizeMm:[290,140,16],ownerOriginMm:[54,280,20],
      localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],worldMinMm:[38,280,40],worldMaxMm:[54,420,330],frontPlaneZ:40});
  const plan={source:'two drawers',width:600,height:800,depth:380,transfer:[asm]};
  for(const animateOpenings of [true,false]){
    const {recipe,kinematics}=compileMeasuredDraftRecipe(plan,{animateOpenings});
    assert.equal(kinematics.ok,true);
    if(animateOpenings)assert.equal(recipe.assemblies[0].animatedBlocks[1].id,'m/drawer/d-facade');
  }
});
