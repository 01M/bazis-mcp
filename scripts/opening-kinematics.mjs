// Pure zero-dependency simultaneous door-swing and drawer-travel clash analyzer.
// Shared Cartesian mm frame: +X right, +Y up, +Z into cabinet (-Z out into room).
// Uses a simplified rigid-pivot planar model; real hinge kinematics remain separate.

const OVERLAP_EPS = 0.001;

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

function boxPolygonXZ(box) {
  return [
    [box.minMm[0], box.minMm[2]],
    [box.maxMm[0], box.minMm[2]],
    [box.maxMm[0], box.maxMm[2]],
    [box.minMm[0], box.maxMm[2]]
  ];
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

function angleSamples(maxDeg, stepDeg) {
  const out = [];
  for (let a = 0; a < maxDeg; a += stepDeg) out.push(Math.round(a * 1000) / 1000);
  out.push(maxDeg);
  return out;
}

function pullSamples(travelMm, stepMm) {
  const out = [];
  for (let p = 0; p < travelMm; p += stepMm) out.push(Math.round(p * 1000) / 1000);
  out.push(travelMm);
  return out;
}

export function analyzeOpeningKinematics({
  doors = [],
  drawers = [],
  obstacles = [],
  stepDeg = 2,
  travelStepMm = 5
} = {}) {
  check(Array.isArray(doors) && Array.isArray(drawers) && Array.isArray(obstacles), 'expected arrays');
  check(Number.isFinite(stepDeg) && stepDeg > 0 && stepDeg <= 15, 'invalid stepDeg');
  check(Number.isFinite(travelStepMm) && travelStepMm > 0 && travelStepMm <= 50, 'invalid travelStepMm');

  const seen = new Set();
  const normDoors = doors.map(d => {
    validateBox(d, 'door');
    check(!seen.has(d.id), `duplicate id: ${d.id}`);
    seen.add(d.id);
    check(d.hingeSide === 'left' || d.hingeSide === 'right', `invalid hingeSide on ${d.id}`);
    const maxAngleDeg = d.maxAngleDeg ?? 110;
    const limiterAngleDeg = d.limiterAngleDeg ?? null;
    check(Number.isFinite(maxAngleDeg) && maxAngleDeg > 0 && maxAngleDeg <= 180, `invalid maxAngleDeg on ${d.id}`);
    if (limiterAngleDeg !== null) {
      check(Number.isFinite(limiterAngleDeg) && limiterAngleDeg > 0 && limiterAngleDeg <= maxAngleDeg,
        `invalid limiterAngleDeg on ${d.id}`);
    }
    if (d.pivotOffsetMm !== undefined) {
      check(Array.isArray(d.pivotOffsetMm) && d.pivotOffsetMm.length === 2 &&
        d.pivotOffsetMm.every(Number.isFinite), `invalid pivotOffsetMm on ${d.id}`);
    }
    const effectiveMaxDeg = limiterAngleDeg ?? maxAngleDeg;
    return { ...d, maxAngleDeg, limiterAngleDeg, effectiveMaxDeg };
  });

  const normDrawers = drawers.map(dr => {
    validateBox(dr, 'drawer');
    check(!seen.has(dr.id), `duplicate id: ${dr.id}`);
    seen.add(dr.id);
    check(Number.isFinite(dr.travelMm) && dr.travelMm > 0 && dr.travelMm <= 1500, `invalid travelMm on ${dr.id}`);
    return { ...dr };
  });

  const normObstacles = obstacles.map(o => {
    validateBox(o, 'obstacle');
    return { ...o, poly: boxPolygonXZ(o) };
  });

  const independentConflicts = [];
  const simultaneousConflicts = [];

  // 1. Independent door swing vs static obstacles (and closed other fronts).
  for (const d of normDoors) {
    const angles = angleSamples(d.effectiveMaxDeg, stepDeg);
    for (const o of normObstacles) {
      if (o.id === d.id || !yOverlaps(d, o)) continue;
      for (const a of angles) {
        if (polygonsOverlapStrictly(doorPolygonXZ(d, a), o.poly)) {
          independentConflicts.push({ kind: 'door-vs-obstacle', doorId: d.id, obstacleId: o.id, firstConflictAngleDeg: a });
          break;
        }
      }
    }
  }

  // 2. Independent drawer pull vs static obstacles.
  for (const dr of normDrawers) {
    const pulls = pullSamples(dr.travelMm, travelStepMm);
    for (const o of normObstacles) {
      if (o.id === dr.id || !yOverlaps(dr, o)) continue;
      for (const p of pulls) {
        if (polygonsOverlapStrictly(drawerPolygonXZ(dr, p), o.poly)) {
          independentConflicts.push({ kind: 'drawer-vs-obstacle', drawerId: dr.id, obstacleId: o.id, firstConflictPullMm: p });
          break;
        }
      }
    }
  }

  // 3. Simultaneous door-vs-door collisions.
  for (let i = 0; i < normDoors.length; i++) {
    for (let j = i + 1; j < normDoors.length; j++) {
      const a = normDoors[i];
      const b = normDoors[j];
      if (!yOverlaps(a, b)) continue;
      const samplesA = angleSamples(a.effectiveMaxDeg, stepDeg);
      const samplesB = angleSamples(b.effectiveMaxDeg, stepDeg);
      const polysA = samplesA.map(deg => ({ deg, poly: doorPolygonXZ(a, deg) }));
      const polysB = samplesB.map(deg => ({ deg, poly: doorPolygonXZ(b, deg) }));
      let first = null;
      let maxSafeSymmetricDeg = 0;
      for (const pa of polysA) {
        for (const pb of polysB) {
          if (polygonsOverlapStrictly(pa.poly, pb.poly)) {
            if (!first) first = { angleADeg: pa.deg, angleBDeg: pb.deg };
          }
        }
      }
      if (first) {
        const cap = Math.min(a.effectiveMaxDeg, b.effectiveMaxDeg);
        for (let lim = 0; lim <= Math.floor(cap); lim++) {
          const limPolysA = angleSamples(lim, stepDeg).map(deg => doorPolygonXZ(a, deg));
          const limPolysB = angleSamples(lim, stepDeg).map(deg => doorPolygonXZ(b, deg));
          let safe = true;
          for (const polySubA of limPolysA) {
            for (const polySubB of limPolysB) {
              if (polygonsOverlapStrictly(polySubA, polySubB)) {
                safe = false;
                break;
              }
            }
            if (!safe) break;
          }
          if (safe) maxSafeSymmetricDeg = lim;
          else break;
        }
        simultaneousConflicts.push({
          kind: 'door-vs-door',
          firstDoorId: a.id,
          secondDoorId: b.id,
          ...first,
          maxSafeSymmetricLimiterDeg: maxSafeSymmetricDeg
        });
      }
    }
  }

  // 4. Simultaneous door-vs-drawer collisions (e.g. door at 110 deg blocking drawer pull).
  for (const d of normDoors) {
    const angles = angleSamples(d.effectiveMaxDeg, stepDeg);
    const doorPolys = angles.map(deg => ({ deg, poly: doorPolygonXZ(d, deg) }));
    for (const dr of normDrawers) {
      if (!yOverlaps(d, dr)) continue;
      const pulls = pullSamples(dr.travelMm, travelStepMm);
      const drawerPolys = pulls.map(pullMm => ({ pullMm, poly: drawerPolygonXZ(dr, pullMm) }));
      let first = null;
      let firstAtMaxAnglePullMm = null;
      const maxPoly = doorPolys[doorPolys.length - 1].poly;
      for (const dp of drawerPolys) {
        if (polygonsOverlapStrictly(maxPoly, dp.poly)) {
          firstAtMaxAnglePullMm = dp.pullMm;
          break;
        }
      }
      for (const ap of doorPolys) {
        for (const dp of drawerPolys) {
          if (polygonsOverlapStrictly(ap.poly, dp.poly)) {
            first = { firstConflictAngleDeg: ap.deg, firstConflictPullMm: dp.pullMm };
            break;
          }
        }
        if (first) break;
      }
      if (first) {
        let maxSafeDoorAngleDeg = 0;
        for (let deg = 0; deg <= Math.floor(d.effectiveMaxDeg); deg++) {
          const dpDoor = doorPolygonXZ(d, deg);
          const collides = drawerPolys.some(dp => polygonsOverlapStrictly(dpDoor, dp.poly));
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

  const conflicts = [...independentConflicts, ...simultaneousConflicts];
  return {
    ok: conflicts.length === 0,
    checkedDoors: normDoors.length,
    checkedDrawers: normDrawers.length,
    checkedObstacles: normObstacles.length,
    independentConflicts,
    simultaneousConflicts,
    conflicts,
    simplifiedPivotModel: true,
    nativeKinematicsVerified: false
  };
}
