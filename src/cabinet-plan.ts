import { z } from 'zod';

const exteriorDimension = z.number().int().min(1).max(3000);
export const cabinetSpecSchema = z.strictObject({
  widthMm: exteriorDimension,
  heightMm: exteriorDimension,
  depthMm: exteriorDimension,
  panelThicknessMm: z.number().int().min(1).max(100),
  shelfCount: z.number().int().min(0).max(32),
  shelfFrontInsetMm: z.number().int().min(0).max(2999).optional(),
  frontEdgeBandThicknessMm: z.literal([0.5, 1, 2]).optional(),
  carcassJoinery: z.literal('dowel8x30').optional()
});

type Millimetres = { x: number; y: number; z: number };
type Role = 'side' | 'top' | 'bottom' | 'shelf';
type Panel = {
  id: string;
  role: Role;
  originMm: Millimetres;
  sizeMm: Millimetres;
};

const construction = 'full-height-sides-between-sides-top-and-bottom';
const exclusions = [
  'doors', 'back', 'plinth', 'edge banding', 'drilling', 'hardware',
  'shelf fitting clearance', 'grain direction', 'sheet nesting'
];

export class CabinetGeometryError extends Error {}

type Hole = {
  panelId: string;
  entryMm: Millimetres;
  direction: Millimetres;
  diameterMm: number;
  depthMm: number;
};

function carcassDowelJoints(width: number, height: number, depth: number, t: number) {
  // Synthetic D8×30 fixture: 32 mm combined bore length. Keep 4 mm of board
  // outside each side-face bore and 4 mm between opposed end bores.
  const sideDepth = 12;
  const endDepth = 20;
  const offset = 40;
  if (t < sideDepth + 4) {
    throw new CabinetGeometryError('Dowel fixture needs at least 16 mm panel thickness.');
  }
  if (width - 2 * t < 2 * endDepth + 4) {
    throw new CabinetGeometryError('Dowel fixture needs at least 44 mm between the sides.');
  }
  if (depth < 3 * offset) {
    throw new CabinetGeometryError('Dowel fixture needs at least 120 mm cabinet depth.');
  }

  return (['left', 'right'] as const).flatMap(side => (['bottom', 'top'] as const).flatMap(horizontal =>
    (['front', 'rear'] as const).map(position => {
      const left = side === 'left';
      const entryMm = {
        x: left ? t : width - t,
        y: horizontal === 'bottom' ? t / 2 : height - t / 2,
        z: position === 'front' ? offset : depth - offset
      };
      const sideDirection = left ? -1 : 1;
      const holes: [Hole, Hole] = [
        { panelId: 'side-' + side, entryMm, direction: { x: sideDirection, y: 0, z: 0 },
          diameterMm: 8, depthMm: sideDepth },
        { panelId: horizontal, entryMm, direction: { x: -sideDirection, y: 0, z: 0 },
          diameterMm: 8, depthMm: endDepth }
      ];
      return { id: [side, horizontal, position].join('-'),
        dowel: { diameterMm: 8, lengthMm: 30 }, holes };
    })));
}

/** Nominal rectangular parts only; never accesses or mutates a BAZIS model. */
export function planCabinet(input: unknown) {
  const {
    widthMm, heightMm, depthMm, panelThicknessMm: t, shelfCount,
    shelfFrontInsetMm: inset = 0, frontEdgeBandThicknessMm: band = 0, carcassJoinery
  } = cabinetSpecSchema.parse(input);
  const innerWidth = widthMm - 2 * t;
  const innerHeight = heightMm - 2 * t;
  const shelfDepth = depthMm - inset;
  const totalClearHeight = innerHeight - shelfCount * t;
  const openingCount = shelfCount + 1;
  if (innerWidth <= 0) throw new CabinetGeometryError('Width must exceed twice the panel thickness.');
  if (totalClearHeight < openingCount) {
    throw new CabinetGeometryError('Height must leave at least 1 mm in every opening after all panels.');
  }
  if (inset >= depthMm) throw new CabinetGeometryError('Shelf front inset must be smaller than cabinet depth.');
  if (shelfCount === 0 && inset !== 0) throw new CabinetGeometryError('Shelf front inset requires at least one shelf.');
  if (band >= depthMm || (shelfCount > 0 && band >= shelfDepth)) {
    throw new CabinetGeometryError('Front band must leave positive core depth on every panel.');
  }
  const dowelJoints = carcassJoinery ? carcassDowelJoints(widthMm, heightMm, depthMm, t) : [];

  function panel(id: string, role: Role, x: number, y: number, z: number,
                 dx: number, dy: number, dz: number): Panel {
    return { id, role, originMm: { x, y, z }, sizeMm: { x: dx, y: dy, z: dz } };
  }
  const panels = [
    panel('side-left', 'side', 0, 0, 0, t, heightMm, depthMm),
    panel('side-right', 'side', widthMm - t, 0, 0, t, heightMm, depthMm),
    panel('bottom', 'bottom', t, 0, 0, innerWidth, t, depthMm),
    panel('top', 'top', t, heightMm - t, 0, innerWidth, t, depthMm)
  ];
  const baseGap = Math.floor(totalClearHeight / openingCount);
  const remainder = totalClearHeight % openingCount;
  const openingHeightsMm = Array.from({ length: openingCount }, (_, i) =>
    baseGap + Number(i < remainder));
  let y = t;
  for (const [i, gap] of openingHeightsMm.entries()) {
    y += gap;
    if (i < shelfCount) {
      panels.push(panel('shelf-' + (i + 1), 'shelf', t, y, inset, innerWidth, t, shelfDepth));
      y += t;
    }
  }

  const cutList = [
    { part: 'side', quantity: 2, faceLengthMm: heightMm, faceDepthMm: depthMm, thicknessMm: t },
    { part: 'top-bottom', quantity: 2, faceLengthMm: innerWidth, faceDepthMm: depthMm, thicknessMm: t },
    ...(shelfCount === 0 ? [] : [
      { part: 'shelf', quantity: shelfCount, faceLengthMm: innerWidth, faceDepthMm: shelfDepth, thicknessMm: t }
    ])
  ];
  return {
    schemaVersion: 1,
    purpose: 'geometry-draft-only',
    construction,
    units: 'mm',
    axes: { x: 'left-to-right', y: 'bottom-to-top', z: 'front-to-back' },
    overallMm: { x: widthMm, y: heightMm, z: depthMm },
    openingHeightsMm,
    panels,
    cutList,
    ...(band || carcassJoinery ? { fabricationDraft: {
      partCores: panels.map(p => ({
        panelId: p.id,
        originMm: { ...p.originMm, z: p.originMm.z + band },
        sizeMm: { ...p.sizeMm, z: p.sizeMm.z - band }
      })),
      coreCutList: cutList.map(p => ({ ...p, faceDepthMm: p.faceDepthMm - band })),
      frontBands: band === 0 ? [] : panels.map(p => ({
        panelId: p.id, edge: 'front' as const, thicknessMm: band,
        lengthMm: p.role === 'side' ? p.sizeMm.y : p.sizeMm.x, widthMm: t
      })),
      dowelJoints
    } } : {}),
    exclusions: [...exclusions.filter(item =>
      !(band && item === 'edge banding') && !(carcassJoinery && item === 'drilling')),
      ...(band ? ['non-front edge banding', 'machining allowances'] : []),
      ...(carcassJoinery ? ['shelf drilling', 'strength and fitting approval'] : [])]
  };
}
