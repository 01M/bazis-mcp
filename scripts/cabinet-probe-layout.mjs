import { planCabinet } from '../dist/cabinet-plan.js';

// Fixed, synthetic acceptance case, not an arbitrary production build request.
// Identity cabinet-to-owner axes are intentional for this experiment only.
export function cabinetProbeLayout() {
  const spec = { widthMm: 800, heightMm: 720, depthMm: 560, panelThicknessMm: 16,
    shelfCount: 2, shelfFrontInsetMm: 20, frontEdgeBandThicknessMm: 1,
    carcassJoinery: 'dowel8x30' };
  const plan = planCabinet(spec);
  const blockOriginMm = [1000, 0, 0]; // Separate from the original fixture panel.
  const placements = plan.panels.map(part => {
    const { x, y, z } = part.originMm;
    const { x: dx, y: dy, z: dz } = part.sizeMm;
    const side = part.role === 'side';
    return {
      panelId: part.id,
      faceSizeMm: side ? [dz, dy, dx] : [dx, dz, dy],
      ownerOriginMm: side ? [x + dx, y, z] : [x, y, z + dz],
      localX: side ? [0, 0, 1] : [1, 0, 0],
      localY: side ? [0, 1, 0] : [0, 0, -1],
      localZ: side ? [-1, 0, 0] : [0, 1, 0],
      worldMinMm: [x + blockOriginMm[0], y, z],
      worldMaxMm: [x + dx + blockOriginMm[0], y + dy, z + dz],
      frontPlaneZ: z
    };
  });
  return { stage: 'nominal-geometry-only', spec, plan, blockOriginMm, placements };
}

export function edgeCalibrationLayout() {
  const layout = cabinetProbeLayout();
  const side = layout.placements[0];
  const band = layout.plan.fabricationDraft.frontBands.find(b => b.panelId === side.panelId);
  // Two isolated copies of the same side, not an assembled cabinet.
  const placements = [true, false].map((clipPanel, i) => {
    const shift = i * 500;
    const shifted = v => [v[0] + shift, v[1], v[2]];
    return { ...side, panelId: clipPanel ? 'clip-true' : 'clip-false',
      ownerOriginMm: shifted(side.ownerOriginMm), worldMinMm: shifted(side.worldMinMm),
      worldMaxMm: shifted(side.worldMaxMm),
      band: { thicknessMm: band.thicknessMm, widthMm: band.widthMm,
        lengthMm: band.lengthMm, clipPanel } };
  });
  return { ...layout, stage: 'edge-calibration', placements };
}

export function bandedCabinetLayout() {
  const layout = cabinetProbeLayout();
  const placements = layout.placements.map(p => {
    const band = layout.plan.fabricationDraft.frontBands.find(b => b.panelId === p.panelId);
    if (!band || band.edge !== 'front') throw new Error('Missing front band for ' + p.panelId);
    return { ...p, band: { thicknessMm: band.thicknessMm, widthMm: band.widthMm,
      lengthMm: band.lengthMm, clipPanel: true } };
  });
  return { ...layout, stage: 'banded-cabinet', placements };
}

export function drillingCalibrationLayout() {
  const layout = bandedCabinetLayout();
  const joint = layout.plan.fabricationDraft.dowelJoints.find(j => j.id === 'left-bottom-front');
  const placements = layout.placements.filter(p => joint.holes.some(h => h.panelId === p.panelId));
  return { ...layout, stage: 'drilling-calibration', placements, joint };
}

export function drilledCabinetLayout() {
  const layout = bandedCabinetLayout();
  return { ...layout, stage: 'drilled-cabinet', joints: layout.plan.fabricationDraft.dowelJoints };
}
