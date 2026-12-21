// Pure 3D triangle-mesh vs axis-aligned panel collision checks (zero external deps).
// All coordinates are in one shared Cartesian frame in mm.

function vector(v) {
  if (!Array.isArray(v) || v.length !== 3 || ![0, 1, 2].every(i => Number.isFinite(v[i]))) {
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

// Clip each triangle to the rectangular panel volume before testing cylindrical bores.
// Because a finite cylinder is convex, every vertex of a clipped polygon must fit inside
// the SAME bore to be considered clear of panel material.
export function meshPanelCollisions(vertices, { min, max, holes = [], toleranceMm = 0 }) {
  // Clip to the actual stock first. Allow only bounded face contact noise
  // and radial/axial deviations within one finite cylinder.
  if (!Number.isFinite(toleranceMm) || toleranceMm < 0 || toleranceMm > 0.001) {
    throw new RangeError('Invalid mesh tolerance');
  }
  vector(min);
  vector(max);
  if (min.some((x, i) => x >= max[i]) || !Array.isArray(vertices) ||
      !vertices.length || vertices.length % 3 || !Array.isArray(holes)) {
    throw new RangeError('Invalid panel or triangle list');
  }

  const contains = holes.map(({ entry, axis, d, t }) => {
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
  });

  const hits = [];
  for (let i = 0; i < vertices.length; i += 3) {
    let poly = [vector(vertices[i]), vector(vertices[i + 1]), vector(vertices[i + 2])];
    for (let k = 0; k < 3 && poly.length; k++) {
      poly = clip(poly, k, min[k], 1);
      poly = clip(poly, k, max[k], -1);
    }
    // A polygon confined to a boundary plane only touches the panel surface.
    if (!poly.length || min.some((x, k) =>
      poly.every(p => Math.abs(p[k] - x) <= toleranceMm) ||
      poly.every(p => Math.abs(p[k] - max[k]) <= toleranceMm))) continue;
    if (!contains.some(inside => poly.every(inside))) hits.push(i / 3);
  }
  return hits;
}
