export function makeAssemblyTransfer({
  id,
  originMm = [0, 0, 0],
  widthMm = 600,
  heightMm = 800,
  depthMm = 360,
  panelThicknessMm = 16,
  clearHeights = null,
  doors = undefined
}) {
  const t = panelThicknessMm;
  const [bx, by, bz] = originMm;
  const placements = [];
  const addPanel = (panelId, x, y, z, dx, dy, dz, side) => {
    placements.push({
      panelId,
      faceSizeMm: side ? [dz, dy, dx] : [dx, dz, dy],
      ownerOriginMm: side ? [x + dx, y, z] : [x, y, z + dz],
      localX: side ? [0, 0, 1] : [1, 0, 0],
      localY: side ? [0, 1, 0] : [0, 0, -1],
      localZ: side ? [-1, 0, 0] : [0, 1, 0],
      worldMinMm: [bx + x, by + y, bz + z],
      worldMaxMm: [bx + x + dx, by + y + dy, bz + z + dz],
      frontPlaneZ: bz + z
    });
  };
  const addDoor = (panelId, x, y, z, dx, dy, dz) => {
    placements.push({
      panelId,
      faceSizeMm: [dx, dy, dz],
      ownerOriginMm: [x, y, z],
      localX: [1, 0, 0],
      localY: [0, 1, 0],
      localZ: [0, 0, 1],
      vertical: true,
      worldMinMm: [bx + x, by + y, bz + z],
      worldMaxMm: [bx + x + dx, by + y + dy, bz + z + dz],
      frontPlaneZ: bz + z
    });
  };

  addPanel('side-left', 0, 0, 0, t, heightMm, depthMm, true);
  addPanel('side-right', widthMm - t, 0, 0, t, heightMm, depthMm, true);
  addPanel('bottom', t, 0, 0, widthMm - 2 * t, t, depthMm, false);
  addPanel('top', t, heightMm - t, 0, widthMm - 2 * t, t, depthMm, false);

  const openings = clearHeights ?? [heightMm - 2 * t];
  const shelfCount = openings.length - 1;
  let yCursor = t;
  for (let i = 0; i < shelfCount; i++) {
    yCursor = Math.round((yCursor + openings[i]) * 1000) / 1000;
    addPanel('shelf-' + (i + 1), t, yCursor, 0, widthMm - 2 * t, t, depthMm, false);
    yCursor = Math.round((yCursor + t) * 1000) / 1000;
  }

  if (doors) {
    const legacy = doors === 'overlay-double16';
    const d = legacy
      ? { mode: 'overlay-double', thicknessMm: 16, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
      : { mode: doors.mode, thicknessMm: doors.thicknessMm, gapMm: doors.gapMm ?? 2, perimeterGapMm: doors.perimeterGapMm ?? 2, centerGapMm: doors.centerGapMm ?? 2 };
    const perimUm = Math.round(d.perimeterGapMm * 1000);
    const centerUm = Math.round(d.centerGapMm * 1000);
    const frontZ = -(Math.round(d.gapMm * 1000) + d.thicknessMm * 1000) / 1000;
    const dh = (widthMm >= 0 ? (heightMm * 1000 - 2 * perimUm) / 1000 : 0);
    if (d.mode === 'overlay-double') {
      const spanUm = widthMm * 1000 - 2 * perimUm - centerUm;
      const leftUm = legacy ? Math.floor(spanUm / 2000) * 1000 : Math.floor(spanUm / 2);
      const rightUm = spanUm - leftUm;
      addDoor('door-left', perimUm / 1000, perimUm / 1000, frontZ, leftUm / 1000, dh, d.thicknessMm);
      addDoor('door-right', (perimUm + leftUm + centerUm) / 1000, perimUm / 1000, frontZ, rightUm / 1000, dh, d.thicknessMm);
    } else {
      const pid = d.mode === 'overlay-single-left' ? 'door-left' : 'door-right';
      addDoor(pid, perimUm / 1000, perimUm / 1000, frontZ, (widthMm * 1000 - 2 * perimUm) / 1000, dh, d.thicknessMm);
    }
  }

  return {
    id,
    spec: { widthMm, heightMm, depthMm, panelThicknessMm, shelfCount, ...(doors ? { doors } : {}) },
    layout: { blockOriginMm: [bx, by, bz], placements }
  };
}
