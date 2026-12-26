// Pure offline verification of catalog fastener meshes against native hole datums,
// collar clearances and foreign panel volumes (zero external dependencies).
import { prepareMesh } from './mesh-collisions.mjs';

const AXIS_EPS = 0.001;
const COLLAR_RADIAL_EPS = 0.05;

function vector(v) {
  if (!Array.isArray(v) || v.length !== 3 || ![0, 1, 2].every(i => Number.isFinite(v[i]))) {
    throw new TypeError('Expected three finite coordinates');
  }
  return v;
}

function positive(n, label) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError('Expected positive finite ' + label);
  return n;
}

function unitVector(v) {
  vector(v);
  const length = Math.hypot(v[0], v[1], v[2]);
  if (!Number.isFinite(length) || length <= 0) throw new RangeError('Zero-length hole axis');
  return [v[0] / length, v[1] / length, v[2] / length];
}

// Measure physical mesh geometry relative to the catalog fastener's native hole datum
// plane and axis rather than relying on GabMin/GabMax (which can include hole envelopes).
export function analyzeCatalogFittingMesh(vertices, nativeHole) {
  if (!Array.isArray(vertices) || !vertices.length || vertices.length % 3) {
    throw new RangeError('Expected nonempty triangle vertex list');
  }
  if (!nativeHole || typeof nativeHole !== 'object') {
    throw new TypeError('Expected native hole datum');
  }
  const at = vector(nativeHole.at);
  const unit = unitVector(nativeHole.axis);
  const d = positive(nativeHole.d, 'hole diameter');
  const t = positive(nativeHole.t, 'hole depth');

  let depthMm = 0;
  let projectionMm = 0;
  let shaftRadius = 0;
  let projectionRadius = 0;
  const projected = [];

  for (const raw of vertices) {
    const pt = vector(raw);
    const dx = pt[0] - at[0];
    const dy = pt[1] - at[1];
    const dz = pt[2] - at[2];
    const along = dx * unit[0] + dy * unit[1] + dz * unit[2];
    const rx = dx - along * unit[0];
    const ry = dy - along * unit[1];
    const rz = dz - along * unit[2];
    const radial = Math.hypot(rx, ry, rz);

    if (along > depthMm) depthMm = along;
    if (-along > projectionMm) projectionMm = -along;
    if (along > AXIS_EPS) {
      if (radial > shaftRadius) shaftRadius = radial;
    } else {
      if (radial > projectionRadius) projectionRadius = radial;
      projected.push({ back: Math.max(0, -along), radial });
    }
  }

  const nominalShaftRadius = shaftRadius > 0 ? shaftRadius : d / 2;
  let collarRadius = 0;
  let collarThicknessMm = 0;
  for (const pt of projected) {
    if (pt.radial > nominalShaftRadius + COLLAR_RADIAL_EPS) {
      if (pt.radial > collarRadius) collarRadius = pt.radial;
      if (pt.back > collarThicknessMm) collarThicknessMm = pt.back;
    }
  }

  return {
    holeDiameterMm: d,
    holeDepthMm: t,
    depthMm,
    projectionMm,
    shaftDiameterMm: 2 * shaftRadius,
    projectionDiameterMm: 2 * projectionRadius,
    collarDiameterMm: 2 * collarRadius,
    collarThicknessMm
  };
}

export function verifyCatalogFittingPlacement({
  vertices,
  nativeHole,
  expectedBore,
  collarClearanceMm = null,
  foreignPanels = [],
  toleranceMm = 0.05
}) {
  if (!expectedBore || typeof expectedBore !== 'object') {
    throw new TypeError('Expected target bore specification');
  }
  const boreDiameter = positive(expectedBore.d, 'expected bore diameter');
  const boreDepth = positive(expectedBore.t, 'expected bore depth');
  positive(toleranceMm, 'tolerance');
  if (collarClearanceMm !== null && (!Number.isFinite(collarClearanceMm) || collarClearanceMm < 0)) {
    throw new RangeError('Expected non-negative finite collar clearance');
  }
  if (!Array.isArray(foreignPanels)) throw new TypeError('Expected foreign panel list');

  const metrics = analyzeCatalogFittingMesh(vertices, nativeHole);
  const issues = [];

  if (metrics.shaftDiameterMm <= 0 || metrics.shaftDiameterMm > boreDiameter + toleranceMm) {
    issues.push({
      code: 'SHAFT_DIAMETER_MISMATCH',
      actualMm: metrics.shaftDiameterMm,
      maxAllowedMm: boreDiameter + toleranceMm
    });
  }
  if (metrics.depthMm <= 0 || metrics.depthMm > boreDepth + toleranceMm) {
    issues.push({
      code: 'SHANK_EXCEEDS_BORE_DEPTH',
      actualMm: metrics.depthMm,
      maxAllowedMm: boreDepth + toleranceMm
    });
  }
  if (collarClearanceMm !== null && metrics.collarThicknessMm > 0 &&
      metrics.collarThicknessMm >= collarClearanceMm - AXIS_EPS) {
    issues.push({
      code: 'COLLAR_CLEARANCE_INSUFFICIENT',
      collarThicknessMm: metrics.collarThicknessMm,
      collarDiameterMm: metrics.collarDiameterMm,
      availableClearanceMm: collarClearanceMm
    });
  }
  const collisions = prepareMesh(vertices);
  for (const panel of foreignPanels) {
    if (!panel || typeof panel.id !== 'string' || !panel.id) {
      throw new TypeError('Expected identified foreign panel');
    }
    const hits = collisions(panel);
    if (hits.length) {
      issues.push({
        code: 'FOREIGN_PANEL_COLLISION',
        panelId: panel.id,
        triangleIndices: hits
      });
    }
  }

  return { ok: issues.length === 0, metrics, issues };
}
