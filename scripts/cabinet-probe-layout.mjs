import { planCabinet } from '../dist/cabinet-plan.js';

// Identity cabinet-to-owner axes are intentional for these laboratory builds.
const defaultSpec = Object.freeze({ widthMm: 800, heightMm: 720, depthMm: 560,
  panelThicknessMm: 16, shelfCount: 2, shelfFrontInsetMm: 20,
  frontEdgeBandThicknessMm: 1, carcassJoinery: 'dowel8x30' });
export function cabinetProbeLayout(spec = defaultSpec, jointParts = [], measuredVeneer = false) {
  const plan = planCabinet(spec, measuredVeneer);
  plan.panels.push(...jointParts);
  return panelLayout(spec,plan);
}

export function panelLayout(spec,plan) {
  const blockOriginMm = [1000, 0, 0]; // Separate from the original fixture panel.
  const groovesByPanel = new Map();
  for (const g of [...(plan.backGrooves ?? []),...(plan.countertopOpenings ?? []),...(plan.golaNotches ?? [])]) {
    const list = groovesByPanel.get(g.panelId) ?? [];
    list.push({
      ...g,
      worldMinMm: [g.worldMinMm[0] + blockOriginMm[0], g.worldMinMm[1], g.worldMinMm[2]],
      worldMaxMm: [g.worldMaxMm[0] + blockOriginMm[0], g.worldMaxMm[1], g.worldMaxMm[2]]
    });
    groovesByPanel.set(g.panelId, list);
  }
  const placements = plan.panels.map(part => {
    const { x, y, z } = part.originMm;
    const { x: dx, y: dy, z: dz } = part.sizeMm;
    const side = part.role === 'side' || part.role === 'partition' || part.role === 'drawer-side';
    const vertical = ['dishwasher-facade','stack-back','rail-upright'].includes(part.role) ||
      part.role === 'filler' || part.role === 'door' || part.role === 'back' || part.role === 'plinth' ||
      part.role === 'drawer-front' || part.role === 'drawer-back' || part.role === 'drawer-facade';
    const grooves = groovesByPanel.get(part.id);
    return {
      panelId: part.id,
      faceSizeMm: side ? [dz, dy, dx] : vertical ? [dx,dy,dz] : [dx, dz, dy],
      ownerOriginMm: side ? [x + dx, y, z] : vertical ? [x,y,z] : [x, y, z + dz],
      localX: side ? [0, 0, 1] : [1, 0, 0],
      localY: side || vertical ? [0, 1, 0] : [0, 0, -1],
      localZ: side ? [-1, 0, 0] : vertical ? [0,0,1] : [0, 1, 0],
      ...(vertical ? {vertical:true} : {}),
      worldMinMm: [x + blockOriginMm[0], y, z],
      worldMaxMm: [x + dx + blockOriginMm[0], y + dy, z + dz],
      frontPlaneZ: z,
      ...(grooves?.length ? { grooves } : {})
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

export function bandedCabinetLayout(spec) {
  const layout = cabinetProbeLayout(spec);
  const placements = layout.placements.map(p => {
    if (p.panelId === 'back') return {...p,bands:[]};
    if (p.panelId.startsWith('door-')) {
      const bands = layout.plan.fabricationDraft.doorBands.filter(b=>b.panelId===p.panelId);
      if (bands.length!==4) throw new Error('Missing door bands.');
      return {...p,bands:bands.map(b=>({...b,clipPanel:true}))};
    }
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

export function drilledCabinetLayout(spec) {
  const layout = bandedCabinetLayout(spec);
  return { ...layout, stage: 'drilled-cabinet', joints: layout.plan.fabricationDraft.dowelJoints };
}

/** Bounded, synthetic native builder v0.1. Never authorizes a live write. */
export function cabinetAcceptanceLayout(spec = defaultSpec) {
  if (!spec || spec.panelThicknessMm !== 16 || spec.frontEdgeBandThicknessMm !== 1 ||
      spec.carcassJoinery !== 'dowel8x30') {
    throw new Error('Acceptance supports MDF16, front band 1 mm and dowel8x30 only.');
  }
  // Existing native lab contract permits at most 8 additional internal panels.
  // Partition plus shelf count is bounded; old overlay routes remain unchanged.
  if(spec.sections===undefined && (!Number.isInteger(spec.shelfCount)||spec.shelfCount<0||spec.shelfCount>8))
    throw new Error('Acceptance supports 0–8 shelves only.');
  const result=drilledCabinetLayout(spec);
  if(spec.sections!==undefined && result.placements.length>12)
    throw new Error('Acceptance supports at most 8 partitions and shelves combined.');
  return result;
}


// Only the new clean worker uses this no-joinery geometry draft. Never pass
// it into the legacy synthetic drilling lab or claim that contacts are joined.
export function sectionedDraftLayout(spec){
  if(!spec||!Array.isArray(spec.sections)||spec.panelThicknessMm!==16||
    spec.frontEdgeBandThicknessMm!==1||spec.carcassJoinery!==undefined)
    throw Error('Clean section draft requires explicit sections, MDF16, 1 mm front band and no joinery.');
  const result=bandedCabinetLayout(spec);
  if(result.placements.length>12)throw Error('At most eight internal panels in clean section draft.');
  return {...result,stage:'sectioned-draft'};
}
