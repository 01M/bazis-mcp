// Offline geometry diagnostic. All bounds share a millimetre frame, +Z into the cabinet.
const check = (ok, message) => { if (!ok) throw Error(message); };
const axes = [0, 1, 2];
const vector = v => Array.isArray(v) && v.length === 3 && axes.every(i => Number.isFinite(v[i]));
function box({id, bounds: {min, max}}) {
  check(typeof id === 'string' && id.trim() === id && id.length, 'Invalid component ID');
  check(vector(min) && vector(max) && axes.every(i =>
    max[i] > min[i] && Number.isFinite(max[i] - min[i])), 'Invalid bounds for ' + id);
}

export function screenDrawerOverlay({fixed, moving, adjacentId, overlayId, rightX, topY,
  cabinetFrontZ, revealMm, thicknessMm, gapMm, pullMm, pushMm}) {
  check(Array.isArray(fixed) && fixed.length && Array.isArray(moving) && moving.length,
    'Require both fixed and moving components');
  check([rightX, topY, cabinetFrontZ].every(Number.isFinite) &&
    [revealMm, thicknessMm, gapMm, pullMm, pushMm].every(n => Number.isFinite(n) && n >= 0)
    && thicknessMm > 0 && pullMm > 0, 'Invalid overlay parameters');
  const ids = new Set([overlayId]);
  for (const part of [...fixed, ...moving]) {
    box(part);
    check(!ids.has(part.id), 'Duplicate component ID');
    ids.add(part.id);
  }
  const left = fixed.find(part => part.id === adjacentId)?.bounds;
  check(left, 'Expected a fixed adjacent front');
  const backZ = cabinetFrontZ - gapMm;
  const min = [left.max[0] + revealMm, left.min[1], backZ - thicknessMm];
  const max = [rightX - revealMm, topY - revealMm, backZ];
  const overlay = {id: overlayId, bounds: {min, max}};
  box(overlay);
  const frontZ = moving.reduce((z, part) => Math.min(z, part.bounds.min[2]), Infinity);
  const shiftMm = backZ - frontZ;
  const faceStepMm = left.min[2] - min[2];
  check([shiftMm, faceStepMm].every(Number.isFinite), 'Nonfinite offset');
  const penetrations = [], pushContacts = [];
  for (const part of [overlay, ...moving]) {
    const b = part.bounds, dz = part === overlay ? 0 : shiftMm;
    const low = b.min[2] + dz - pullMm, high = b.max[2] + dz + pushMm;
    check(Number.isFinite(low) && Number.isFinite(high) && low < high, 'Invalid sweep');
    for (const obstacle of fixed) {
      const f = obstacle.bounds;
      if (![0, 1].every(i => b.min[i] < f.max[i] && b.max[i] > f.min[i])) continue;
      const pair = [part.id, obstacle.id];
      if (low < f.max[2] && high > f.min[2]) penetrations.push(pair);
      if (high === f.min[2]) pushContacts.push(pair);
    }
  }
  return {overlay, shiftMm, faceStepMm, penetrations, pushContacts,
    pairsChecked: (moving.length + 1) * fixed.length, productionApproved: false};
}
