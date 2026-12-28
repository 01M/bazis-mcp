import {doorGaps} from './measured-panel-semantics.mjs';
export class CabinetGeometryError extends Error {}

export function resolveCabinetDoors(doors) {
  const spec = doors === 'overlay-double16' ? { mode: 'overlay-double', thicknessMm: 16 } : doors;
  if (spec.mode !== 'overlay-double' && (spec.centerGapMm !== undefined || spec.centerSpec !== undefined))
    throw new CabinetGeometryError('Single door does not accept centerGapMm.');
  return {
    mode: spec.mode, thicknessMm: spec.thicknessMm, gapMm: doorGaps(spec).modelGapMm,
    ...(spec.workingGapMm===undefined?{}:{workingGapMm:spec.workingGapMm}),
    perimeterGapMm: spec.perimeterGapMm ?? 2, centerGapMm: spec.centerGapMm ?? 2,
    ...(spec.insetsMm ? {insetsMm:spec.insetsMm} : {})
  };
}

// Axes in the historical cut-list order: face length, face depth, thickness.
// Built-ins stay first. New box rows follow the existing carcass and fronts.
const horizontal = { axes: 'xzy', edge: 'front' };
const upright = { axes: 'yzx', edge: 'front' };
const facade = { axes: 'yxz', edge: 'perimeter' };
const faces = {
  filler: { axes: 'xyz', order: 0 },
  countertop: { ...horizontal, order: 0 },
  side: upright, partition: upright, top: horizontal, bottom: horizontal, shelf: horizontal,
  'rail-front': horizontal, 'rail-rear': horizontal, 'rail-upright': { axes: 'xyz', edge: 'bottom' },
  'appliance-support': horizontal, 'stack-back': { axes: 'yxz' },
  plinth: { axes: 'xyz' }, back: { axes: 'yxz' },
  door: facade, 'drawer-facade': facade,
  'drawer-side': { axes: 'zyx', order: 2 },
  'drawer-front': { axes: 'xyz', order: 2 },
  'drawer-back': { axes: 'xyz', order: 2 },
  'drawer-bottom': { axes: 'xzy', order: 2 }
};

function cutPart({ role, id }, ids) {
  if (role === 'side' || role === 'partition') return role;
  if (role === 'shelf') return id.replace(/-\d+$/, '');
  // Drawer "top" has a physical part named top-bottom. Keep its identity.
  if ((role === 'top' || role === 'bottom') && ids.has('top') && !ids.has('top-bottom')) return 'top-bottom';
  return id;
}

const mm = value => Math.round(value * 1000) / 1000;

export function cabinetFabrication(panels, band) {
  const ids = new Set(panels.map(p => p.id));
  if (ids.size !== panels.length) throw new CabinetGeometryError('Duplicate physical panel identity.');
  const groups = new Map(), partCores = [], frontBands = [];
  let doorBands;
  for (const panel of panels) {
    const { id: panelId, role, sizeMm: size } = panel;
    const { axes: [length, depth, thickness], edge, order = 1 } = faces[role];
    const originMm = { ...panel.originMm }, sizeMm = { ...size };
    if (edge === 'perimeter') {
      doorBands ??= [];
      for (const axis of ['x', 'y']) {
        originMm[axis] = mm(originMm[axis] + band);
        sizeMm[axis] = mm(size[axis] - 2 * band);
      }
      if (band) for (const edge of ['left', 'right', 'bottom', 'top']) {
        doorBands.push({ panelId, edge, thicknessMm: band, widthMm: size[thickness],
          lengthMm: edge === 'left' || edge === 'right' ? size.y : size.x });
      }
    } else if ((edge === 'front' || edge === 'bottom') && band) {
      const axis=edge==='bottom'?'y':'z';
      originMm[axis] = mm(originMm[axis] + band);
      sizeMm[axis] = mm(size[axis] - band);
      frontBands.push({ panelId, edge, thicknessMm: band, lengthMm: size[length], widthMm: size[thickness] });
    }
    if (sizeMm[length] <= 0 || sizeMm[depth] <= 0)
      throw new CabinetGeometryError('Edge bands must leave a positive core on ' + panelId + '.');
    partCores.push({ panelId, originMm, sizeMm });

    const part = cutPart(panel, ids);
    const row = dimensions => ({ part, quantity: 1, faceLengthMm: dimensions[length],
      faceDepthMm: dimensions[depth], thicknessMm: dimensions[thickness] });
    const group = groups.get(part);
    if (group) {
      group.nominal.quantity++;
      group.core.quantity++;
    } else {
      groups.set(part, { order, nominal: row(size), core: row(sizeMm) });
    }
  }
  const rows = [...groups.values()].sort((a, b) => a.order - b.order);
  return {
    cutList: rows.map(r => r.nominal),
    partCores, coreCutList: rows.map(r => r.core),
    ...(doorBands ? { doorBands } : {}), frontBands
  };
}
