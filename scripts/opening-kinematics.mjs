// Pure zero-dependency simultaneous door-swing and drawer-travel clash analyzer.
// Shared Cartesian mm frame: +X right, +Y up, +Z into cabinet (-Z out into room).
// Uses a simplified rigid-pivot planar model; real hinge kinematics remain separate.

const OVERLAP_EPS = 0.001;
export const OPENING_STEP_LIMITS = Object.freeze({ min: 0.001, maxDeg: 15, maxMm: 50 });
const MAX_SAMPLES = 50000;
const MAX_PAIRS = 100000;
const MAX_COMPARISONS = 5000000;

function check(ok, message) {
  if (!ok) throw new Error('Opening kinematics: ' + message);
}

function triple(v) {
  return Array.isArray(v) && v.length === 3 && [0, 1, 2].every(i => Number.isFinite(v[i]));
}

function validateBox(item, label) {
  check(item && typeof item.id === 'string' && item.id.trim().length > 0, `invalid ${label} id`);
  check(triple(item.minMm) && triple(item.maxMm) &&
    [0, 1, 2].every(i => item.maxMm[i] > item.minMm[i]), `invalid ${label} bounds: ${item.id}`);
}

function yOverlaps(a, b) {
  return Math.min(a.maxMm[1], b.maxMm[1]) - Math.max(a.minMm[1], b.minMm[1]) > OVERLAP_EPS;
}

export function resolveDoorAngleDeg(d, doorLimiters = {}) {
  const maxAngleDeg = d.maxAngleDeg === undefined ? 110 : d.maxAngleDeg;
  check(Number.isFinite(maxAngleDeg) && maxAngleDeg >= 1 && maxAngleDeg <= 180, `invalid maxAngleDeg on ${d.id}`);
  const local = d.limiterAngleDeg ?? null;
  const configured = Object.hasOwn(doorLimiters, d.id);
  const limiter = configured ? doorLimiters[d.id] : local;
  if (!configured && local === null) return maxAngleDeg;
  check(Number.isFinite(limiter) && limiter >= 1 && limiter <= maxAngleDeg, `invalid limiterAngleDeg on ${d.id}`);
  check(local === null || local === limiter, `conflicting doorLimiters on ${d.id}`);
  return limiter;
}

// Rotate door XZ footprint around its rear outer hinge corner by angleDeg (0..180).
// +X right, +Z into cabinet (-Z into room).
export function doorPolygonXZ(door, angleDeg) {
  check(Number.isFinite(angleDeg) && angleDeg >= 0 && angleDeg <= 180, 'invalid door angle');
  const [x0, , z0] = door.minMm;
  const [x1, , z1] = door.maxMm;
  const s = door.hingeSide === 'left' ? 1 : -1;
  const [ox, oz] = door.pivotOffsetMm ?? [0, 0];
  const px = (door.hingeSide === 'left' ? x0 : x1) + ox;
  const pz = z1 + oz;
  const rad = angleDeg * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  return corners.map(([x, z]) => {
    const dx = x - px;
    const dz = z - pz;
    return [
      px + dx * cos + s * dz * sin,
      pz - s * dx * sin + dz * cos
    ];
  });
}

export function drawerPolygonXZ(drawer, pullMm) {
  check(Number.isFinite(pullMm) && pullMm >= 0, 'invalid drawer pull');
  const [x0, , z0] = drawer.minMm;
  const [x1, , z1] = drawer.maxMm;
  return [
    [x0, z0 - pullMm],
    [x1, z0 - pullMm],
    [x1, z1 - pullMm],
    [x0, z1 - pullMm]
  ];
}

// A disk centred on the actual pivot encloses all four arcs, including
// off-grid limiter endpoints. Round outwards, independently of contact EPS.
function doorSweepBounds(d) {
  const [ox, oz] = d.pivotOffsetMm ?? [0, 0];
  const x = (d.hingeSide === 'left' ? d.minMm : d.maxMm)[0] + ox;
  const z = d.maxMm[2] + oz;
  const radius = Math.hypot(Math.max(Math.abs(x - d.minMm[0]), Math.abs(x - d.maxMm[0])),
    Math.max(Math.abs(z - d.minMm[2]), Math.abs(z - d.maxMm[2])));
  check(Number.isFinite(radius), 'invalid door sweep');
  const r = radius + 16 * Number.EPSILON * Math.max(1, Math.abs(x), Math.abs(z), radius);
  return { x0: x - r, x1: x + r, z0: z - r, z1: z + r };
}

function boxSweepBounds(box, travel = 0) {
  return { x0: box.minMm[0], x1: box.maxMm[0], z0: box.minMm[2] - travel, z1: box.maxMm[2] };
}

function xzOverlaps(a, b) {
  return a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;
}

function reachable(a, b) {
  return yOverlaps(a, b) && xzOverlaps(a.sweep, b.sweep);
}

// Strict 2D convex polygon intersection via Separating Axis Theorem (SAT).
export function polygonsOverlapStrictly(polyA, polyB, eps = OVERLAP_EPS) {
  for (const poly of [polyA, polyB]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const nx = -(b[1] - a[1]);
      const nz = b[0] - a[0];
      const len = Math.hypot(nx, nz);
      if (len === 0) continue;
      const ux = nx / len;
      const uz = nz / len;
      let minA = Infinity, maxA = -Infinity;
      for (const p of polyA) {
        const proj = p[0] * ux + p[1] * uz;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }
      let minB = Infinity, maxB = -Infinity;
      for (const p of polyB) {
        const proj = p[0] * ux + p[1] * uz;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }
      if (Math.min(maxA, maxB) - Math.max(minA, minB) <= eps) return false;
    }
  }
  return true;
}

// Precompute each OBB's two axes using the original transformed vertices.
// Keep a rounded opposite edge too if its normal is not exactly redundant:
// at the strict threshold even one ulp can change a limiter recommendation.
function doorObb(door, angle) {
  const vertices = doorPolygonXZ(door, angle);
  const [[ax, az], [bx, bz], [cx, cz], [dx, dz]] = vertices;
  const axes = [];
  for (let i = 0; i < 4; i++) {
    const a = vertices[i], b = vertices[(i + 1) % 4];
    const nx = a[1] - b[1], nz = b[0] - a[0];
    const len = Math.hypot(nx, nz);
    check(Number.isFinite(len) && len > 0, 'invalid projected door edge');
    const x = nx / len, z = nz / len;
    if (i >= 2 && x === -axes[i - 2].x && z === -axes[i - 2].z) continue;
    const p = ax*x + az*z, q = bx*x + bz*z, r = cx*x + cz*z, s = dx*x + dz*z;
    axes.push({ x, z, min: Math.min(p, q, r, s), max: Math.max(p, q, r, s) });
  }
  return { ax, az, bx, bz, cx, cz, dx, dz, axes,
    x0: Math.min(ax, bx, cx, dx), x1: Math.max(ax, bx, cx, dx),
    z0: Math.min(az, bz, cz, dz), z1: Math.max(az, bz, cz, dz) };
}

function overlapsAxes(axes, b) {
  for (const {x, z, min, max} of axes) {
    const p = b.ax*x + b.az*z, q = b.bx*x + b.bz*z;
    const r = b.cx*x + b.cz*z, s = b.dx*x + b.dz*z;
    if (Math.min(max, Math.max(p, q, r, s)) - Math.max(min, Math.min(p, q, r, s)) <= OVERLAP_EPS) return false;
  }
  return true;
}

function obbOverlap(a, b) {
  return xzOverlaps(a, b) && overlapsAxes(a.axes, b) && overlapsAxes(b.axes, a);
}

function overlapsBox(a, b, pull = 0) {
  const x0 = b.minMm[0], x1 = b.maxMm[0], z0 = b.minMm[2] - pull, z1 = b.maxMm[2] - pull;
  if (Math.min(a.x1, x1) - Math.max(a.x0, x0) <= OVERLAP_EPS ||
      Math.min(a.z1, z1) - Math.max(a.z0, z0) <= OVERLAP_EPS) return false;
  for (const {x, z, min, max} of a.axes) {
    const lo = (x < 0 ? x1 : x0)*x + (z < 0 ? z1 : z0)*z;
    const hi = (x < 0 ? x0 : x1)*x + (z < 0 ? z0 : z1)*z;
    if (Math.min(max, hi) - Math.max(min, lo) <= OVERLAP_EPS) return false;
  }
  return true;
}

function wholeAt(door, deg) {
  return door.whole[deg] ??= doorObb(door, deg);
}

// Always include closed and the exact requested endpoint. Indexing the grid
// avoids both cumulative drift and rounding a fractional limiter to a grid point.
function sampleCount(max, step) {
  return Math.max(1, Math.ceil(max / step)) + 1;
}

function sampleAt(i, count, max, step) {
  return i === count - 1 ? max : Math.min(i * step, max);
}

function firstDoorPull(poly, dr, step) {
  if (!xzOverlaps(poly, dr.sweep)) return null;
  for (let i = 0; i < dr.count; i++) {
    const pull = sampleAt(i, dr.count, dr.travelMm, step);
    if (overlapsBox(poly, dr, pull)) return pull;
  }
  return null;
}

function firstObstaclePull(dr, o, step) {
  if (Math.min(dr.maxMm[0], o.maxMm[0]) - Math.max(dr.minMm[0], o.minMm[0]) <= OVERLAP_EPS) return null;
  const lo = dr.minMm[2], hi = dr.maxMm[2], end = o.maxMm[2];
  // The leading face enters at pull > lo - end + EPS. Check both sides
  // of that grid boundary and the clamped final sample with the original
  // subtraction order. For numerical edge cases the reserved grid remains
  // available (a translated depth within rounding error of EPS can flicker).
  const roundoff = 16 * Number.EPSILON * Math.max(Math.abs(lo), Math.abs(hi), Math.abs(end), dr.travelMm, 1);
  const uncertain = roundoff >= step || Math.abs(hi - lo - OVERLAP_EPS) <= roundoff;
  const index = Math.min(dr.count - 1, Math.max(0, Math.floor((lo - end + OVERLAP_EPS) / step)));
  const last = uncertain ? dr.count - 1 : Math.min(dr.count - 1, index + 2);
  for (let i = uncertain ? 0 : Math.max(0, index - 1); i <= last; i++) {
    const pull = sampleAt(i, dr.count, dr.travelMm, step);
    if (Math.min(hi - pull, end) - Math.max(lo - pull, o.minMm[2]) > OVERLAP_EPS) return pull;
  }
  return null;
}

// Bound all SAT calls before allocating polygons, even if every pair clashes
// and requires a separate search for a safe integer-degree limiter.
function checkComparisonBudget(doors, drawers, obstacles, activePairs) {
  let total = 0;
  function reserve(count) {
    total += count;
    check(total <= MAX_COMPARISONS, 'SAT comparison budget exceeded');
  }
  for (const front of [...doors, ...drawers]) {
    for (const o of obstacles) {
      if (!reachable(front, o)) continue;
      check(++activePairs <= MAX_PAIRS, 'pair budget exceeded');
      reserve(front.count);
    }
  }
  for (const [i, a] of doors.entries()) {
    for (let j = i + 1; j < doors.length; j++) {
      const b = doors[j];
      if (reachable(a, b)) {
        const prefix = Math.min(a.count, b.count) - 1;
        const limits = Math.min(a.wholeCount, b.wholeCount);
        reserve(a.count * b.count + prefix * prefix + limits * (2 * prefix + 1));
      }
    }
    for (const dr of drawers) {
      // Full sweep, integer-degree search and a separate exact-maximum check.
      if (reachable(a, dr)) reserve((a.count + a.wholeCount + 1) * dr.count);
    }
  }
}

function safeSymmetricLimiter(a, b, stepDeg) {
  const cap = Math.min(a.wholeCount, b.wholeCount) - 1;
  let covered = 0;
  for (let lim = 0; lim <= cap; lim++) {
    // Both grids start at zero. The previous safe square remains safe.
    // Check each new row/column and both exact endpoints, even off-grid.
    const count = Math.ceil(lim / stepDeg);
    const lastA = wholeAt(a, lim), lastB = wholeAt(b, lim);
    if (obbOverlap(lastA, lastB)) return Math.max(0, lim - 1);
    for (let i = 0; i < count; i++) {
      if (obbOverlap(lastA, b.samples[i].poly) ||
          obbOverlap(a.samples[i].poly, lastB)) return Math.max(0, lim - 1);
      for (let j = i < covered ? covered : 0; j < count; j++) {
        if (obbOverlap(a.samples[i].poly, b.samples[j].poly)) return Math.max(0, lim - 1);
      }
    }
    covered = count;
  }
  return cap;
}

export function analyzeOpeningKinematics({
  doors = [],
  drawers = [],
  obstacles = [],
  doorLimiters = {},
  stepDeg = 2,
  travelStepMm = 5
} = {}) {
  check(Array.isArray(doors) && Array.isArray(drawers) && Array.isArray(obstacles), 'expected arrays');
  const { min, maxDeg, maxMm } = OPENING_STEP_LIMITS;
  check(Number.isFinite(stepDeg) && stepDeg >= min && stepDeg <= maxDeg, 'invalid stepDeg');
  check(Number.isFinite(travelStepMm) && travelStepMm >= min && travelStepMm <= maxMm, 'invalid travelStepMm');
  check(doorLimiters && typeof doorLimiters === 'object' && !Array.isArray(doorLimiters), 'invalid doorLimiters');

  // Bound input lengths first, so all subsequent products are safe integers.
  const dCount = doors.length;
  let rCount = drawers.length;
  let sampleTotal = obstacles.length;
  check(4 * dCount + 2 * rCount + sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
  for (const dr of drawers) {
    if (dr?.additionalParts === undefined) continue;
    check(Array.isArray(dr.additionalParts), 'invalid additional drawer parts');
    rCount += dr.additionalParts.length;
  }
  check(4 * dCount + 2 * rCount + sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
  const movers = dCount + rCount;
  // Bound both scans before accessing any geometry. The cumulative pair
  // budget includes every moving pair and every reachable fixed obstacle.
  const pairs = movers * (movers - 1) / 2;
  check(pairs <= MAX_PAIRS, 'pair budget exceeded');
  check(movers * obstacles.length <= MAX_PAIRS, 'pair budget exceeded');

  const seen = new Set();
  const normDoors = Array.from(doors, d => {
    validateBox(d, 'door');
    check(!seen.has(d.id), `duplicate id: ${d.id}`);
    seen.add(d.id);
    check(d.hingeSide === 'left' || d.hingeSide === 'right', `invalid hingeSide on ${d.id}`);
    const effectiveMaxDeg = resolveDoorAngleDeg(d, doorLimiters);
    if (d.pivotOffsetMm !== undefined) {
      check(Array.isArray(d.pivotOffsetMm) && d.pivotOffsetMm.length === 2 &&
        d.pivotOffsetMm.every(Number.isFinite), `invalid pivotOffsetMm on ${d.id}`);
    }
    const count = sampleCount(effectiveMaxDeg, stepDeg);
    const wholeCount = Math.floor(effectiveMaxDeg) + 1;
    sampleTotal += count + wholeCount;
    check(sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
    return { ...d, effectiveMaxDeg, count, wholeCount, sweep: doorSweepBounds(d), whole: [] };
  });
  for (const id of Object.keys(doorLimiters)) check(seen.has(id), `doorLimiters references unknown door: ${id}`);

  const normDrawers = [];
  for (const dr of drawers) {
    validateBox(dr, 'drawer');
    check(Number.isFinite(dr.travelMm) && dr.travelMm > 0 && dr.travelMm <= 1500, `invalid travelMm on ${dr.id}`);
    const count = sampleCount(dr.travelMm, travelStepMm);
    for (const part of [dr, ...(dr.additionalParts ?? [])]) {
      validateBox(part, 'drawer part');
      check(!seen.has(part.id), `duplicate id: ${part.id}`);
      seen.add(part.id);
      sampleTotal += count;
      check(sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
      normDrawers.push({ ...part, motionId: dr.id, travelMm: dr.travelMm, count, sweep: boxSweepBounds(part, dr.travelMm) });
    }
  }

  const normObstacles = Array.from(obstacles, o => {
    validateBox(o, 'obstacle');
    check(!seen.has(o.id), `duplicate id: ${o.id}`);
    seen.add(o.id);
    return { ...o, sweep: boxSweepBounds(o) };
  });
  checkComparisonBudget(normDoors, normDrawers, normObstacles, pairs);
  for (const d of normDoors) {
    d.samples = Array.from({ length: d.count }, (_, i) => {
      const value = sampleAt(i, d.count, d.effectiveMaxDeg, stepDeg);
      return { value, poly: doorObb(d, value) };
    });
  }

  const independentConflicts = [];
  const simultaneousConflicts = [];

  // 1. Independent door swing vs static obstacles (and closed other fronts).
  for (const d of normDoors) {
    for (const o of normObstacles) {
      if (!reachable(d, o)) continue;
      for (const a of d.samples) {
        if (overlapsBox(a.poly, o)) {
          independentConflicts.push({ kind: 'door-vs-obstacle', doorId: d.id, obstacleId: o.id, firstConflictAngleDeg: a.value });
          break;
        }
      }
    }
  }

  // 2. Independent drawer pull vs static obstacles.
  for (const dr of normDrawers) {
    for (const o of normObstacles) {
      if (!reachable(dr, o)) continue;
      const firstConflictPullMm = firstObstaclePull(dr, o, travelStepMm);
      if (firstConflictPullMm !== null) {
        independentConflicts.push({ kind: 'drawer-vs-obstacle', drawerId: dr.id, obstacleId: o.id, firstConflictPullMm });
      }
    }
  }

  // 3. Simultaneous door-vs-door collisions.
  for (let i = 0; i < normDoors.length; i++) {
    for (let j = i + 1; j < normDoors.length; j++) {
      const a = normDoors[i];
      const b = normDoors[j];
      if (!reachable(a, b)) continue;
      let first = null;
      for (const pa of a.samples) {
        for (const pb of b.samples) {
          if (obbOverlap(pa.poly, pb.poly)) {
            first = { angleADeg: pa.value, angleBDeg: pb.value };
            break;
          }
        }
        if (first) break;
      }
      if (first) {
        simultaneousConflicts.push({
          kind: 'door-vs-door',
          firstDoorId: a.id,
          secondDoorId: b.id,
          ...first,
          maxSafeSymmetricLimiterDeg: safeSymmetricLimiter(a, b, stepDeg)
        });
      }
    }
  }

  // 4. Simultaneous door-vs-drawer collisions (e.g. door at 110 deg blocking drawer pull).
  for (const d of normDoors) {
    const doorPolys = d.samples;
    for (const dr of normDrawers) {
      if (!reachable(d, dr)) continue;
      let first = null;
      const maxPoly = doorPolys[doorPolys.length - 1].poly;
      for (const ap of doorPolys) {
        const pull = firstDoorPull(ap.poly, dr, travelStepMm);
        if (pull !== null) {
          first = { firstConflictAngleDeg: ap.value, firstConflictPullMm: pull };
          break;
        }
      }
      if (first) {
        const firstAtMaxAnglePullMm = firstDoorPull(maxPoly, dr, travelStepMm);
        let maxSafeDoorAngleDeg = 0;
        // A clash between integer angles can disappear again by the next degree.
        // Never suggest a limiter that crosses that observed grid point.
        for (let deg = 0; deg < first.firstConflictAngleDeg; deg++) {
          const dpDoor = wholeAt(d, deg);
          const collides = firstDoorPull(dpDoor, dr, travelStepMm) !== null;
          if (!collides) maxSafeDoorAngleDeg = deg;
          else break;
        }
        simultaneousConflicts.push({
          kind: 'door-vs-drawer',
          doorId: d.id,
          drawerId: dr.id,
          ...first,
          ...(firstAtMaxAnglePullMm !== null ? { conflictAtMaxAnglePullMm: firstAtMaxAnglePullMm } : {}),
          maxSafeDoorLimiterDeg: maxSafeDoorAngleDeg
        });
      }
    }
  }

  // 5. Independent slides along -Z. Any common point of the two swept
  // intervals can be reached by the two bodies at independently chosen pulls.
  // Parts of a single drawer always share the same pull.
  for (const [i, a] of normDrawers.entries()) {
    for (let j = i + 1; j < normDrawers.length; j++) {
      const b = normDrawers[j];
      if (a.motionId === b.motionId || !yOverlaps(a, b)) continue;
      if (Math.min(a.maxMm[0], b.maxMm[0]) - Math.max(a.minMm[0], b.minMm[0]) <= OVERLAP_EPS) continue;
      if (a.maxMm[2] - a.minMm[2] <= OVERLAP_EPS || b.maxMm[2] - b.minMm[2] <= OVERLAP_EPS) continue;
      const start = Math.max(a.minMm[2] - a.travelMm, b.minMm[2] - b.travelMm);
      if (Math.min(a.maxMm[2], b.maxMm[2]) - start > OVERLAP_EPS) {
        simultaneousConflicts.push({kind:'drawer-vs-drawer', firstDrawerId:a.id, secondDrawerId:b.id});
      }
    }
  }

  // Keep moving-pair diagnostics (including their limiter candidates) visible
  // before the additional fixed-panel envelope conflicts.
  const conflicts = [...simultaneousConflicts, ...independentConflicts];
  return {
    ok: conflicts.length === 0,
    checkedDoors: normDoors.length,
    checkedDrawers: drawers.length,
    checkedObstacles: normObstacles.length,
    independentConflicts,
    simultaneousConflicts,
    conflicts,
    simplifiedPivotModel: true,
    nativeKinematicsVerified: false
  };
}
