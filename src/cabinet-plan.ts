import { z } from 'zod';

const exteriorDimension = z.number().int().min(1).max(3000);
export const cabinetSpecSchema = z.strictObject({
  widthMm: exteriorDimension,
  heightMm: exteriorDimension,
  depthMm: exteriorDimension,
  panelThicknessMm: z.number().int().min(1).max(100),
  shelfCount: z.number().int().min(0).max(32),
  shelfFrontInsetMm: z.number().int().min(0).max(2999).optional()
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

/** Nominal rectangular parts only; never accesses or mutates a BAZIS model. */
export function planCabinet(input: unknown) {
  const {
    widthMm, heightMm, depthMm, panelThicknessMm: t, shelfCount,
    shelfFrontInsetMm: inset = 0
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

  return {
    schemaVersion: 1,
    purpose: 'geometry-draft-only',
    construction,
    units: 'mm',
    axes: { x: 'left-to-right', y: 'bottom-to-top', z: 'front-to-back' },
    overallMm: { x: widthMm, y: heightMm, z: depthMm },
    openingHeightsMm,
    panels,
    cutList: [
      { part: 'side', quantity: 2, faceLengthMm: heightMm, faceDepthMm: depthMm, thicknessMm: t },
      { part: 'top-bottom', quantity: 2, faceLengthMm: innerWidth, faceDepthMm: depthMm, thicknessMm: t },
      ...(shelfCount === 0 ? [] : [
        { part: 'shelf', quantity: shelfCount, faceLengthMm: innerWidth, faceDepthMm: shelfDepth, thicknessMm: t }
      ])
    ],
    exclusions: [...exclusions]
  };
}
