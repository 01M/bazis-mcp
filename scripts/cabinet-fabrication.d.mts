export class CabinetGeometryError extends Error {}

type DoorMode = 'overlay-double' | 'overlay-single-left' | 'overlay-single-right' | 'overlay-lift';
type DoorInsets = Partial<Record<'left'|'right'|'top'|'bottom',number | undefined>>;
export function resolveCabinetDoors(doors: 'overlay-double16' | {
  mode: DoorMode; thicknessMm: number; gapMm?: number | undefined;
  perimeterGapMm?: number | undefined; centerGapMm?: number | undefined;
  insetsMm?: DoorInsets | undefined; centerSpec?: unknown;
  modelGapMm?: number | undefined; workingGapMm?: number | undefined;
}): { mode: DoorMode; thicknessMm: number; gapMm: number; workingGapMm?: number; perimeterGapMm: number; centerGapMm: number;
  insetsMm?: DoorInsets };

export type Millimetres = { x: number; y: number; z: number };
export type Panel = {
  id: string;
  role: 'filler' | 'countertop' | 'side' | 'top' | 'bottom' | 'partition' | 'shelf' | 'back' | 'door' | 'plinth'
    | 'drawer-side' | 'drawer-front' | 'drawer-back' | 'drawer-bottom' | 'drawer-facade'
    | 'rail-front' | 'rail-rear' | 'rail-upright' | 'appliance-support' | 'stack-back';
  originMm: Millimetres;
  sizeMm: Millimetres;
};
type Cut = { part: string; quantity: number; faceLengthMm: number; faceDepthMm: number; thicknessMm: number };
type Band = { panelId: string; thicknessMm: number; widthMm: number; lengthMm: number };

export function cabinetFabrication(panels: readonly Panel[], band: number): {
  cutList: Cut[];
  partCores: { panelId: string; originMm: Millimetres; sizeMm: Millimetres }[];
  coreCutList: Cut[];
  doorBands?: (Band & { edge: 'left' | 'right' | 'bottom' | 'top' })[];
  frontBands: (Band & { edge: 'front' | 'bottom' })[];
};
