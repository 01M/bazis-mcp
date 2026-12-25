// Pure zero-dependency unit and seeded property tests for scripts/measured-joinery.mjs.
// Executes inside the source-only mutation sandbox (no external packages or dist/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileCarcassJoinery, validateJoinerySpec } from '../scripts/measured-joinery.mjs';
import { validateFittingLayout } from '../scripts/measured-fittings.mjs';
import { property } from '../fixtures/property.mjs';

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const SHA_C = 'c'.repeat(64);
const SHA_D = 'd'.repeat(64);
const SHA_E = 'e'.repeat(64);

function makeCarcassAssemblies({ width = 600, height = 800, depth = 380, t = 16, shelfY = 400, backOffsetZ = 8 } = {}) {
  const panel = (panelId, min, max, localZ) => ({
    panelId,
    identity: 'r1/cab/' + panelId,
    worldMinMm: min,
    worldMaxMm: max,
    localZ
  });
  return [{
    id: 'r1/cab',
    panels: [
      panel('side-left', [0, 0, backOffsetZ], [t, height, backOffsetZ + depth], [-1, 0, 0]),
      panel('side-right', [width - t, 0, backOffsetZ], [width, height, backOffsetZ + depth], [-1, 0, 0]),
      panel('bottom', [t, 0, backOffsetZ], [width - t, t, backOffsetZ + depth], [0, 1, 0]),
      panel('top', [t, height - t, backOffsetZ], [width - t, height, backOffsetZ + depth], [0, 1, 0]),
      panel('shelf-1', [t, shelfY, backOffsetZ], [width - t, shelfY + t, backOffsetZ + depth], [0, 1, 0]),
      panel('back', [t, t, 0], [width - t, height - t, backOffsetZ], [0, 0, 1])
    ]
  }];
}

test('carcass joinery compiles PAD drilling-only, TARGET J10 cam+bolt, KON 7x50 through+blind, BLUM recessed composite and corner bracket across both sides and bottom/top', () => {
  const assemblies = makeCarcassAssemblies({ width: 1106, height: 1205, depth: 188, t: 16, shelfY: 457, backOffsetZ: 8 });
  const fourCornerSeams = [
    { receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/bottom' },
    { receiverPanelId: 'r1/cab/side-right', edgePanelId: 'r1/cab/bottom' },
    { receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/top' },
    { receiverPanelId: 'r1/cab/side-right', edgePanelId: 'r1/cab/top' }
  ];

  // 1. Italiana Ferramenta PAD 16mm (face, rigid, drilling-only, coaxial Ø5x11.5 + Ø8x30).
  const padSites = compileCarcassJoinery(assemblies, [{
    idPrefix: 'pad16',
    catalogId: 'if_pad_16',
    sha256: SHA_A,
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['2 16230 10 BL'],
    meshPolicy: 'drilling-only',
    datumMode: 'face',
    rotationAngle: 0,
    panelOrder: 'receiver-first',
    edgeFace: 'mid',
    seams: fourCornerSeams,
    zOffsetsFromFrontMm: [45, 145],
    localBores: [
      { target: 'receiver', fromFace: 'mating', d: 5, t: 11.5, drillMode: 2 },
      { target: 'edge', fromFace: 'mating', d: 8, t: 30, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' });
  assert.equal(padSites.length, 8);
  assert.equal(validateFittingLayout(padSites, assemblies, { frontFacing: '+Z' }), 16);
  // Front is at Z = 8 + 188 = 196; offset 45 -> Z = 151. Left side normal points +X into bottom.
  assert.deepEqual(padSites[0].position, [16, 8, 151]);
  assert.deepEqual(padSites[0].bores[0], { panelId: 'r1/cab/side-left', at: [16, 8, 151], axis: [-1, 0, 0], d: 5, t: 11.5, drillMode: 2 });
  assert.deepEqual(padSites[0].bores[1], { panelId: 'r1/cab/bottom', at: [16, 8, 151], axis: [1, 0, 0], d: 8, t: 30, drillMode: 2 });
  // Right side mirrors cleanly: seam X = 1090, receiver axis [+1, 0, 0], edge axis [-1, 0, 0].
  assert.deepEqual(padSites[2].position, [1090, 8, 151]);
  assert.deepEqual(padSites[2].bores[0], { panelId: 'r1/cab/side-right', at: [1090, 8, 151], axis: [1, 0, 0], d: 5, t: 11.5, drillMode: 2 });
  assert.deepEqual(padSites[2].bores[1], { panelId: 'r1/cab/bottom', at: [1090, 8, 151], axis: [-1, 0, 0], d: 8, t: 30, drillMode: 2 });
  // Top panel centerline Y = 1189 + 8 = 1197.
  assert.deepEqual(padSites[4].position, [16, 1197, 151]);

  // 2. Italiana Ferramenta TARGET J10 16mm (faceFace, rigid, drilling-only, inner face perpendicular cam + bolt).
  const targetSites = compileCarcassJoinery(assemblies, [{
    idPrefix: 'target',
    catalogId: 'if_target_j10_16',
    sha256: SHA_B,
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['TARGETJ10/P16/M6'],
    meshPolicy: 'drilling-only',
    datumMode: 'faceFace',
    panelOrder: 'edge-first',
    edgeFace: 'inner',
    seams: fourCornerSeams,
    zOffsetsFromFrontMm: [50, 140],
    localBores: [
      { target: 'edge', fromFace: 'mating', d: 10, t: 40, drillMode: 2 },
      { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 20, d: 10, t: 8, drillMode: 2 },
      { target: 'receiver', fromFace: 'mating', d: 8, t: 13, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' });
  assert.equal(targetSites.length, 8);
  assert.equal(validateFittingLayout(targetSites, assemblies, { frontFacing: '+Z' }), 24);
  // Bottom inner face is Y = 16 pointing -Y into bottom; cam hole at X = 16 + 20 = 36 on left, 1090 - 20 = 1070 on right.
  assert.deepEqual(targetSites[0].panelIds, ['r1/cab/bottom', 'r1/cab/side-left']);
  assert.deepEqual(targetSites[0].position, [16, 16, 146]);
  assert.deepEqual(targetSites[0].bores[1], { panelId: 'r1/cab/bottom', at: [36, 16, 146], axis: [0, -1, 0], d: 10, t: 8, drillMode: 2 });
  assert.deepEqual(targetSites[2].bores[1], { panelId: 'r1/cab/bottom', at: [1070, 16, 146], axis: [0, -1, 0], d: 10, t: 8, drillMode: 2 });
  // Top inner face is Y = 1189 pointing +Y into top.
  assert.deepEqual(targetSites[4].position, [16, 1189, 146]);
  assert.deepEqual(targetSites[4].bores[1], { panelId: 'r1/cab/top', at: [36, 1189, 146], axis: [0, 1, 0], d: 10, t: 8, drillMode: 2 });

  // 3. Euroscrew KON 7x50 (faceButt, receiverOpposite through bore Ø8x16 + blind edge bore Ø5x37).
  const konSites = compileCarcassJoinery(assemblies, [{
    idPrefix: 'kon',
    catalogId: 'kon_7x50',
    sha256: SHA_C,
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'faceButt',
    panelOrder: 'receiver-first',
    edgeFace: 'mid',
    seams: fourCornerSeams.slice(0, 2),
    zOffsetsFromRearMm: [50, 140],
    localBores: [
      { target: 'receiver', fromFace: 'receiverOpposite', d: 8, t: 16, drillMode: 1 },
      { target: 'edge', fromFace: 'mating', d: 5, t: 37, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' });
  assert.equal(validateFittingLayout(konSites, assemblies, { frontFacing: '+Z' }), 8);
  assert.deepEqual(konSites[0].bores[0], { panelId: 'r1/cab/side-left', at: [0, 8, 58], axis: [1, 0, 0], d: 8, t: 16, drillMode: 1 });
  assert.deepEqual(konSites[2].bores[0], { panelId: 'r1/cab/side-right', at: [1106, 8, 58], axis: [-1, 0, 0], d: 8, t: 16, drillMode: 1 });

  // 4. BLUM recessed 16mm composite connector on mid-shelf + corner bracket 40x40x20 on opposite end.
  const shelfMix = compileCarcassJoinery(assemblies, [
    {
      idPrefix: 'blumrec',
      catalogId: 'blum_recessed_16',
      sha256: SHA_D,
      kind: 'connector',
      assembly: 'composite',
      requiredMemberPatterns: ['42.0110.01GEH', '42.0720'],
      meshPolicy: 'required',
      datumMode: 'faceFace',
      panelOrder: 'edge-first',
      edgeFace: 'low',
      seams: [{ receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/shelf-1' }],
      zOffsetsFromFrontMm: [40],
      localBores: [
        { target: 'edge', fromFace: 'mating', d: 5, t: 33, drillMode: 2 },
        { target: 'receiver', fromFace: 'mating', alongThicknessMm: 0, d: 25, t: 12, drillMode: 2 }
      ]
    },
    {
      idPrefix: 'bracket',
      catalogId: 'corner_bracket_40',
      sha256: SHA_E,
      kind: 'connector',
      assembly: 'rigid',
      requiredMemberPatterns: ['3147'],
      meshPolicy: 'required',
      datumMode: 'faceFace',
      panelOrder: 'edge-first',
      edgeFace: 'low',
      seams: [{ receiverPanelId: 'r1/cab/side-right', edgePanelId: 'r1/cab/shelf-1' }],
      zOffsetsFromFrontMm: [40],
      localBores: [
        { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 17, d: 2.5, t: 2.5, drillMode: 2 },
        { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 33, d: 2.5, t: 2.5, drillMode: 2 },
        { target: 'receiver', fromFace: 'mating', alongThicknessMm: -17, d: 2.5, t: 2.5, drillMode: 2 },
        { target: 'receiver', fromFace: 'mating', alongThicknessMm: -33, d: 2.5, t: 2.5, drillMode: 2 }
      ]
    }
  ], { frontFacing: '+Z' });
  assert.equal(validateFittingLayout(shelfMix, assemblies, { frontFacing: '+Z' }), 6);
  assert.deepEqual(shelfMix[0].bores[1], { panelId: 'r1/cab/side-left', at: [16, 457, 156], axis: [-1, 0, 0], d: 25, t: 12, drillMode: 2 });
  assert.deepEqual(shelfMix[1].bores[2], { panelId: 'r1/cab/side-right', at: [1090, 440, 156], axis: [1, 0, 0], d: 2.5, t: 2.5, drillMode: 2 });

  // Negative cases:
  // 1) Ambiguous inner/outer edgeFace on interior mid-shelf must fail closed.
  assert.throws(() => compileCarcassJoinery(assemblies, [{
    idPrefix: 'badShelfInner',
    catalogId: 'if_target_j10_16',
    sha256: SHA_B,
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'faceFace',
    edgeFace: 'inner',
    seams: [{ receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/shelf-1' }],
    zOffsetsFromFrontMm: [50],
    localBores: [
      { target: 'edge', fromFace: 'mating', d: 10, t: 40, drillMode: 2 },
      { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 20, d: 10, t: 8, drillMode: 2 },
      { target: 'receiver', fromFace: 'mating', d: 8, t: 13, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' }), /flush with exactly one receiver end/);

  // 2) edgeMountFace with edgeFace='mid' must fail closed.
  assert.throws(() => compileCarcassJoinery(assemblies, [{
    idPrefix: 'badMidEdgeMount',
    catalogId: 'if_target_j10_16',
    sha256: SHA_B,
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'faceFace',
    edgeFace: 'mid',
    seams: [{ receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/bottom' }],
    zOffsetsFromFrontMm: [50],
    localBores: [
      { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 20, d: 10, t: 8, drillMode: 2 },
      { target: 'receiver', fromFace: 'mating', d: 8, t: 13, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' }), /concrete edge face/);

  // 3) Bore radius clipping front seam edge must fail closed.
  assert.throws(() => compileCarcassJoinery(assemblies, [{
    idPrefix: 'badZRadius',
    catalogId: 'if_pad_16',
    sha256: SHA_A,
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'face',
    rotationAngle: 0,
    edgeFace: 'mid',
    seams: [{ receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/bottom' }],
    zOffsetsFromFrontMm: [2], // radius 4 mm exceeds 2 mm from edge!
    localBores: [
      { target: 'receiver', fromFace: 'mating', d: 5, t: 11.5, drillMode: 2 },
      { target: 'edge', fromFace: 'mating', d: 8, t: 30, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' }), /exceeds seam Z bounds/);

  // 4) Non-mating panels must fail closed.
  assert.throws(() => compileCarcassJoinery(assemblies, [{
    idPrefix: 'badPair',
    catalogId: 'if_pad_16',
    sha256: SHA_A,
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'face',
    rotationAngle: 0,
    seams: [{ receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/side-right' }],
    zOffsetsFromFrontMm: [50],
    localBores: [
      { target: 'receiver', fromFace: 'mating', d: 5, t: 11.5, drillMode: 2 },
      { target: 'edge', fromFace: 'mating', d: 8, t: 30, drillMode: 2 }
    ]
  }], { frontFacing: '+Z' }), /perpendicular/);

  // 5) Spec validation rejects duplicate Z offsets or both front and rear offsets.
  assert.throws(() => validateJoinerySpec([{
    idPrefix: 'dupOff', catalogId: 'c', sha256: SHA_A, kind: 'connector', meshPolicy: 'drilling-only',
    datumMode: 'face', rotationAngle: 0,
    seams: [{ receiverPanelId: 'a', edgePanelId: 'b' }],
    zOffsetsFromFrontMm: [50, 50],
    localBores: [
      { target: 'receiver', fromFace: 'mating', d: 5, t: 10, drillMode: 2 },
      { target: 'edge', fromFace: 'mating', d: 8, t: 20, drillMode: 2 }
    ]
  }]), /duplicate Z offsets/);
});

test('property: carcass joinery mirrors left/right and bottom/top seams across arbitrary dimensions and front orientations', () => {
  property('carcass-joinery-seams', 36, r => {
    const width = r.int(350, 1200);
    const height = r.int(400, 2200);
    const depth = r.int(180, 600);
    const backOffsetZ = r.pick([0, 6, 8, 10]);
    const frontFacing = r.pick(['+Z', '-Z']);
    const z1 = r.int(30, Math.floor(depth / 2) - 15);
    const z2 = r.int(Math.floor(depth / 2) + 15, depth - 30);
    const assemblies = makeCarcassAssemblies({ width, height, depth, t: 16, shelfY: Math.floor(height / 2), backOffsetZ });
    const seams = [
      { receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/bottom' },
      { receiverPanelId: 'r1/cab/side-right', edgePanelId: 'r1/cab/bottom' },
      { receiverPanelId: 'r1/cab/side-left', edgePanelId: 'r1/cab/top' },
      { receiverPanelId: 'r1/cab/side-right', edgePanelId: 'r1/cab/top' }
    ];
    const variant = r.pick(['pad', 'target', 'kon']);
    const spec = variant === 'pad'
      ? {
          idPrefix: 'j', catalogId: 'pad', sha256: SHA_A, kind: 'connector', assembly: 'rigid',
          meshPolicy: 'drilling-only', datumMode: 'face', rotationAngle: 0, edgeFace: 'mid',
          seams, zOffsetsFromFrontMm: [z1, z2],
          localBores: [
            { target: 'receiver', fromFace: 'mating', d: 5, t: 11.5, drillMode: 2 },
            { target: 'edge', fromFace: 'mating', d: 8, t: 30, drillMode: 2 }
          ]
        }
      : variant === 'target'
        ? {
            idPrefix: 'j', catalogId: 'tgt', sha256: SHA_B, kind: 'connector', assembly: 'rigid',
            meshPolicy: 'drilling-only', datumMode: 'faceFace', panelOrder: 'edge-first', edgeFace: 'inner',
            seams, zOffsetsFromFrontMm: [z1, z2],
            localBores: [
              { target: 'edge', fromFace: 'mating', d: 10, t: 40, drillMode: 2 },
              { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 20, d: 10, t: 8, drillMode: 2 },
              { target: 'receiver', fromFace: 'mating', d: 8, t: 13, drillMode: 2 }
            ]
          }
        : {
            idPrefix: 'j', catalogId: 'kon', sha256: SHA_C, kind: 'connector', assembly: 'rigid',
            meshPolicy: 'drilling-only', datumMode: 'faceButt', edgeFace: 'mid',
            seams, zOffsetsFromRearMm: [z1, z2],
            localBores: [
              { target: 'receiver', fromFace: 'receiverOpposite', d: 8, t: 16, drillMode: 1 },
              { target: 'edge', fromFace: 'mating', d: 5, t: 37, drillMode: 2 }
            ]
          };

    const sites = compileCarcassJoinery(assemblies, [spec], { frontFacing });
    const expectedBores = sites.length * spec.localBores.length;
    assert.equal(validateFittingLayout(sites, assemblies, { frontFacing }), expectedBores);

    // Every site's Z coordinate matches mirrored front/rear orientation and right seam mirrors X axis.
    const leftSite = sites[0], rightSite = sites[2];
    assert.equal(leftSite.position[2], rightSite.position[2]);
    assert.equal(leftSite.bores[0].axis[0], -rightSite.bores[0].axis[0]);

    // Perturbing Z offset beyond seam depth fails closed.
    const bad = structuredClone(spec);
    if (bad.zOffsetsFromFrontMm) bad.zOffsetsFromFrontMm[0] = depth + 5;
    else bad.zOffsetsFromRearMm[0] = depth + 5;
    assert.throws(() => compileCarcassJoinery(assemblies, [bad], { frontFacing }));
  });
});

test('parallel inter-module joinery and Z-normal plinth joinery compile exact coordinates and reject out-of-bounds/non-mating', () => {
  const mkPanel = (identity, panelId, min, max, lx, ly, lz) => ({
    identity, panelId, worldMinMm: min, worldMaxMm: max, localX: lx, localY: ly, localZ: lz
  });
  const assemblies = [
    {
      id: 'left/cab',
      panels: [
        mkPanel('left/cab/side-left', 'side-left', [0, 0, 0], [16, 800, 380], [0, 0, 1], [0, 1, 0], [-1, 0, 0]),
        mkPanel('left/cab/side-right', 'side-right', [584, 0, 0], [600, 800, 380], [0, 0, 1], [0, 1, 0], [-1, 0, 0]),
        mkPanel('left/cab/bottom', 'bottom', [16, 100, 0], [584, 116, 380], [1, 0, 0], [0, 0, -1], [0, 1, 0]),
        mkPanel('left/cab/plinth', 'plinth', [16, 0, 320], [584, 100, 336], [1, 0, 0], [0, 1, 0], [0, 0, 1])
      ]
    },
    {
      id: 'right/cab',
      panels: [
        mkPanel('right/cab/side-left', 'side-left', [600, 0, 0], [616, 800, 380], [0, 0, 1], [0, 1, 0], [-1, 0, 0]),
        mkPanel('right/cab/side-right', 'side-right', [1184, 0, 0], [1200, 800, 380], [0, 0, 1], [0, 1, 0], [-1, 0, 0])
      ]
    }
  ];

  // 1) Parallel inter-module tie bolts (both forward left->right and reversed right->left!).
  const parallelSpec = {
    idPrefix: 'tie',
    catalogId: 'sec_m4',
    sha256: SHA_A,
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['VC01FNL'],
    meshPolicy: 'drilling-only',
    jointType: 'parallel',
    datumMode: 'parallelFaces',
    seams: [
      { receiverPanelId: 'left/cab/side-right', edgePanelId: 'right/cab/side-left' }
    ],
    yOffsetsFromBottomMm: [120, 680],
    zOffsetsFromFrontMm: [50, 320],
    localBores: [
      { target: 'receiver', fromFace: 'opposite', d: 5, t: 16, drillMode: 1 },
      { target: 'edge', fromFace: 'mating', d: 5, t: 16, drillMode: 1 }
    ]
  };
  const tieSites = compileCarcassJoinery(assemblies, [parallelSpec], { frontFacing: '+Z' });
  assert.equal(tieSites.length, 4);
  assert.equal(validateFittingLayout(tieSites, assemblies, { frontFacing: '+Z' }), 8);
  assert.deepEqual(tieSites[0].position, [600, 120, 330]);
  assert.deepEqual(tieSites[0].bores[0], { panelId: 'left/cab/side-right', at: [584, 120, 330], axis: [1, 0, 0], d: 5, t: 16, drillMode: 1 });
  assert.deepEqual(tieSites[0].bores[1], { panelId: 'right/cab/side-left', at: [600, 120, 330], axis: [1, 0, 0], d: 5, t: 16, drillMode: 1 });

  // Reversed seam direction (right/side-left as receiver -> faceSign = -1) must flip both axes!
  const revParallel = structuredClone(parallelSpec);
  revParallel.seams = [{ receiverPanelId: 'right/cab/side-left', edgePanelId: 'left/cab/side-right' }];
  const revSites = compileCarcassJoinery(assemblies, [revParallel], { frontFacing: '+Z' });
  assert.equal(validateFittingLayout(revSites, assemblies, { frontFacing: '+Z' }), 8);
  assert.deepEqual(revSites[0].bores[0], { panelId: 'right/cab/side-left', at: [616, 120, 330], axis: [-1, 0, 0], d: 5, t: 16, drillMode: 1 });
  assert.deepEqual(revSites[0].bores[1], { panelId: 'left/cab/side-right', at: [600, 120, 330], axis: [-1, 0, 0], d: 5, t: 16, drillMode: 1 });

  // Non-touching parallel panels (left/side-left vs right/side-right) MUST fail closed!
  const nonMating = structuredClone(parallelSpec);
  nonMating.seams = [{ receiverPanelId: 'left/cab/side-left', edgePanelId: 'right/cab/side-right' }];
  assert.throws(() => compileCarcassJoinery(assemblies, [nonMating], { frontFacing: '+Z' }), /do not share a planar mating face/);

  // Parallel bore exceeding Y or Z overlap bounds MUST fail closed!
  const badY = structuredClone(parallelSpec);
  badY.yOffsetsFromBottomMm = [1];
  assert.throws(() => compileCarcassJoinery(assemblies, [badY], { frontFacing: '+Z' }), /exceeds transverse overlap bounds/);
  const badZ = structuredClone(parallelSpec);
  badZ.zOffsetsFromFrontMm = [1];
  assert.throws(() => compileCarcassJoinery(assemblies, [badZ], { frontFacing: '+Z' }), /exceeds Z overlap bounds/);

  // 2) Z-normal plinth joined perpendicularly to side-left (seam along Y via seamOffsetsFromStartMm)!
  const plinthSideJoin = {
    idPrefix: 'plinth_s',
    catalogId: 'if_pad_16',
    sha256: SHA_B,
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'face',
    rotationAngle: 0,
    seams: [{ receiverPanelId: 'left/cab/side-left', edgePanelId: 'left/cab/plinth' }],
    seamOffsetsFromStartMm: [50],
    localBores: [
      { target: 'receiver', fromFace: 'mating', d: 5, t: 11.5, drillMode: 2 },
      { target: 'edge', fromFace: 'mating', d: 8, t: 30, drillMode: 2 }
    ]
  };
  const plinthSites = compileCarcassJoinery(assemblies, [plinthSideJoin], { frontFacing: '+Z' });
  assert.equal(plinthSites.length, 1);
  assert.deepEqual(plinthSites[0].position, [16, 50, 328]);
  assert.equal(validateFittingLayout(plinthSites, assemblies, { frontFacing: '+Z' }), 2);
});

test('property: parallel inter-module joinery ties arbitrary adjacent modules cleanly in +Z and -Z', () => {
  property('parallel-intermodule-joinery', 32, r => {
    const w1 = r.int(300, 900), w2 = r.int(300, 900), h = r.int(500, 2200), d = r.int(250, 600);
    const t = r.pick([16, 18, 22]);
    const frontFacing = r.pick(['+Z', '-Z']);
    const swap = r.pick([false, true]);
    const mk = (id, pid, min, max) => ({
      identity: id, panelId: pid, worldMinMm: min, worldMaxMm: max,
      localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0]
    });
    const assemblies = [
      { id: 'a', panels: [mk('a/side-right', 'side-right', [w1 - t, 0, 0], [w1, h, d])] },
      { id: 'b', panels: [mk('b/side-left', 'side-left', [w1, 0, 0], [w1 + t, h, d])] }
    ];
    const y1 = r.int(40, Math.floor(h / 2) - 20), y2 = r.int(Math.floor(h / 2) + 20, h - 40);
    const z1 = r.int(35, Math.floor(d / 2) - 15), z2 = r.int(Math.floor(d / 2) + 15, d - 35);
    const spec = {
      idPrefix: 'p', catalogId: 'tie', sha256: SHA_A, kind: 'connector', assembly: 'rigid',
      meshPolicy: 'drilling-only', jointType: 'parallel', datumMode: 'parallelFaces',
      seams: [swap
        ? { receiverPanelId: 'b/side-left', edgePanelId: 'a/side-right' }
        : { receiverPanelId: 'a/side-right', edgePanelId: 'b/side-left' }],
      yOffsetsFromBottomMm: [y1, y2],
      zOffsetsFromFrontMm: [z1, z2],
      localBores: [
        { target: 'receiver', fromFace: 'opposite', d: 5, t, drillMode: 1 },
        { target: 'edge', fromFace: 'mating', d: 5, t, drillMode: 1 }
      ]
    };
    const sites = compileCarcassJoinery(assemblies, [spec], { frontFacing });
    assert.equal(sites.length, 4);
    assert.equal(validateFittingLayout(sites, assemblies, { frontFacing }), 8);
    assert.equal(sites[0].bores[0].axis[0], swap ? -1 : 1);
  });
});
