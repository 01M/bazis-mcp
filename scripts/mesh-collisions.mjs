// Pure 3D triangle-mesh vs axis-aligned panel collision checks (zero external deps).
// All coordinates are in one shared Cartesian frame in mm.

function vector(v) {
  if (!Array.isArray(v) || v.length !== 3 ||
      !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !Number.isFinite(v[2])) {
    throw new TypeError('Expected three finite coordinates');
  }
  return v;
}

function clip(poly, axis, plane, sign) {
  const result = [];
  let a = poly.at(-1);
  for (const b of poly) {
    const da = sign * (a[axis] - plane);
    const db = sign * (b[axis] - plane);
    if ((da < 0) !== (db < 0)) {
      result.push(a.map((x, i) => i === axis ? plane : x + (b[i] - x) * da / (da - db)));
    }
    if (db >= 0) result.push(b);
    a = b;
  }
  return result;
}

// One validated snapshot per mesh. Never trust externally supplied bounds or
// reuse a previous readback's vertices after the caller changes its arrays.
export function prepareMesh(vertices) {
  if (!Array.isArray(vertices) || !vertices.length || vertices.length % 3) {
    throw new RangeError('Invalid panel or triangle list');
  }
  const points = new Array(vertices.length);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) {
    const v = vector(vertices[i]);
    points[i] = [v[0], v[1], v[2]];
    lo[0] = Math.min(lo[0], v[0]); hi[0] = Math.max(hi[0], v[0]);
    lo[1] = Math.min(lo[1], v[1]); hi[1] = Math.max(hi[1], v[1]);
    lo[2] = Math.min(lo[2], v[2]); hi[2] = Math.max(hi[2], v[2]);
  }
  return panel => collisions(points, lo, hi, panel);
}

export function meshPanelCollisions(vertices, panel) {
  return prepareMesh(vertices)(panel);
}

// Clip each triangle to the rectangular panel volume before testing cylindrical bores.
// Because a finite cylinder is convex, every vertex of a clipped polygon must fit inside
// the SAME bore to be considered clear of panel material.
function collisions(vertices, lo, hi, { min, max, holes = [], toleranceMm = 0, onIntersection }) {
  // Clip to the actual stock first. Allow only bounded face contact noise
  // and radial/axial deviations within one finite cylinder.
  if (!Number.isFinite(toleranceMm) || toleranceMm < 0 || toleranceMm > 0.001) {
    throw new RangeError('Invalid mesh tolerance');
  }
  vector(min);
  vector(max);
  if (min.some((x, i) => x >= max[i]) || !Array.isArray(holes)) {
    throw new RangeError('Invalid panel or triangle list');
  }

  const contains = holes.length ? Array.from(holes, ({ entry, axis, d, t }) => {
    vector(entry);
    const length = Math.hypot(...vector(axis));
    if (!(length > 0 && d > 0 && t > 0 && [length, d, t].every(Number.isFinite))) {
      throw new RangeError('Invalid bore');
    }
    const unit = axis.map(x => x / length);
    return point => {
      const offset = point.map((x, i) => x - entry[i]);
      const depth = offset.reduce((sum, x, i) => sum + x * unit[i], 0);
      return depth >= -toleranceMm && depth <= t + toleranceMm &&
        Math.hypot(...offset.map((x, i) => x - depth * unit[i])) <= d / 2 + toleranceMm;
    };
  }) : [];

  // Only strictly disjoint boxes may skip clipping. Validate the complete
  // panel and all bores first, even for a distant fitting.
  for (let k = 0; k < 3; k++) {
    if (hi[k] < min[k] || lo[k] > max[k]) return [];
  }
  const hits = [];
  triangles: for (let i = 0; i < vertices.length; i += 3) {
    const a = vertices[i], b = vertices[i + 1], c = vertices[i + 2];
    for (let k = 0; k < 3; k++) {
      if (Math.max(a[k], b[k], c[k]) < min[k] ||
          Math.min(a[k], b[k], c[k]) > max[k]) continue triangles;
    }
    let poly = [a, b, c];
    for (let k = 0; k < 3 && poly.length; k++) {
      poly = clip(poly, k, min[k], 1);
      poly = clip(poly, k, max[k], -1);
    }
    // A polygon confined to a boundary plane only touches the panel surface.
    if (!poly.length || min.some((x, k) =>
      poly.every(p => Math.abs(p[k] - x) <= toleranceMm) ||
      poly.every(p => Math.abs(p[k] - max[k]) <= toleranceMm))) continue;
    if (!contains.some(inside => poly.every(inside))) {
      hits.push(i / 3);
      onIntersection?.(poly);
    }
  }
  return hits;
}
