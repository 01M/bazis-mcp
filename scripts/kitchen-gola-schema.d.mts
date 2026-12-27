import type {z} from 'zod';
type Section = {
  heightMm: number; depthMm: number; wallMm: number;
  notchHeightMm: number; notchDepthMm: number;
};
export type Gola = {
  minWebMm: number;
  top?: Section & {frontDropMm: number};
  middle?: (Section & {centerYmm: number; frontGapMm: number})[];
};
export const golaSchema: z.ZodType<Gola>;
