import type {Panel} from './cabinet-fabrication.mjs';
import type {Gola} from './kitchen-gola-schema.mjs';

export function planGola(gola: Gola, panels: readonly Panel[], heightMm: number, widthMm: number): {
  through: true; panelId: string; name: string; sign: string; role:'gola'; opId:string;
  widthMm: number; depthMm: number; rearOffsetMm: number; stopped: boolean;
  worldMinMm: [number,number,number]; worldMaxMm: [number,number,number];
}[];
