import {z} from 'zod';

const size=z.number().positive().max(3000).refine(n=>Math.round(n*1000)/1000===n);
const profile={heightMm:size,depthMm:size,wallMm:size,notchHeightMm:size,notchDepthMm:size};
export const golaSchema=z.strictObject({
  minWebMm:size,
  top:z.strictObject({...profile,frontDropMm:size}).optional(),
  middle:z.array(z.strictObject({...profile,centerYmm:size,frontGapMm:size})).min(1).max(11).optional()
}).refine(g=>!!(g.top || g.middle),'Specify a top L or middle C channel');
