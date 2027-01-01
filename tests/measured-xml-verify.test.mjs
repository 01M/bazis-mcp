// Pure zero-dependency unit and seeded property tests for scripts/measured-xml-verify.mjs.
// Executes inside the source-only mutation sandbox (no external packages or dist/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';
import { property } from '../fixtures/property.mjs';
import { parsedPiece } from '../fixtures/specification-xml.mjs';

function makeSyntheticRecipeAndXml({
  width = 600,
  height = 800,
  depth = 380,
  bandThickness = 1,
  withSupport = true,
  withHinges = true
} = {}) {
  const t = 16;
  const innerW = width - 2 * t;
  const doorW = (width - 6) / 2;
  const doorH = height - 4;
  const recipe = {
    assemblies: [{
      id: 'r1/cab',
      blockOriginMm: [0, 0, 0],
      panels: [
        {
          identity: 'r1/cab/side-left', name: 'side-left', material: 'МДФ тестовый 16 мм\rLAB-MDF16',
          faceSizeMm: [depth, height, t], coreThicknessMm: t, finishedThicknessMm: t,
          panelOriginMm: [t, 0, 20], localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
          bands: [{ edge: 'front', material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: t, lengthMm: height, clipPanel: true, sign: 'E1' }],
          plastics: []
        },
        {
          identity: 'r1/cab/side-right', name: 'side-right', material: 'МДФ тестовый 16 мм\rLAB-MDF16',
          faceSizeMm: [depth, height, t], coreThicknessMm: t, finishedThicknessMm: t,
          panelOriginMm: [width, 0, 20], localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
          bands: [{ edge: 'front', material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: t, lengthMm: height, clipPanel: true, sign: 'E1' }],
          plastics: []
        },
        {
          identity: 'r1/cab/door-left', name: 'door-left', material: 'МДФ 18 мм\rDRAFT-MDF18',
          faceSizeMm: [doorW, doorH, 18], coreThicknessMm: 18, finishedThicknessMm: 18,
          panelOriginMm: [2, 2, 0], localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
          bands: [
            { edge: 'left', material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorH, clipPanel: true, sign: 'E1' },
            { edge: 'right', material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorH, clipPanel: true, sign: 'E1' },
            { edge: 'bottom', material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorW, clipPanel: true, sign: 'E1' },
            { edge: 'top', material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorW, clipPanel: true, sign: 'E1' }
          ],
          plastics: []
        },
        {
          identity: 'r1/cab/back', name: 'back', material: 'МДФ 10 мм\rDRAFT-MDF10',
          faceSizeMm: [innerW, height - 2 * t, 10], coreThicknessMm: 10, finishedThicknessMm: 10,
          panelOriginMm: [t, t, depth + 10], localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
          bands: [], plastics: []
        }
      ]
    }],
    fittings: [
      ...(withHinges ? [{
        id: 'hinge-1', assembly: 'composite', kind: 'hinge',
        requiredMemberPatterns: ['71B3550', '173L6100'],
        bores: [
          { panelId: 'r1/cab/side-left', at: [16, 100, 55], axis: [-1, 0, 0], d: 2, t: 10, drillMode: 2 },
          { panelId: 'r1/cab/door-left', at: [22.5, 100, 18], axis: [0, 0, -1], d: 35, t: 13, drillMode: 2 }
        ]
      }] : []),
      ...(withSupport ? [{
        id: 'sup-1', assembly: 'rigid', kind: 'shelfSupport',
        bores: [
          { panelId: 'r1/cab/side-left', at: [16, 400, 70], axis: [-1, 0, 0], d: 5, t: 9, drillMode: 2 },
          { panelId: 'r1/cab/side-right', at: [width - t, 400, 70], axis: [1, 0, 0], d: 5, t: 9, drillMode: 2 }
        ]
      }] : [])
    ]
  };

  const xml = {
    panels: [
      {
        name: 'side-left', position: '1', quantity: 1, material: 'МДФ тестовый 16 мм', materialCode: 'LAB-MDF16',
        finishedLengthMm: depth, finishedWidthMm: height,
        cutLengthMm: depth - bandThickness, cutWidthMm: height, rectangular:'Y',materialThicknessMm:t,thicknessMm:t,
        bands: [{ material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: t, lengthMm: height, clipPanel: true }],
        plastics: [],
        holes: [
          ...(withHinges ? [{ x: 35, y: 100, z: 0, d: 2, t: 10, type: 'Глухое', dx: 0, dy: 0, dz: 1 }] : []),
          ...(withSupport ? [{ x: 50, y: 400, z: 0, d: 5, t: 9, type: 'Глухое', dx: 0, dy: 0, dz: 1 }] : [])
        ]
      },
      {
        name: 'side-right', position: '2', quantity: 1, material: 'МДФ тестовый 16 мм', materialCode: 'LAB-MDF16',
        finishedLengthMm: depth, finishedWidthMm: height,
        cutLengthMm: depth - bandThickness, cutWidthMm: height, rectangular:'Y',materialThicknessMm:t,thicknessMm:t,
        bands: [{ material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: t, lengthMm: height, clipPanel: true }],
        plastics: [],
        holes: withSupport ? [{ x: 50, y: 400, z: t, d: 5, t: 9, type: 'Глухое', dx: 0, dy: 0, dz: -1 }] : []
      },
      {
        name: 'door-left', position: '3', quantity: 1, material: 'МДФ 18 мм', materialCode: 'DRAFT-MDF18',
        finishedLengthMm: doorW, finishedWidthMm: doorH,
        cutLengthMm: doorW - 2 * bandThickness, cutWidthMm: doorH - 2 * bandThickness, rectangular:'Y',materialThicknessMm:18,thicknessMm:18,
        bands: [
          { material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorH, clipPanel: true },
          { material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorH, clipPanel: true },
          { material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorW, clipPanel: true },
          { material: 'LAB PVC 1', thicknessMm: bandThickness, widthMm: 18, lengthMm: doorW, clipPanel: true }
        ],
        plastics: [],
        holes: withHinges ? [{ x: 20.5, y: 98, z: 18, d: 35, t: 13, type: 'Глухое', dx: 0, dy: 0, dz: -1 }] : []
      },
      {
        name: 'back', position: '4', quantity: 1, material: 'МДФ 10 мм', materialCode: 'DRAFT-MDF10',
        finishedLengthMm: innerW, finishedWidthMm: height - 2 * t,
        cutLengthMm: innerW, cutWidthMm: height - 2 * t, rectangular:'Y',materialThicknessMm:10,thicknessMm:10,
        bands: [], plastics: [], holes: []
      }
    ],
    hardware: [
      ...(withHinges ? [
        parsedPiece('Сборка','71B3550\u00A0MB\u00A0V250\u00A0NI',1,'CLIP top BLUMOTION'),
        parsedPiece('Сборка','173L6100\u00A0MPL\u00A0V500\u00A0NI',1,'CLIP ответная планка')
      ] : []),
      ...(withSupport ? [parsedPiece('Фурнитура','16',1,'Полкодержатель D5 никель')] : [])
    ],
    audit: { zeroWidth: [], possibleDuplicates: [] }
  };

  const receipt = {
    inspection: {
      assemblies: [{
        panels: [
          { identity: 'r1/cab/side-left', articlePosition: '1' },
          { identity: 'r1/cab/side-right', articlePosition: '2' },
          { identity: 'r1/cab/door-left', articlePosition: '3' },
          { identity: 'r1/cab/back', articlePosition: '4' }
        ]
      }]
    }
  };

  return { recipe, xml, receipt };
}

test('verifies panels, clipped cut sizes, 4-edge bands, local bores, hardware counts and catches production defects', () => {
  const { recipe, xml, receipt } = makeSyntheticRecipeAndXml();
  const ok = verifyMeasuredXmlAgainstRecipe(recipe, xml, { receipt });
  assert.equal(ok.ok, true);
  assert.equal(ok.totals.matchedPanels, 4);
  assert.equal(ok.totals.xmlBores, 4);
  assert.equal(ok.totals.xmlBands, 6);
  assert.equal(ok.engineeringApproved, false);
  assert.equal(ok.productionApproved, false);
  assert.equal(ok.manufacturingBlankSizesVerified, false);

  // Wrong unbanded cut dimension fails closed.
  const badCut = structuredClone(xml);
  badCut.panels[2].cutLengthMm = badCut.panels[2].finishedLengthMm;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badCut).ok, false);

  // Wrong band length fails closed.
  const badBand = structuredClone(xml);
  badBand.panels[0].bands[0].lengthMm -= 2;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badBand).ok, false);

  // Displaced bore fails closed.
  const badBorePos = structuredClone(xml);
  badBorePos.panels[2].holes[0].x += 0.5;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badBorePos).ok, false);

  // Through-hole instead of blind fails closed.
  const badBoreType = structuredClone(xml);
  badBoreType.panels[2].holes[0].type = 'Сквозное';
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badBoreType).ok, false);

  // Missing hardware pattern count fails closed.
  const badHw = structuredClone(xml);
  badHw.hardware = badHw.hardware.filter(h => !h.code.includes('173L6100'));
  const badHwRes = verifyMeasuredXmlAgainstRecipe(recipe, badHw);
  assert.equal(badHwRes.ok, false);
  assert.ok(badHwRes.issues.some(i => i.code === 'HARDWARE_PATTERN_COUNT_MISMATCH'));

  // Double-counted fitting (V8 D5 profile + hardware bug) fails closed!
  const dupXml = structuredClone(xml);
  dupXml.audit.possibleDuplicates.push({ key: '16', categories: ['Профиль', 'Фурнитура'] });
  const dupRes = verifyMeasuredXmlAgainstRecipe(recipe, dupXml);
  assert.equal(dupRes.ok, false);
  assert.ok(dupRes.issues.some(i => i.code === 'POSSIBLE_DOUBLE_COUNTING'));

  // Zero-width profile (e.g. MOVENTO TIP-ON shaft) is surfaced transparently and fails under strict flag.
  const shaftXml = structuredClone(xml);
  shaftXml.audit.zeroWidth.push({ type: 'Профиль', name: 'Профиль1', width: 0 });
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, shaftXml).ok, true);
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, shaftXml).zeroWidthProfiles.length, 1);
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, shaftXml, { failOnZeroWidthProfiles: true }).ok, false);

  // Receipt ArtPos mismatch fails closed.
  const badPos = structuredClone(xml);
  badPos.panels[0].position = '99';
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badPos, { receipt }).ok, false);
});

test('supports grouped XML panel rows with quantity > 1 for identical parts', () => {
  const { recipe, xml } = makeSyntheticRecipeAndXml({ withHinges: false, withSupport: false });
  // Merge identical unbored side-left and side-right into one grouped row with qty=2.
  const grouped = structuredClone(xml);
  grouped.panels[0].quantity = 2;
  grouped.panels.splice(1, 1);
  // With default comparePanelNames=true, differing recipe names ('side-left' vs 'side-right') fail closed.
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, grouped).ok, false);
  // With comparePanelNames=false (--group-by-geometry), identical parts match by full geometry/finish/bores.
  const geoRecipe = { ...recipe, numbering: { comparePanelNames: false } };
  const geoOk = verifyMeasuredXmlAgainstRecipe(geoRecipe, grouped);
  assert.equal(geoOk.ok, true);
  assert.equal(geoOk.totals.matchedPanels, 4);
  // Still rejects cut-size drift even when names are grouped!
  const badCut = structuredClone(grouped);
  badCut.panels[0].cutLengthMm += 0.5;
  assert.equal(verifyMeasuredXmlAgainstRecipe(geoRecipe, badCut).ok, false);

  recipe.assemblies[0].panels[1].name = 'side-left';
  const res = verifyMeasuredXmlAgainstRecipe(recipe, grouped);
  assert.equal(res.ok, true);
  assert.equal(res.totals.matchedPanels, 4);
});

test('XML verification resolves auto drillMode via calculatedDrillMode and matches spaced hardware articles', () => {
  const { recipe, xml } = makeSyntheticRecipeAndXml({ withHinges: false, withSupport: false });
  const sideLeft = recipe.assemblies[0].panels[0];
  recipe.fittings = [{
    id: 'flipper-1',
    catalogId: 'flipper',
    sha256: 'f'.repeat(64),
    kind: 'shelfSupport',
    assembly: 'composite',
    requiredMemberPatterns: ['2574 20', '2574 36'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: [sideLeft.identity, recipe.assemblies[0].panels[2].identity],
    position: [16, 400, 150],
    bores: [
      { panelId: sideLeft.identity, at: [16, 407, 150], axis: [-1, 0, 0], d: 5, t: 16, drillMode: 0, calculatedDrillMode: 1 },
      { panelId: sideLeft.identity, at: [16, 427, 150], axis: [-1, 0, 0], d: 5, t: 9, drillMode: 0, calculatedDrillMode: 2 }
    ]
  }];
  xml.panels[0].holes = [
    { x: 130, y: 407, z: 0, d: 5, t: 16, type: 'Сквозное', dx: 0, dy: 0, dz: 1 },
    { x: 130, y: 427, z: 0, d: 5, t: 9, type: 'Глухое', dx: 0, dy: 0, dz: 1 }
  ];
  xml.hardware = [
    parsedPiece('Фурнитура','2574 20',1,'FLIPPER прозрачный'),
    parsedPiece('Фурнитура','2574 36',1,'Шток евровинт')
  ];
  const ok = verifyMeasuredXmlAgainstRecipe(recipe, xml);
  assert.equal(ok.ok, true, JSON.stringify(ok.issues));

  // Through-resolved auto bore (calculatedDrillMode: 1) reported as blind in XML must fail closed!
  const wrongType = structuredClone(xml);
  wrongType.panels[0].holes[0].type = 'Глухое';
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, wrongType).ok, false);
});

test('property: measured XML production bijection holds across generated sizes and rejects single-field drift', () => {
  property('measured-xml-production-bijection', 32, r => {
    const width = r.int(400, 1000);
    const height = r.int(600, 1200);
    const depth = r.int(300, 500);
    const bandThickness = r.pick([0.4, 1, 2]);
    const { recipe, xml, receipt } = makeSyntheticRecipeAndXml({ width, height, depth, bandThickness });
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, xml, { receipt }).ok, true);

    const drift = structuredClone(xml);
    const kind = r.pick(['cut', 'boreX', 'boreType', 'band', 'hw']);
    if (kind === 'cut') drift.panels[0].cutLengthMm += 0.5;
    else if (kind === 'boreX') drift.panels[0].holes[0].x += 0.25;
    else if (kind === 'boreType') drift.panels[0].holes[0].type = 'Сквозное';
    else if (kind === 'band') drift.panels[2].bands[0].thicknessMm += 0.5;
    else drift.hardware[0].quantity = 2;
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, drift, { receipt }).ok, false);
  });
});

test('XML verification accepts omitted depth on through bores, rejects missing blind depth, and enforces rigid hardware articles', () => {
  const { recipe, xml } = makeSyntheticRecipeAndXml({ withHinges: false, withSupport: false });
  const sideLeft = recipe.assemblies[0].panels[0];
  recipe.fittings = [{
    id: 'kon-1',
    catalogId: 'kon',
    sha256: 'c'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['KON 7,0 x 50 IB'],
    meshPolicy: 'drilling-only',
    datumMode: 'faceButt',
    panelIds: [sideLeft.identity, recipe.assemblies[0].panels[3].identity],
    position: [16, 100, 150],
    bores: [
      { panelId: sideLeft.identity, at: [0, 100, 150], axis: [1, 0, 0], d: 8, t: 16, drillMode: 1 },
      { panelId: sideLeft.identity, at: [16, 200, 150], axis: [-1, 0, 0], d: 8, t: 10, drillMode: 2 }
    ]
  }];
  // Real BAZIS XML can omit <Глубина> on Сквозное (parsed as undefined) while keeping explicit depth on Глухое.
  xml.panels[0].holes = [
    { x: 130, y: 100, z: 16, d: 8, t: undefined, type: 'Сквозное', dx: 0, dy: 0, dz: -1 },
    { x: 130, y: 200, z: 0, d: 8, t: 10, type: 'Глухое', dx: 0, dy: 0, dz: 1 }
  ];
  xml.hardware = [
    parsedPiece('Фурнитура','KON 7,0 x 50 IB',1,'Стяжка-евровинт Marcopol')
  ];
  // Strict pattern check passes for valid rigid article code (without comma: use '2 16230 10 BL').
  recipe.fittings[0].requiredMemberPatterns = ['2 16230 10 BL'];
  xml.hardware[0] = parsedPiece('Фурнитура','2 16230 10 BL');
  const ok = verifyMeasuredXmlAgainstRecipe(recipe, xml);
  assert.equal(ok.ok, true, JSON.stringify(ok.issues));

  // Explicit wrong depth on through bore still fails closed!
  const wrongThroughT = structuredClone(xml);
  wrongThroughT.panels[0].holes[0].t = 12;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, wrongThroughT).ok, false);

  wrongThroughT.panels[0].holes[0].t = NaN;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, wrongThroughT).ok, false);

  // Both a missing field and a malformed field must fail on blind bores.
  const missingBlindT = structuredClone(xml);
  delete missingBlindT.panels[0].holes[1].t;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, missingBlindT).ok, false);
  missingBlindT.panels[0].holes[1].t = NaN;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, missingBlindT).ok, false);

  // Missing rigid hardware article pattern MUST fail closed even when rigid total count matches!
  const wrongRigidArt = structuredClone(xml);
  wrongRigidArt.hardware[0] = parsedPiece('Фурнитура','OTHER-999');
  const artRes = verifyMeasuredXmlAgainstRecipe(recipe, wrongRigidArt);
  assert.equal(artRes.ok, false);
  assert.ok(artRes.issues.some(i => i.code === 'HARDWARE_PATTERN_COUNT_MISMATCH'));
});

test('XML verification validates panel grooves (count, sign, length, width, depth) and catches defects', () => {
  const recipe = {
    schemaVersion: 1,
    purpose: 'measured-carcass-draft',
    projectId: 'measured-' + 'c'.repeat(32),
    source: 'xml-grooves',
    frontFacing: '+Z',
    assemblies: [{
      id: 'r1/cab',
      blockName: 'Measured r1/cab',
      blockOriginMm: [0, 0, 0],
      panels: [
        {
          panelId: 'side-left',
          identity: 'r1/cab/side-left',
          name: 'side-left',
          designation: 'MD.01.side-left',
          material: 'МДФ 16 мм\rMDF16',
          coreThicknessMm: 16,
          finishedThicknessMm: 16,
          coreOffsetZMm: 0,
          faceSizeMm: [380, 800, 16],
          panelOriginMm: [16, 0, 0],
          localX: [0, 0, 1],
          localY: [0, 1, 0],
          localZ: [-1, 0, 0],
          worldMinMm: [0, 0, 0],
          worldMaxMm: [16, 800, 380],
          bands: [],
          plastics: [],
          grooves: [{
            name: 'Паз под заднюю стенку',
            sign: 'П4x8',
            axis: 1,
            centerMm: 18,
            startMm: 8,
            endMm: 792,
            widthMm: 4,
            depthMm: 8,
            highFace: false,
            stopped: true,
            worldMinMm: [8, 8, 16],
            worldMaxMm: [16, 792, 20]
          }]
        },
        {
          panelId: 'bottom',
          identity: 'r1/cab/bottom',
          name: 'bottom',
          designation: 'MD.01.bottom',
          material: 'МДФ 16 мм\rMDF16',
          coreThicknessMm: 16,
          finishedThicknessMm: 16,
          coreOffsetZMm: 0,
          faceSizeMm: [568, 380, 16],
          panelOriginMm: [16, 0, 380],
          localX: [1, 0, 0],
          localY: [0, 0, -1],
          localZ: [0, 1, 0],
          worldMinMm: [16, 0, 0],
          worldMaxMm: [584, 16, 380],
          bands: [],
          plastics: []
        }
      ]
    }],
    totals: { assemblies: 1, panels: 2, bands: 0, totalBandLengthMm: 0, veneers: 0, grooves: 1, calculatedHoles: 0 },
    engineeringApproved: false, productionApproved: false,
    manufacturingBlankSizesVerified: false, attachmentVerified: false, nativeVerified: false
  };

  const xml = {
    panels: [
      {
        name: 'side-left', position: '1', quantity: 1, material: 'МДФ 16 мм', materialCode: 'MDF16',
        finishedLengthMm: 380, finishedWidthMm: 800, cutLengthMm: 380, cutWidthMm: 800, rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
        bands: [], plastics: [], holes: [],
        grooves: [{ type: 'Паз', name: 'Паз под заднюю стенку', sign: 'П4x8', quantity: 1, lengthMm: 784, widthMm: 4, depthMm: 8 }]
      },
      {
        name: 'bottom', position: '2', quantity: 1, material: 'МДФ 16 мм', materialCode: 'MDF16',
        finishedLengthMm: 568, finishedWidthMm: 380, cutLengthMm: 568, cutWidthMm: 380, rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
        bands: [], plastics: [], holes: [], grooves: []
      }
    ],
    hardware: [],
    audit: { zeroWidth: [], possibleDuplicates: [] }
  };

  const ok = verifyMeasuredXmlAgainstRecipe(recipe, xml);
  assert.equal(ok.ok, true, JSON.stringify(ok.issues));
  assert.equal(ok.totals.expectedGrooves, 1);
  assert.equal(ok.totals.xmlGrooves, 1);

  // Wrong groove depth fails closed.
  const badDepth = structuredClone(xml);
  badDepth.panels[0].grooves[0].depthMm = 6;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badDepth).ok, false);

  // Wrong groove width fails closed.
  const badWidth = structuredClone(xml);
  badWidth.panels[0].grooves[0].widthMm = 5;
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, badWidth).ok, false);

  // Missing groove fails closed.
  const missing = structuredClone(xml);
  missing.panels[0].grooves = [];
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, missing).ok, false);

  // Extra unexpected groove on ungrooved bottom panel fails closed.
  const extra = structuredClone(xml);
  extra.panels[1].grooves = [{ type: 'Паз', name: 'Лишний паз', sign: 'П4x8', quantity: 1, lengthMm: 568, widthMm: 4, depthMm: 8 }];
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, extra).ok, false);
});

test('XML verification accepts freeForm type=0 zero width/depth only with exact length/name/sign and rejects non-zero type or half-zero drift', () => {
  property('xml-freeform-groove', 32, r => {
    const startMm = r.int(0, 120);
    const lenMm = r.int(200, 1200);
    const widthMm = r.pick([4, 5, 6]);
    const depthMm = r.int(5, 10);
    const sign = `П${widthMm}x${depthMm}`;
    const name = 'Паз под заднюю стенку';
    const recipe = {
      schemaVersion: 1,
      projectId: 'measured-' + '8'.repeat(32),
      frontFacing: '+Z',
      assemblies: [{
        id: 'r1/cab',
        blockName: 'Measured r1/cab',
        blockOriginMm: [0, 0, 0],
        panels: [{
          panelId: 'bottom',
          identity: 'r1/cab/bottom',
          name: 'bottom',
          designation: 'MD.01.bottom',
          material: 'МДФ 16 мм\rMDF16',
          coreThicknessMm: 16,
          finishedThicknessMm: 16,
          coreOffsetZMm: 0,
          faceSizeMm: [startMm + lenMm + 20, 400, 16],
          panelOriginMm: [16, 100, 400],
          localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
          worldMinMm: [16, 100, 0], worldMaxMm: [16 + startMm + lenMm + 20, 116, 400],
          bands: [], plastics: [],
          grooves: [{
            name, sign, axis: 0, centerMm: 386, startMm, endMm: startMm + lenMm,
            widthMm, depthMm, highFace: true, stopped: false,
            worldMinMm: [16 + startMm, 116 - depthMm, 12],
            worldMaxMm: [16 + startMm + lenMm, 116, 12 + widthMm]
          }]
        }]
      }],
      totals: { assemblies: 1, panels: 1, bands: 0, totalBandLengthMm: 0, veneers: 0, grooves: 1, calculatedHoles: 0 },
      engineeringApproved: false, productionApproved: false,
      manufacturingBlankSizesVerified: false, attachmentVerified: false, nativeVerified: false
    };
    const makeXml = groove => ({
      panels: [{
        name: 'bottom', position: '1', quantity: 1, material: 'МДФ 16 мм', materialCode: 'MDF16',
        finishedLengthMm: startMm + lenMm + 20, finishedWidthMm: 400,
        cutLengthMm: startMm + lenMm + 20, cutWidthMm: 400, rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
        bands: [], plastics: [], holes: [],
        grooves: [groove]
      }],
      hardware: [],
      audit: { zeroWidth: [], possibleDuplicates: [] }
    });

    // Real BAZIS AddCut(cutType.freeForm) export: Тип=0, exact Длина/Название/Обозначение, Ширина=0, Глубина=0.
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, makeXml({
      type: '0', name, sign, quantity: 1, lengthMm: lenMm, widthMm: 0, depthMm: 0
    })).ok, true);

    // Non-freeForm type (e.g. '1' or 'Паз') with 0x0 width/depth MUST fail closed.
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, makeXml({
      type: r.pick(['1', 'Паз', '']), name, sign, quantity: 1, lengthMm: lenMm, widthMm: 0, depthMm: 0
    })).ok, false);

    // Length drift on type=0 MUST fail closed.
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, makeXml({
      type: '0', name, sign, quantity: 1, lengthMm: lenMm + 1, widthMm: 0, depthMm: 0
    })).ok, false);

    // Half-zero section (width=0 with wrong non-zero depth) MUST fail closed.
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, makeXml({
      type: '0', name, sign, quantity: 1, lengthMm: lenMm, widthMm: 0, depthMm: depthMm - 2
    })).ok, false);

    // Sign mismatch on type=0 MUST fail closed even when name matches.
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe, makeXml({
      type: '0', name, sign: 'П9x9', quantity: 1, lengthMm: lenMm, widthMm: 0, depthMm: 0
    })).ok, false);
  });
});

test('through cut XML requires exact signed location, depth and explicit dimensions',()=>{
  property('through XML',24,({int})=>{
    const x=int(60,140),w=int(240,360),sign='RECT-sink-'+x+'-90-'+w+'-320-30',name='Cutout sink';
    const panel={identity:'a/countertop',panelId:'countertop',name:'countertop',material:'solid',faceSizeMm:[700,550,30],
      localZ:[0,1,0],panelOriginMm:[0,0,550],
      coreThicknessMm:30, finishedThicknessMm:30,bands:[],plastics:[],grooves:[{name,sign,through:true,axis:0,
        startMm:x,endMm:x+w,centerMm:300,widthMm:320,depthMm:30}]};
    const recipe={assemblies:[{id:'a',blockOriginMm:[0,0,0],panels:[panel]}]};
    const verify=patch=>verifyMeasuredXmlAgainstRecipe(recipe,{panels:[{name:'countertop',material:'solid',
      position:'1',quantity:1,finishedLengthMm:700,finishedWidthMm:550,cutLengthMm:700,cutWidthMm:550,
      rectangular:'Y',materialThicknessMm:30,thicknessMm:30,bands:[],holes:[],plastics:[],grooves:[{name,sign,type:'0',quantity:1,
        lengthMm:w,widthMm:0,depthMm:0,...patch}]}],hardware:[],audit:{zeroWidth:[],possibleDuplicates:[]}}).ok;
    assert.equal(verify({}),true);
    assert.equal(verify({widthMm:320,depthMm:30}),true);
    for(const bad of [{sign:sign+'x'},{name:'other'},{lengthMm:w+0.01},{widthMm:undefined},
      {depthMm:undefined},{type:'1',widthMm:320,depthMm:30},{depthMm:29,widthMm:320}])
      assert.equal(verify(bad),false);
  });
});

test('numbered XML layers preserve side, order, article, texture and edge uncertainty', () => {
  property('numbered-face-stack', 24, r => {
    const {recipe,xml} = makeSyntheticRecipeAndXml();
    const p = recipe.assemblies[0].panels[0], row = xml.panels[0];
    const side = r.int(0,1), thicknessMm = r.pick([0.4,0.6,1]);
    p.finishedThicknessMm = row.thicknessMm = 16 + 2 * thicknessMm;
    for (const [layerIndex,code] of ['OAK','ASH'].entries()) {
      p.plastics.push({side,material:'veneer\r'+code,thicknessMm,textureOrientation:1});
      row.plastics.push({side,layerIndex,material:'veneer',code,quantity:1,thicknessMm,texture:'Горизонтальная'});
    }
    const check = () => verifyMeasuredXmlAgainstRecipe(recipe,xml);
    row.path = [0,2,1];
    assert.equal(check().ok,true);
    assert.equal(check().edgeSideStatus,'unmapped');
    assert.deepEqual(check().edgeSlots[0],{path:[0,2,1],slots:[null]});
    row.bands[0].slot = '3';
    assert.equal(check().ok,false);
    assert.deepEqual(check().edgeSlots[0],{path:[0,2,1],slots:['3']});
    delete row.bands[0].slot;
    const saved = structuredClone(row.plastics);
    for(const patch of [{side:1-side},{material:'other'},{code:'ELM'},{quantity:2},
      {texture:'Вертикальная'},{thicknessMm:thicknessMm+0.1},{layerIndex:1}]) {
      row.plastics = structuredClone(saved);
      Object.assign(row.plastics[0],patch);
      assert.equal(check().ok,false,JSON.stringify(patch));
    }
    row.plastics = saved.reverse().map((layer,layerIndex)=>({...layer,layerIndex}));
    assert.equal(check().ok,false);
    row.plastics = [];
    assert.equal(check().ok,false);
  });
});

test('XML inventory rejects foreign and excess quantities and separates service rows', () => {
  property('xml-hardware-inventory', 20, r => {
    const {recipe,xml} = makeSyntheticRecipeAndXml();
    const inspect = () => verifyMeasuredXmlAgainstRecipe(recipe,xml);
    xml.hardware.push({type:'Блок',hasChildren:true,quantity:1},
      {type:'Фурнитура',code:'-Отв.',quantity:2});
    const verified = inspect();
    assert.equal(verified.ok,true);
    assert.equal(verified.hardwareIdentityStatus,'quantity-only');
    assert.equal(verified.hardwareInventory.expected.length,3);
    assert.equal(verified.hardwareInventory.auxiliary.length,2);
    recipe.fittings[0].requiredMemberPatterns[0] = '70T3550';
    xml.hardware[0] = parsedPiece('Сборка','70T3550.TLMB');
    assert.equal(inspect().ok,true);
    xml.hardware[0] = parsedPiece('Сборка','70T3550.OTHER');
    assert.equal(inspect().ok,false);
    recipe.fittings[0].requiredMemberPatterns[0] = '71B3550';
    xml.hardware[0] = parsedPiece('Сборка','71B3550',1,'173L6100');
    assert.equal(inspect().ok,true);
    const extra = {...parsedPiece('Фурнитура','OTHER',r.int(1,100),'71B3550'),path:[0,3]};
    xml.hardware.push(extra);
    const report = inspect();
    assert.equal(report.ok,false);
    assert.deepEqual(report.hardwareInventory.unexpected[0].path,[0,3]);
    assert.ok(report.issues.some(i=>i.code==='UNEXPECTED_HARDWARE'));
    Object.assign(extra,parsedPiece('Сборка','71B3550',extra.quantity));
    assert.equal(inspect().hardwareInventory.unexpected[0].quantity,extra.quantity);
    extra.code = '71B3550 173L6100';
    assert.equal(inspect().hardwareInventory.unexpected[0].reason,'ambiguous');
    extra.quantity = '';
    assert.ok(inspect().issues.some(i=>i.code==='INVALID_XML_HARDWARE_QUANTITY'));
    xml.hardware.pop();
    xml.hardware[2] = parsedPiece('Фурнитура','16',2);
    assert.equal(inspect().ok,false);
    xml.hardware[2] = parsedPiece('Фурнитура','16');
    xml.hardware[0] = parsedPiece('Сборка','OTHER',1,'71B3550');
    assert.equal(inspect().ok,false);
  });
});
