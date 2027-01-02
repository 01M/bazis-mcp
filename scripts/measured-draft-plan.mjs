// Pure zero-dependency compiler and independent readback validator for
// universal measured-carcass native BAZIS drafts (suitable for source-only
// mutation sandboxes). Never approves manufacturing blanks, hardware or site fit.
import {dishwasherDoor,dishwasherViews,verifyDishwasherVolume} from './dishwasher.mjs';
import {installedPanelBounds,roomMotionInputs,assessRoomEnvelope,verifyRoomEnvelope} from './room-envelope.mjs';
import {evaluateDelivery,verifyDelivery} from './delivery-erection.mjs';
import {verifyGola,golaObstacles,verifyGolaClearance} from './kitchen-gola.mjs';
import {roofDropMm,verifyKitchenCarcass,kitchenKeepouts,verifyKitchenClearances} from './kitchen-carcass.mjs';
import { doorGaps,doorSpecFor,drawerSlots, decodePanelSlot, panelSemantics, panelRoleLabel } from './measured-panel-semantics.mjs';
import {cornerFrame,linearAssembly,rotateAssembly,rotateVector,verifyCorner} from './measured-corner.mjs';
import { MAX_HARDWARE_BINDINGS,compileHardwareBindings,bindingOwns } from './measured-hardware-bindings.mjs';
import { validateFittingLayout, verifyFittingEvidence, requireNativeCalibration } from './measured-fittings.mjs';
import {auditPanelMachining} from './machining-web.mjs';
import { compileCarcassJoinery } from './measured-joinery.mjs';
import {resolveShelfRoles,carcassContacts,requireCarcassContacts} from './carcass-contacts.mjs';
import {
  computePanelCutSizeMm,
  grooveRole,
  operationSign,
  usesOperationSigns,
  verifyGrooveLayout,
  rearGrooveSign,
  verifyRectangularFaces,
  visibleVeneer,
  resolveVeneeredThickness,
  verifyGrooveMesh,
  verifyMirroredBevelSeparation,
  verifyMitreBevelMesh
} from './panel-finish-geometry.mjs';
import { evaluateMeasuredCompliance, installedDoorGaps } from './measured-compliance.mjs';
import { validateDoorGapSpec, evaluateProductionCompliance } from './gost-rules.mjs';
import {compileWardrobeRails,verifyWardrobeRails,wardrobeObstacles,wardrobeMotion} from './wardrobe-rails.mjs';
import {compileLedChannels,verifyLedChannels,verifyLedClearance} from './led-channels.mjs';
import { analyzeOpeningKinematics, resolveDoorAngleDeg } from './opening-kinematics.mjs';
import { syntheticCurvedPanels } from './curved-panel.mjs';
import { verifyCurveEvidence } from '../bridge/curved-panel.js';
import {craftProfile,craftPanel,craftEvidence,validateCraftInventory,wetZoneIssues,hingeSpacing,glassShelfIds} from './craft-defaults.mjs';
import {evaluateCraftEngineering,observedBoreIssues} from './craft-engineering.mjs';

export const DEFAULT_FRONT_FACING = '+Z';
export const MEASURED_DRAFT_SCHEMA_VERSION = 1;
export const MEASURED_IDENTITY_KEY = 'bazis-mcp.measured.identity';
export const PINNED_SYNTHETIC_FIXTURE = Object.freeze({
  bytes: 31158,
  sha256: 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'
});

const COORD_EPS = 0.001;
const OVERLAP_EPS = 0.001;
const MAX_ASSEMBLIES = 64;
// 24 carcasses with backs and three six-part drawers already need 552 panels.
const MAX_TOTAL_PANELS = 1024;
const SLIDE_SALON_TYPES = new Set(['box', 'doorSlideLeft', 'doorSlideRight']);
const ROTATE_SALON_TYPES = new Set(['doorLeft', 'doorRight', 'doorFlap', 'doorLift']);

// Keep historical drawer block IDs unless one would alias a physical panel.
function drawerMotionId(assemblyId, panels, id) {
  return assemblyId + '/' + (panels.some(p => p.panelId === id) ? 'drawer/' : '') + id;
}

function isGroovedBackOverlap(a, b) {
  const checkOrder = (backBox, hostBox) => {
    if (backBox.panelId !== 'back' || backBox.asmId !== hostBox.asmId) return false;
    if (!Array.isArray(hostBox.grooves) || hostBox.grooves.length === 0) return false;
    const interMin = [0, 1, 2].map(k => Math.max(backBox.min[k], hostBox.min[k]));
    const interMax = [0, 1, 2].map(k => Math.min(backBox.max[k], hostBox.max[k]));
    return hostBox.grooves.some(g => grooveRole(g)==='rear' && !g.through &&
      [0, 1, 2].every(k =>
        interMin[k] >= g.worldMinMm[k] - COORD_EPS &&
        interMax[k] <= g.worldMaxMm[k] + COORD_EPS
      )
    );
  };
  return checkOrder(a, b) || checkOrder(b, a);
}

function compilePanelGroove(rawGroove, {
  rear, blockOriginUm, panelOriginUm, localX, localY, localZ,
  faceSizeUm, finishedUm, coreOffsetZMm, frontPlusZ, projectDepthUm
}) {
  let gMinUm = toVecUm(rawGroove.worldMinMm);
  let gMaxUm = toVecUm(rawGroove.worldMaxMm);
  if (frontPlusZ) {
    const minZ = projectDepthUm - gMaxUm[2];
    const maxZ = projectDepthUm - gMinUm[2];
    gMinUm = [gMinUm[0], gMinUm[1], minZ];
    gMaxUm = [gMaxUm[0], gMaxUm[1], maxZ];
  }
  const worldMinMm = fromVecUm(gMinUm);
  const worldMaxMm = fromVecUm(gMaxUm);
  const origin = [0, 1, 2].map(k => (blockOriginUm[k] + panelOriginUm[k]) / 1000);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lMin = [Infinity, Infinity, Infinity];
  const lMax = [-Infinity, -Infinity, -Infinity];
  for (const wx of [worldMinMm[0], worldMaxMm[0]]) {
    for (const wy of [worldMinMm[1], worldMaxMm[1]]) {
      for (const wz of [worldMinMm[2], worldMaxMm[2]]) {
        const rel = [wx - origin[0], wy - origin[1], wz - origin[2]];
        const coords = [dot(rel, localX), dot(rel, localY), dot(rel, localZ)];
        for (let k = 0; k < 3; k++) {
          if (coords[k] < lMin[k]) lMin[k] = coords[k];
          if (coords[k] > lMax[k]) lMax[k] = coords[k];
        }
      }
    }
  }
  const finishedMm = finishedUm / 1000;
  const zLow = -coreOffsetZMm;
  const zHigh = finishedMm - coreOffsetZMm;
  const depthMm = Math.round((lMax[2] - lMin[2]) * 1000) / 1000;
  const fromLow = near(lMin[2], zLow);
  const fromHigh = near(lMax[2], zHigh);
  if (rawGroove.through===true) {
    check(fromLow && fromHigh && near(rawGroove.depthMm,finishedMm) &&
      near(lMax[1]-lMin[1],rawGroove.widthMm),'Through cut must span full thickness');
    const sign=rawGroove.sign.startsWith('GOLA-')?rawGroove.sign+'-X'+Math.round(lMin[0]*1000)/1000:rawGroove.sign;
    return {name:rawGroove.name,sign,through:true,axis:0,
      centerMm:Math.round((lMin[1]+lMax[1])*1000)/2000,
      startMm:Math.round(lMin[0]*1000)/1000,endMm:Math.round(lMax[0]*1000)/1000,
      widthMm:rawGroove.widthMm,depthMm:finishedMm,highFace:true,stopped:true,worldMinMm,worldMaxMm};
  }
  check(fromLow !== fromHigh && near(depthMm, rawGroove.depthMm),
    'Groove must enter exactly one panel face with declared depth');
  check(finishedMm - depthMm >= 4 - COORD_EPS,
    'Groove leaves less than 4 mm remaining panel wall');
  const spanX = Math.round((lMax[0] - lMin[0]) * 1000) / 1000;
  const spanY = Math.round((lMax[1] - lMin[1]) * 1000) / 1000;
  const widthAlongX = near(spanX, rawGroove.widthMm) && spanY > rawGroove.widthMm + COORD_EPS;
  const widthAlongY = near(spanY, rawGroove.widthMm) && spanX > rawGroove.widthMm + COORD_EPS;
  check(widthAlongX !== widthAlongY, 'Groove cross-section width/length orientation ambiguous');
  const axis = widthAlongX ? 1 : 0;
  const cross = 1 - axis;
  const centerMm = Math.round((lMin[cross] + lMax[cross]) * 1000) / 2000;
  const startMm = Math.round(lMin[axis] * 1000) / 1000;
  const endMm = Math.round(lMax[axis] * 1000) / 1000;
  const faceW = faceSizeUm[0] / 1000;
  const faceH = faceSizeUm[1] / 1000;
  check(lMin[0] >= -COORD_EPS && lMax[0] <= faceW + COORD_EPS &&
    lMin[1] >= -COORD_EPS && lMax[1] <= faceH + COORD_EPS && endMm > startMm,
    'Groove bounds exceed panel face');
  const mark = rear?.sign ?? 'П'+rawGroove.widthMm+'x'+depthMm;
  return {
    name: rawGroove.name,
    sign: rearGrooveSign(mark,axis,centerMm,startMm,endMm,fromHigh),
    axis,
    centerMm,
    startMm,
    endMm,
    widthMm: rawGroove.widthMm,
    depthMm,
    highFace: fromHigh,
    stopped: Boolean(rawGroove.stopped),
    worldMinMm,
    worldMaxMm
  };
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function toUm(n, { allowZero = false, allowNegative = false } = {}) {
  if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 100000) {
    throw new RangeError('Expected finite mm coordinate');
  }
  if (!allowNegative && (allowZero ? n < 0 : n <= 0)) {
    throw new RangeError('Expected positive mm dimension');
  }
  const u = Math.round(n * 1000);
  if (Math.abs(n * 1000 - u) > 1e-6) {
    throw new RangeError('Expected at most three decimal places in mm');
  }
  return u;
}

function toVecUm(v) {
  if (!Array.isArray(v) || v.length !== 3) {
    throw new TypeError('Expected 3D vector');
  }
  return [
    toUm(v[0], { allowZero: true, allowNegative: true }),
    toUm(v[1], { allowZero: true, allowNegative: true }),
    toUm(v[2], { allowZero: true, allowNegative: true })
  ];
}

function fromVecUm(v) {
  return [v[0] / 1000, v[1] / 1000, v[2] / 1000];
}

function near(a, b, eps = COORD_EPS) {
  return typeof a === 'number' && typeof b === 'number' &&
    Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= eps;
}

function equalVec(a, b, eps = COORD_EPS) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
    a.every((x, i) => near(x, b[i], eps));
}

function isCardinalUnit(v) {
  if (!Array.isArray(v) || v.length !== 3) return false;
  let nonZero = 0;
  for (const c of v) {
    if (c === 1 || c === -1) nonZero++;
    else if (c !== 0) return false;
  }
  return nonZero === 1;
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function validateOrthonormalRightHanded(localX, localY, localZ) {
  if (!isCardinalUnit(localX) || !isCardinalUnit(localY) || !isCardinalUnit(localZ)) {
    return false;
  }
  const expectedX = cross(localY, localZ);
  return dot(localX, localY) === 0 &&
    dot(localY, localZ) === 0 &&
    dot(localZ, localX) === 0 &&
    expectedX[0] === localX[0] &&
    expectedX[1] === localX[1] &&
    expectedX[2] === localX[2];
}

function projectPanelBoundsUm({
  blockOriginUm,
  panelOriginUm,
  localX,
  localY,
  localZ,
  widthUm,
  heightUm,
  coreUm,
  frontVeneerUm,
  backVeneerUm
}) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const lx of [0, widthUm]) {
    for (const ly of [0, heightUm]) {
      for (const lz of [-backVeneerUm, coreUm + frontVeneerUm]) {
        for (let axis = 0; axis < 3; axis++) {
          const coord = blockOriginUm[axis] + panelOriginUm[axis] +
            lx * localX[axis] + ly * localY[axis] + lz * localZ[axis];
          if (coord < min[axis]) min[axis] = coord;
          if (coord > max[axis]) max[axis] = coord;
        }
      }
    }
  }
  return { min, max };
}

function boxesOverlapStrictly(aMin, aMax, bMin, bMax) {
  const overlap = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const lo = Math.max(aMin[k], bMin[k]);
    const hi = Math.min(aMax[k], bMax[k]);
    overlap[k] = hi - lo;
    if (overlap[k] <= OVERLAP_EPS) return null;
  }
  return overlap;
}

function normalizeBandConfig(frontEdgeBand) {
  if (frontEdgeBand === null || frontEdgeBand === false) return null;
  const cfg = frontEdgeBand === undefined ? {} : frontEdgeBand;
  check(cfg && typeof cfg === 'object' && !Array.isArray(cfg), 'Invalid frontEdgeBand option');
  const thicknessUm = toUm(cfg.thicknessMm ?? 1, { allowZero: false });
  const material = typeof cfg.material === 'string' && cfg.material.trim().length > 0
    ? cfg.material : 'LAB PVC 1';
  const sign = typeof cfg.sign === 'string' && cfg.sign.trim().length > 0
    ? cfg.sign : 'E1';
  const clipPanel = cfg.clipPanel !== undefined ? Boolean(cfg.clipPanel) : true;
  return {
    thicknessMm: thicknessUm / 1000,
    material,
    sign,
    clipPanel
  };
}

function normalizeVeneerConfig(veneer) {
  if (veneer === null || veneer === undefined || veneer === false) return null;
  check(veneer && typeof veneer === 'object' && !Array.isArray(veneer), 'Invalid veneer option');
  let policy;
  if (veneer.faceVisibility!==undefined) {
    const faces=visibleVeneer(veneer);
    for (const k of ['frontMm','backMm']) check(veneer[k]===undefined || veneer[k]===faces[k],
      'Veneer conflicts with face visibility or hidden face consent');
    if (veneer.edgeMaterial!==undefined) check(typeof veneer.edgeMaterial==='string' && veneer.edgeMaterial.trim(),
      'Invalid veneer edge material');
    policy={faceVisibility:{...veneer.faceVisibility},veneerHiddenFacesApproved:veneer.veneerHiddenFacesApproved??false,
      ...(veneer.edgeMaterial===undefined?{}:{edgeMaterial:veneer.edgeMaterial})};
    veneer={...veneer,...faces};
  } else check(veneer.veneerHiddenFacesApproved===undefined,'Missing veneer visibility');
  const frontUm = toUm(veneer.frontMm ?? 0, { allowZero: true });
  const backUm = toUm(veneer.backMm ?? 0, { allowZero: true });
  check(frontUm > 0 || backUm > 0, 'Veneer option requires at least one positive face thickness');
  const material = typeof veneer.material === 'string' && veneer.material.trim().length > 0
    ? veneer.material : 'Шпон тестовый 0,5 мм\rLAB-VENEER05';
  const materialWidthUm = toUm(veneer.materialWidthMm ?? 0, { allowZero: true });
  const textureOrientation = veneer.textureOrientation ?? 0;
  check(Number.isInteger(textureOrientation) && textureOrientation >= 0 && textureOrientation <= 2,
    'Invalid veneer textureOrientation');
  return {
    policy,frontUm,
    backUm,
    frontMm: frontUm / 1000,
    backMm: backUm / 1000,
    material,
    materialWidthMm: materialWidthUm / 1000,
    textureOrientation
  };
}

function defaultMaterialName(coreMm) {
  if (coreMm === 16) return 'МДФ тестовый 16 мм\rLAB-MDF16';
  return `МДФ ${coreMm} мм\rDRAFT-MDF${String(coreMm).replace('.', '_')}`;
}

// Order on each face is significant. The first entry is adjacent to the core.
function faceLayers(layers) {
  check(Array.isArray(layers) && layers.length > 0 && layers.length <= 8, 'Invalid face layer list');
  return layers.map(layer => {
    check(layer && [0,1].includes(layer.side) && typeof layer.material === 'string' &&
      layer.material.trim() && layer.material.length <= 512 && !/[\n\0]/.test(layer.material) &&
      [0,1,2].includes(layer.textureOrientation) &&
      Object.keys(layer).every(k=>['side','material','thicknessMm','textureOrientation'].includes(k)),
      'Invalid face layer');
    const thicknessMm = toUm(layer.thicknessMm) / 1000;
    return {...layer, thicknessMm, isFront: layer.side===0, materialWidthMm:0};
  });
}

function normalizeMitreCutsInput(rawCuts) {
  if (rawCuts === undefined || rawCuts === null) return new Map();
  check(Array.isArray(rawCuts) && rawCuts.length <= 256, 'Invalid mitreCuts list');
  const byPanel = new Map();
  for (const c of rawCuts) {
    check(c && typeof c === 'object' && !Array.isArray(c), 'Invalid mitre cut entry');
    const keys = Object.keys(c);
    check(keys.every(k => ['panelId', 'axis', 'max', 'high', 'name', 'sign', 'mirrorGroup'].includes(k)),
      'Unexpected mitre cut field');
    check(typeof c.panelId === 'string' && c.panelId.trim().length > 0, 'Invalid mitre cut panelId');
    check((c.axis === 0 || c.axis === 1) && typeof c.max === 'boolean' && typeof c.high === 'boolean',
      'Invalid mitre cut geometry on ' + c.panelId);
    const name = c.name === undefined ? 'Запил 45°' : c.name;
    const sign = c.sign === undefined ? (c.high ? 'M45H' : 'M45L') : c.sign;
    check(typeof name === 'string' && name.trim().length > 0 && typeof sign === 'string' && sign.trim().length > 0,
      'Invalid mitre cut name or sign');
    if (c.mirrorGroup !== undefined) {
      check(typeof c.mirrorGroup === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(c.mirrorGroup),
        'Invalid mitre mirrorGroup');
    }
    const list = byPanel.get(c.panelId) ?? [];
    check(!list.some(prev => prev.axis === c.axis && prev.max === c.max),
      'Duplicate mitre cut on same edge: ' + c.panelId);
    list.push({
      axis: c.axis,
      max: c.max,
      high: c.high,
      name,
      sign,
      ...(c.mirrorGroup !== undefined ? { mirrorGroup: c.mirrorGroup } : {})
    });
    byPanel.set(c.panelId, list);
  }
  return byPanel;
}

function normalizePanelCurvesInput(rawCurves) {
  if (rawCurves === undefined || rawCurves === null) return new Map();
  check(Array.isArray(rawCurves) && rawCurves.length <= 64, 'Invalid panelCurves list');
  const byPanel = new Map();
  for (const c of rawCurves) {
    check(c && typeof c === 'object' && !Array.isArray(c), 'Invalid panel curve entry');
    const keys = Object.keys(c);
    check(keys.every(k => ['panelId', 'kind', 'radiusMm', 'ccw', 'direction'].includes(k)),
      'Unexpected panel curve field');
    check(typeof c.panelId === 'string' && c.panelId.trim().length > 0, 'Invalid panel curve panelId');
    check(!byPanel.has(c.panelId), 'Duplicate panel curve on ' + c.panelId);
    check(c.kind === 'bend' || c.kind === 'round', 'Unsupported panel curve kind on ' + c.panelId);
    const radiusUm = toUm(c.radiusMm, { allowZero: false });
    if (c.kind === 'bend') {
      const ccw = c.ccw === undefined ? true : c.ccw;
      const direction = c.direction === undefined ? 0 : c.direction;
      check(typeof ccw === 'boolean' && direction === 0, 'Invalid bend curve options on ' + c.panelId);
      byPanel.set(c.panelId, { kind: 'bend', radiusMm: radiusUm / 1000, ccw, direction });
    } else {
      check(c.ccw === undefined && c.direction === undefined, 'Unexpected bend option on round curve ' + c.panelId);
      byPanel.set(c.panelId, { kind: 'round', radiusMm: radiusUm / 1000 });
    }
  }
  return byPanel;
}

function validateGeneralPanelCurve(p, curve) {
  check(curve && typeof curve === 'object' && !Array.isArray(curve), 'Invalid panel curve');
  const allowedKeys = curve.kind === 'bend'
    ? ['id', 'kind', 'widthMm', 'heightMm', 'thicknessMm', 'radiusMm', 'ccw', 'direction']
    : ['id', 'kind', 'widthMm', 'heightMm', 'thicknessMm', 'radiusMm'];
  check(Object.keys(curve).every(k => allowedKeys.includes(k)), 'Unexpected panel curve field in recipe');
  check(curve.id === p.panelId && (curve.kind === 'bend' || curve.kind === 'round'), 'Invalid panel curve identity or kind');
  check(near(curve.widthMm, p.faceSizeMm[0]) && near(curve.heightMm, p.faceSizeMm[1]) &&
    near(curve.thicknessMm, p.coreThicknessMm), 'Panel curve dimensions mismatch');
  check(Number.isFinite(curve.radiusMm) && curve.radiusMm >= 1 && curve.radiusMm <= 10000, 'Invalid panel curve radius');
  if (curve.kind === 'bend') {
    check(curve.radiusMm > curve.thicknessMm && curve.widthMm / curve.radiusMm < Math.PI &&
      typeof curve.ccw === 'boolean' && curve.direction === 0, 'Invalid bend curve geometry');
  } else {
    check(curve.radiusMm < Math.min(curve.widthMm, curve.heightMm), 'Round fillet radius exceeds panel dimensions');
  }
  check(p.panelId !== 'back', 'Curved rear panel is not supported');
  check(!p.mitreCuts?.length && !p.bands?.length && !p.plastics?.length,
    'Curved panel cannot combine mitre cuts, edge bands or face layers');
}

function cutHitsFrontEdge(raw, cut, frontPlusZ = false) {
  // Check whether the edge defined by (cut.axis, cut.max) lies on raw.frontPlaneZ.
  const zAxis = cut.axis === 0 ? raw.localX[2] : raw.localY[2];
  if (zAxis === 0) return false;
  const spanZ = cut.axis === 0 ? raw.localY[2] : raw.localX[2];
  if (spanZ !== 0) return false;
  // Front edge is at smaller world Z when frontFacing='-Z', larger world Z when frontFacing='+Z'.
  return frontPlusZ ? (zAxis > 0 ? cut.max : !cut.max) : (zAxis > 0 ? !cut.max : cut.max);
}

function ownerOriginFromWorldBoundsUm(blockOriginUm, worldMinUm, worldMaxUm, localX, localY, localZ) {
  const axes = [localX, localY, localZ];
  return [0, 1, 2].map(k => {
    const vec = axes.find(a => a[k] !== 0);
    return (vec[k] > 0 ? worldMinUm[k] : worldMaxUm[k]) - blockOriginUm[k];
  });
}

function mirrorFittingToFrontPlusZ(f, depthMm) {
  const flipZ = z => Math.round((depthMm - z) * 1000) / 1000;
  return {
    ...f,
    position: [f.position[0], f.position[1], flipZ(f.position[2])],
    ...(f.kind === 'runner' && f.datumMode === 'box'
      ? { rotate180Y: f.rotate180Y !== true }
      : {}),
    bores: f.bores.map(b => ({
      ...b,
      at: [b.at[0], b.at[1], flipZ(b.at[2])],
      axis: [b.axis[0], b.axis[1], b.axis[2] === 0 ? 0 : -b.axis[2]]
    }))
  };
}

function buildMirroredBevelPairs(assemblies) {
  const groups = new Map();
  for (const asm of assemblies) {
    for (const p of asm.panels) {
      if (!p.mitreCuts?.length) continue;
      for (const cut of p.mitreCuts) {
        if (!cut.mirrorGroup) continue;
        const list = groups.get(cut.mirrorGroup) ?? [];
        list.push({ panel: p, bevelHigh: cut.high });
        groups.set(cut.mirrorGroup, list);
      }
    }
  }
  const pairs = [];
  for (const [groupId, items] of groups) {
    check(items.length === 2, `Mirrored bevel group ${groupId} must have exactly two opposite panels`);
    const [a, b] = items;
    check(a.panel.identity !== b.panel.identity && a.bevelHigh !== b.bevelHigh,
      `Mirrored bevel group ${groupId} requires two distinct panels with opposite bevel sides`);
    check(equalVec(a.panel.faceSizeMm, b.panel.faceSizeMm),
      `Mirrored bevel group ${groupId} panels must share identical finished dimensions`);
    check(a.panel.frontFace !== b.panel.frontFace,
      `Mirrored bevel group ${groupId} panels must have distinct frontFace`);
    pairs.push({
      groupId,
      first: { id: a.panel.identity, bevelHigh: a.bevelHigh, frontFace: a.panel.frontFace },
      second: { id: b.panel.identity, bevelHigh: b.bevelHigh, frontFace: b.panel.frontFace }
    });
  }
  return pairs;
}

function hasEquipment(spec) {
  return !!(spec?.ledChannels || spec?.ledDrivers || spec?.wardrobeRails || spec?.sections?.some(s=>s.wardrobeRails));
}

function hasKitchenMotion({spec}) {
  return !!(spec?.gola || spec?.dishwasher || spec?.applianceStack || spec?.top || hasEquipment(spec));
}

function hasLift({spec}) {
  return spec?.doors?.mode === 'overlay-lift' || spec?.sections?.some(s => s.doors?.mode === 'overlay-lift');
}

// A configuration override must not erase a measured ceiling or reduce the
// surveyed pull envelope. Retain these inputs for readback even without playback.
function liftMotionInputs(plan, cfg, animated, room, ceilingYMm) {
  const measured = plan.kinematics;
  const settings = {...measured, ...cfg};
  const projections = [measured?.handleProjectionMm, cfg.handleProjectionMm].filter(n => n !== undefined);
  const maxima = [measured?.doorMaxAngleDeg, cfg.doorMaxAngleDeg].filter(n => n !== undefined);
  check(maxima.every(n => Number.isFinite(n) && n >= 1 && n <= 180) &&
    projections.every(n => Number.isFinite(n) && n >= 0), 'Invalid lift clearance inputs');
  const limits = new Map();
  for (const source of [measured, cfg]) {
    const stops = source?.doorLimiters;
    if (stops === undefined) continue;
    check(stops && typeof stops === 'object' && !Array.isArray(stops), 'Invalid lift doorLimiters');
    for (const [id,stop] of Object.entries(stops)) {
      check(Number.isFinite(stop) && stop >= 1 && stop <= 180, 'Invalid lift limiter on ' + id);
      limits.set(id,Math.min(limits.get(id) ?? 180,stop));
    }
  }
  const inputs = {
    animated,
    ...(ceilingYMm===undefined ? {} : {ceilingYMm}),
    handleProjectionMm: Math.max(0,...projections),
    doorMaxAngleDeg: maxima.length ? Math.min(...maxima) : 110,
    doorLimiters: Object.fromEntries(limits),
    enforce: measured?.enforce === true || cfg.enforce === true
  };
  if (measured?.hingeKinematics!==undefined && cfg.hingeKinematics!==undefined)
    check(sameRecordValue(measured.hingeKinematics,cfg.hingeKinematics),'Conflicting hingeKinematics');
  if (settings.hingeKinematics!==undefined) inputs.hingeKinematics=settings.hingeKinematics;
  for (const key of ['stepDeg','travelStepMm']) {
    if (settings[key] !== undefined) inputs[key] = settings[key];
  }
  // A caller can add external movers or obstacles. An identical survey
  // entry may be repeated, but never replaced by another box with its ID.
  for (const key of ['extraDoors','drawers','obstacles']) {
    const items = new Map();
    for (const source of [measured,cfg,room]) {
      const rows = source?.[key];
      if (rows === undefined) continue;
      check(Array.isArray(rows) && rows.length <= 50000, 'Invalid lift ' + key);
      const seen = new Set();
      for (const row of rows) {
        check(!seen.has(row.id) && (!items.has(row.id) || sameRecordValue(items.get(row.id),row)),
          'Duplicate or inconsistent lift ' + key + ' id: ' + row.id);
        seen.add(row.id);
        items.set(row.id,row);
      }
    }
    if (items.size) inputs[key] = Array.from(items.values());
  }
  return inputs;
}

// Coverage, design conflicts and shop compliance are distinct from native acceptance.
export function measuredVerdict(plan, compliance, kinematics, recipe) {
  const zones = (plan.zones ?? [
    ...(plan.transfer ?? []).map(({id}) => ({id, status:'planned'})),
    ...(plan.unresolved ?? []).map(id => ({id, status:'unresolved'}))
  ]).map(({id, status}) => ({id, status, issues:[]}));
  const issues = [];
  for (const issue of compliance.physicalGapIssues ?? []) {
    issues.push(issue);
    zones.find(z => issue.id.startsWith(z.id+'/'))?.issues.push(issue);
  }
  // Retain the existing 2 mm design gate for overlay drawer reveals. Clause
  // 5.2.2 covers inset drawers only and an overlay drawer is not a door.
  for (const {id,spec} of plan.transfer ?? []) {
    for (const compartment of [spec,...(spec?.sections ?? [])]) {
      for (const drawer of compartment?.drawers ?? []) {
        if (drawer.front?.mode !== 'overlay') continue;
        const gapMm = drawer.front.perimeterGapMm ?? 2;
        if (toUm(gapMm, {allowZero:true}) <= 2000) continue;
        const issue = {code:'OVERLAY_DRAWER_REVEAL_EXCEEDED',ids:[id + '/' + drawer.id + '-facade'],
          gapMm,limitMm:2};
        issues.push(issue);
        zones.find(z => z.id === id)?.issues.push(issue);
      }
    }
  }
  for (const c of plan.constraints ?? []) {
    if (!['outsideRange','overrun','unallocated','datumUnknown','assumed'].includes(c.status)) continue;
    const issue = {code:c.status, id:c.id};
    issues.push(issue);
    for (const zone of zones) {
      if (c.id === 'site' || c.id.startsWith(zone.id + '/') || zone.id.startsWith(c.id.split('/check/')[0] + '/')) {
        zone.issues.push(issue);
      }
    }
  }
  for (const conflict of kinematics?.conflicts ?? []) {
    const ids = [conflict.railId,conflict.doorId,conflict.drawerId,conflict.firstDrawerId,conflict.secondDrawerId,
      conflict.firstDoorId,conflict.secondDoorId,conflict.obstacleId,...(conflict.additionalObstacleIds??[])].filter(Boolean);
    const issue = {code:conflict.kind, ids};
    if (conflict.liftDoorId) issue.liftDoorId=conflict.liftDoorId;
    if (plan.corner || plan.transfer?.some(hasLift) || kinematics.hingeClearances)
      for (const key of ['maxSafeDoorLimiterDeg','maxSafeSymmetricLimiterDeg'])
      if (Number.isFinite(conflict[key])) issue[key]=conflict[key];
    issues.push(issue);
    for (const zone of zones) {
      if (ids.some(id => id.startsWith(zone.id + '/'))) zone.issues.push(issue);
    }
  }
  const installation=installationSummary(recipe);
  const ceilingYMm=(recipe?.liftMotion??recipe?.kitchenMotion??recipe?.roomMotion)?.ceilingYMm;
  for (const issue of [...installationIssues(recipe),...(compliance.craftEngineering?.issues??[]),
    ...(compliance.craftEngineering?[]:compliance.machining?.issues??[])]) {
    issues.push(issue);
    for (const zone of zones) if (issue.id===zone.id || issue.id?.startsWith(zone.id+'/')) zone.issues.push(issue);
  }
  const partial = zones.some(z => z.status === 'previewOnly' || z.status === 'unresolved');
  const blocked = issues.length > 0 || kinematics?.ok === false;
  const ok = !blocked && !partial && compliance.ok === true;
  return {ok, status:blocked || !compliance.ok ? 'blocked' : partial ? 'partial' : 'complete',
    partial, zones, issues, ...(installation?{installation}:{}), ...(ceilingYMm===undefined?{}:{ceilingYMm}),
    complianceOk:compliance.ok, kinematicsOk:kinematics?.ok ?? null};
}

function installationSummary(recipe) {
  const room=recipe?.roomEnvelope, delivery=recipe?.deliveryAndErection;
  if (room || delivery) return {roomOk:room?.ok??null,deliveryVerdict:delivery?.verdict??null,
    warningCount:delivery?.warnings.length??0};
}

function installationIssues(recipe) {
  return ['roomEnvelope','deliveryAndErection'].flatMap(check=>
    (recipe?.[check]?.issues??[]).map(i=>({...i,check})));
}

export function installationRequirements(entry) {
  return {...(entry.kitchenUse==='wall'?{kitchenUse:'wall'}:{}),
    ...(entry.shadowGap!==undefined?{shadowGap:entry.shadowGap}:{}),
    ...(entry.liftOffClearanceMm!==undefined?{liftOffClearanceMm:entry.liftOffClearanceMm}:{})};
}

// Absolute Y elevations share one datum. The route's clear height is a
// separate constraint and is never an input to the room or opening sweep.
function ceilingLimits(sources) {
  const values=Object.values(sources);
  check(values.every(n=>Number.isFinite(n) && n>0),'Invalid ceiling elevation');
  const external=[sources.site,sources.measured,sources.options].filter(n=>n!==undefined);
  return {siteCeilingYMm:external.length?Math.min(...external):undefined,
    ceilingYMm:values.length?Math.min(...values):undefined};
}

// A total width reduction and the symmetric clearance are recorded together.
// The nominal transfer remains unchanged. Trim finished shelves only once.
export function validateShelfDetails(details) {
  const rows=new Map();
  if (details===undefined) return rows;
  check(Array.isArray(details) && details.length>0 && details.length<=MAX_TOTAL_PANELS,'Invalid shelf details');
  for (const row of details) {
    check(row && Object.keys(row).every(k=>['identity','source','sideGapMm','totalDeductionMm','edgesMm'].includes(k)) &&
      typeof row.identity==='string' && row.identity.length>0 && !rows.has(row.identity) &&
      ['project','shop','catalog'].includes(row.source),'Missing source, invalid or duplicate shelf detail');
    const side=toUm(row.sideGapMm,{allowZero:true});
    check(toUm(row.totalDeductionMm,{allowZero:true})===2*side,'Shelf total deduction must equal both side gaps');
    if (row.edgesMm!==undefined) {
      const e=row.edgesMm;
      check(e && Object.keys(e).length===4 &&
        ['left','right','front','rear'].every(k=>[.4,.8,1,2].includes(e[k])),'Expected four shelf edge gauges');
    }
    rows.set(row.identity,row);
  }
  return rows;
}

function checkDisplayName(name) {
  check(typeof name === 'string' && name.length > 0 && name.length <= 64 && name === name.trim() &&
    !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name), 'Invalid measured displayName');
}

function displayOverrides(entries = {}) {
  check(entries && typeof entries === 'object' && !Array.isArray(entries) &&
    [Object.prototype,null].includes(Object.getPrototypeOf(entries)), 'Expected a displayName map');
  const names = new Map(Object.entries(entries));
  for (const name of names.values()) checkDisplayName(name);
  return names;
}

function russianPanelName(panel, spec) {
  const {panelId,role,hingeSide,shelfRole,sectionId} = panel;
  let name = panelRoleLabel(panelId,role,hingeSide);
  if (role === 'top') name = 'Крыша';
  if (role === 'door') name = {left:'Дверь левая',right:'Дверь правая',top:'Дверь подъёмная'}[hingeSide];
  if (shelfRole === 'removable') name = 'Полка съёмная';
  if (['shelf','partition','appliance-support','stack-back'].includes(role))
    name += ' ' + panelId.split('-').at(-1);
  const section = spec?.sections?.findIndex(s => s.id === sectionId);
  if (sectionId && section >= 0) name += ' · секция ' + (section+1);
  return name;
}

export function compileMeasuredDraftRecipe(plan, options = {}) {
  check(plan && typeof plan === 'object', 'Expected planMeasured output');
  check(typeof plan.source === 'string' && plan.source.trim().length > 0, 'Missing measured plan source');
  check(Number.isFinite(plan.width) && plan.width > 0 &&
    Number.isFinite(plan.height) && plan.height > 0 &&
    Number.isFinite(plan.depth) && plan.depth > 0, 'Invalid project overall dimensions');
  check(Array.isArray(plan.transfer) && plan.transfer.length > 0 && plan.transfer.length <= MAX_ASSEMBLIES,
    'Measured plan must contain at least one cabinet assembly in transfer');

  const projectId = options.projectId ?? ('measured-' + '0'.repeat(32));
  check(typeof projectId === 'string' && /^measured-[a-f0-9]{32}$/.test(projectId),
    'projectId must match measured-<32 hex chars>');

  const designationPrefix = options.designationPrefix ?? 'MD';
  check(options.displayNames === undefined || options.displayNames === 'ru', 'Expected displayNames: ru');
  const russian = options.displayNames === 'ru';
  const panelNames = displayOverrides(options.displayNameByPanel);
  const assemblyNames = displayOverrides(options.displayNameByAssembly);
  const materials = options.materialByPanel;
  const unusedMaterials = new Set();
  if (materials !== undefined) {
    check(materials && typeof materials === 'object' && !Array.isArray(materials) &&
      options.materialName === undefined, 'Use either a complete panel material map or one material');
    for (const key of Object.keys(materials)) unusedMaterials.add(key);
  }
  check(typeof designationPrefix === 'string' && /^[A-Z][A-Z0-9_-]{0,15}$/.test(designationPrefix),
    'Invalid designationPrefix');

  const craft=plan.craft;
  const appliedDefaults=craft?[...plan.appliedDefaults]:undefined;
  if (options.preset!==undefined || options.shopProfile?.preset!==undefined)
    check(craft && (options.preset===undefined || options.preset===(craft.preset??'standard-rf')),'Apply preset in planMeasured before compilation');
  if (craft && options.shopProfile!=null)
    check(sameRecordValue(craft.profile,craftProfile(options.shopProfile)),'Craft profile changed after planning');
  const defaultShelfGapUm = toUm(options.removableShelfSideGapMm ?? craft?.profile.shelfPolicy?.sideGapMm ?? 0, { allowZero: true });
  const details=validateShelfDetails(plan.shelfDetails);
  const defaultBand = normalizeBandConfig(options.frontEdgeBand);
  const customVeneers=options.veneerByPanel;
  check(customVeneers===undefined || customVeneers && typeof customVeneers==='object' &&
    !Array.isArray(customVeneers) && Object.keys(customVeneers).length>0,'Invalid panel veneer map');
  const pendingVeneers=new Set(Object.keys(customVeneers??{}));
  const bodyVeneer = normalizeVeneerConfig(options.veneer);
  const doorVeneer = options.doorVeneer === undefined ? bodyVeneer : normalizeVeneerConfig(options.doorVeneer);
  const drawerVeneer = options.drawerVeneer === undefined ? null : normalizeVeneerConfig(options.drawerVeneer);
  const shopProfile = craft?.profile ?? options.shopProfile ?? null;
  const spacing=hingeSpacing(shopProfile,craft?.preset);
  const glassShelves=glassShelfIds(plan);
  const roles=resolveShelfRoles(plan.shelfRoles,craft?.profile.shelfPolicy?.beam?.fixedShelfIds);
  check(craft || shopProfile?.shelfPolicy?.beam===undefined,'Shelf beam policy requires a craft preset');
  const machining=shopProfile?.machiningPolicy;
  if (machining!==undefined) craftProfile({machiningPolicy:machining,
    ...(shopProfile.minWebMm===undefined?{}:{minWebMm:shopProfile.minWebMm})});
  const allowedCores = Array.isArray(shopProfile?.allowedCoreThicknessesMm)
    ? shopProfile.allowedCoreThicknessesMm : null;
  // liftMotionInputs merges the measured survey once, even without overrides.
  const kCfg = options.kinematics ?? {};
  const frontFacing = options.frontFacing ?? plan.frontFacing ?? DEFAULT_FRONT_FACING;
  check(frontFacing === '-Z' || frontFacing === '+Z', 'frontFacing must be "-Z" or "+Z"');
  if (plan.roomEnvelope) check(!plan.frontFacing || frontFacing===plan.frontFacing,'Room orientation differs from survey');
  const room=plan.roomEnvelope && roomMotionInputs(plan.roomEnvelope,plan.depth,frontFacing,!!plan.corner);
  const ceilingSourcesYMm=Object.fromEntries(Object.entries({
    site:plan.ceilingYMm,measured:plan.kinematics?.ceilingYMm,options:options.kinematics?.ceilingYMm,
    room:room?.ceilingYMm
  }).filter(([,value])=>value!==undefined));
  const {siteCeilingYMm,ceilingYMm}=ceilingLimits(ceilingSourcesYMm);
  const comparePanelNames = options.comparePanelNames !== undefined ? Boolean(options.comparePanelNames) : true;
  const lifts = plan.transfer.some(hasLift);
  const kitchen=plan.transfer.some(hasKitchenMotion) || (!plan.roomEnvelope &&
    (ceilingYMm!==undefined ||
      (plan.corner && (plan.kinematics?.handleProjectionMm || kCfg.handleProjectionMm))));
  const animateOpenings = options.animateOpenings === true || kCfg?.nativeAnimation === true ||
    plan.kinematics?.nativeAnimation === true;
  const hinges=plan.kinematics?.hingeKinematics!==undefined || kCfg.hingeKinematics!==undefined;
  const motionInputs = lifts || kitchen || plan.roomEnvelope || hinges || plan.kinematics
    ? liftMotionInputs(plan,kCfg,animateOpenings,room,ceilingYMm) : kCfg;
  const frontPlusZ = frontFacing === '+Z';
  const corner=plan.corner;
  if (corner) check(frontFacing===plan.frontFacing && !plan.fittings?.length,
    'Corner orientation and bindings must match the survey');

  const assemblies = [];
  const seenAssemblyIds = new Set();
  const seenIdentities = new Set();
  const seenDesignations = new Set();
  const allWorldBoxes = [];
  const installedDimensions=[];
  const extraPanelsForShop = [];
  const extraShelvesForShop = [];
  const extraRemovableShelvesForShop = [];

  const mitreCutsByPanel = normalizeMitreCutsInput(options.mitreCuts ?? plan.mitreCuts);
  const consumedMitrePanels = new Set();
  const panelCurvesByPanel = normalizePanelCurvesInput(options.panelCurves ?? plan.panelCurves);
  const consumedCurvePanels = new Set();

  let totalPanels = 0;
  let totalBands = 0;
  let totalBandLengthUm = 0;
  let totalVeneers = 0;
  let totalMitreCuts = 0;
  let totalGrooves = 0;
  let totalCurvedPanels = 0;
  let totalAnimatedBlocks = 0;

  for (const [asmIndex, entry] of plan.transfer.entries()) {
    const projectDepthUm = toUm(corner?corner[entry.wing].depthMm:plan.depth);
    check(entry && typeof entry.id === 'string' && entry.id.trim().length > 0, 'Invalid assembly transfer entry');
    check(!seenAssemblyIds.has(entry.id), `Duplicate assembly id: ${entry.id}`);
    seenAssemblyIds.add(entry.id);

    const layout = entry.layout;
    check(layout && Array.isArray(layout.placements) && layout.placements.length > 0,
      `Assembly ${entry.id} has no panel placements`);
    const rawBlockOriginUm = toVecUm(layout.blockOriginMm);
    const blockOriginUm = frontPlusZ
      ? [
          rawBlockOriginUm[0],
          rawBlockOriginUm[1],
          projectDepthUm - rawBlockOriginUm[2] - toUm(entry.spec.depthMm, { allowZero: false })
        ]
      : rawBlockOriginUm;
    const blockOriginMm = fromVecUm(blockOriginUm);
    const blockName = `Measured ${entry.id}`;

    const panels = [];
    const slots = drawerSlots(entry.spec);
    const seenPanelIds = new Set();

    for (const raw of layout.placements) {
      check(raw && typeof raw.panelId === 'string' && raw.panelId.trim().length > 0,
        `Invalid panelId in assembly ${entry.id}`);
      check(!seenPanelIds.has(raw.panelId), `Duplicate panelId ${raw.panelId} in ${entry.id}`);
      seenPanelIds.add(raw.panelId);
      check(validateOrthonormalRightHanded(raw.localX, raw.localY, raw.localZ),
        `Invalid panel local basis on ${entry.id}/${raw.panelId}`);

      let faceSizeUm = toVecUm(raw.faceSizeMm);
      check(faceSizeUm[0] > 0 && faceSizeUm[1] > 0 && faceSizeUm[2] > 0,
        `Non-positive panel size on ${entry.id}/${raw.panelId}`);
      let ownerOriginUm = toVecUm(raw.ownerOriginMm);
      let worldMinUm = toVecUm(raw.worldMinMm);
      let worldMaxUm = toVecUm(raw.worldMaxMm);
      let frontPlaneUm = toUm(raw.frontPlaneZ, { allowZero: true, allowNegative: true });

      const part = decodePanelSlot(raw.panelId, slots);
      if (raw.role !== undefined) {
        check(['role','drawerId','sectionId','hingeSide'].every(key => raw[key] === part[key]) &&
          (!raw.role.startsWith('drawer-') || slots.has(raw.panelId)),
          'Inconsistent transfer role or owner on ' + raw.panelId);
      }
      const identity = `${entry.id}/${raw.panelId}`;
      const shelfRole=part.role==='shelf'?(roles.get(identity)??'removable'):undefined;
      const isRemovableShelf = shelfRole==='removable';
      const detail=details.get(identity);
      check(!detail || isRemovableShelf &&
        (options.removableShelfSideGapMm===undefined || options.removableShelfSideGapMm===detail.sideGapMm),
        'Conflicting removable shelf detail on '+identity);
      const shelfGapUm=detail?toUm(detail.sideGapMm,{allowZero:true}):defaultShelfGapUm;
      let appliedSideGapMm = 0;
      if (isRemovableShelf && shelfGapUm > 0) {
        check(raw.localX[0] === 1 && raw.localX[1] === 0 && raw.localX[2] === 0,
          `Removable shelf ${entry.id}/${raw.panelId} must span along +X`);
        const trimmedWidthUm = faceSizeUm[0] - 2 * shelfGapUm;
        check(trimmedWidthUm > 0,
          `removableShelfSideGapMm leaves non-positive width on ${entry.id}/${raw.panelId}`);
        faceSizeUm = [trimmedWidthUm, faceSizeUm[1], faceSizeUm[2]];
        ownerOriginUm = [ownerOriginUm[0] + shelfGapUm, ownerOriginUm[1], ownerOriginUm[2]];
        worldMinUm = [worldMinUm[0] + shelfGapUm, worldMinUm[1], worldMinUm[2]];
        worldMaxUm = [worldMaxUm[0] - shelfGapUm, worldMaxUm[1], worldMaxUm[2]];
        appliedSideGapMm = shelfGapUm / 1000;
      }

      if (frontPlusZ) {
        const minZB = projectDepthUm - worldMaxUm[2];
        const maxZB = projectDepthUm - worldMinUm[2];
        worldMinUm = [worldMinUm[0], worldMinUm[1], minZB];
        worldMaxUm = [worldMaxUm[0], worldMaxUm[1], maxZB];
        frontPlaneUm = projectDepthUm - frontPlaneUm;
        ownerOriginUm = ownerOriginFromWorldBoundsUm(
          blockOriginUm, worldMinUm, worldMaxUm, raw.localX, raw.localY, raw.localZ
        );
      }

      const finishedUm = faceSizeUm[2];
      const isDoor = part.role === 'door';
      const isDrawerFacade = ['drawer-facade','dishwasher-facade'].includes(part.role);
      const isDrawerBottom = part.role === 'drawer-bottom';
      const isDrawerBox = part.role.startsWith('drawer-') && !isDrawerFacade;
      const baseVeneer = raw.panelId === 'back' ? null : bodyVeneer;
      const custom=pendingVeneers.delete(identity);
      if (custom) check(customVeneers[identity]?.faceVisibility && raw.panelId!=='back',
        'Expected panel veneer visibility');
      const veneerCfg = custom ? normalizeVeneerConfig(customVeneers[identity]) : (isDoor || isDrawerFacade) ? doorVeneer
        : isDrawerBottom ? null
        : isDrawerBox ? drawerVeneer
        : baseVeneer;
      const layerInput = materials?.[identity]?.layers;
      const layers = layerInput === undefined ? null : faceLayers(layerInput);
      check(!layers || (!veneerCfg && raw.panelId !== 'back' && !mitreCutsByPanel.has(identity)),
        'Explicit face layers conflict with veneer, rear or bevel settings');
      const layerSum = side => layers.reduce((sum,l)=>sum+(l.side===side?toUm(l.thicknessMm):0),0);
      const frontVeneerUm = layers ? layerSum(0) : veneerCfg?.frontUm ?? 0;
      const backVeneerUm = layers ? layerSum(1) : veneerCfg?.backUm ?? 0;
      const coreUm = finishedUm - frontVeneerUm - backVeneerUm;
      const veneerPolicy=veneerCfg?.policy;
      if (veneerPolicy) check(coreUm===16000,'Visible veneer requires a 16 mm core on '+identity);
      if (finishedUm===16500 && (isDoor || entry.measuredVeneer || customVeneers || bodyVeneer?.policy))
        check(veneerPolicy,'FRACTIONAL_PACK_UNVERIFIED '+identity);
      check(coreUm > 0,
        `Veneer thickness exceeds finished thickness on ${entry.id}/${raw.panelId}`);

      const thicknessInfo = resolveVeneeredThickness({
        coreMm: coreUm / 1000,
        frontVeneerMm: frontVeneerUm / 1000,
        backVeneerMm: backVeneerUm / 1000,
        allowedCoreThicknessesMm: allowedCores
      });
      check(toUm(thicknessInfo.finishedMm) === finishedUm, 'Veneered finished thickness mismatch');

      // Shift core origin along +localZ by backVeneerUm so that adding back veneer
      // along -localZ and front veneer along +localZ preserves the exact finished envelope.
      const panelOriginUm = [
        ownerOriginUm[0] + backVeneerUm * raw.localZ[0],
        ownerOriginUm[1] + backVeneerUm * raw.localZ[1],
        ownerOriginUm[2] + backVeneerUm * raw.localZ[2]
      ];

      const projected = projectPanelBoundsUm({
        blockOriginUm,
        panelOriginUm,
        localX: raw.localX,
        localY: raw.localY,
        localZ: raw.localZ,
        widthUm: faceSizeUm[0],
        heightUm: faceSizeUm[1],
        coreUm,
        frontVeneerUm,
        backVeneerUm
      });

      check(
        projected.min[0] === worldMinUm[0] && projected.min[1] === worldMinUm[1] && projected.min[2] === worldMinUm[2] &&
        projected.max[0] === worldMaxUm[0] && projected.max[1] === worldMaxUm[1] && projected.max[2] === worldMaxUm[2],
        `Projected finished bounds mismatch on ${entry.id}/${raw.panelId}`
      );

      const rawPanelMitreCuts = mitreCutsByPanel.get(identity) ?? [];
      const panelMitreCuts = frontPlusZ
        ? rawPanelMitreCuts.map(c => {
            const zAxis = c.axis === 0 ? raw.localX[2] : raw.localY[2];
            return zAxis !== 0 ? { ...c, max: !c.max } : c;
          })
        : rawPanelMitreCuts;
      if (panelMitreCuts.length > 0) {
        check(raw.panelId !== 'back', `Mitre cut forbidden on rear panel: ${identity}`);
        consumedMitrePanels.add(identity);
        for (const axis of [0, 1]) {
          const onAxis = panelMitreCuts.filter(c => c.axis === axis);
          if (onAxis.length > 0) {
            check(faceSizeUm[axis] > onAxis.length * finishedUm,
              `Mitre cut exceeds panel extent along axis ${axis} on ${identity}`);
          }
        }
        totalMitreCuts += panelMitreCuts.length;
      }

      const rawCurve = panelCurvesByPanel.get(identity) ?? null;
      let compiledCurve = null;
      if (rawCurve) {
        check(raw.panelId !== 'back', `Panel curve forbidden on rear panel: ${identity}`);
        check(panelMitreCuts.length === 0, `Panel curve cannot combine with mitre cuts: ${identity}`);
        check(!layers && !veneerCfg, `Panel curve cannot combine with face veneers or layers: ${identity}`);
        const wMm = faceSizeUm[0] / 1000;
        const hMm = faceSizeUm[1] / 1000;
        const tMm = thicknessInfo.coreMm;
        if (rawCurve.kind === 'bend') {
          check(rawCurve.radiusMm > tMm && wMm / rawCurve.radiusMm < Math.PI,
            `Invalid bend radius/sweep on ${identity}`);
          compiledCurve = {
            id: raw.panelId,
            kind: 'bend',
            widthMm: wMm,
            heightMm: hMm,
            thicknessMm: tMm,
            radiusMm: rawCurve.radiusMm,
            ccw: rawCurve.ccw,
            direction: rawCurve.direction
          };
        } else {
          check(rawCurve.radiusMm < Math.min(wMm, hMm), `Round fillet radius exceeds panel dimensions on ${identity}`);
          compiledCurve = {
            id: raw.panelId,
            kind: 'round',
            widthMm: wMm,
            heightMm: hMm,
            thicknessMm: tMm,
            radiusMm: rawCurve.radiusMm
          };
        }
        consumedCurvePanels.add(identity);
        totalCurvedPanels++;
      }

      const isVerticalFront = raw.localZ[2] !== 0;
      const frontBevelled = panelMitreCuts.some(c => cutHitsFrontEdge(raw, c, frontPlusZ));
      const glass=glassShelves.has(identity);
      if (glass) check(part.role==='shelf' && !detail?.edgesMm && !options.frontEdgeBand,
        'Glass supports require a shelf without tape on '+identity);
      const finish=glass?{defaultMaterial:'Стекло '+thicknessInfo.coreMm+' мм',band:null,textureOrientation:2}
        :craft && craftPanel(craft,entry.id,part,raw,thicknessInfo.coreMm,options,appliedDefaults);
      if (veneerPolicy && finish && craft?.policies[entry.id][isDoor || isDrawerFacade?'door':'body']!=='enamel')
        finish.defaultMaterial='МДФ 16 мм';
      const rearStock=raw.panelId==='back' && plan.workshopHardware?.mounts?.find(m=>m.assemblyId===entry.id)?.backMaterial;
      if (rearStock && finish) finish.defaultMaterial=rearStock+' '+thicknessInfo.coreMm+' мм';
      const veneerShelf=veneerPolicy && part.role==='shelf' && !detail?.edgesMm &&
        craft?.policies[entry.id].body!=='enamel';
      const bandCfg=veneerShelf?normalizeBandConfig({
        material:veneerPolicy.edgeMaterial??veneerCfg.material,thicknessMm:.5,sign:'V05'
      }):finish?normalizeBandConfig(finish.band):defaultBand;
      const bands = [];
      if (detail?.edgesMm) {
        check(!compiledCurve && !panelMitreCuts.length && raw.localX[0]===1 && Math.abs(raw.localY[2])===1 &&
          (!craft || craft.policies[entry.id].body==='ldsp') && bandCfg,
          'Four shelf tapes require a rectangular LDSP shelf without enamel or a tape exclusion');
        const frontTop=frontPlusZ===(raw.localY[2]===1);
        for (const edge of ['left','right','bottom','top']) {
          const lateral=edge==='left'||edge==='right';
          const side=lateral?edge:(edge==='top')===frontTop?'front':'rear';
          const gauge=detail.edgesMm[side],length=faceSizeUm[lateral?1:0];
          bands.push({...normalizeBandConfig({thicknessMm:gauge,material:'ПВХ '+gauge+' мм',sign:'E'+(gauge*10)}),
            edge,widthMm:thicknessInfo.finishedMm,lengthMm:length/1000});
          totalBands++;
          totalBandLengthUm+=length;
        }
      } else if (bandCfg && (veneerShelf || isDoor || isDrawerFacade)) {
        check(panelMitreCuts.length === 0, `Mitre cut on 4-side banded front requires unbanded edge config: ${identity}`);
        check(!compiledCurve, `Curved front panel requires unbanded edge config: ${identity}`);
        for (const edge of ['left', 'right', 'bottom', 'top']) {
          const bandLengthUm = edge === 'left' || edge === 'right' ? faceSizeUm[1] : faceSizeUm[0];
          bands.push({
            edge,
            material: bandCfg.material,
            thicknessMm: bandCfg.thicknessMm,
            widthMm: thicknessInfo.finishedMm,
            lengthMm: bandLengthUm / 1000,
            clipPanel: bandCfg.clipPanel,
            sign: bandCfg.sign
          });
          totalBands++;
          totalBandLengthUm += bandLengthUm;
        }
      } else if (bandCfg && part.role==='rail-upright') {
        bands.push({...bandCfg,edge:'bottom',widthMm:thicknessInfo.finishedMm,lengthMm:faceSizeUm[0]/1000});
        totalBands++;
        totalBandLengthUm+=faceSizeUm[0];
      } else if (bandCfg && raw.panelId !== 'back' && !isDrawerBox && !isVerticalFront && !frontBevelled && !compiledCurve) {
        const bandLengthUm = raw.localX[2] !== 0 ? faceSizeUm[1] : faceSizeUm[0];
        bands.push({
          edge: 'front',
          material: bandCfg.material,
          thicknessMm: bandCfg.thicknessMm,
          widthMm: thicknessInfo.finishedMm,
          lengthMm: bandLengthUm / 1000,
          clipPanel: bandCfg.clipPanel,
          sign: bandCfg.sign
        });
        totalBands++;
        totalBandLengthUm += bandLengthUm;
      }

      const plastics = layers ?? [];
      totalVeneers += plastics.length;
      if (veneerCfg && veneerCfg.frontUm > 0) {
        plastics.push({
          side: 0,
          isFront: true,
          material: veneerCfg.material,
          thicknessMm: veneerCfg.frontMm,
          materialWidthMm: veneerCfg.materialWidthMm,
          textureOrientation: veneerCfg.textureOrientation
        });
        totalVeneers++;
      }
      if (veneerCfg && veneerCfg.backUm > 0) {
        plastics.push({
          side: 1,
          isFront: false,
          material: veneerCfg.material,
          thicknessMm: veneerCfg.backMm,
          materialWidthMm: veneerCfg.materialWidthMm,
          textureOrientation: veneerCfg.textureOrientation
        });
        totalVeneers++;
      }

      const designation = `${designationPrefix}.${String(asmIndex + 1).padStart(2, '0')}.${raw.panelId}`;
      check(!seenIdentities.has(identity), `Duplicate semantic panel identity: ${identity}`);
      check(!seenDesignations.has(designation), `Duplicate panel designation: ${designation}`);
      seenIdentities.add(identity);
      seenDesignations.add(designation);

      const mirrorCut = panelMitreCuts.find(c => c.mirrorGroup !== undefined);
      const frontFace = mirrorCut ? (mirrorCut.high ? 1 : 0) : 0;

      if (materials) {
        const binding = materials[identity];
        check(unusedMaterials.delete(identity) && binding && binding.coreMm === thicknessInfo.coreMm &&
          typeof binding.material === 'string' && binding.material.trim() && binding.material.length <= 512 &&
          !/[\n\0]/.test(binding.material), 'Missing or invalid material binding for ' + identity);
      }
      const material = materials ? materials[identity].material :
        typeof options.materialName === 'string' && options.materialName.trim().length > 0
        ? options.materialName : finish?.defaultMaterial??defaultMaterialName(thicknessInfo.coreMm);

      const worldMinMm = fromVecUm(worldMinUm);
      const worldMaxMm = fromVecUm(worldMaxUm);

      const panelGrooves = [];
      if (Array.isArray(raw.grooves) && raw.grooves.length > 0) {
        check(raw.panelId !== 'back', `Groove forbidden on rear panel: ${identity}`);
        check(panelMitreCuts.length === 0, `Groove cannot combine with mitre cuts: ${identity}`);
        check(!compiledCurve, `Groove cannot combine with curved panel: ${identity}`);
        check(!layers && !veneerCfg, `Groove cannot combine with face veneers or layers: ${identity}`);
        let middle=0;
        for (const rg of raw.grooves) {
          const role=grooveRole(rg);
          const opId=rg.opId??(role==='countertop'?'countertop-'+rg.name.slice(7):
            role==='gola'?rg.name==='Gola L'?'gola-L':'gola-C'+(++middle):role);
          check((rg.opId===undefined)===(rg.role===undefined) &&
            role===grooveRole({through:rg.through,sign:rg.sign}),'Contradictory machining role on '+identity);
          panelGrooves.push({role,opId,...compilePanelGroove(rg, {
            rear: entry.spec?.back,
            blockOriginUm,
            panelOriginUm,
            localX: raw.localX,
            localY: raw.localY,
            localZ: raw.localZ,
            faceSizeUm,
            finishedUm,
            coreOffsetZMm: thicknessInfo.coreOffsetZMm,
            frontPlusZ,
            projectDepthUm
          })});
          totalGrooves++;
        }
        if (usesOperationSigns(panelGrooves)) for (const g of panelGrooves) g.sign=operationSign(g);
      }

      const panelSpec = {
        panelId: raw.panelId,
        ...part,
        ...(shelfRole?{shelfRole}:{}),
        ...(raw.sharedAssemblyIds?{sharedAssemblyIds:[...raw.sharedAssemblyIds]}:{}),
        ...(isDoor ? {openingAngleDeg:resolveDoorAngleDeg(
          {id:identity, maxAngleDeg:motionInputs.doorMaxAngleDeg}, motionInputs.doorLimiters)} : {}),
        identity,
        name: raw.panelId,
        designation,
        material,
        coreThicknessMm: thicknessInfo.coreMm,
        finishedThicknessMm: thicknessInfo.finishedMm,
        coreOffsetZMm: thicknessInfo.coreOffsetZMm,
        standardCore: thicknessInfo.standardCore,
        faceSizeMm: [faceSizeUm[0] / 1000, faceSizeUm[1] / 1000, thicknessInfo.finishedMm],
        panelOriginMm: fromVecUm(panelOriginUm),
        localX: [...raw.localX],
        localY: [...raw.localY],
        localZ: [...raw.localZ],
        worldMinMm,
        worldMaxMm,
        frontPlaneZ: frontPlaneUm / 1000,
        textureOrientation: finish?.textureOrientation??0,
        frontFace,
        appliedSideGapMm,
        bands,
        plastics,
        ...(veneerPolicy?{veneerPolicy}:{}),
        ...(panelMitreCuts.length > 0 ? { mitreCuts: panelMitreCuts } : {}),
        ...(panelGrooves.length > 0 ? { grooves: panelGrooves } : {}),
        ...(compiledCurve ? { curve: compiledCurve } : {})
      };

      if (panelNames.has(identity)) {
        panelSpec.displayName = panelNames.get(identity);
        panelNames.delete(identity);
      } else if (russian) panelSpec.displayName = russianPanelName(panelSpec,entry.spec);
      panels.push(panelSpec);
      totalPanels++;
      check(totalPanels <= MAX_TOTAL_PANELS, `Recipe exceeds maximum panel limit (${MAX_TOTAL_PANELS})`);

      const [cutLengthMm,cutWidthMm] = computePanelCutSizeMm(panelSpec);
      extraPanelsForShop.push({
        id: identity, material, textureOrientation: panelSpec.textureOrientation, cutLengthMm, cutWidthMm,
        lengthMm: Math.max(faceSizeUm[0], faceSizeUm[1]) / 1000,
        widthMm: Math.min(faceSizeUm[0], faceSizeUm[1]) / 1000,
        coreMm: thicknessInfo.coreMm,
        frontVeneerMm: thicknessInfo.frontVeneerMm,
        backVeneerMm: thicknessInfo.backVeneerMm,
        edgeBanded: bands.length > 0
      });
      if (part.role==='shelf' || part.role==='appliance-support') {
        extraShelvesForShop.push({
          id: identity,
          spanMm: (worldMaxUm[0]-worldMinUm[0]) / 1000,
          coreMm: thicknessInfo.coreMm
        });
        if (isRemovableShelf) extraRemovableShelvesForShop.push({
          id: identity,
          sideGapMm: appliedSideGapMm
        });
      }
    }

    const entryDrawers = [
      ...(Array.isArray(entry.spec?.drawers) ? entry.spec.drawers : []),
      ...(Array.isArray(entry.spec?.sections) ? entry.spec.sections.flatMap(s => s.drawers ?? []) : [])
    ];
    if (entryDrawers.length > 0) {
      for (const dr of entryDrawers) {
        if (dr?.runner === 'blum-movento-760h') {
          for (const sideSuffix of [`${dr.id}-side-left`, `${dr.id}-side-right`]) {
            const sidePanel = panels.find(p => p.panelId === sideSuffix);
            if (sidePanel) {
              check(sidePanel.finishedThicknessMm <= 16 + COORD_EPS,
                `MOVENTO 760H drawer finished side exceeds 16 mm maximum: ${sidePanel.identity}`);
            }
          }
        }
      }
    }

    const animatedBlocks = [];
    if (animateOpenings) {
      if (entryDrawers.length > 0) {
        for (const dr of entryDrawers) {
          const panelIdentities = panels
            .filter(p => p.drawerId === dr.id)
            .map(p => p.identity);
          if (panelIdentities.length > 0) {
            animatedBlocks.push({
              id: drawerMotionId(entry.id, panels, dr.id),
              name: `Ящик ${dr.id}`,
              salonType: 'box',
              panelIdentities,
              animation: {
                kind: 'slide',
                axisStartMm: [0, 0, 0],
                axisEndMm: [0, 0, frontPlusZ ? dr.nominalLengthMm : -dr.nominalLengthMm],
                durationSec: 1
              }
            });
          }
        }
      }
      for (const p of panels) {
        if (p.role==='dishwasher-facade') {
          const {dishwasher:d,depthMm}=entry.spec;
          const pivot=x=>[x-blockOriginMm[0],d.pivotHeightMm,frontPlusZ?depthMm-d.pivotInsetMm:d.pivotInsetMm]
            .map(n=>Math.round(n*1000)/1000);
          animatedBlocks.push({id:p.identity,name:'ПММ',salonType:'doorFlap',panelIdentities:[p.identity],
            animation:{kind:'rotate',doorAngleDeg:frontPlusZ?90:-90,doorShiftMm:0,durationSec:1,
              axisStartMm:pivot(p.worldMinMm[0]),axisEndMm:pivot(p.worldMaxMm[0])}});
          continue;
        }
        if (p.role !== 'door') continue;
        const lift = p.hingeSide === 'top';
        const isLeft = p.hingeSide === 'left';
        // +Y turns +X towards -Z. Rotate the two local endpoints with the
        // wing only once. A rear pivot past 90° sweeps the hinge-side
        // thickness back through the seating plane at zero model gap.
        const negative = lift ? frontPlusZ : isLeft === frontPlusZ;
        const doorAngleDeg = negative ? -p.openingAngleDeg : p.openingAngleDeg;
        const outer = lift || p.openingAngleDeg > 90;
        const z = (outer === frontPlusZ ? p.worldMaxMm : p.worldMinMm)[2];
        const pivot=edge=>(lift
          ? [edge[0],p.worldMaxMm[1],z]
          : [(isLeft?p.worldMinMm:p.worldMaxMm)[0],edge[1],z]
        ).map((n,i)=>Math.round((n-blockOriginMm[i])*1000)/1000);
        animatedBlocks.push({
          id: p.identity,
          name: lift ? 'Дверь подъёмная' : isLeft ? 'Дверь левая' : 'Дверь правая',
          salonType: lift ? 'doorLift' : isLeft ? 'doorLeft' : 'doorRight',
          panelIdentities: [p.identity],
          animation: {
            kind: 'rotate',
            doorAngleDeg,
            axisStartMm:pivot(p.worldMinMm),axisEndMm:pivot(p.worldMaxMm),
            doorShiftMm: 0,
            durationSec: 1
          }
        });
      }
      totalAnimatedBlocks += animatedBlocks.length;
    }

    const niche=entry.spec?.niche;
    if (niche) {
      const installed=panels.map(p=>installedPanelBounds(entry,p,frontFacing));
      for (const [k,axis,first,last] of [[0,'width','leftGapMm','rightGapMm'],
        [2,'depth','frontGapMm','rearGapMm'],[1,'height','bottomGapMm','topGapMm']]) {
        if (k === 1 && niche.heightMm === undefined) continue;
        const extent=Math.max(...installed.map(p=>p.maxMm[k]))-Math.min(...installed.map(p=>p.minMm[k]));
        installedDimensions.push({id:entry.id+'/installed-'+axis,
          nominalMm:niche[axis+'Mm']-(niche[first]??0)-(niche[last]??0),actualMm:extent});
      }
    }
    let assembly={
      id: entry.id,
      blockName,
      ...(russian || assemblyNames.has(entry.id)
        ? { displayName: assemblyNames.get(entry.id) ?? 'Модуль ' + (asmIndex + 1) } : {}),
      blockOriginMm,
      spec: entry.spec,
      ...(entry.alignFrontWith===undefined?{}:{alignFrontWith:entry.alignFrontWith}),
      ...(plan.roomEnvelope?installationRequirements(entry):{}),
      panels,
      ...(animatedBlocks.length ? { animatedBlocks } : {})
    };
    assemblyNames.delete(entry.id);
    if (corner) {
      const {turn,shift,facing}=cornerFrame(corner,entry.wing,frontFacing);
      assembly={...rotateAssembly(assembly,turn,shift),wing:entry.wing,frontFacing:facing};
    }
    assemblies.push(assembly);
    for (const p of assembly.panels) allWorldBoxes.push({
      identity:p.identity, asmId:entry.id, panelId:p.panelId,
      min:p.worldMinMm, max:p.worldMaxMm, grooves:p.grooves
    });
  }

  check(!panelNames.size && !assemblyNames.size, 'Unknown panel or assembly in displayName map');
  check(consumedMitrePanels.size === mitreCutsByPanel.size, 'Mitre cut references unknown panel');
  check(consumedCurvePanels.size === panelCurvesByPanel.size, 'Panel curve references unknown panel');
  const mirroredBevelPairs = buildMirroredBevelPairs(assemblies);

  // Global collision gate across ALL panels in ALL assemblies.
  for (let i = 0; i < allWorldBoxes.length; i++) {
    for (let j = i + 1; j < allWorldBoxes.length; j++) {
      const a = allWorldBoxes[i];
      const b = allWorldBoxes[j];
      const overlap = boxesOverlapStrictly(a.min, a.max, b.min, b.max);
      if (overlap && !isGroovedBackOverlap(a, b)) {
        throw new Error(
          `Panel overlap between ${a.identity} and ${b.identity} (${overlap.map(v => v.toFixed(3)).join('x')} mm)`
        );
      }
    }
  }

  // Evaluate GOST + optional shop ProductionProfile using actual compiled core/veneer/shelf gaps.
  const extra = options.complianceExtras ?? {};
  check(!pendingVeneers.size,'Unknown panel in veneer map');
  check(!unusedMaterials.size, 'Unknown panel in material map');
  const lighting=compileLedChannels(assemblies,frontFacing,shopProfile?.minWebMm??machining?.minWebMm);
  totalGrooves+=lighting.added;
  const wardrobeRails=compileWardrobeRails(assemblies,frontFacing,plan.roomEnvelope);
  const compliance = evaluateMeasuredCompliance(
    plan,
    {
      shopProfile,
      compiledShop: {
        wardrobeRails,
        panels: extraPanelsForShop,
        shelves: extraShelvesForShop,
        removableShelves: extraRemovableShelvesForShop
      },
      extras: {
        ...extra,
        overallDimensions:[...installedDimensions,...(extra.overallDimensions??[])]
      }
    }
  );

  const unbalanced=extraPanelsForShop.filter(p=>p.frontVeneerMm!==p.backVeneerMm);
  if (unbalanced.length) compliance.unverified.push('VENEER_BALANCE_UNVERIFIED');
  if (unbalanced.some(p=>!Number.isInteger(p.coreMm))) compliance.unverified.push('FRACTIONAL_CORE_UNVERIFIED');
  if (assemblies.some(a=>a.panels.some(p=>p.plastics.length && !Number.isInteger(p.finishedThicknessMm))))
    compliance.unverified.push('FRACTIONAL_PACK_UNVERIFIED');
  const rawFittings = plan.fittings === undefined ? [] : plan.fittings;
  check(!rawFittings.some(f=>f.donor!==undefined),'Donor fittings require joinery');
  const mirroredFittings = frontPlusZ ? rawFittings.map(f => mirrorFittingToFrontPlusZ(f, plan.depth)) : rawFittings;
  const joinerySpec = options.joinery ?? plan.joinery ?? null;
  const donorGroups = joinerySpec?.filter(g=>g.donor!==undefined) ?? [];
  const joineryFittings = joinerySpec ? compileCarcassJoinery(assemblies, joinerySpec, { frontFacing }) : [];
  // Bind after the final world transform. Only explicit legacy XYZ is mirrored.
  const bindings = plan.hardwareBindings === undefined ? [] : plan.hardwareBindings;
  const bound = compileHardwareBindings(assemblies,bindings,{frontFacing,manual:mirroredFittings,
    shelfClearanceMm:spacing.shelfClearanceMm});
  const fittings = [...mirroredFittings, ...bound, ...joineryFittings];
  const calculatedHoles = validateFittingLayout(fittings, assemblies, { frontFacing });
  const recipe = {
    orderScope:plan.orderScope===undefined?'full-order':plan.orderScope,
    ...(plan.shelfRoles!==undefined?{shelfRoles:JSON.parse(JSON.stringify(plan.shelfRoles))}:{}),
    ...(plan.assemblyAccess!==undefined?{assemblyAccess:JSON.parse(JSON.stringify(plan.assemblyAccess))}:{}),
    ...(plan.shelfDetails?{shelfDetails:plan.shelfDetails}:{}),
    ...(plan.doorHardware?{doorHardware:plan.doorHardware}:{}),
    ...(plan.workshopHardware?{workshopHardware:plan.workshopHardware}:{}),
    ...(plan.accessories?{accessories:plan.accessories}:{}),
    ...(corner?{corner}:{}),
    ...lighting.schedule,
    ...(wardrobeRails.length?{wardrobeRails}:{}),
    ...(ceilingYMm===undefined?{}:{ceilingSourcesYMm}),
    ...(plan.kinematics===undefined?{}:{motionSurvey:JSON.parse(JSON.stringify(plan.kinematics))}),
    ...(assemblies.some(a=>a.spec?.back?.mode==='grooved') ? {rearGrooveIdentity:'local-v1'} : {}),
    ...(lifts ? {liftMotion:motionInputs} : kitchen?{kitchenMotion:motionInputs}:
      plan.roomEnvelope?{roomMotion:motionInputs}:hinges?{hingeMotion:motionInputs}:
      Object.keys(motionInputs).length?{openingMotion:motionInputs}:{}),
    ...(fittings.length ? {fittings} : {}),
    ...(donorGroups.length ? {donorJoinery:JSON.parse(JSON.stringify(donorGroups))} : {}),
    ...(bindings.length ? {hardwareBindings:bindings} : {}),
    ...(mirroredBevelPairs.length ? { mirroredBevelPairs } : {}),
    ...(comparePanelNames === false ? { numbering: { comparePanelNames: false } } : {}),
    frontFacing,
    schemaVersion: MEASURED_DRAFT_SCHEMA_VERSION,
    purpose: 'measured-carcass-draft',
    projectId,
    source: plan.source,
    projectBoundsMm: {
      width: plan.width,
      height: plan.height,
      depth: plan.depth
    },
    unresolved: Array.isArray(plan.unresolved) ? [...plan.unresolved] : [],
    assemblies,
    totals: {
      assemblies: assemblies.length,
      panels: totalPanels,
      bands: totalBands,
      totalBandLengthMm: totalBandLengthUm / 1000,
      veneers: totalVeneers,
      ...(totalMitreCuts ? { mitreCuts: totalMitreCuts } : {}),
      ...(totalGrooves ? { grooves: totalGrooves } : {}),
      ...(totalCurvedPanels ? { curvedPanels: totalCurvedPanels } : {}),
      ...(totalAnimatedBlocks ? { animatedBlocks: totalAnimatedBlocks } : {}),
      ...(fittings.length ? {fittings:fittings.length} : {}),
      calculatedHoles
    },
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false,
    nativeVerified: false
  };

  const planes=frontDatums(recipe);
  if (planes.length) recipe.frontDatums=planes;
  if (plan.roomEnvelope!==undefined) recipe.roomEnvelope=assessRoomEnvelope(plan.roomEnvelope,recipe,siteCeilingYMm);
  if (plan.deliveryAndErection!==undefined)
    recipe.deliveryAndErection=evaluateDelivery(plan.deliveryAndErection,recipe,siteCeilingYMm,
      Math.max(motionInputs.handleProjectionMm??0,plan.kinematics?.handleProjectionMm??0));
  if (craft || machining || fittings.length || recipe.doorHardware || recipe.workshopHardware ||
      requiresThickHinge(assemblies)) {
    const {engineering,issues,missing}=craftEvidence(recipe,craft,options,appliedDefaults,spacing,glassShelves);
    const report=evaluateCraftEngineering(recipe,engineering);
    report.issues.push(...issues);
    report.ok=report.issues.length===0;
    recipe.craft={engineering,policies:craft?.policies??null,
      ...(report.layout?{layout:report.layout,machining:report.machining}:{})};
    compliance.craftEngineering=report;
    if (!craft) compliance.machining=report.machining;
    compliance.unverified=[...new Set([...compliance.unverified,...missing,...report.unverified.map(i=>i.code)])];
    if (!report.ok) compliance.ok=false;
  } else if (totalGrooves) {
    const audit=auditPanelMachining(recipe,[],{tipMm:recipe.tipMm});
    compliance.machining=audit;
    if (audit.issues.length) compliance.ok=false;
    compliance.unverified=[...new Set([...compliance.unverified,...audit.unverified.map(i=>i.code)])];
  }
  recipe.carcass=carcassContacts(recipe);
  const kinematics = analyzeMeasuredMotion(recipe,motionInputs);
  if (kinematics.hingeClearances) {
    recipe.hingeClearances=kinematics.hingeClearances;
    compliance.unverified.push('HINGE_TRAJECTORY_UNVERIFIED');
    if (recipe.hingeClearances.some(h=>h.minGapMm===null || h.gapMm===null))
      compliance.unverified.push('HINGE_GAP_UNVERIFIED');
  }
  recipe.unverified=[...compliance.unverified];
  if (compliance.doorGapIssues) recipe.doorGapIssues=compliance.doorGapIssues;
  const verdict = measuredVerdict(plan, compliance, kinematics, recipe);
  recipe.verdict = verdict;
  validateMeasuredDraftRecipe(recipe);
  return { ok:verdict.ok, verdict, recipe, compliance, kinematics,...(craft?{appliedDefaults}: {}) };
}

// Bay dimensions do not describe the trajectory of an appliance door.
export function unverifiedApplianceDoors(assemblies) {
  return assemblies.flatMap(a=>(a.spec?.applianceStack?.bays??[]).flatMap((b,i)=>
    b.kind==='open'?[]:[a.id+'/'+b.kind+'-'+(i+1)]));
}

export function analyzeMeasuredMotion(recipe,kCfg) {
    const {assemblies,corner,projectBoundsMm:plan} = recipe;
    const frontPlusZ = recipe.frontFacing === '+Z';
    const toKinBounds = (min, max) => frontPlusZ && !corner
      ? {
          minMm: [min[0], min[1], Math.round((plan.depth - max[2]) * 1000) / 1000],
          maxMm: [max[0], max[1], Math.round((plan.depth - min[2]) * 1000) / 1000]
        }
      : { minMm: min, maxMm: max };
    const derivedDoors = [];
    const sideAxes = new Map();
    const hingeInputs=new Map();
    if (kCfg.hingeKinematics!==undefined) {
      check(Array.isArray(kCfg.hingeKinematics) && kCfg.hingeKinematics.length>0 &&
        kCfg.hingeKinematics.length<=1024,'Invalid hingeKinematics');
      for (const h of kCfg.hingeKinematics) {
        check(typeof h?.identity==='string' && !hingeInputs.has(h.identity),'Duplicate or invalid hingeKinematics');
        const intent=recipe.doorHardware?.find(r=>r.identity===h.identity);
        const family=recipe.craft?.engineering.hingeTable;
        check((!family || h.table===family) && (!intent || (intent.tbMm===h.tbMm &&
          (!intent.hingeArticle || h.table==='clip-110'))),'Hinge motion and hardware disagree');
        hingeInputs.set(h.identity,h);
      }
    }
    const derivedDrawers = [];
    const fixedPanels = [];
    for (const {id,minMm,maxMm} of [...wardrobeObstacles(recipe),...(recipe.ledObstacles??[]).filter(b=>
      !b.id.slice(b.assemblyId.length).startsWith('/service/'))])
      fixedPanels.push({id,...toKinBounds(minMm,maxMm)});
    const {handleProjectionMm = 0} = kCfg;
    check(Number.isFinite(handleProjectionMm) && handleProjectionMm >= 0, 'Invalid handleProjectionMm');
    for (const {id,min,max} of kitchenKeepouts(recipe)) fixedPanels.push({id,...toKinBounds(min,max)});
    for (const asm of assemblies) {
      for (const {id,minMm,maxMm} of golaObstacles(asm)) fixedPanels.push({id,...toKinBounds(minMm,maxMm)});
      const motion=corner?{frontFacing:asm.frontFacing,
        handleProjectionMm:Math.max(handleProjectionMm,corner.handleMm[asm.wing])}:{handleProjectionMm};
      for (const p of asm.panels) {
        if (p.role==='dishwasher-facade') {
          const d=dishwasherDoor(asm.spec,{id:p.identity,...toKinBounds(p.worldMinMm,p.worldMaxMm)},asm.frontFacing??'-Z');
          derivedDoors.push({...motion,...d});
          continue;
        }
        if (p.role==='plinth' && p.sharedAssemblyIds && p.grooves?.length) {
          // Split the actual relieved toe into the two full-height ends and sill.
          const [g]=p.grooves, k=asm.quarterTurn?2:0;
          const interval=[p.worldMinMm[k],g.worldMinMm[k],g.worldMaxMm[k],p.worldMaxMm[k]];
          for (const j of [0,1,2]) {
            const low=[...p.worldMinMm],high=[...p.worldMaxMm];
            low[k]=interval[j]; high[k]=interval[j+1];
            if (j===1) high[1]=g.worldMinMm[1];
            fixedPanels.push({id:p.identity+'/'+j,...toKinBounds(low,high)});
          }
          continue;
        }
        if (p.role !== 'door') {
          // Use finished envelopes in the same frame as the sweep. Drawer
          // parts travel with their owner and must not be static obstacles.
          if (p.drawerId === undefined) {
            fixedPanels.push({id:p.identity, ...toKinBounds(p.worldMinMm, p.worldMaxMm)});
          }
          continue;
        }
        const hinge=hingeInputs.get(p.identity);
        if (hinge) {
          hingeInputs.delete(p.identity);
          const w=asm.quarterTurn?2:0;
          const low=(p.hingeSide==='left')!==(asm.quarterTurn===1);
          const edge=(low?p.worldMinMm:p.worldMaxMm)[w];
          for (const f of recipe.fittings??[]) if (f.kind==='hinge' && f.panelIds.includes(p.identity)) {
            const cups=f.bores.filter(b=>b.panelId===p.identity && b.d===35);
            check(hinge.table==='clip-110' && cups.length===1 &&
              near((cups[0].at[w]-edge)*(low?1:-1),17.5+hinge.tbMm,1e-8),'Hinge motion and cup disagree');
          }
        }
        const installed=installedPanelBounds(asm,p,recipe.frontFacing);
        const block=p.hingeSide!=='top' && asm.animatedBlocks?.find(b=>b.panelIdentities.includes(p.identity));
        if (block) {
          const animationEdge=verifySideRotation(asm,p,block,asm.frontFacing??recipe.frontFacing);
          const animationWorldXZMm=[0,2].map(i=>Math.round(
            (block.animation.axisStartMm[i]+asm.blockOriginMm[i])*1000)/1000);
          const installedXZMm=[0,2].map((i,j)=>Math.round(
            (animationWorldXZMm[j]+installed.minMm[i]-p.worldMinMm[i])*1000)/1000);
          sideAxes.set(p.identity,{animationEdge,animationWorldXZMm,installedXZMm,angleDeg:p.openingAngleDeg});
        }
        derivedDoors.push({
          id: p.identity,
          ...(block?{pivotEdge:sideAxes.get(p.identity).animationEdge}:{}),
          ...(hinge?{hingeKinematics:hinge}:{}),
          ...toKinBounds(installed.minMm, installed.maxMm),
          ...motion,
          hingeSide: p.hingeSide==='top'?'top':asm.quarterTurn===1?(p.hingeSide==='left'?'right':'left'):p.hingeSide,
          maxAngleDeg: kCfg.doorMaxAngleDeg ?? (block ? p.openingAngleDeg : undefined)
        });
      }
      if (asm.spec) {
        for (const dr of [...(asm.spec.drawers ?? []), ...(asm.spec.sections ?? []).flatMap(sec=>sec.drawers ?? [])]) {
          const facade = asm.panels.find(p => p.drawerId === dr.id && p.role === 'drawer-facade');
          if (facade) {
            derivedDrawers.push({
              id: facade.identity,
              ...motion,
              ...toKinBounds(facade.worldMinMm, facade.worldMaxMm),
              // A front and its box have different X/Y footprints. A single
              // bounding box would also fill the empty space behind the lip.
              additionalParts: asm.panels.filter(p => p.drawerId === dr.id && p !== facade)
                .map(p => ({ id: p.identity, ...toKinBounds(p.worldMinMm, p.worldMaxMm) })),
              travelMm: dr.nominalLengthMm
            });
          } else {
            const boxParts = asm.panels.filter(p => p.drawerId === dr.id);
            if (boxParts.length) {
              const rawMin = [0, 1, 2].map(i => Math.min(...boxParts.map(p => p.worldMinMm[i])));
              const rawMax = [0, 1, 2].map(i => Math.max(...boxParts.map(p => p.worldMaxMm[i])));
              derivedDrawers.push({
                id: drawerMotionId(asm.id, asm.panels, dr.id),
                ...(corner?{frontFacing:asm.frontFacing}:{}),
                ...toKinBounds(rawMin, rawMax),
                travelMm: dr.nominalLengthMm
              });
            }
          }
        }
      }
    }
    check(!hingeInputs.size,'Unknown hingeKinematics door');
    const room=recipe.roomEnvelope && roomMotionInputs(recipe.roomEnvelope.survey,plan.depth,
      recipe.frontFacing,!!corner);
    const {sideWalls,reveals}=room??{};
    const sweep = {
      doors: [...derivedDoors, ...(kCfg.extraDoors ?? [])],
      sideWalls,reveals,siteCeilingYMm:recipe.roomEnvelope?.siteCeilingYMm,
      ceilingYMm: kCfg.ceilingYMm,
      doorLimiters: kCfg.doorLimiters,
      drawers: [...derivedDrawers, ...(kCfg.drawers ?? [])],
      obstacles: [...(kCfg.obstacles ?? []), ...fixedPanels],
      ...(kCfg.stepDeg !== undefined ? { stepDeg: kCfg.stepDeg } : {}),
      ...(kCfg.travelStepMm !== undefined ? { travelStepMm: kCfg.travelStepMm } : {})
    };
    const kinematics = analyzeOpeningKinematics(sweep);
    // Undo only the solver's Z reflection. Translation from the model seat
    // to the installed gap is a separate, signed change of world position.
    for (const pivot of kinematics.sidePivots??[]) {
      const axis=sideAxes.get(pivot.doorId);
      if (!axis) continue;
      const [x,z]=pivot.pivotXZMm;
      pivot.installedWorldXZMm=[x,frontPlusZ && !corner?Math.round((plan.depth-z)*1000)/1000:z];
      pivot.animationEdge=axis.animationEdge;
      pivot.animationWorldXZMm=axis.animationWorldXZMm;
      check(axis.angleDeg===pivot.angleDeg && (pivot.trajectory!=='pivot' ||
        (axis.animationEdge===pivot.pivotEdge && equalVec(pivot.installedWorldXZMm,axis.installedXZMm,1e-8))),
        'Animation and installed hinge sweep disagree on '+pivot.doorId);
      sideAxes.delete(pivot.doorId);
    }
    check(!sideAxes.size,'Missing animated side pivot evidence');
    // Applying a stop at or below 90° changes the native pivot back to
    // the rear edge. Check those recommendations on the shorter path too.
    const wide=new Set(kinematics.sidePivots?.filter(p=>p.trajectory==='pivot' &&
      p.animationEdge==='front').map(p=>p.doorId));
    const limits=kinematics.conflicts.filter(c=>
      c.maxSafeDoorLimiterDeg<=90 && wide.has(c.doorId) ||
      c.maxSafeSymmetricLimiterDeg<=90 && (wide.has(c.firstDoorId) || wide.has(c.secondDoorId)));
    if (limits.length) {
      const replay=analyzeOpeningKinematics({...sweep,
        doors:sweep.doors.map(d=>wide.has(d.id)?{...d,pivotEdge:'rear'}:d),
        doorLimiters:{...sweep.doorLimiters,...Object.fromEntries([...wide].map(id=>[id,90]))}});
      const key=c=>JSON.stringify([c.kind,c.firstDoorId,c.secondDoorId,c.doorId,c.drawerId,c.obstacleId]);
      const other=new Map(replay.conflicts.map(c=>[key(c),c]));
      for (const c of limits) {
        const field=c.firstDoorId?'maxSafeSymmetricLimiterDeg':'maxSafeDoorLimiterDeg';
        const hit=other.get(key(c));
        c.frontPivotLimitDeg=c[field];
        c[field]=Math.min(c[field],hit?(hit[field]??0):90);
      }
    }
    wardrobeMotion(recipe,kCfg,kinematics,{derivedDoors,derivedDrawers,fixedPanels,sideWalls,reveals});
    const bays=unverifiedApplianceDoors(assemblies);
    if (bays.length) kinematics.unverifiedApplianceDoors=bays;
    const unknown=kCfg.ceilingYMm===undefined;
    if (recipe.liftMotion || !unknown) {
      for (const asm of assemblies) {
        const top=reveals?.find(r=>r.id==='wall/top');
        const [part,...others]=asm.panels.filter(p=>{
          if (unknown) return p.hingeSide==='top';
          if (top) {
            const box=toKinBounds(p.worldMinMm,p.worldMaxMm);
            const rear=top.stop.sign>0?box.minMm[2]:-box.maxMm[2];
            if (rear>=top.stop.zMm) return p.worldMaxMm[1]>recipe.roomEnvelope.siteCeilingYMm;
          }
          return p.worldMaxMm[1]>kCfg.ceilingYMm;
        });
        if (!part) continue;
        const issue=unknown?{kind:'lift-ceiling-unknown',doorId:part.identity}
          :{kind:'cabinet-vs-ceiling',obstacleId:part.identity};
        if (!unknown && others.length) issue.additionalObstacleIds=others.map(p=>p.identity);
        kinematics.ok=false;
        kinematics.independentConflicts.push(issue);
        kinematics.conflicts.push(issue);
      }
    }
    if (kCfg.enforce === true && !kinematics.ok) {
      throw new Error(`Opening kinematics conflict (${kinematics.conflicts.length} conflicts)`);
    }
    // Counts cannot distinguish two obstacles with the same ID at different
    // coordinates, or two clear sweeps with different pull projections.
    if (Object.keys(kCfg).length) kinematics.inputs=JSON.parse(JSON.stringify(kCfg));
    return kinematics;
}

// Store the installation planes beside, never in place of, native coordinates.
// Check the complete assembly extent including a projecting worktop or back.
function frontDatums(recipe) {
  const rows=[];
  for (const asm of recipe.assemblies) {
    const facing=asm.frontFacing??recipe.frontFacing;
    const k=facing[1]==='X'?0:2, plus=facing[0]==='+';
    const bounds=asm.panels.map(p=>installedPanelBounds(asm,p,recipe.frontFacing));
    const installedDepthMm=Math.round(1000*(Math.max(...bounds.map(b=>b.maxMm[k]))-Math.min(...bounds.map(b=>b.minMm[k]))))/1000;
    for (const [i,p] of asm.panels.entries()) {
      if (panelSemantics(p).role!=='door') continue;
      const d=doorSpecFor(asm,p);
      if (d?.modelGapMm===undefined && d?.workingGapMm===undefined) continue;
      const pair=doorGaps(d);
      if (!recipe.corner) check(bounds[i].minMm[2]>=0 && bounds[i].maxMm[2]<=recipe.projectBoundsMm.depth,
        'Installed door outside project');
      if (pair.modelGapMm===0) {
        const bindings=recipe.hardwareBindings?.filter(b=>b.panelId===p.identity)??[];
        check(['70T3550','956A1002'].every(article=>bindings.some(b=>b.article===article &&
          b.modelGapMm===0 && b.workingGapMm===pair.workingGapMm && !b.manualSites)),
          'Zero model seat requires diagnostic 70T3550 and 956A1002 bindings');
      }
      const modelFaceMm=plus?p.worldMaxMm[k]:p.worldMinMm[k];
      const installedFaceMm=plus?bounds[i].maxMm[k]:bounds[i].minMm[k];
      rows.push({assemblyId:asm.id,identity:p.identity,facing,...pair,modelFaceMm,installedFaceMm,installedDepthMm});
    }
  }
  for (const asm of recipe.assemblies) if (asm.alignFrontWith!==undefined) {
    const adjacent=recipe.assemblies.find(a=>a.id===asm.alignFrontWith);
    const target=rows.filter(r=>r.assemblyId===adjacent?.id);
    check(target.length && !asm.quarterTurn && !adjacent.quarterTurn &&
      !asm.panels.some(p=>['door','dishwasher-facade','drawer-facade'].includes(panelSemantics(p).role)) &&
      (near(asm.blockOriginMm[0]+asm.spec.widthMm,adjacent.blockOriginMm[0]) ||
       near(adjacent.blockOriginMm[0]+adjacent.spec.widthMm,asm.blockOriginMm[0])) &&
      Math.max(asm.blockOriginMm[1],adjacent.blockOriginMm[1])<
        Math.min(asm.blockOriginMm[1]+asm.spec.heightMm,adjacent.blockOriginMm[1]+adjacent.spec.heightMm),
      'Expected an adjacent open insert');
    const sides=asm.panels.filter(p=>panelSemantics(p).role==='side');
    const face=p=>recipe.frontFacing==='+Z'?p.worldMaxMm[2]:p.worldMinMm[2];
    check(sides.length===2 && sides.every(p=>target.every(r=>near(face(p),r.installedFaceMm,1e-7))),
      'Open insert is not flush with installed door front');
    for (const r of target) (r.openInserts??=[]).push({assemblyId:asm.id,faceMm:face(sides[0]),
      modelRecessMm:Math.round((r.workingGapMm-r.modelGapMm)*1000)/1000});
  }
  return rows;
}

function normalizeDoorSpec(doors, golaTop) {
  if (!doors) return null;
  if (doors === 'overlay-double16') {
    return { mode: 'overlay-double', thicknessMm: 16, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2, legacy: true };
  }
  check(typeof doors === 'object' && !Array.isArray(doors), 'Invalid doors specification');
  validateDoorGapSpec(doors, golaTop);
  check(['overlay-single-left', 'overlay-single-right', 'overlay-double', 'overlay-lift'].includes(doors.mode),
    'Invalid doors mode');
  check((Number.isSafeInteger(doors.thicknessMm) || doors.thicknessMm===16.5) && doors.thicknessMm > 0 && doors.thicknessMm <= 100,
    'Invalid door thickness');
  const gapMm = doorGaps(doors).modelGapMm;
  const perimeterGapMm = doors.perimeterGapMm ?? 2;
  const centerGapMm = doors.centerGapMm;
  check(doors.mode === 'overlay-double' || centerGapMm === undefined, 'Single door cannot specify centerGapMm');
  toUm(gapMm, { allowZero: true });
  toUm(perimeterGapMm, { allowZero: true });
  if (centerGapMm !== undefined) toUm(centerGapMm, { allowZero: true });
  return {
    mode: doors.mode,
    thicknessMm: doors.thicknessMm,
    gapMm,
    perimeterGapMm,
    insetsMm: doors.insetsMm,
    centerGapMm: centerGapMm ?? 2,
    legacy: false
  };
}

// Reconstruct installed bounds independently from the measured spec, including
// the two different local coordinate systems of roof and worktop.
function verifyInstallation(asm,frontPlusZ,bounds,cornerAnchor=false) {
  const s=asm.spec;
  const {panels,blockOriginMm:[bx,by,bz]}=asm;
  const through=panels.filter(p=>!['side','partition'].includes(p.role))
    .flatMap(p=>(p.grooves??[]).filter(g=>g.through===true && grooveRole(g)!=='cable-entry'));
  const tops=panels.filter(p=>p.panelId==='countertop');
  const strips=panels.filter(p=>p.panelId==='filler-left'||p.panelId==='filler-right');
  const ct=s?.countertop, fills=s?.fillers??[], n=s?.niche;
  check(tops.length===Number(!!ct) && strips.length===fills.length &&
    through.length===(s?.top?1:2)*(ct?.cutouts?.length??0),'Installation inventory mismatch');
  if (!ct && !fills.length && !n && !cornerAnchor && !hasLift(asm)) return;
  const W=s.widthMm,H=s.heightMm,D=s.depthMm,t=s.panelThicknessMm;
  const pos=(x,y,z)=>[bx+x,by+y,bz+(frontPlusZ?D-z:z)];
  const checkBox=(p,x,y,z,w,h,d)=>{
    check(p && equalVec(p.worldMinMm,pos(x,y,z+(frontPlusZ?d:0))) &&
      equalVec(p.worldMaxMm,pos(x+w,y+h,z+(frontPlusZ?0:d))),'Installed panel placement mismatch');
  };
  const plinth=s.plinth?.heightMm??0;
  const start=s.plinth?.sideMode==='under-sides'?plinth:0;
  for (const [id,x] of [['side-left',0],['side-right',W-t]])
    checkBox(panels.find(p=>p.panelId===id),x,start,0,t,H-start,D);
  const horizontalDepth=D-(s.applianceStack?.shaftDepthMm??0);
  checkBox(panels.find(p=>p.panelId==='bottom'),t,plinth,0,W-2*t,t,horizontalDepth);
  if (!s.top) checkBox(panels.find(p=>p.panelId==='top'),t,H-t,0,W-2*t,t,horizontalDepth);
  check(new Set(fills.map(f=>f.side)).size===fills.length,'Duplicate filler');
  for (const f of fills) {
    const y=s.plinth?.heightMm??0;
    check(['left','right'].includes(f.side) && Number.isSafeInteger(f.widthMm) && f.widthMm>0 &&
      Number.isSafeInteger(f.setbackMm??0) && (f.setbackMm??0)>=0,'Invalid filler');
    const p=strips.find(p=>p.panelId==='filler-'+f.side);
    checkBox(p,f.side==='left'?-f.widthMm:W,y,f.setbackMm??0,f.widthMm,H-y,f.thicknessMm??t);
    check(equalVec(p.localZ,[0,0,1]) && (f.setbackMm??0)+(f.thicknessMm??t)<=D,'Invalid filler orientation');
  }
  if (ct) {
    const l=ct.leftMm??0,r=ct.rightMm??0,f=ct.frontMm??0,b=ct.rearMm??0;
    checkBox(tops[0],-l,H,-f,W+l+r,ct.thicknessMm,horizontalDepth+b+f);
    check([l,r,f,b].every(v=>Number.isSafeInteger(v)&&v>=0),'Invalid overhang');
    const used=new Set();
    for (const hole of ct.cutouts??[]) {
      const x=hole.xMm-l,z=hole.frontMm-f,w=hole.widthMm,d=hole.depthMm;
      const below=hole.clearanceBelowMm??0;
      check(/^[a-z][a-z0-9-]{0,15}$/.test(hole.id) && !used.has(hole.id) && [x,z,w,d,below].every(Number.isSafeInteger) &&
        w>0 && d>0 && below>=0 && below<=H-t-roofDropMm(s)-(s.plinth?.heightMm??0) &&
        x>t && x+w<W-t && z>0 && z+d<D,'Invalid cutout bounds');
      used.add(hole.id);
      for (const [id,y,thick] of [['top',H-t,t],['countertop',H,ct.thicknessMm]]) {
        if (s.top && id==='top') continue;
        const p=panels.find(p=>p.panelId===id);
        const sign=['RECT',hole.id,hole.xMm,hole.frontMm,w,d,thick].join('-');
        const g=p.grooves?.find(g=>g.through===true && grooveRole(g)==='countertop' &&
          (g.opId===undefined || g.opId==='countertop-'+hole.id) &&
          g.sign===(usesOperationSigns(p.grooves)?operationSign(g):sign));
        const start=x+bx-p.worldMinMm[0];
        const min=pos(x,y,z+(frontPlusZ?d:0)),max=pos(x+w,y+thick,z+(frontPlusZ?0:d));
        check(g && equalVec(p.localX,[1,0,0]) && equalVec(p.localY,[0,0,-1]) &&
          g.name==='Cutout '+hole.id && g.stopped && g.highFace && g.axis===0 &&
          g.startMm===start && g.endMm===start+w && g.widthMm===d && g.depthMm===thick &&
          near(g.centerMm,p.worldMaxMm[2]-(min[2]+max[2])/2) &&
          equalVec(g.worldMinMm,min) && equalVec(g.worldMaxMm,max),'Cutout profile or position mismatch');
        check(z>Math.max(0,...p.bands.map(b=>b.thicknessMm)),'Cutout touches band');
        for (const other of p.grooves) if (other!==g)
          check(!boxesOverlapStrictly(min,max,other.worldMinMm,other.worldMaxMm),'Overlapping cuts');
        if (id==='top' || s.top) for (const other of panels) {
          if (other===p || other===tops[0]) continue;
          const clearance=panelSemantics(other).role === 'partition'?Math.max(below,1):below;
          check(!boxesOverlapStrictly([min[0],min[1]-clearance-(s.top?roofDropMm(s):0),min[2]],max,other.worldMinMm,other.worldMaxMm),
            'Obstructed cutout');
        }
      }
    }
  }
  const installed=panels.map(p=>installedPanelBounds(asm,p,frontPlusZ?'+Z':'-Z'));
  const lo=[0,1,2].map(k=>Math.min(...installed.map(p=>p.minMm[k])));
  const hi=[0,1,2].map(k=>Math.max(...installed.map(p=>p.maxMm[k])));
  check(cornerAnchor || lo.every(v=>v>=-1e-6) && hi.every((v,k)=>v<=[bounds.width,bounds.height,bounds.depth][k]+1e-6),
    'Installed assembly outside project');
  if (n) {
    const gaps=[n.leftGapMm??0,n.rightGapMm??0,n.frontGapMm??0,n.rearGapMm??0];
    if (n.heightMm !== undefined || n.topGapMm !== undefined || n.bottomGapMm !== undefined) {
      const top=n.topGapMm??0,bottom=n.bottomGapMm??0;
      check([top,bottom,n.heightMm].every(v=>Number.isSafeInteger(v) && v>=0) &&
        near(hi[1]-lo[1]+top+bottom,n.heightMm,1e-7) &&
        lo[1]>=bottom-1e-7 && hi[1]+top<=bounds.height+1e-7,
        'Niche height closure mismatch');
    }
    check((n.widthDeductionMm===undefined || n.leftGapMm!==undefined && n.rightGapMm!==undefined &&
        n.widthDeductionMm===gaps[0]+gaps[1]) &&
      gaps.every(v=>Number.isSafeInteger(v)&&v>=0) &&
      lo[0]>=gaps[0]-1e-7 && hi[0]+gaps[1]<=bounds.width+1e-7 &&
      near(hi[0]-lo[0]+gaps[0]+gaps[1],n.widthMm) && near(hi[2]-lo[2]+gaps[2]+gaps[3],n.depthMm) &&
      near(n.depthMm,bounds.depth) && near(lo[2],frontPlusZ?gaps[3]:gaps[2]),'Niche closure mismatch');
  }
}

// Admission starts with cabinet clearances, before looking at any declared
// machining. The local assembly already has the wing's quarter turn undone.
function verifyRearGrooves(asm, grooveMinZ, signed) {
  const {widthMm:w,heightMm:h,panelThicknessMm:t,back,plinth,top}=asm.spec;
  const width=back.grooveWidthMm??back.thicknessMm, depth=back.grooveDepthMm;
  const floor=plinth?.heightMm??0, stop=back.stoppedSides??true;
  const y0=stop?floor+t-depth:plinth?.sideMode==='under-sides'?floor:0;
  const y1=stop?h-t+depth:h, z1=grooveMinZ+width;
  const rows=[
    ['side-left', [t-depth,y0,grooveMinZ], [t,y1,z1], stop],
    ['side-right',[w-t,y0,grooveMinZ], [w-t+depth,y1,z1], stop],
    ['bottom',[t,floor+t-depth,grooveMinZ], [w-t,floor+t,z1], false],
    [top?'rail-rear':'top',[t,h-t,grooveMinZ], [w-t,h-t+depth,z1], false]
  ];
  const world=v=>v.map((n,k)=>n+asm.blockOriginMm[k]);
  const same=(a,b)=>near(a,b,1e-7);
  for(const [id,min,max,stopped] of rows) {
    const p=asm.panels.find(p=>p.panelId===id);
    const rear=p?.grooves?.filter(g=>grooveRole(g)==='rear' && !g.through);
    check(rear?.length===1,'Missing or mismatched rear groove on '+id);
    const [g]=rear;
    check(same(g.widthMm,width) && same(g.depthMm,depth) && g.stopped===stopped &&
      equalVec(g.worldMinMm,world(min),1e-7) && equalVec(g.worldMaxMm,world(max),1e-7),
      'Rear groove volume mismatch on '+id);
    // An orthogonal basis maps each world interval to one signed local
    // interval. Only the longitudinal basis vector is perpendicular to Z.
    const ranges=[p.localX,p.localY,p.localZ].map(v=>{
      const k=v.findIndex(x=>x!==0);
      return [min[k],max[k]].map(x=>v[k]*(x-p.panelOriginMm[k])).sort((a,b)=>a-b);
    });
    const axis=p.localX[2]===0?0:1;
    const [a,b]=ranges[1-axis], [start,end]=ranges[axis], [lo,hi]=ranges[2];
    const high=same(hi,p.finishedThicknessMm);
    check(same(b-a,width) && same(hi-lo,depth) && (high || same(lo,0)) &&
      start>=-1e-7 && end<=p.faceSizeMm[axis]+1e-7 && a>=-1e-7 && b<=p.faceSizeMm[1-axis]+1e-7 &&
      g.axis===axis && g.highFace===high && same(g.startMm,start) && same(g.endMm,end) &&
      near(g.centerMm,(a+b)/2,signed?1e-7:0.0005001),
      'Rear groove datum mismatch on '+id);
    const mark=back.sign??'П'+width+'x'+depth;
    check((g.opId===undefined || g.opId==='rear') && (usesOperationSigns(p.grooves)?g.sign===operationSign(g):
      g.sign===(signed?rearGrooveSign(mark,g.axis,g.centerMm,g.startMm,g.endMm,g.highFace):mark)),
      'Rear groove identity mismatch on '+id);
  }
}

function verifyCarcassOptions(asm, frontPlusZ, slots, signedRear) {
  const s = asm.spec;
  const blind=asm.panels.reduce((n,p)=>n+(p.grooves?.filter(g=>grooveRole(g)==='rear').length??0),0);
  check(blind===(s?.back?.mode==='grooved'?4:0),'Unexpected rear groove inventory');
  if (!s || (s.back === undefined && s.shelfThicknessMm === undefined && s.shelfFrontInsetMm===undefined && s.doors === undefined &&
      s.plinth === undefined && !s.top && !s.gola && s.sections === undefined && !s.countertop && !s.fillers && !s.niche)) return;
  const rear = s.back === 'overlay6' ? { mode: 'overlay', thicknessMm: 6 } : s.back;
  const inset = rear?.mode === 'inset';
  const grooved = rear?.mode === 'grooved';
  const plinth = s.plinth ?? null;
  const plinthH = plinth?.heightMm ?? 0;
  const plinthT = plinth ? (plinth.thicknessMm ?? s.panelThicknessMm) : 0;
  const plinthSideMode = plinth?.sideMode ?? 'between-sides';
  const shelves = asm.panels.filter(p => panelSemantics(p).role === 'shelf');
  const backs = asm.panels.filter(p => p.panelId === 'back');
  const doors = asm.panels.filter(p => panelSemantics(p, slots).role === 'door');
  const plinths = asm.panels.filter(p => p.panelId === 'plinth');
  const partitions = asm.panels.filter(p => panelSemantics(p).role === 'partition');
  const fronts = [];
  if (s.doors) fronts.push({cfg:normalizeDoorSpec(s.doors,s.gola?.top), start:0, end:s.widthMm, suffix:''});
  let x = s.panelThicknessMm;
  for (const [i, sec] of (s.sections ?? []).entries()) {
    const start = i ? x - s.panelThicknessMm/2 : 0;
    x += sec.openingWidthMm + s.panelThicknessMm;
    const end = i === s.sections.length-1 ? s.widthMm : x - s.panelThicknessMm/2;
    if (sec.doors) {
      check(!s.doors && !sec.drawers?.some(dr=>dr.front?.mode==='overlay'), 'Duplicate front');
      fronts.push({cfg:normalizeDoorSpec(sec.doors,s.gola?.top),start,end,suffix:'-'+sec.id});
    }
  }
  const expectedShelfCount = s.applianceStack?0:Array.isArray(s.sections)
    ? s.sections.reduce((sum, sec) => sum + sec.shelfCount, 0)
    : s.shelfCount;
  check(backs.length === Number(!!rear) && shelves.length === expectedShelfCount, 'Missing or duplicate rear/shelf');
  check(plinths.length === Number(!!plinth), 'Missing or duplicate plinth');
  check(partitions.length === (Array.isArray(s.sections) ? s.sections.length - 1 : 0), 'Missing or duplicate partitions');
  check(doors.length === fronts.reduce((n,f)=>n+(f.cfg.mode==='overlay-double'?2:1),0),
    'Missing or duplicate door panels');
  const usableDepth = grooved
    ? Math.round((s.depthMm - rear.rearOffsetMm - (rear.grooveWidthMm ?? rear.thicknessMm)) * 1000) / 1000
    : inset ? s.depthMm - rear.thicknessMm : s.depthMm-(s.top?.rear.orientation==='vertical'?s.top.rear.thicknessMm:0);

  if (plinth) {
    check(Number.isSafeInteger(plinthH) && plinthH >= 10 && plinthH <= 500 &&
      Number.isFinite(plinth.frontInsetMm) && plinth.frontInsetMm >= 0 &&
      plinth.frontInsetMm + plinthT <= s.depthMm + COORD_EPS, 'Invalid plinth specification');
    const px = plinthSideMode === 'under-sides' ? 0 : s.panelThicknessMm;
    const pw = plinthSideMode === 'under-sides' ? s.widthMm : s.widthMm - 2 * s.panelThicknessMm;
    const pz = frontPlusZ ? s.depthMm - plinth.frontInsetMm - plinthT : plinth.frontInsetMm;
    const pMin = [px, 0, pz].map((v, i) => v + asm.blockOriginMm[i]);
    const pSize = [pw, plinthH-(s.applianceStack?.inletHeightMm??0), plinthT];
    check(equalVec(plinths[0].faceSizeMm, pSize) && equalVec(plinths[0].worldMinMm, pMin) &&
      equalVec(plinths[0].worldMaxMm, pMin.map((v, i) => v + pSize[i])), 'Incorrect plinth placement');
    const bottom = asm.panels.find(p => p.panelId === 'bottom');
    const sideLeft = asm.panels.find(p => p.panelId === 'side-left');
    const sideRight = asm.panels.find(p => p.panelId === 'side-right');
    const sideStartY = plinthSideMode === 'under-sides' ? plinthH : 0;
    check(bottom && near(bottom.worldMinMm[1], asm.blockOriginMm[1] + plinthH), 'Bottom panel not elevated above plinth');
    check(sideLeft && sideRight &&
      near(sideLeft.worldMinMm[1], asm.blockOriginMm[1] + sideStartY) &&
      near(sideRight.worldMinMm[1], asm.blockOriginMm[1] + sideStartY), 'Side panel plinth elevation mismatch');
  }

  if (rear) {
    if (grooved) {
      const grooveW = rear.grooveWidthMm ?? rear.thicknessMm;
      const grooveD = rear.grooveDepthMm;
      const clear = rear.clearanceMm ?? 0;
      check(Number.isSafeInteger(rear.thicknessMm) && rear.thicknessMm >= 3 && rear.thicknessMm <= 16 &&
        grooveW >= rear.thicknessMm - COORD_EPS && grooveW <= rear.thicknessMm + 2 + COORD_EPS &&
        grooveD >= 2 - COORD_EPS && s.panelThicknessMm - grooveD >= 4 - COORD_EPS &&
        rear.rearOffsetMm >= 4 - COORD_EPS && clear >= 0 && clear < grooveD - COORD_EPS &&
        usableDepth > COORD_EPS, 'Invalid grooved rear specification');
      const grooveMinZ = frontPlusZ
        ? rear.rearOffsetMm
        : s.depthMm - rear.rearOffsetMm - grooveW;
      const rearZ = Math.round((grooveMinZ + (grooveW - rear.thicknessMm) * (rear.rearAligned ? (frontPlusZ?0:1) : .5)) * 1000) / 1000;
      const bx = s.panelThicknessMm - grooveD + clear;
      const by = plinthH + s.panelThicknessMm - grooveD + clear;
      const bw = Math.round((s.widthMm - 2 * s.panelThicknessMm + 2 * (grooveD - clear)) * 1000) / 1000;
      const bh = Math.round((s.heightMm - plinthH - 2 * s.panelThicknessMm + 2 * (grooveD - clear)) * 1000) / 1000;
      const expected = [bx, by, rearZ].map((v, i) => v + asm.blockOriginMm[i]);
      const size = [bw, bh, rear.thicknessMm];
      check(equalVec(backs[0].faceSizeMm, size) && equalVec(backs[0].worldMinMm, expected) &&
        equalVec(backs[0].worldMaxMm, expected.map((v, i) => v + size[i])), 'Incorrect grooved rear placement');
      verifyRearGrooves(asm,grooveMinZ,signedRear);
    } else {
      check((inset || rear.mode === 'overlay') && Number.isSafeInteger(rear.thicknessMm) &&
        rear.thicknessMm > 0 && (!inset || rear.thicknessMm < s.depthMm), 'Invalid rear specification');
      const margin = rear.perimeterInsetMm;
      check(margin === undefined || (!inset && Number.isFinite(margin) && margin >= 0 &&
        margin <= 20 && margin < s.panelThicknessMm && Math.round(margin*1000)/1000 === margin),
        'Invalid overlay back perimeter inset');
      const t = inset ? s.panelThicknessMm : margin ?? 0;
      const rearZ = frontPlusZ ? (inset ? 0 : -rear.thicknessMm) : s.depthMm - (inset ? rear.thicknessMm : 0);
      const min = [t, plinthH + t, rearZ];
      const size = [s.widthMm - 2*t, s.heightMm - plinthH - 2*t, rear.thicknessMm];
      const expected = min.map((v, i) => v + asm.blockOriginMm[i]);
      check(equalVec(backs[0].faceSizeMm, size) && equalVec(backs[0].worldMinMm, expected) &&
        equalVec(backs[0].worldMaxMm, expected.map((v,i) => v + size[i])), 'Incorrect rear placement');
    }
  }
  for (const p of shelves) {
    check(p.finishedThicknessMm === (s.shelfThicknessMm ?? s.panelThicknessMm), 'Incorrect shelf thickness');
  }
  if (Array.isArray(s.sections)) {
    for (const part of partitions) {
      check(near(part.faceSizeMm[0], usableDepth) && near(part.faceSizeMm[1], s.heightMm - plinthH - s.panelThicknessMm - roofDropMm(s)),
        'Incorrect partition dimensions');
    }
    for (const sec of s.sections) {
      const secDepth = Math.round((usableDepth - (sec.shelfFrontInsetMm ?? 0)) * 1000) / 1000;
      const secShelves = shelves.filter(p => panelSemantics(p).sectionId === sec.id);
      check(secShelves.length === sec.shelfCount, 'Missing or duplicate section shelf');
      for (const p of secShelves) {
        check(near(p.faceSizeMm[1], secDepth), 'Incorrect shelf depth');
      }
    }
  } else {
    for (const p of shelves) {
      const setback=s.shelfFrontInsetMm??0;
      check(Number.isSafeInteger(setback) && setback>=0 && near(p.faceSizeMm[1],usableDepth-setback),
        'Incorrect shelf depth');
      if (s.shelfFrontInsetMm!==undefined)
        check(near(frontPlusZ?p.worldMaxMm[2]:p.worldMinMm[2],
          asm.blockOriginMm[2]+(frontPlusZ?s.depthMm-setback:setback)),'Incorrect shelf front');
    }
  }
  for (const {cfg:doorCfg,start,end,suffix} of fronts) {
    const [leftInset,rightInset,bottomInset,topInset] = ['left','right','bottom','top']
      .map(side=>toUm(doorCfg.insetsMm?.[side] ?? doorCfg.perimeterGapMm, {allowZero:true}));
    const centerUm = toUm(doorCfg.centerGapMm, { allowZero: true });
    const standOffUm = toUm(doorCfg.gapMm, { allowZero: true });
    const thicknessUm = toUm(doorCfg.thicknessMm, { allowZero: false });
    const widthUm = toUm(end-start, { allowZero: false });
    const heightUm = toUm(s.heightMm, { allowZero: false });
    const plinthUm = toUm(plinthH, { allowZero: true });
    const doorBottomYUm = plinthUm + bottomInset;
    const doorHeightUm = heightUm - doorBottomYUm - (s.gola?.top?toUm(s.gola.top.frontDropMm):topInset);
    const frontZUm = frontPlusZ ? toUm(s.depthMm, { allowZero: false }) + standOffUm : -(standOffUm + thicknessUm);
    const expectedDoors = [];
    if (doorCfg.mode === 'overlay-double') {
      const spanUm = widthUm - leftInset - rightInset - centerUm;
      const leftUm = doorCfg.legacy ? Math.floor(spanUm / 2000) * 1000 : Math.floor(spanUm / 2);
      const rightUm = spanUm - leftUm;
      expectedDoors.push(
        { id: 'door-left', min: [leftInset, doorBottomYUm, frontZUm], size: [leftUm, doorHeightUm, thicknessUm] },
        { id: 'door-right', min: [widthUm - rightInset - rightUm, doorBottomYUm, frontZUm], size: [rightUm, doorHeightUm, thicknessUm] }
      );
    } else {
      const id = doorCfg.mode === 'overlay-lift' ? 'door-top'
        : doorCfg.mode === 'overlay-single-left' ? 'door-left' : 'door-right';
      expectedDoors.push({
        id,
        min: [leftInset, doorBottomYUm, frontZUm],
        size: [widthUm - leftInset - rightInset, doorHeightUm, thicknessUm]
      });
    }
    const blockUm = toVecUm(asm.blockOriginMm);
    for (const exp of expectedDoors) {
      exp.id += suffix;
      exp.min[0] += start*1000;
      const actual = doors.find(p => p.panelId === exp.id);
      check(actual, 'Missing expected door panel: ' + exp.id);
      const expSize = fromVecUm(exp.size);
      const expMin = fromVecUm(exp.min.map((v, i) => v + blockUm[i]));
      const expMax = fromVecUm(exp.min.map((v, i) => v + exp.size[i] + blockUm[i]));
      check(actual.finishedThicknessMm === doorCfg.thicknessMm, 'Incorrect door thickness');
      check(equalVec(actual.faceSizeMm, expSize,1e-7) && equalVec(actual.worldMinMm, expMin,1e-7) &&
        equalVec(actual.worldMaxMm, expMax,1e-7), 'Incorrect door placement');
      if (doorCfg.mode === 'overlay-lift') {
        check(actual.hingeSide === 'top' && equalVec(actual.localX,[1,0,0]) &&
          equalVec(actual.localY,[0,1,0]) && equalVec(actual.localZ,[0,0,1]) &&
          actual.frontPlaneZ === (frontPlusZ ? expMax : expMin)[2], 'Incorrect lift frame');
      }
    }
  }
}

function sameRecordValue(a,b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k=>Object.prototype.hasOwnProperty.call(b,k) &&
    sameRecordValue(a[k],b[k]));
}

function verifyBoundHardware(recipe) {
  const fittings = recipe.fittings ?? [];
  const bindings = recipe.hardwareBindings;
  check(Array.isArray(bindings) && bindings.length > 0 && bindings.length <= MAX_HARDWARE_BINDINGS,'Invalid hardware bindings');
  const manualIds = new Set(bindings.flatMap(b=>b?.manualSites ?? []));
  const expected = compileHardwareBindings(recipe.assemblies,bindings,
    {frontFacing:recipe.frontFacing,shelfClearanceMm:recipe.craft?.engineering.shelfClearanceMm,
      manual:fittings.filter(f=>manualIds.has(f.id))});
  const byId = new Map(fittings.map(f=>[f.id,f]));
  for (const mount of expected) {
    check(sameRecordValue(mount,byId.get(mount.id)),'Resolved hardware differs from binding '+mount.id);
    byId.delete(mount.id);
  }
  for (const fitting of byId.values()) {
    const target = bindings.find(b=>bindingOwns(b,fitting,recipe.assemblies));
    check(!target || target.manualSites?.includes(fitting.id),'Unbound extra hardware on '+target?.panelId);
  }
}

// Use the actual endpoints and the opposite edge in the same world frame.
// The assembly origin is the sole translation. The leaf and axis already
// include any quarter turn, but the design normal starts in the primary frame.
function opensOutward(frontFacing, turn, side, min, max, origin, animation) {
  const {axisStartMm:start, axisEndMm:end, doorAngleDeg:angle} = animation;
  if (![min,max,origin,start,end].every(v=>Array.isArray(v) && v.length===3 &&
      [0,1,2].every(i=>Number.isFinite(v[i]))) || !Number.isFinite(angle)) return false;
  const normal = rotateVector([0,0,frontFacing==='+Z'?1:-1],turn);
  const width = turn ? 2 : 0;
  const free = min.map((v,i)=>(v+max[i])/2);
  if (side==='top') free[1]=min[1];
  else if (side==='bottom') free[1]=max[1];
  else free[width]=((side==='left')!==(turn===1)?max:min)[width];
  const axis = end.map((n,i)=>n-start[i]);
  const length = Math.hypot(...axis);
  if (!Number.isFinite(length) || length<=0.1) return false;
  const lever = free.map((v,i)=>v-origin[i]-(start[i]+end[i])/2);
  const speed = dot(cross(axis.map(n=>n/length),lever),normal)*Math.sign(angle);
  return Number.isFinite(speed) && speed > 0;
}

// Recover both endpoints from the finished world bounds, independently
// of the native builder's local coordinates and rotation of the return.
function verifySideRotation(asm,first,block,facing) {
  const a=block.animation;
  check(block.salonType === (first.hingeSide === 'left' ? 'doorLeft' : 'doorRight') &&
    a?.kind==='rotate' && Math.abs(a.doorAngleDeg) === first.openingAngleDeg, 'Inconsistent animated door');
  const width=asm.quarterTurn?2:0, depth=2-width;
  const positive=facing[0]==='+';
  const low=(first.hingeSide==='left')!==(asm.quarterTurn===1);
  const axis=[0,0,0];
  axis[width]=(low?first.worldMinMm:first.worldMaxMm)[width];
  const rear=first.openingAngleDeg<=90;
  axis[depth]=(positive===rear?first.worldMinMm:first.worldMaxMm)[depth];
  const point=y=>axis.map((n,i)=>Math.round(((i===1?y:n)-asm.blockOriginMm[i])*1000)/1000);
  check(a.doorShiftMm===0 &&
    equalVec(a.axisStartMm,point(first.worldMinMm[1]),0) && equalVec(a.axisEndMm,point(first.worldMaxMm[1]),0),
    'Corner or linear hinge axis mismatch');
  return rear?'rear':'front';
}

function verifyLiftRotation(asm, leaf, block, facing) {
  const a = block.animation;
  const width = facing[1] === 'Z' ? 0 : 2, depth = 2 - width;
  const outward = facing[0] === '+' ? 1 : -1;
  // Independently recover the finished top edge in world coordinates.
  // At zero angle, axis × downward must point outwards for a positive turn.
  const sign = cross(leaf.localX,[0,-1,0])[depth] * outward;
  const endpoint = end => leaf.worldMaxMm.map((high,i) => {
    const upper = i === width ? end === (leaf.localX[i] === 1) : i === 1 || outward > 0;
    return Math.round(((upper ? high : leaf.worldMinMm[i]) - asm.blockOriginMm[i]) * 1000) / 1000;
  });
  check(block.salonType === 'doorLift' && a.doorShiftMm === 0 &&
    equalVec(a.axisStartMm,endpoint(false),0) && equalVec(a.axisEndMm,endpoint(true),0) &&
    a.doorAngleDeg === sign * leaf.openingAngleDeg, 'Lift axis or direction mismatch');
}

function verifyLiftClearance(recipe) {
  const {liftMotion:cfg=recipe.kitchenMotion??recipe.roomMotion??recipe.hingeMotion,verdict} = recipe;
  const motion = analyzeMeasuredMotion(recipe,cfg);
  check(sameRecordValue(recipe.hingeClearances,motion.hingeClearances),'Hinge clearance mismatch');
  check(verdict?.kinematicsOk === motion.ok && (motion.ok ||
    (verdict.ok === false && verdict.status === 'blocked')), 'Lift motion verdict mismatch');
  const reported=verdict.issues.filter(i=>Array.isArray(i.ids));
  const expected=measuredVerdict({corner:recipe.corner,transfer:recipe.assemblies},{ok:true},motion).issues;
  check(sameRecordValue(reported,expected),'Lift conflict or safe limiter mismatch');
  const sweeps = new Map((motion.liftSweeps??[]).map(s => [s.doorId,s]));
  for (const asm of recipe.assemblies) for (const p of asm.panels) {
    if (p.hingeSide !== 'top') continue;
    // Before horizontal the handle at the pivot rises highest. Afterwards
    // the outer bottom corner rises until its radius points straight up.
    const h = p.worldMaxMm[1] - p.worldMinMm[1];
    const pull = Math.max(cfg.handleProjectionMm,recipe.corner?.handleMm[asm.wing] ?? 0);
    const theta = Math.min(p.openingAngleDeg * Math.PI / 180, Math.PI - Math.atan2(pull,h));
    const peak = p.worldMaxMm[1] + pull*Math.sin(theta) - h*Math.min(0,Math.cos(theta));
    const sweep = sweeps.get(p.identity);
    const ceiling=recipe.roomEnvelope?.survey.revealDepthMm?.top!==undefined
      ? recipe.roomEnvelope.siteCeilingYMm : cfg.ceilingYMm;
    check(near(sweep?.maxMm[1],peak,1e-6) && (ceiling===undefined ? sweep.ceilingClearanceMm===undefined :
      near(sweep.ceilingClearanceMm,ceiling-peak,1e-6)), 'Lift sweep does not match the finished panel');
  }
}

// An edited album or imported recipe must retain the same physical blockers.
export function verifyInstallationReports(recipe) {
  const {roomEnvelope:room,deliveryAndErection:delivery,verdict}=recipe;
  const cfg=recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion??recipe.hingeMotion;
  check((recipe.hingeMotion===undefined || (!room && recipe.hingeMotion?.hingeKinematics!==undefined)) &&
    (cfg?.hingeKinematics!==undefined)===(recipe.hingeClearances!==undefined),'Missing hinge motion inputs or report');
  const sources=recipe.ceilingSourcesYMm;
  check(sources===undefined || (sources && typeof sources==='object' && !Array.isArray(sources) &&
    Object.keys(sources).length && Object.keys(sources).every(k=>['site','measured','options','room'].includes(k))),
    'Invalid ceiling sources');
  const {ceilingYMm,siteCeilingYMm}=ceilingLimits(sources??{});
  check(cfg?.ceilingYMm===ceilingYMm && verdict?.ceilingYMm===ceilingYMm &&
    [recipe.roomMotion,recipe.liftMotion,recipe.kitchenMotion,recipe.hingeMotion,recipe.openingMotion]
      .filter(c=>c!==undefined).length<=1 &&
    (room!==undefined || sources?.room===undefined) &&
    [room,delivery].every(r=>r===undefined || (r?.ceilingYMm===ceilingYMm && r.siteCeilingYMm===siteCeilingYMm)),
    'Ceiling source or motion verdict mismatch');
  if (room!==undefined) {
    verifyRoomEnvelope(recipe,sameRecordValue);
    const bounds=roomMotionInputs(room.survey,recipe.projectBoundsMm.depth,recipe.frontFacing,!!recipe.corner);
    check(cfg && sources?.room===bounds.ceilingYMm &&
      bounds.obstacles.every(box=>cfg.obstacles?.some(o=>sameRecordValue(o,box))),
      'Room motion constraints missing or weakened');
    verifyLiftClearance(recipe);
  } else check(!recipe.roomMotion && !recipe.assemblies.some(a=>a.shadowGap!==undefined ||
    a.liftOffClearanceMm!==undefined || a.kitchenUse==='wall'),'Missing room survey');
  if (!room && cfg?.hingeKinematics!==undefined) verifyLiftClearance(recipe);
  if (delivery!==undefined) verifyDelivery(recipe,sameRecordValue);
  check(sameRecordValue(verdict?.installation,installationSummary(recipe)),'Installation summary mismatch');
  if (room || delivery) {
    const issues=installationIssues(recipe);
    check(sameRecordValue(verdict.issues.filter(i=>i.check),issues) &&
      (!issues.length || (verdict.ok===false && verdict.status==='blocked')),'Installation verdict mismatch');
  }
}

export function requiresThickHinge(assemblies,bindings=[]) {
  return assemblies?.some(a=>a.panels.some(p=>p.role==='door' && p.hingeSide!=='top' &&
    [32,33].includes(p.finishedThicknessMm) &&
    !bindings.some(b=>b.panelId===p.identity && b.article==='71B9550' &&
      ['173L6100','175H3100'].includes(b.plateArticle))));
}

export function validateMeasuredDraftRecipe(recipe,{native=false,review}={}) {
  check(recipe && typeof recipe === 'object', 'Missing measured draft recipe');
  if (native) {
    if (requiresThickHinge(recipe.assemblies,recipe.hardwareBindings)) throw Error('thick-door-95 catalogCalibrationRequired');
    if (recipe.doorHardware || recipe.workshopHardware) {
      const missing=recipe.orderScope==='full-order'?recipe.carcass?.unresolved:[];
      throw Error('Calculated hardware requires a calibrated binding'+
        (missing?.length?' / unresolved required carcass contacts: '+missing.join(', '):''));
    }
    requireNativeCalibration(recipe.fittings??[]);
  }
  check(recipe.schemaVersion === MEASURED_DRAFT_SCHEMA_VERSION, 'Unsupported measured draft schemaVersion');
  check(recipe.rearGrooveIdentity===undefined || recipe.rearGrooveIdentity==='local-v1','Invalid rear groove identity');
  check(recipe.purpose === 'measured-carcass-draft', 'Unexpected measured draft purpose');
  check(typeof recipe.projectId === 'string' && /^measured-[a-f0-9]{32}$/.test(recipe.projectId),
    'Invalid measured draft projectId');
  check(typeof recipe.source === 'string' && recipe.source.trim().length > 0, 'Missing recipe source');
  check(recipe.engineeringApproved === false &&
    recipe.productionApproved === false &&
    recipe.manufacturingBlankSizesVerified === false &&
    recipe.attachmentVerified === false &&
    recipe.nativeVerified === false,
    'Measured draft recipe cannot pre-claim approval or verification');
  check(Array.isArray(recipe.assemblies) && recipe.assemblies.length > 0 &&
    recipe.assemblies.length <= MAX_ASSEMBLIES, 'Invalid recipe assemblies');
  if (recipe.numbering !== undefined) {
    check(recipe.numbering && typeof recipe.numbering === 'object' && !Array.isArray(recipe.numbering) &&
      Object.keys(recipe.numbering).every(k => k === 'comparePanelNames') &&
      typeof recipe.numbering.comparePanelNames === 'boolean',
      'Invalid recipe numbering options');
  }
  if (recipe.frontFacing !== undefined) {
    check(recipe.frontFacing === '-Z' || recipe.frontFacing === '+Z', 'Invalid recipe frontFacing');
  }
  const frontPlusZ = recipe.frontFacing === '+Z';
  const corner=recipe.corner;
  const lifts = recipe.assemblies.some(hasLift);
  const cfg = recipe.liftMotion;
  const modern=recipe.kitchenMotion;
  const kitchen=recipe.assemblies.some(hasKitchenMotion) ||
    (modern && (modern.ceilingYMm!==undefined || (corner && modern.handleProjectionMm>0)));
  check(kitchen && !lifts ? modern && typeof modern.animated==='boolean' &&
    typeof modern.enforce==='boolean' && Number.isFinite(modern.handleProjectionMm) && modern.handleProjectionMm>=0 &&
    (modern.ceilingYMm===undefined || Number.isFinite(modern.ceilingYMm) && modern.ceilingYMm>0) &&
    !!recipe.frontFacing : modern===undefined,'Invalid kitchen motion inputs');
  check(lifts ? cfg && typeof cfg.animated === 'boolean' && typeof cfg.enforce === 'boolean' &&
    Number.isFinite(cfg.handleProjectionMm) && Number.isFinite(cfg.doorMaxAngleDeg) &&
    (cfg.ceilingYMm === undefined || Number.isFinite(cfg.ceilingYMm) && cfg.ceilingYMm > 0) &&
    recipe.frontFacing !== undefined : cfg === undefined, 'Invalid lift motion inputs');
  const curves = syntheticCurvedPanels();
  if(recipe.panelLab!==undefined){
    check(recipe.panelLab===true && recipe.assemblies.length===1 && recipe.assemblies[0].id==='probe' &&
      !recipe.fittings && !recipe.assemblies[0].animatedBlocks &&
      recipe.assemblies[0].panels.length===4 && equalVec(recipe.assemblies[0].blockOriginMm,[0,0,0]),
      'Invalid panel lab scope');
  }

  const seenAssemblyIds = new Set();
  const seenIdentities = new Set();
  const seenDesignations = new Set();
  const seenAnimatedIds = new Set();
  const openingGaps=[];
  const boxes = [];
  let panelsCount = 0;
  let bandsCount = 0;
  let bandLengthUm = 0;
  let veneersCount = 0;
  let mitreCutsCount = 0;
  let groovesCount = 0;
  let curvedPanelsCount = 0;
  let animatedBlocksCount = 0;

  if (corner!==undefined) {
    check(recipe.assemblies.reduce((sum,a)=>sum+a.panels.length,0)<=MAX_TOTAL_PANELS,
      'Recipe exceeds maximum panel limit');
    verifyCorner(recipe);
  }

  const localAssemblies=recipe.assemblies.map(asm=>corner?
    linearAssembly(asm,cornerFrame(corner,asm.wing,recipe.frontFacing).shift):asm);
  const details=validateShelfDetails(recipe.shelfDetails);
  const views=dishwasherViews(localAssemblies,frontPlusZ,recipe.projectBoundsMm,corner,(cfg??modern)?.handleProjectionMm);
  for (const [asmIndex,asm] of recipe.assemblies.entries()) {
    check(asm && typeof asm.id === 'string' && asm.id.trim().length > 0 && !seenAssemblyIds.has(asm.id),
      'Invalid or duplicate assembly in recipe');
    seenAssemblyIds.add(asm.id);
    check(typeof asm.blockName === 'string' && asm.blockName.trim().length > 0, 'Missing assembly blockName');
    if (asm.displayName !== undefined) checkDisplayName(asm.displayName);
    const blockOriginUm = toVecUm(asm.blockOriginMm);
    check(Array.isArray(asm.panels) && asm.panels.length > 0, `Empty panels in assembly ${asm.id}`);
    check(panelsCount + asm.panels.length <= MAX_TOTAL_PANELS, 'Recipe exceeds maximum panel limit');

    const slots = drawerSlots(asm.spec);
    const typed = asm.panels.some(p => p.role !== undefined);
    check(typed || !hasEquipment(asm.spec),'Equipment requires typed panels');
    const partIds = new Set();
    for (const p of asm.panels) {
      check(typeof p.panelId === 'string' && p.panelId.length && !partIds.has(p.panelId), 'Duplicate or missing panelId');
      partIds.add(p.panelId);
      const expected = decodePanelSlot(p.panelId, slots);
      check((!lifts || typed) && (expected.hingeSide !== 'top' || hasLift(asm)),
        'Lift motion requires declared panel roles and doors');
      if (typed) {
        check(p.identity === asm.id + '/' + p.panelId &&
          ['role','drawerId','sectionId','hingeSide'].every(key => p[key] === expected[key]),
          'Panel role or owner differs on ' + p.panelId);
        if (p.role === 'door') {
          check(Number.isFinite(p.openingAngleDeg) && p.openingAngleDeg >= 1 && p.openingAngleDeg <= 180,
            'Invalid opening angle on ' + p.panelId);
          if (lifts || kitchen) check(p.openingAngleDeg === resolveDoorAngleDeg(
            {id:p.identity,maxAngleDeg:(cfg??modern).doorMaxAngleDeg}, (cfg??modern).doorLimiters),
            'Lift project door limiter mismatch');
        } else check(p.openingAngleDeg === undefined, 'Non-door opening angle');
      } else {
        check(p.drawerId === undefined && p.hingeSide === undefined && p.sectionId === undefined &&
          p.openingAngleDeg === undefined, 'Missing role on annotated panel');
      }
    }
    if (!corner) check(asm.quarterTurn===undefined && asm.wing===undefined && asm.frontFacing===undefined &&
      asm.panels.every(p=>p.frontAxis===undefined && !/^corner-(filler|plinth|support)$/.test(p.panelId)),
      'Unexpected corner transform');
    const local=views.get(asm.id)??localAssemblies[asmIndex];
    const row=corner?.[asm.wing];
    // A shallower return can extend more than one module past the base
    // span. verifyCorner already checks each unit against its tier in world mm.
    const upperTier = corner?.tiers?.some(t => {
      const anchor = t[asm.wing]?.anchorId;
      return anchor && (asm.id === anchor || asm.id.startsWith(anchor.split('/').slice(0,2).join('/')+'/unit/'));
    });
    if (!asm.spec?.dishwasher) {
      verifyInstallation(local,frontPlusZ,row?{width:row.spanMm,height:recipe.projectBoundsMm.height,
        depth:row.depthMm}:recipe.projectBoundsMm,row?.anchorId===asm.id || upperTier);
      verifyCarcassOptions(local, frontPlusZ, slots,recipe.rearGrooveIdentity==='local-v1');
      if (local.spec?.doors || local.spec?.sections?.some(s => s.doors)) {
        const {issues,gaps} = installedDoorGaps({id:local.id,spec:local.spec,layout:{placements:local.panels}});
        openingGaps.push(...gaps);
        for (const issue of issues) check(recipe.verdict?.ok===false && recipe.verdict.status==='blocked' &&
          recipe.verdict.issues.some(i=>sameRecordValue(i,issue)),'Half-overlay conflict missing from verdict');
      }
    }
    verifyKitchenCarcass(local,frontPlusZ);
    verifyGola(local,frontPlusZ);
    for (const dr of [...(asm.spec?.drawers ?? []), ...(asm.spec?.sections ?? []).flatMap(s => s.drawers ?? [])]) {
      if (dr.boxBottomYmm === undefined) continue;
      const owned = asm.panels.filter(p => panelSemantics(p, slots).drawerId === dr.id);
      check(owned.length === (dr.front ? 6 : 5) && owned.every(p => slots.has(p.panelId)),
        'Incomplete or unexpected drawer parts on ' + dr.id);
    }
    for (const p of asm.panels) {
      check(p && typeof p.identity === 'string' && p.identity.length > 0 && !seenIdentities.has(p.identity),
        'Invalid or duplicate panel identity');
      check(typeof p.name === 'string' && p.name.length > 0, 'Invalid panel name');
      if (p.displayName !== undefined) {
        checkDisplayName(p.displayName);
        check(p.identity === asm.id + '/' + p.panelId, 'Invalid displayed panel identity');
      }
      check(typeof p.designation === 'string' && p.designation.length > 0 && !seenDesignations.has(p.designation),
        'Invalid or duplicate panel designation');
      seenIdentities.add(p.identity);
      seenDesignations.add(p.designation);
      check(typeof p.material === 'string' && p.material.trim().length > 0, 'Invalid panel material');
      check([0,1,2].includes(p.textureOrientation) && [0,1].includes(p.frontFace), 'Invalid panel finish orientation');
      check(validateOrthonormalRightHanded(p.localX, p.localY, p.localZ), 'Invalid panel basis in recipe');
      if(recipe.panelLab){
        const i=panelsCount;
        const id=['bend','round','stack','leather'][i];
        check(p.panelId===id && p.identity==='probe/'+id &&
          JSON.stringify(p.curve)===JSON.stringify(curves[i]) && !p.mitreCuts && !p.bands?.length &&
          equalVec(p.localX,[1,0,0]) && equalVec(p.localY,[0,1,0]) &&
          equalVec(p.worldMinMm,[i*500,0,0]) && equalVec(p.faceSizeMm,[300,200,[16,16,33,17][i]]) &&
          p.coreThicknessMm===16,'Unexpected panel lab geometry');
      }else if(p.curve!==undefined){
        validateGeneralPanelCurve(p,p.curve);
        curvedPanelsCount++;
      }

      const widthUm = toUm(p.faceSizeMm?.[0], { allowZero: false });
      const heightUm = toUm(p.faceSizeMm?.[1], { allowZero: false });
      const finishedUm = toUm(p.faceSizeMm?.[2], { allowZero: false });
      const coreUm = toUm(p.coreThicknessMm, { allowZero: false });
      check(toUm(p.finishedThicknessMm, { allowZero: false }) === finishedUm, 'Panel finishedThicknessMm mismatch');
      const panelOriginUm = toVecUm(p.panelOriginMm);
      const worldMinUm = toVecUm(p.worldMinMm);
      const worldMaxUm = toVecUm(p.worldMaxMm);
      toUm(p.frontPlaneZ, { allowZero: true, allowNegative: true });

      check(Array.isArray(p.bands) && Array.isArray(p.plastics), 'Missing bands/plastics arrays');
      if (p.panelId === 'back') check(!p.bands.length && !p.plastics.length, 'Unexpected rear finish');
      let frontVeneerUm = 0;
      let backVeneerUm = 0;
      for (const pl of p.plastics) {
        check(pl && typeof pl.material === 'string' && pl.material.trim().length > 0, 'Invalid veneer material');
        toUm(pl.materialWidthMm,{allowZero:true});
        check([0,1,2].includes(pl.textureOrientation),'Invalid veneer texture orientation');
        const tUm = toUm(pl.thicknessMm, { allowZero: false });
        if (pl.isFront === true && pl.side === 0) frontVeneerUm += tUm;
        else if (pl.isFront === false && pl.side === 1) backVeneerUm += tUm;
        else throw new Error('Invalid veneer side');
        veneersCount++;
      }
      check(coreUm + frontVeneerUm + backVeneerUm === finishedUm, 'Core + veneers does not equal finished thickness');
      check(toUm(p.coreOffsetZMm, { allowZero: true }) === backVeneerUm, 'coreOffsetZMm mismatch');

      const projected = projectPanelBoundsUm({
        blockOriginUm,
        panelOriginUm,
        localX: p.localX,
        localY: p.localY,
        localZ: p.localZ,
        widthUm,
        heightUm,
        coreUm,
        frontVeneerUm,
        backVeneerUm
      });
      check(
        projected.min[0] === worldMinUm[0] && projected.min[1] === worldMinUm[1] && projected.min[2] === worldMinUm[2] &&
        projected.max[0] === worldMaxUm[0] && projected.max[1] === worldMaxUm[1] && projected.max[2] === worldMaxUm[2],
        `Recipe bounds inconsistent on ${p.identity}`
      );

      const detail=details.get(p.identity);
      if (detail) {
        const local=localAssemblies[asmIndex],shelf=local.panels.find(q=>q.identity===p.identity);
        check(panelSemantics(shelf,slots).role==='shelf' && p.appliedSideGapMm===detail.sideGapMm,'Wrong shelf detail target or clearance');
        for (const left of [true,false]) {
          const carriers=local.panels.filter(q=>['side','partition'].includes(panelSemantics(q).role) &&
            q.worldMinMm[1]<=shelf.worldMinMm[1] && q.worldMaxMm[1]>=shelf.worldMaxMm[1] &&
            Math.round(1000*(left?shelf.worldMinMm[0]-q.worldMaxMm[0]:q.worldMinMm[0]-shelf.worldMaxMm[0]))===
              Math.round(1000*detail.sideGapMm));
          check(carriers.length===1,'Shelf side clearance differs from opening');
        }
        if (detail.edgesMm) {
          const front=shelf.localY[2]===(frontPlusZ?1:-1)?'top':'bottom';
          check(shelf.localX[0]===1 && Math.abs(shelf.localY[2])===1 &&
            (!recipe.craft?.policies || recipe.craft.policies[asm.id]?.body==='ldsp') &&
            p.bands.length===4 && p.bands.every(b=>{
              const side=b.edge===front?'front':['left','right'].includes(b.edge)?b.edge:'rear';
              return b.clipPanel && b.thicknessMm===detail.edgesMm[side];
            }),'Shelf edge treatment mismatch');
        }
        details.delete(p.identity);
      }
      let veneerShelf=false;
      if (p.veneerPolicy!==undefined) {
        check(p.veneerPolicy && typeof p.veneerPolicy==='object','Invalid veneer policy');
        const {frontMm,backMm}=visibleVeneer(p.veneerPolicy);
        check(coreUm===16000 && frontVeneerUm===frontMm*1000 && backVeneerUm===backMm*1000 &&
          p.plastics.length===(frontMm+backMm)*2,'Invalid visible veneer pack');
        veneerShelf=panelSemantics(p,slots).role==='shelf' && !detail?.edgesMm &&
          recipe.craft?.policies?.[asm.id]?.body!=='enamel';
        if (veneerShelf) check(p.bands.length===4 && p.bands.every(b=>b.thicknessMm===.5 &&
          b.material===(p.veneerPolicy.edgeMaterial??p.plastics[0].material) && b.clipPanel),'Missing shelf veneer edges');
      }
      const isFourEdgeFront = veneerShelf || !!detail?.edgesMm || ['door','drawer-facade','dishwasher-facade'].includes(panelSemantics(p, slots).role);
      const seenBandEdges = new Set();
      // Enamel requires a separate, complete LRBT inventory in validateCraftInventory.
      if (isFourEdgeFront && (p.bands.length > 0 || p.hingeSide === 'top' && recipe.craft?.policies?.[asm.id]?.door!=='enamel')) {
        check(p.bands.length === 4, 'Door edge banding must cover all four edges');
      }
      for (const b of p.bands) {
        const validEdge = isFourEdgeFront
          ? ['left', 'right', 'bottom', 'top'].includes(b?.edge)
          : p.role==='rail-upright'?b?.edge==='bottom':b?.edge === 'front';
        check(b && validEdge && !seenBandEdges.has(b.edge) && typeof b.clipPanel === 'boolean' &&
          typeof b.material === 'string' && b.material.length > 0,
          'Invalid edge band in recipe');
        seenBandEdges.add(b.edge);
        toUm(b.thicknessMm, { allowZero: false });
        check(toUm(b.widthMm, { allowZero: false }) === finishedUm, 'Band width does not match finished thickness');
        if (b.edge === 'front') {
          const axis=p.frontAxis??2;
          const positive=asm.frontFacing?asm.frontFacing[0]==='+':frontPlusZ;
          check(p.localZ[axis] === 0 && toUm(p.frontPlaneZ, {allowZero:true, allowNegative:true}) ===
            (positive ? worldMaxUm : worldMinUm)[axis], 'Invalid front band datum');
        }
        const expectedLenUm = isFourEdgeFront
          ? (b.edge === 'left' || b.edge === 'right' ? heightUm : widthUm)
          : (p.localX[p.frontAxis??2] === 0 ? widthUm : heightUm);
        check(toUm(b.lengthMm, { allowZero: false }) === expectedLenUm, 'Panel band length mismatch');
        bandLengthUm += toUm(b.lengthMm, { allowZero: false });
        bandsCount++;
      }

      computePanelCutSizeMm(p);
      const panelCuts = p.mitreCuts === undefined ? [] : p.mitreCuts;
      check(Array.isArray(panelCuts), 'Invalid mitreCuts array on ' + p.identity);
      if (panelCuts.length > 0) {
        check(p.panelId !== 'back', 'Mitre cut forbidden on rear panel');
        const seenCutEdges = new Set();
        for (const cut of panelCuts) {
          check(cut && (cut.axis === 0 || cut.axis === 1) && typeof cut.max === 'boolean' &&
            typeof cut.high === 'boolean' && typeof cut.name === 'string' && cut.name.length > 0 &&
            typeof cut.sign === 'string' && cut.sign.length > 0, 'Invalid mitre cut in recipe');
          const key = `${cut.axis}:${cut.max}`;
          check(!seenCutEdges.has(key), 'Duplicate mitre cut edge in recipe');
          seenCutEdges.add(key);
          mitreCutsCount++;
        }
        for (const axis of [0, 1]) {
          const onAxis = panelCuts.filter(c => c.axis === axis);
          if (onAxis.length > 0) {
            const dimUm = axis === 0 ? widthUm : heightUm;
            check(dimUm > onAxis.length * finishedUm, 'Mitre cut exceeds panel extent in recipe');
          }
        }
      }

      const panelGrooves = p.grooves === undefined ? [] : p.grooves;
      check(Array.isArray(panelGrooves), 'Invalid grooves array on ' + p.identity);
      if (panelGrooves.length > 0) {
        check(p.panelId !== 'back' && !panelCuts.length && !p.curve && !p.plastics.length,
          'Groove conflicts with rear, bevel, curve or face layers on ' + p.identity);
        verifyGrooveLayout(panelGrooves,p.faceSizeMm,recipe.minWebMm);
        if (usesOperationSigns(panelGrooves)) check(panelGrooves.every(g=>g.sign===operationSign(g)),
          'Machining identity mismatch on '+p.identity);
        for (const g of panelGrooves) {
          check(g && (g.axis === 0 || g.axis === 1) && typeof g.highFace === 'boolean' &&
            typeof g.stopped === 'boolean' && typeof g.name === 'string' && g.name.length > 0 &&
            typeof g.sign === 'string' && g.sign.length > 0 &&
            Number.isFinite(g.centerMm) && Number.isFinite(g.startMm) && Number.isFinite(g.endMm) &&
            g.endMm > g.startMm && Number.isFinite(g.widthMm) && g.widthMm > 0 &&
            Number.isFinite(g.depthMm) && g.depthMm >= 2 - COORD_EPS &&
            (g.through===true ? g.depthMm===p.finishedThicknessMm : g.through===undefined && p.finishedThicknessMm - g.depthMm >= 4 - COORD_EPS) &&
            Array.isArray(g.worldMinMm) && g.worldMinMm.length === 3 &&
            Array.isArray(g.worldMaxMm) && g.worldMaxMm.length === 3 &&
            [0, 1, 2].every(k => g.worldMaxMm[k] > g.worldMinMm[k] &&
              g.worldMinMm[k] >= p.worldMinMm[k] - COORD_EPS &&
              g.worldMaxMm[k] <= p.worldMaxMm[k] + COORD_EPS),
            'Invalid panel groove in recipe on ' + p.identity);
          groovesCount++;
        }
      }

      boxes.push({
        identity: p.identity, asmId: asm.id, panelId: p.panelId,
        min: p.worldMinMm, max: p.worldMaxMm,
        ...(panelGrooves.length > 0 ? { grooves: panelGrooves } : {})
      });
      panelsCount++;
    }

    const assignedPanels = new Set();
    if (asm.animatedBlocks !== undefined) {
      check(Array.isArray(asm.animatedBlocks), `Invalid animatedBlocks in assembly ${asm.id}`);
      const asmPanelIds = new Set(asm.panels.map(p => p.identity));
      for (const ab of asm.animatedBlocks) {
        check(ab && typeof ab === 'object' && !Array.isArray(ab), 'Invalid animated block entry');
        check(typeof ab.id === 'string' && ab.id.trim().length > 0 && !seenAnimatedIds.has(ab.id),
          'Invalid or duplicate animated block id');
        seenAnimatedIds.add(ab.id);
        check(typeof ab.name === 'string' && ab.name.trim().length > 0, 'Invalid animated block name');
        check(Array.isArray(ab.panelIdentities) && ab.panelIdentities.length > 0,
          'Animated block requires at least one panel');
        for (const pid of ab.panelIdentities) {
          check(typeof pid === 'string' && asmPanelIds.has(pid) && !assignedPanels.has(pid),
            'Animated block references unknown or duplicate panel: ' + pid);
          assignedPanels.add(pid);
        }
        const a = ab.animation;
        check(ab.salonType !== 'doorLift' || lifts, 'Lift animation requires a lift door');
        check(a?.kind!=='rotate' || (typed && recipe.frontFacing!==undefined),
          'Rotating fronts require panel roles and frontFacing');
        if (typed) {
          const members = asm.panels.filter(p => ab.panelIdentities.includes(p.identity));
          const first = members[0];
          if (a?.kind === 'slide') {
            check(first.drawerId && ab.salonType === 'box' &&
              ab.id === drawerMotionId(asm.id, asm.panels, first.drawerId) &&
              asm.panels.every(p => members.includes(p) === (p.drawerId === first.drawerId)),
              'Inconsistent animated drawer membership');
          } else if (a?.kind==='rotate' && first.role==='dishwasher-facade') {
            const {dishwasher:d,widthMm:W,depthMm:D}=asm.spec;
            const axis=x=>[x,d.pivotHeightMm,frontPlusZ?D-d.pivotInsetMm:d.pivotInsetMm];
            const turn=asm.quarterTurn;
            check(members.length===1 && ab.id===first.identity && ab.salonType==='doorFlap' &&
              a.doorShiftMm===0 && a.doorAngleDeg===(frontPlusZ?90:-90) &&
              equalVec(a.axisStartMm,rotateVector(axis(d.facade.sideGapMm),turn)) &&
              equalVec(a.axisEndMm,rotateVector(axis(W-d.facade.sideGapMm),turn)),'Dishwasher pivot mismatch');
          } else if (a?.kind === 'rotate') {
            check(members.length === 1 && first.role === 'door' && ab.id === first.identity,
              'Inconsistent animated door membership');
            if (first.hingeSide === 'top') verifyLiftRotation(asm,first,ab,asm.frontFacing ?? recipe.frontFacing);
            else verifySideRotation(asm,first,ab,asm.frontFacing ?? recipe.frontFacing);
          }
          if (a?.kind==='rotate') check(opensOutward(recipe.frontFacing,asm.quarterTurn,
            first.role==='dishwasher-facade'?'bottom':first.hingeSide,first.worldMinMm,first.worldMaxMm,asm.blockOriginMm,a),
            'Corner or linear animated door must open outward');
        }
        check(a && typeof a === 'object' && typeof a.durationSec === 'number' &&
          Number.isFinite(a.durationSec) && a.durationSec > 0 && a.durationSec <= 60,
          'Invalid animation duration on ' + ab.id);
        if (a.kind === 'slide') {
          check(SLIDE_SALON_TYPES.has(ab.salonType), 'Invalid slide salonType on ' + ab.id);
          const sUm = toVecUm(a.axisStartMm);
          const eUm = toVecUm(a.axisEndMm);
          const len = Math.hypot(eUm[0] - sUm[0], eUm[1] - sUm[1], eUm[2] - sUm[2]);
          check(len > 100, 'Zero slide vector on ' + ab.id);
          if (corner) {
            const drawer=[...(asm.spec.drawers??[]),...(asm.spec.sections??[]).flatMap(s=>s.drawers??[])]
              .find(d=>d.id===asm.panels.find(p=>p.identity===ab.panelIdentities[0]).drawerId);
            const axis=asm.wing==='B'?0:2;
            check(drawer && sUm.every(n=>n===0) && eUm.every((n,i)=>n===(i===axis?
              drawer.nominalLengthMm*(asm.frontFacing[0]==='+'?1000:-1000):0)), 'Corner slide direction mismatch');
          }
        } else if (a.kind === 'rotate') {
          check(ROTATE_SALON_TYPES.has(ab.salonType), 'Invalid rotate salonType on ' + ab.id);
          check(typeof a.doorAngleDeg === 'number' && Number.isFinite(a.doorAngleDeg) &&
            Math.abs(a.doorAngleDeg) >= 1 && Math.abs(a.doorAngleDeg) <= 180,
            'Invalid doorAngleDeg on ' + ab.id);
          check(typeof a.doorShiftMm === 'number' && Number.isFinite(a.doorShiftMm) &&
            Math.abs(a.doorShiftMm) <= 500, 'Invalid doorShiftMm on ' + ab.id);
          if (a.axisStartMm !== undefined || a.axisEndMm !== undefined) {
            const sUm = toVecUm(a.axisStartMm);
            const eUm = toVecUm(a.axisEndMm);
            const len = Math.hypot(eUm[0] - sUm[0], eUm[1] - sUm[1], eUm[2] - sUm[2]);
            check(len > 100, 'Zero rotation axis on ' + ab.id);
          }
        } else {
          throw new Error('Unsupported animation kind on ' + ab.id);
        }
        animatedBlocksCount++;
      }
    }
    if (lifts || kitchen) check(asm.panels.every(p => assignedPanels.has(p.identity) ===
      ((cfg??modern).animated && (p.role === 'door' || p.role==='dishwasher-facade' || p.drawerId !== undefined))), 'Lift project animation membership mismatch');
  }

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const overlap = boxesOverlapStrictly(boxes[i].min, boxes[i].max, boxes[j].min, boxes[j].max);
      check(!overlap || isGroovedBackOverlap(boxes[i], boxes[j]),
        `Recipe overlap between ${boxes[i].identity} and ${boxes[j].identity}`);
    }
  }

  check(!details.size,'Unknown shelf detail target');
  const expectedMirrorPairs = buildMirroredBevelPairs(recipe.assemblies);
  const actualMirrorPairs = recipe.mirroredBevelPairs ?? [];
  check(JSON.stringify(actualMirrorPairs) === JSON.stringify(expectedMirrorPairs),
    'Recipe mirroredBevelPairs mismatch');

  const fittings = recipe.fittings === undefined ? [] : recipe.fittings;
  const holeCount = validateFittingLayout(fittings, recipe.assemblies, { frontFacing: recipe.frontFacing });
  const donors=fittings.filter(f=>f.donor);
  if (donors.length || recipe.donorJoinery!==undefined) {
    const expected=compileCarcassJoinery(recipe.assemblies,recipe.donorJoinery,{frontFacing:recipe.frontFacing});
    check(sameRecordValue(expected,donors),'Donor joinery differs from pinned sites');
  }
  check(sameRecordValue(frontDatums(recipe),recipe.frontDatums??[]),'Installation front datum mismatch');
  for (const f of fittings) if (f.modelGapMm!==undefined) {
    const asm=recipe.assemblies.find(a=>a.panels.some(p=>p.identity===f.panelIds[1]));
    const d=doorSpecFor(asm,asm.panels.find(p=>p.identity===f.panelIds[1]));
    check(d?.modelGapMm===f.modelGapMm && d.workingGapMm===f.workingGapMm &&
      recipe.hardwareBindings?.some(b=>b.panelId===f.panelIds[1] &&
        b.article===(f.kind==='hinge'?f.requiredMemberPatterns[0]:'956A1002')),'Split mount requires matching door and binding');
  }
  for (const f of fittings) if (f.diagnosticStud!==undefined)
    check(recipe.hardwareBindings?.some(b=>b.panelId===f.panelIds[1] && b.diagnosticStud===f.diagnosticStud &&
      b.article==='FLIPPER' && !b.manualSites),'Diagnostic stud requires a matching binding');
  for (const f of fittings) {
    const article=f.requiredMemberPatterns?.[0];
    if (article==='71B9550' || article==='560F5500B TANDEM MP ZN')
      check(recipe.hardwareBindings?.some(b=>b.article===article.split(' ')[0] && b.catalogId===f.catalogId &&
        b.sha256===f.sha256 && (article==='71B9550'?f.panelIds[1]===b.panelId:f.panelIds.includes(b.panelId))),
        'Catalog study requires a matching binding');
  }
  if (recipe.hardwareBindings !== undefined) {
    // Reconcile pinned sites before diagnosing interactions with adjacent
    // machining. The worker must not attribute a stale pin to the workshop.
    verifyBoundHardware(recipe);
  }
  const gaps=evaluateProductionCompliance({openingGaps});
  check(gaps.ok ? recipe.doorGapIssues===undefined :
    (!native && recipe.verdict?.complianceOk===false && recipe.verdict.ok===false &&
     recipe.verdict.status==='blocked' && sameRecordValue(gaps.gostIssues,recipe.doorGapIssues)),
    'Installed door gap exceeds specification or differs from verdict');
  validateCraftInventory(recipe);
  if (recipe.craft!==undefined || recipe.doorHardware!==undefined || recipe.workshopHardware!==undefined || fittings.length) {
    check(recipe.craft?.engineering && recipe.craft.policies!==undefined,'Missing craft inputs');
    const report=evaluateCraftEngineering(recipe,recipe.craft.engineering);
    if (review) review.craftEngineering=report;
    if (native) check(report.ok && !wetZoneIssues(recipe.assemblies,recipe.craft.policies).length,
      'Blocked machining or shelf design');
    check(sameRecordValue(report.layout,recipe.craft.layout) &&
      sameRecordValue(report.layout?report.machining:undefined,recipe.craft.machining),
      'Craft conflict or stale machining schedule');
    for (const issue of [...report.issues,...wetZoneIssues(recipe.assemblies,recipe.craft.policies)])
      check(recipe.verdict?.ok===false && recipe.verdict.status==='blocked' &&
        recipe.verdict.issues.some(i=>sameRecordValue(i,issue)),
        'Craft conflict missing from verdict');
  } else if (groovesCount) {
    const audit=auditPanelMachining(recipe,[],{tipMm:recipe.tipMm});
    if (native) check(!audit.issues.length,'Blocked machining design');
    for (const issue of audit.issues)
      check(recipe.verdict?.ok===false && recipe.verdict.status==='blocked' &&
        recipe.verdict.issues.some(i=>sameRecordValue(i,issue)), 'Machining conflict missing from verdict');
  }
  if (review) {
    const warnings=review.craftEngineering?.unverified.map(i=>i.code)??[];
    Object.assign(review,{ok:recipe.verdict?.complianceOk===true,gostWarnings:gaps.gostWarnings,
      gostIssues:gaps.gostIssues,unverified:[...new Set([...(recipe.unverified??[]),...warnings])]});
  }
  verifyLedChannels(recipe,sameRecordValue);
  verifyWardrobeRails(recipe,sameRecordValue);
  verifyLedClearance(recipe);
  verifyKitchenClearances(recipe);
  verifyDishwasherVolume(recipe);
  verifyGolaClearance(recipe);
  check(recipe.totals &&
    (recipe.totals.fittings ?? 0) === fittings.length &&
    (recipe.totals.mitreCuts ?? 0) === mitreCutsCount &&
    (recipe.totals.grooves ?? 0) === groovesCount &&
    (recipe.totals.curvedPanels ?? 0) === (recipe.panelLab ? 0 : curvedPanelsCount) &&
    (recipe.totals.animatedBlocks ?? 0) === animatedBlocksCount &&
    recipe.totals.assemblies === recipe.assemblies.length &&
    recipe.totals.panels === panelsCount &&
    recipe.totals.bands === bandsCount &&
    near(recipe.totals.totalBandLengthMm, bandLengthUm / 1000) &&
    recipe.totals.veneers === veneersCount &&
    recipe.totals.calculatedHoles === holeCount,
    'Recipe totals mismatch');

  verifyInstallationReports(recipe);
  if (!recipe.roomEnvelope && !recipe.hingeClearances && (lifts || kitchen)) verifyLiftClearance(recipe);
  // Historical schema-1 receipts remain readable offline only.
  if (native || recipe.orderScope!==undefined || recipe.carcass!==undefined) {
    const actual=carcassContacts(recipe);
    if (native) requireCarcassContacts({...recipe,carcass:actual});
    check(sameRecordValue(actual,recipe.carcass),'Carcass contact or visibility evidence mismatch');
  }
  return true;
}

// Validate the actual local mesh, including both thickness directions and both
// CW/CCW bend arcs relative to the API's development arc.
// For quarter-circle round prisms, verify the entire oriented closed manifold on
// its exact uniform arc grid, including every cap and wall.
function checkRoundPrism({widthMm:w,heightMm:h,radiusMm:r,thicknessMm:t},vs) {
  check(Array.isArray(vs)&&vs.length>0&&vs.length%3===0,'Unexpected fillet resolution');
  const triCount=vs.length/3;
  check((triCount+4)%4===0,'Unexpected fillet resolution');
  const n=(triCount+4)/4;
  const steps=n-4;
  check(Number.isInteger(steps)&&steps>=4&&steps<=256,'Unexpected fillet resolution');
  const ring=[[0,0],[w,0]];
  for(let i=0;i<=steps;i++){
    const angle=Math.PI*i/(2*steps);
    ring.push([w-r+r*Math.cos(angle),h-r+r*Math.sin(angle)]);
  }
  ring.push([0,h]);
  check(vs.length===3*(4*n-4),'Unexpected fillet resolution');
  const ids=vs.map(([x,y,z])=>{
    const j=ring.findIndex(([u,v])=>Math.hypot(x-u,y-v)<=1e-9);
    check(j>=0&&(z===0||z===t),'Off-grid fillet vertex');
    return j+(z===t?n:0);
  });
  const edges=new Set();
  for(let i=0;i<ids.length;i+=3){
    const tri=ids.slice(i,i+3);
    const [a,b,c]=tri.map(v=>v%n);
    if(tri.every(v=>v<n)||tri.every(v=>v>=n)){
      const [[x,y],[u,v],[p,q]]=[ring[a],ring[b],ring[c]];
      check(((u-x)*(q-y)-(v-y)*(p-x))*(tri[0]<n?-1:1)>0,'Reversed fillet cap');
    }else{
      // Rotate to the horizontal edge. Its direction determines the wall normal.
      const k=tri.findIndex((v,j)=>(v<n)===(tri[(j+1)%3]<n));
      const start=tri[k],end=tri[(k+1)%3],other=tri[(k+2)%3]%n;
      check((start+n+(start<n?1:-1))%n===end%n&&(other===start%n||other===end%n),
        'Invalid fillet wall');
    }
    tri.forEach((v,j)=>{
      const edge=v+','+tri[(j+1)%3];
      check(!edges.has(edge),'Duplicate directed fillet edge');
      edges.add(edge);
    });
  }
  for(const edge of edges)check(edges.has(edge.split(',').reverse().join(',')),'Open fillet mesh');
}

export function isLabRoundCommit(recipe,before,after) {
  if(!recipe.panelLab)return false;
  const a=before.assemblies[0]?.panels[1],b=after.assemblies[0]?.panels[1];
  if(a?.identity!=='probe/round'||b?.identity!==a.identity||
    a.curveEvidence?.triangles!==64||b.curveEvidence?.triangles!==48)return false;
  if(!verifyMeasuredDraftReadback(recipe,before).ok||!verifyMeasuredDraftReadback(recipe,after).ok)return false;
  const projected=JSON.parse(JSON.stringify(before));
  const round=projected.assemblies[0].panels[1];
  round.curveEvidence.triangles=b.curveEvidence.triangles;
  round.curveVertices=b.curveVertices;
  return JSON.stringify(projected)===JSON.stringify(after);
}

// ArrangeObjects assigns article positions on panels and cloned fasteners.
// Preserve key order and every other field for the byte comparison and its digest.
export function unnumberedSnapshot(snapshot) {
  const strip=({articlePosition,...item})=>item;
  return {...snapshot,fittings:snapshot.fittings.map(strip),
    ...(snapshot.assemblies ? {assemblies:snapshot.assemblies.map(a=>({...a,panels:a.panels.map(strip)}))} : {})};
}

// Both inputs must already have passed independent readback. The pinned rigid
// connector has one through hole per receiving panel. A bore cannot move alone.
export function donorNumberingTransition(recipe,before,after) {
  if(!before?.fittings || !after?.fittings) return null;
  return donorDepthProjection(recipe,unnumberedSnapshot(before),unnumberedSnapshot(after),true);
}

// Both readbacks must already have passed with positions required. Reload
// preserves those positions and every calculated bore, including its depth.
export function donorReloadTransition(recipe,before,after) {
  return donorDepthProjection(recipe,before,after,false);
}

function donorDepthProjection(recipe,before,after,numbering) {
  const sites=new Map((recipe.fittings??[]).filter(site=>
    site.donor && site.kind==='connector' && site.assembly==='rigid').map(site=>[site.id,site]));
  if(!sites.size || !before?.fittings || !after?.fittings) return null;
  const projected=JSON.parse(JSON.stringify(before));
  const changes=[];
  for(const [i,item] of projected.fittings.entries()){
    const site=sites.get(item.id);
    if(!site) continue;
    const next=after.fittings[i];
    if(next?.id!==item.id) return null;
    for(const [index,definition] of item.definitions.entries()){
      const target=next.definitions[index],beforeT=definition.t,afterT=target?.t;
      if(beforeT===afterT) continue;
      const raw=item.rawDefinitions?.[index],nextRaw=next.rawDefinitions?.[index];
      const hole=site.bores[index],deltaMm=afterT-beforeT;
      if(![hole,definition,target,raw,nextRaw].every(h=>h?.drillMode===1) ||
        raw.t!==beforeT || nextRaw.t!==afterT || !Number.isFinite(beforeT) ||
        !Number.isFinite(afterT) || Math.abs(deltaMm)>1e-9) return null;
      const matches=b=>b.fittingId===item.id && b.panelId===hole.panelId && b.drillMode===1;
      const bores=projected.bores.filter(matches),observed=after.bores.filter(matches);
      if(bores.length!==1 || observed.length!==1) return null;
      const beforeBoreT=bores[0].t,afterBoreT=observed[0].t;
      if(!Number.isFinite(beforeBoreT) || !Number.isFinite(afterBoreT)) return null;
      definition.t=raw.t=afterT;
      const change={id:item.id,index,beforeT,afterT,deltaMm};
      if(numbering){
        if(Math.abs(afterBoreT-beforeBoreT)>1e-9 || Math.abs(afterT-afterBoreT)>1e-12) return null;
        bores[0].t=afterBoreT;
        changes.push({...change,beforeBoreT,afterBoreT});
      }else{
        if(Math.abs(afterT-afterBoreT)>1e-9) return null;
        changes.push(change);
      }
    }
  }
  return changes.length && JSON.stringify(projected)===JSON.stringify(after) ? changes : null;
}

export function isRoundCommitTransition(recipe,before,after) {
  if(recipe.panelLab)return isLabRoundCommit(recipe,before,after);
  if(!before||!after||!Array.isArray(before.assemblies)||!Array.isArray(after.assemblies))return false;
  const roundIds=new Set(
    recipe.assemblies.flatMap(a=>a.panels.filter(p=>p.curve?.kind==='round').map(p=>p.identity))
  );
  if(roundIds.size===0)return false;
  if(!verifyMeasuredDraftReadback(recipe,before).ok||!verifyMeasuredDraftReadback(recipe,after).ok)return false;
  const projected=JSON.parse(JSON.stringify(before));
  let transitioned=0;
  for(let i=0;i<projected.assemblies.length;i++){
    const aPanels=projected.assemblies[i]?.panels??[];
    const bPanels=after.assemblies[i]?.panels??[];
    if(aPanels.length!==bPanels.length)return false;
    for(let j=0;j<aPanels.length;j++){
      const ap=aPanels[j],bp=bPanels[j];
      if(!roundIds.has(ap.identity)||ap.identity!==bp.identity)continue;
      const ta=ap.curveEvidence?.triangles,tb=bp.curveEvidence?.triangles;
      if(ta===tb)continue;
      if(!(Number.isSafeInteger(ta)&&Number.isSafeInteger(tb)&&ta>tb))return false;
      ap.curveEvidence.triangles=tb;
      ap.curveVertices=bp.curveVertices;
      transitioned++;
    }
  }
  return transitioned>0&&JSON.stringify(projected)===JSON.stringify(after);
}

function projectLocalBoxToWorld(localMin,localMax,blockOriginMm,panelOriginMm,localX,localY,localZ) {
  const wMin=[Infinity,Infinity,Infinity],wMax=[-Infinity,-Infinity,-Infinity];
  for(const lx of [localMin[0],localMax[0]]){
    for(const ly of [localMin[1],localMax[1]]){
      for(const lz of [localMin[2],localMax[2]]){
        for(let axis=0;axis<3;axis++){
          const coord=blockOriginMm[axis]+panelOriginMm[axis]+
            lx*localX[axis]+ly*localY[axis]+lz*localZ[axis];
          if(coord<wMin[axis])wMin[axis]=coord;
          if(coord>wMax[axis])wMax[axis]=coord;
        }
      }
    }
  }
  return {wMin,wMax};
}

function checkLabMesh(exp,act,blockOriginMm=[0,0,0]) {
  const c=exp.curve, vs=act.curveVertices;
  verifyCurveEvidence(c,act.curveEvidence);
  check(Array.isArray(vs)&&vs.length===3*act.curveEvidence.triangles,'Curve mesh inventory');
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  const {widthMm:w,heightMm:h,radiusMm:r,thicknessMm:t}=c;
  const sign=c.kind==='bend'?(c.ccw?1:-1):1;
  let low=Infinity,high=-Infinity;
  for(const v of vs){
    check(Array.isArray(v)&&v.length===3&&v.every(Number.isFinite),'Invalid curve vertex');
    for(let i=0;i<3;i++){min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i]);}
    const [x,y,z]=v;
    if(c.kind==='bend'){
      const radCoord=r-sign*z;
      const radius=Math.hypot(x,radCoord), s=r*Math.atan2(x,radCoord);
      check(s>=-COORD_EPS&&s<=w+COORD_EPS,'Bent mesh outside arc');
      low=Math.min(low,radius);
      high=Math.max(high,radius);
    }else{
      check(Math.hypot(Math.max(0,x-w+r),Math.max(0,y-h+r))<=r+COORD_EPS,'Fillet mesh outside radius');
    }
  }
  if(c.kind==='bend'){
    const sweep=w/r;
    check(near(high-low,t)&&(near(low,r)||near(high,r)),'Bent mesh thickness');
    for(const radius of [low,high]){
      for(const y of [0,h]){
        const rim=vs.filter(v=>near(v[1],y)&&near(Math.hypot(v[0],r-sign*v[2]),radius));
        const endX=radius*Math.sin(sweep);
        const endZ=sign*(r-radius*Math.cos(sweep));
        check(rim.some(v=>near(v[0],0))&&rim.some(v=>near(v[0],endX)&&near(v[2],endZ))&&
          rim.some(v=>{const s=r*Math.atan2(v[0],r-sign*v[2]);return s>COORD_EPS&&s<w-COORD_EPS;}),'Missing bent rim');
      }
    }
    const maxX=high*(sweep>=Math.PI/2?1:Math.sin(sweep));
    const cosEnd=Math.cos(sweep);
    const expMin=sign===1?[0,0,r-high]:[0,0,(cosEnd>=0?low:high)*cosEnd-r];
    const expMax=sign===1?[maxX,h,r-(cosEnd>=0?low:high)*cosEnd]:[maxX,h,high-r];
    check(equalVec(min,expMin)&&equalVec(max,expMax),'Bent mesh endpoints');
  }else{
    checkRoundPrism(c,vs);
    check(equalVec(min,[0,0,0])&&equalVec(max,[w,h,t])&&vs.some(([x,y])=>
      x>w-r+COORD_EPS&&y>h-r+COORD_EPS&&near(Math.hypot(x-w+r,y-h+r),r)),'Missing round mesh');
  }
  const {wMin,wMax}=projectLocalBoxToWorld(min,max,blockOriginMm,exp.panelOriginMm,exp.localX,exp.localY,exp.localZ);
  check(equalVec(act.boundsMinMm,wMin)&&equalVec(act.boundsMaxMm,wMax)&&
    equalVec(act.finishedSizeMm,max.map((x,i)=>x-min[i])),'Curve mesh bounds');
}

function matchesPanelFrame(panel, block, frame) {
  const origin = panel.panelOriginMm.map((n,i) => block[i] + n);
  return Array.isArray(frame) && frame.length === 4 && equalVec(origin,frame[0],panel.veneerPolicy?1e-7:COORD_EPS) &&
    [panel.localX,panel.localY,panel.localZ].every((axis,i) =>
      equalVec(origin.map((n,k) => n + axis[k]*100), frame[i+1]));
}

function matchesRectangle([w,h], outline) {
  if (!Array.isArray(outline) || outline.length !== 4) return false;
  const corners = [[0,0],[w,0],[w,h],[0,h]];
  const edges = outline.slice();
  for (const [i,a] of corners.entries()) {
    const b = corners[(i+1)%4];
    const k = edges.findIndex(e => Array.isArray(e) && e.length === 2 &&
      ((equalVec(a,e[0]) && equalVec(b,e[1])) || (equalVec(b,e[0]) && equalVec(a,e[1]))));
    if (k < 0) return false;
    edges.splice(k,1);
  }
  return true;
}

export function verifyMeasuredDraftReadback(recipe, snapshot, { requirePositions = true } = {}) {
  validateMeasuredDraftRecipe(recipe);
  const issues = [];
  const fail = (code, detail) => issues.push({ code, ...detail });
  if (recipe.doorHardware || recipe.workshopHardware || requiresThickHinge(recipe.assemblies,recipe.hardwareBindings))
    fail('CATALOG_CALIBRATION_REQUIRED',{});
  try { requireNativeCalibration(recipe.fittings??[]); }
  catch (error) { fail('CATALOG_CALIBRATION_REQUIRED',{message:error.message}); }

  if (!snapshot || typeof snapshot !== 'object') {
    fail('MISSING_SNAPSHOT', { message: 'Snapshot is null or invalid' });
    return { ok: false, checkedAssemblies: 0, checkedPanels: 0, checkedBands: 0, checkedVeneers: 0, issues };
  }

  if (snapshot.fixtureFree !== true) {
    fail('FIXTURE_NOT_REMOVED', { fixtureFree: snapshot.fixtureFree ?? null });
  }
  const roots = recipe.assemblies.length + (recipe.fittings?.filter(f=>!f.donor).length ?? 0);
  if (snapshot.rootCount !== roots) {
    fail('ROOT_COUNT_MISMATCH', { expected: roots, actual: snapshot.rootCount ?? null });
  }
  if (recipe.fittings?.length) {
    try {
      check(snapshot.calculatedHoles === recipe.totals.calculatedHoles, 'Calculated count mismatch');
      const observedBores=new Map();
      const evidence = verifyFittingEvidence(recipe.fittings,recipe.assemblies,snapshot.fittings,snapshot.bores,observedBores);
      if (requirePositions) for (const f of recipe.fittings) if (f.donor) {
        const pos=snapshot.fittings.find(item=>item.id===f.id).articlePosition;
        check(typeof pos==='string' && pos.trim(),'Missing donor article position '+f.id);
      }
      for (const {id,shelfPocket} of evidence) if (shelfPocket?.intersectingTriangles)
        fail('FLIPPER_COLLAR_INTERFERENCE',{id,...shelfPocket});
      const audit=auditPanelMachining(recipe,[],{tipMm:recipe.craft?.engineering.tipMm??recipe.tipMm,observedBores});
      audit.issues.push(...observedBoreIssues(recipe,observedBores,snapshot));
      if (audit.issues.length) fail('MACHINING_READBACK_CONFLICT',{issues:audit.issues});
      verifyKitchenClearances(recipe,snapshot.fittings);
      verifyLedClearance(recipe,snapshot.fittings);
      verifyDishwasherVolume(recipe,snapshot.fittings);
      verifyGolaClearance(recipe,snapshot.fittings);
      check(JSON.stringify(evidence) === JSON.stringify(snapshot.placement), 'Placement evidence differs');
    } catch (error) { fail('FITTING_READBACK_MISMATCH', {message:error.message}); }
  } else if (snapshot.calculatedHoles !== 0) {
    fail('UNEXPECTED_DRILLING', { expected: 0, actual: snapshot.calculatedHoles ?? null });
  }

  const actualAssemblies = Array.isArray(snapshot.assemblies) ? snapshot.assemblies : [];
  if (actualAssemblies.length !== recipe.assemblies.length) {
    fail('ASSEMBLY_COUNT_MISMATCH', { expected: recipe.assemblies.length, actual: actualAssemblies.length });
  }

  const asmById = new Map();
  for (const actualAsm of actualAssemblies) {
    if (!actualAsm || typeof actualAsm.id !== 'string' || asmById.has(actualAsm.id)) {
      fail('DUPLICATE_OR_INVALID_ASSEMBLY', { id: actualAsm?.id ?? null });
      continue;
    }
    asmById.set(actualAsm.id, actualAsm);
  }

  let checkedAssemblies = 0;
  let checkedPanels = 0;
  let checkedBands = 0;
  let checkedVeneers = 0;
  const panelReadbackByIdentity = new Map();
  const panelBores=new Map();
  for (const fitting of recipe.fittings??[]) for (const bore of fitting.bores) {
    if (!panelBores.has(bore.panelId)) panelBores.set(bore.panelId,[]);
    panelBores.get(bore.panelId).push(bore);
  }

  for (const expectedAsm of recipe.assemblies) {
    const actualAsm = asmById.get(expectedAsm.id);
    if (!actualAsm) {
      fail('MISSING_ASSEMBLY', { assemblyId: expectedAsm.id });
      continue;
    }
    checkedAssemblies++;
    const blockName = expectedAsm.displayName ?? expectedAsm.blockName;
    if (actualAsm.blockName !== blockName) {
      fail('BLOCK_NAME_MISMATCH', { assemblyId: expectedAsm.id, expected: blockName, actual: actualAsm.blockName });
    }
    if (!equalVec(actualAsm.originMm, expectedAsm.blockOriginMm)) {
      fail('BLOCK_ORIGIN_MISMATCH', { assemblyId: expectedAsm.id, expected: expectedAsm.blockOriginMm, actual: actualAsm.originMm });
    }

    const actualPanels = Array.isArray(actualAsm.panels) ? actualAsm.panels : [];
    if (actualPanels.length !== expectedAsm.panels.length) {
      fail('PANEL_COUNT_MISMATCH', {
        assemblyId: expectedAsm.id,
        expected: expectedAsm.panels.length,
        actual: actualPanels.length
      });
    }

    const panelByIdentity = new Map();
    for (const p of actualPanels) {
      if (!p || typeof p.identity !== 'string' || panelByIdentity.has(p.identity)) {
        fail('DUPLICATE_OR_INVALID_PANEL', { assemblyId: expectedAsm.id, identity: p?.identity ?? null });
        continue;
      }
      panelByIdentity.set(p.identity, p);
    }

    for (const exp of expectedAsm.panels) {
      const act = panelByIdentity.get(exp.identity);
      if (!act) {
        fail('MISSING_PANEL', { assemblyId: expectedAsm.id, identity: exp.identity });
        continue;
      }
      checkedPanels++;
      panelReadbackByIdentity.set(exp.identity, act);

      const panelName = exp.displayName ?? exp.name;
      if (act.name !== panelName) {
        fail('PANEL_NAME_MISMATCH', { identity: exp.identity, expected: panelName, actual: act.name });
      }
      if (act.designation !== exp.designation) {
        fail('PANEL_DESIGNATION_MISMATCH', {
          identity: exp.identity,
          expected: exp.designation,
          actual: act.designation
        });
      }
      if (act.material !== exp.material) {
        fail('PANEL_MATERIAL_MISMATCH', { identity: exp.identity, expected: exp.material, actual: act.material });
      }
      if (exp.veneerPolicy ? act.coreThicknessMm!==exp.coreThicknessMm : !near(act.coreThicknessMm, exp.coreThicknessMm)) {
        fail('PANEL_CORE_THICKNESS_MISMATCH', {
          identity: exp.identity,
          expected: exp.coreThicknessMm,
          actual: act.coreThicknessMm
        });
      }
      if(exp.curve){
        try{checkLabMesh(exp,act,expectedAsm.blockOriginMm);}
        catch(error){fail('CURVE_EVIDENCE_MISMATCH',{identity:exp.identity,message:error.message});}
      }
      const bentLab=exp.curve?.kind==='bend';
      if (!bentLab && (!equalVec(act.finishedSizeMm, exp.faceSizeMm) ||
          exp.veneerPolicy && act.finishedSizeMm[2]!==exp.finishedThicknessMm)) {
        fail('PANEL_SIZE_MISMATCH', { identity: exp.identity, expected: exp.faceSizeMm, actual: act.finishedSizeMm });
      }
      if (!equalVec(act.positionMm, exp.panelOriginMm,exp.veneerPolicy?1e-7:COORD_EPS)) {
        fail('PANEL_POSITION_MISMATCH', { identity: exp.identity, expected: exp.panelOriginMm, actual: act.positionMm });
      }
      if (!bentLab && (!equalVec(act.boundsMinMm, exp.worldMinMm) || !equalVec(act.boundsMaxMm, exp.worldMaxMm))) {
        fail('PANEL_BOUNDS_MISMATCH', {
          identity: exp.identity,
          expectedMin: exp.worldMinMm,
          actualMin: act.boundsMinMm,
          expectedMax: exp.worldMaxMm,
          actualMax: act.boundsMaxMm
        });
      }
      const expectedMitreCount = exp.mitreCuts?.length ?? 0;
      const expectedGrooveCount = exp.grooves?.length ?? 0;
      const expectedCutCount = expectedMitreCount + expectedGrooveCount;
      if (act.bent !== bentLab || act.cuts !== expectedCutCount || act.contourSegments !== (exp.curve?.kind==='round'?5:4)) {
        fail('PANEL_TOPOLOGY_MISMATCH', {
          identity: exp.identity,
          bent: act.bent,
          expectedCuts: expectedCutCount,
          cuts: act.cuts,
          contourSegments: act.contourSegments
        });
      }
      if (!matchesPanelFrame(exp, expectedAsm.blockOriginMm, act.frameMm))
        fail('PANEL_FRAME_MISMATCH', {identity:exp.identity, actual:act.frameMm});
      if (!exp.curve && !matchesRectangle(exp.faceSizeMm, act.outlineMm))
        fail('PANEL_CONTOUR_MISMATCH', {identity:exp.identity, actual:act.outlineMm});
      if (act.textureOrientation !== exp.textureOrientation)
        fail('PANEL_TEXTURE_MISMATCH', {identity:exp.identity, expected:exp.textureOrientation, actual:act.textureOrientation});
      if (act.frontFace !== exp.frontFace) {
        fail('PANEL_FRONT_FACE_MISMATCH', {
          identity: exp.identity,
          expected: exp.frontFace,
          actual: act.frontFace
        });
      }
      if (expectedMitreCount > 0) {
        const cutDetails = Array.isArray(act.cutDetails) ? act.cutDetails : [];
        if (cutDetails.length !== expectedMitreCount) {
          fail('MITRE_CUT_COUNT_MISMATCH', { identity: exp.identity, expected: expectedMitreCount, actual: cutDetails.length });
        } else {
          const unmatched=cutDetails.slice();
          for (const ec of exp.mitreCuts) {
            const i=unmatched.findIndex(ac=>ac?.sign===ec.sign && ac.trajectorySegments===1 &&
              ac.contourSegments===3 && ac.freeForm!==false);
            if (i<0) fail('MITRE_CUT_DATA_MISMATCH', { identity: exp.identity, expected: ec, actual: unmatched });
            else unmatched.splice(i,1);
          }
        }
        try {
          const bevelVerdict = verifyMitreBevelMesh(act.bevelVertices, {
            sizeMm: exp.faceSizeMm,
            cuts: exp.mitreCuts,
            coreOffsetZMm: exp.coreOffsetZMm
          });
          if (!bevelVerdict.ok) {
            fail('MITRE_BEVEL_MESH_INVALID', { identity: exp.identity, issues: bevelVerdict.issues });
          }
        } catch (err) {
          fail('MITRE_BEVEL_MESH_INVALID', { identity: exp.identity, message: err.message });
        }
      } else if (expectedGrooveCount > 0) {
        const cutDetails = Array.isArray(act.cutDetails) ? act.cutDetails : [];
        if (cutDetails.length !== expectedGrooveCount) {
          fail('GROOVE_CUT_COUNT_MISMATCH', { identity: exp.identity, expected: expectedGrooveCount, actual: cutDetails.length });
        } else {
          const unmatched=cutDetails.slice();
          for (const eg of exp.grooves) {
            const i=unmatched.findIndex(ac=>ac?.sign===eg.sign && ac.name===eg.name &&
              ac.trajectorySegments===1 && ac.contourSegments===4 &&
              (usesOperationSigns(exp.grooves) ?
                ac.freeForm===true : ac.freeForm!==false));
            if (i<0) fail('GROOVE_CUT_DATA_MISMATCH', { identity: exp.identity, expected: eg, actual: unmatched });
            else unmatched.splice(i,1);
          }
        }
        try {
          const grooveVerdict = verifyGrooveMesh(act.bevelVertices, {
            sizeMm: exp.faceSizeMm,
            grooves: exp.grooves,
            minWebMm:recipe.minWebMm,
            panel:exp,blockOriginMm:expectedAsm.blockOriginMm,bores:panelBores.get(exp.identity)??[],
            coreOffsetZMm: exp.coreOffsetZMm
          });
          if (!grooveVerdict.ok) {
            fail('GROOVE_MESH_INVALID', { identity: exp.identity, issues: grooveVerdict.issues });
          }
        } catch (err) {
          fail('GROOVE_MESH_INVALID', { identity: exp.identity, message: err.message });
        }
      }
      if (!exp.curve) {
        try {
          const mesh=expectedCutCount?act.bevelVertices:act.faceVertices;
          verifyRectangularFaces(mesh,exp,expectedAsm.blockOriginMm,panelBores.get(exp.identity)??[]);
        } catch (err) {
          fail('PANEL_FACE_MESH_INVALID',{identity:exp.identity,message:err.message});
        }
      }
      if (requirePositions && (typeof act.articlePosition !== 'string' || act.articlePosition.trim().length === 0)) {
        fail('MISSING_ARTICLE_POSITION', { identity: exp.identity, actual: act.articlePosition ?? null });
      }

      const actualBands = Array.isArray(act.bands) ? act.bands : [];
      if (actualBands.length !== exp.bands.length) {
        fail('BAND_COUNT_MISMATCH', { identity: exp.identity, expected: exp.bands.length, actual: actualBands.length });
      } else {
        const remainingBands = actualBands.slice();
        for (const eb of exp.bands) {
          checkedBands++;
          const idx = remainingBands.findIndex(ab =>
            ab &&
            ab.edge === eb.edge &&
            ab.material === eb.material &&
            near(ab.thicknessMm, eb.thicknessMm) &&
            near(ab.widthMm, eb.widthMm) &&
            near(ab.lengthMm, eb.lengthMm) &&
            ab.clipPanel === eb.clipPanel &&
            ab.sign === eb.sign &&
            ab.cutIndex === -1
          );
          if (idx < 0) {
            fail('BAND_DATA_MISMATCH', { identity: exp.identity, expected: eb, actual: actualBands });
          } else {
            remainingBands.splice(idx, 1);
          }
        }
      }

      const actualVeneers = Array.isArray(act.veneers) ? act.veneers : [];
      if (actualVeneers.length !== exp.plastics.length) {
        fail('VENEER_COUNT_MISMATCH', {
          identity: exp.identity,
          expected: exp.plastics.length,
          actual: actualVeneers.length
        });
      } else {
        for (const [index,ev] of exp.plastics.entries()) {
          checkedVeneers++;
          const sameSide = exp.plastics.filter(pl=>pl.side===ev.side);
          const ordinal = exp.plastics.slice(0,index).filter(pl=>pl.side===ev.side).length;
          const observed = actualVeneers.filter(av=>av?.side===ev.side);
          const matches = observed.slice(ordinal,ordinal+1).filter(av =>
            av &&
            av.material === ev.material &&
            (exp.veneerPolicy ? av.thicknessMm===ev.thicknessMm : near(av.thicknessMm, ev.thicknessMm)) &&
            (ev.materialWidthMm === 0 || near(av.materialWidthMm,ev.materialWidthMm)) &&
            av.side === ev.side &&
            av.textureOrientation === ev.textureOrientation
          );
          if (observed.length!==sameSide.length || matches.length !== 1) {
            fail('VENEER_DATA_MISMATCH', { identity: exp.identity, expected: ev, actual: actualVeneers });
          }
        }
      }
    }

    const expAnimated = expectedAsm.animatedBlocks ?? [];
    const actAnimated = Array.isArray(actualAsm.animatedBlocks) ? actualAsm.animatedBlocks : [];
    if (actAnimated.length !== expAnimated.length) {
      fail('ANIMATED_BLOCK_COUNT_MISMATCH', {
        assemblyId: expectedAsm.id,
        expected: expAnimated.length,
        actual: actAnimated.length
      });
    } else if (expAnimated.length > 0) {
      const actById = new Map();
      for (const ab of actAnimated) {
        if (!ab || typeof ab.id !== 'string' || actById.has(ab.id)) {
          fail('DUPLICATE_OR_INVALID_ANIMATED_BLOCK', { assemblyId: expectedAsm.id, id: ab?.id ?? null });
          continue;
        }
        actById.set(ab.id, ab);
      }
      for (const expAb of expAnimated) {
        const actAb = actById.get(expAb.id);
        if (!actAb) {
          fail('MISSING_ANIMATED_BLOCK', { assemblyId: expectedAsm.id, id: expAb.id });
          continue;
        }
        const expPids = [...expAb.panelIdentities].sort();
        const actPids = Array.isArray(actAb.panelIdentities) ? [...actAb.panelIdentities].sort() : [];
        if (actAb.name !== expAb.name || actAb.salonType !== expAb.salonType ||
            actAb.hasAnimation !== true || JSON.stringify(actPids) !== JSON.stringify(expPids)) {
          fail('ANIMATED_BLOCK_META_MISMATCH', {
            id: expAb.id,
            expected: { name: expAb.name, salonType: expAb.salonType, panelIdentities: expPids },
            actual: { name: actAb.name, salonType: actAb.salonType, hasAnimation: actAb.hasAnimation, panelIdentities: actPids }
          });
          continue;
        }
        const aa = actAb.animation;
        const ea = expAb.animation;
        if (!aa || typeof aa !== 'object' || !near(aa.durationSec, ea.durationSec)) {
          fail('ANIMATION_DATA_MISMATCH', { id: expAb.id, expected: ea, actual: aa ?? null });
          continue;
        }
        if (ea.kind === 'slide') {
          if (!equalVec(aa.axisStartMm, ea.axisStartMm) || !equalVec(aa.axisEndMm, ea.axisEndMm)) {
            fail('ANIMATION_SLIDE_MISMATCH', { id: expAb.id, expected: ea, actual: aa });
          }
        } else {
          const leaf=panelByIdentity.get(expPids[0]);
          const side=expectedAsm.panels.find(p=>p.identity===expPids[0]).hingeSide;
          if (!opensOutward(recipe.frontFacing,expectedAsm.quarterTurn,side??'bottom',
              leaf?.boundsMinMm,leaf?.boundsMaxMm,actualAsm.originMm,aa))
            fail('ANIMATION_NOT_OUTWARD', {id:expAb.id});
          if (!near(aa.doorAngleDeg,ea.doorAngleDeg) || !near(aa.doorShiftMm,ea.doorShiftMm) ||
              !equalVec(aa.axisStartMm,ea.axisStartMm) || !equalVec(aa.axisEndMm,ea.axisEndMm)) {
            fail('ANIMATION_ROTATE_MISMATCH', { id: expAb.id, expected: ea, actual: aa });
          }
        }
      }
    }
  }

  if (requirePositions && recipe.mirroredBevelPairs?.length) {
    try {
      const mirrorInputs = recipe.mirroredBevelPairs.map(pair => {
        const firstAct = panelReadbackByIdentity.get(pair.first.id);
        const secondAct = panelReadbackByIdentity.get(pair.second.id);
        check(firstAct && secondAct, 'Missing mirrored bevel panel in readback');
        return {
          first: {
            id: pair.first.id,
            artPos: firstAct.articlePosition ?? '',
            frontFace: firstAct.frontFace,
            bevelHigh: pair.first.bevelHigh
          },
          second: {
            id: pair.second.id,
            artPos: secondAct.articlePosition ?? '',
            frontFace: secondAct.frontFace,
            bevelHigh: pair.second.bevelHigh
          }
        };
      });
      const sep = verifyMirroredBevelSeparation(mirrorInputs);
      if (!sep.ok) fail('MIRRORED_BEVEL_COLLAPSED', { issues: sep.issues });
    } catch (err) {
      fail('MIRRORED_BEVEL_COLLAPSED', { message: err.message });
    }
  }

  return {
    ok: issues.length === 0,
    checkedAssemblies,
    checkedPanels,
    checkedBands,
    checkedVeneers,
    issues
  };
}
