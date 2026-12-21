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
  clearHeights = null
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

  return {
    id,
    spec: { widthMm, heightMm, depthMm, panelThicknessMm, shelfCount },
    layout: { blockOriginMm: [bx, by, bz], placements }
  };
}

function exactSnapshotFromRecipe(recipe, { withPositions = true } = {}) {
  let pos = 1;
  return {
    fixtureFree: true,
    rootCount: recipe.assemblies.length,
    calculatedHoles: 0,
    assemblies: recipe.assemblies.map(asm => ({
      id: asm.id,
      blockName: asm.blockName,
      originMm: [...asm.blockOriginMm],
      panels: asm.panels.map(p => ({
        identity: p.identity,
        name: p.name,
        designation: p.designation,
        articlePosition: withPositions ? String(pos++) : '',
        material: p.material,
        coreThicknessMm: p.coreThicknessMm,
        finishedSizeMm: [...p.faceSizeMm],
        positionMm: [...p.panelOriginMm],
        boundsMinMm: [...p.worldMinMm],
        boundsMaxMm: [...p.worldMaxMm],
        bent: false,
        cuts: 0,
        contourSegments: 4,
        textureOrientation: p.textureOrientation,
        frontFace: p.frontFace,
        bands: p.bands.map((b, idx) => ({
          ...b,
          elemIndex: idx,
          cutIndex: -1
        })),
        veneers: p.plastics.map(pl => ({
          material: pl.material,
          thicknessMm: pl.thicknessMm,
          materialWidthMm: pl.materialWidthMm,
          side: pl.side,
          textureOrientation: pl.textureOrientation
        }))
      }))
    }))
  };
}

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
