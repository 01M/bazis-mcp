// Pure zero-dependency deterministic carcass joinery compiler (suitable for
// source-only mutation sandboxes and bundled native drafts).
// Never invents offsets, clearances, catalog pins or workshop preferences:
// every seam pair, connector template, bore geometry and Z offset is explicit.

const EPS = 0.001;
const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= EPS;
const r3 = v => Math.round(v * 1000) / 1000;
const validId = id => typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(id);

function req(ok, message) {
  if (!ok) throw new Error('Measured joinery: ' + message);
}

function checkFields(obj, keys) {
  req(
    obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(k => keys.includes(k)),
    'unexpected joinery field'
  );
}

function thicknessAxis(panel) {
  const idx = (panel.localZ ?? []).findIndex(v => near(Math.abs(v), 1));
  req(idx >= 0 && panel.localZ.every((v, i) => i === idx || near(v, 0)), 'non-cardinal panel normal');
  return idx;
}

export function validateJoinerySpec(joinery) {
  req(Array.isArray(joinery) && joinery.length >= 1 && joinery.length <= 64, 'invalid joinery list');
  const seenPrefixes = new Set();
  for (const group of joinery) {
    checkFields(group, [
      'idPrefix', 'catalogId', 'sha256', 'kind', 'assembly', 'requiredMemberPatterns',
      'meshPolicy', 'datumMode', 'rotationAngle', 'panelOrder', 'edgeFace',
      'seams', 'zOffsetsFromFrontMm', 'zOffsetsFromRearMm', 'localBores'
    ]);
    req(validId(group.idPrefix) && !seenPrefixes.has(group.idPrefix), 'invalid or duplicate idPrefix');
    seenPrefixes.add(group.idPrefix);
    req(validId(group.catalogId), 'invalid catalogId');
    req(typeof group.sha256 === 'string' && /^[0-9a-f]{64}$/.test(group.sha256), 'invalid sha256');
    req(group.kind === 'connector' || group.kind === 'dowel', 'joinery supports connector or dowel only');
    const composite = group.assembly === 'composite';
    req(group.assembly === undefined || group.assembly === 'rigid' || composite, 'invalid assembly');
    req(!(group.kind === 'dowel' && composite), 'dowel cannot be composite');
    req(
      group.meshPolicy === 'required' || (!composite && group.meshPolicy === 'drilling-only'),
      'invalid meshPolicy'
    );
    req(['face', 'faceFace', 'faceButt'].includes(group.datumMode), 'unsupported joinery datumMode');
    req(
      group.datumMode === 'face'
        ? Number.isFinite(group.rotationAngle)
        : group.rotationAngle === undefined,
      'invalid rotationAngle'
    );
    req(
      group.panelOrder === undefined || group.panelOrder === 'receiver-first' || group.panelOrder === 'edge-first',
      'invalid panelOrder'
    );
    req(
      ['mid', 'low', 'high', 'inner', 'outer'].includes(group.edgeFace ?? 'mid'),
      'invalid edgeFace'
    );
    req(Array.isArray(group.seams) && group.seams.length >= 1 && group.seams.length <= 64, 'missing seams');
    const seenSeams = new Set();
    for (const seam of group.seams) {
      checkFields(seam, ['receiverPanelId', 'edgePanelId', 'edgeFace']);
      req(
        typeof seam.receiverPanelId === 'string' && seam.receiverPanelId.length > 0 &&
        typeof seam.edgePanelId === 'string' && seam.edgePanelId.length > 0 &&
        seam.receiverPanelId !== seam.edgePanelId,
        'invalid seam panel pair'
      );
      req(
        seam.edgeFace === undefined || ['mid', 'low', 'high', 'inner', 'outer'].includes(seam.edgeFace),
        'invalid seam edgeFace'
      );
      const key = `${seam.receiverPanelId}::${seam.edgePanelId}`;
      req(!seenSeams.has(key), 'duplicate seam pair');
      seenSeams.add(key);
    }
    const hasFront = group.zOffsetsFromFrontMm !== undefined;
    const hasRear = group.zOffsetsFromRearMm !== undefined;
    req(hasFront !== hasRear, 'specify exactly one of zOffsetsFromFrontMm or zOffsetsFromRearMm');
    const offsets = hasFront ? group.zOffsetsFromFrontMm : group.zOffsetsFromRearMm;
    req(
      Array.isArray(offsets) && offsets.length >= 1 && offsets.length <= 16 &&
      offsets.every(v => Number.isFinite(v) && v > 0),
      'invalid Z offsets'
    );
    const roundedOffsets = offsets.map(r3);
    req(new Set(roundedOffsets).size === roundedOffsets.length, 'duplicate Z offsets');
    req(Array.isArray(group.localBores) && group.localBores.length >= 2 && group.localBores.length <= 16,
      'expected at least two local bores');
    let hasReceiver = false, hasEdge = false;
    for (const b of group.localBores) {
      checkFields(b, [
        'target', 'fromFace', 'alongEdgeMm', 'alongThicknessMm', 'alongSeamMm',
        'd', 't', 'drillMode', 'calculatedDrillMode', 'edgeOpen'
      ]);
      req(b.target === 'receiver' || b.target === 'edge', 'invalid bore target');
      if (b.target === 'receiver') {
        hasReceiver = true;
        req(b.fromFace === 'mating' || b.fromFace === 'receiverOpposite', 'invalid receiver fromFace');
      } else {
        hasEdge = true;
        req(b.fromFace === 'mating' || b.fromFace === 'edgeMountFace', 'invalid edge fromFace');
      }
      req(b.alongEdgeMm === undefined || (Number.isFinite(b.alongEdgeMm) && b.alongEdgeMm > 0), 'invalid alongEdgeMm');
      if (b.fromFace === 'edgeMountFace') req(Number.isFinite(b.alongEdgeMm) && b.alongEdgeMm > 0, 'edgeMountFace requires positive alongEdgeMm');
      else req(b.alongEdgeMm === undefined, 'alongEdgeMm only valid for edgeMountFace');
      req(b.alongThicknessMm === undefined || Number.isFinite(b.alongThicknessMm), 'invalid alongThicknessMm');
      req(b.alongSeamMm === undefined || Number.isFinite(b.alongSeamMm), 'invalid alongSeamMm');
      req(Number.isFinite(b.d) && b.d > 0 && Number.isFinite(b.t) && b.t > 0, 'invalid bore diameter or depth');
      req(Number.isSafeInteger(b.drillMode) && b.drillMode >= 0 && b.drillMode <= 2, 'invalid bore drillMode');
      req(
        b.calculatedDrillMode === undefined ||
        (b.drillMode === 0 && (b.calculatedDrillMode === 1 || b.calculatedDrillMode === 2)),
        'invalid calculatedDrillMode'
      );
      req(b.edgeOpen === undefined || typeof b.edgeOpen === 'boolean', 'invalid edgeOpen');
    }
    req(hasReceiver && hasEdge, 'joinery must drill both receiver and edge panels');
  }
  return joinery;
}

function resolveSeamFrame(receiver, edge, edgeFaceMode) {
  const n = thicknessAxis(receiver);
  const t = thicknessAxis(edge);
  req(n !== t && n !== 2 && t !== 2, 'joinery seam must meet perpendicular to world Z');

  const rMin = receiver.worldMinMm, rMax = receiver.worldMaxMm;
  const eMin = edge.worldMinMm, eMax = edge.worldMaxMm;

  const plusTouch = near(rMax[n], eMin[n]);
  const minusTouch = near(eMax[n], rMin[n]);
  req(plusTouch !== minusTouch, 'receiver and edge panels do not share a planar seam face');

  const normalSign = plusTouch ? 1 : -1;
  const seamPlaneCoord = plusTouch ? rMax[n] : rMin[n];
  const receiverOppositeCoord = plusTouch ? rMin[n] : rMax[n];

  const seamMinZ = Math.max(rMin[2], eMin[2]);
  const seamMaxZ = Math.min(rMax[2], eMax[2]);
  req(seamMaxZ - seamMinZ > EPS, 'panels have no positive seam overlap along Z');

  const edgeLow = eMin[t];
  const edgeHigh = eMax[t];
  const edgeMid = (edgeLow + edgeHigh) / 2;
  req(edgeLow >= rMin[t] - EPS && edgeHigh <= rMax[t] + EPS, 'edge panel extends beyond receiver span');

  let mountCoord;
  let thicknessDir;
  if (edgeFaceMode === 'mid') {
    mountCoord = edgeMid;
    thicknessDir = 1;
  } else if (edgeFaceMode === 'low') {
    mountCoord = edgeLow;
    thicknessDir = 1;
  } else if (edgeFaceMode === 'high') {
    mountCoord = edgeHigh;
    thicknessDir = -1;
  } else {
    const flushLow = near(edgeLow, rMin[t]);
    const flushHigh = near(edgeHigh, rMax[t]);
    req(flushLow !== flushHigh, 'inner/outer edgeFace requires edge panel flush with exactly one receiver end');
    const useLow = edgeFaceMode === 'outer' ? flushLow : flushHigh;
    mountCoord = useLow ? edgeLow : edgeHigh;
    thicknessDir = useLow ? 1 : -1;
  }

  return {
    n, t, normalSign, seamPlaneCoord, receiverOppositeCoord,
    edgeLow, edgeHigh, edgeMid, mountCoord, thicknessDir,
    seamMinZ, seamMaxZ
  };
}

export function compileCarcassJoinery(assemblies, joinery, options = {}) {
  validateJoinerySpec(joinery);
  const frontPlusZ = options.frontFacing === '+Z';
  const panels = new Map(
    assemblies.flatMap(a => (a.panels ?? []).map(p => [p.identity, p]))
  );
  const sites = [];

  for (const group of joinery) {
    const useFront = group.zOffsetsFromFrontMm !== undefined;
    const offsets = useFront ? group.zOffsetsFromFrontMm : group.zOffsetsFromRearMm;
    const panelOrder = group.panelOrder ?? 'receiver-first';

    group.seams.forEach((seam, seamIdx) => {
      const receiver = panels.get(seam.receiverPanelId);
      const edge = panels.get(seam.edgePanelId);
      req(receiver && edge, `unknown seam panel ${seam.receiverPanelId} or ${seam.edgePanelId}`);
      const edgeFaceMode = seam.edgeFace ?? group.edgeFace ?? 'mid';
      const frame = resolveSeamFrame(receiver, edge, edgeFaceMode);

      const panelIds = panelOrder === 'edge-first'
        ? [edge.identity, receiver.identity]
        : [receiver.identity, edge.identity];

      offsets.forEach((offsetMm, offIdx) => {
        const z = useFront
          ? (frontPlusZ ? frame.seamMaxZ - offsetMm : frame.seamMinZ + offsetMm)
          : (frontPlusZ ? frame.seamMinZ + offsetMm : frame.seamMaxZ - offsetMm);
        req(z > frame.seamMinZ + EPS && z < frame.seamMaxZ - EPS,
          `joinery Z offset ${offsetMm} mm falls outside seam [${frame.seamMinZ}, ${frame.seamMaxZ}]`);

        const position = [0, 0, r3(z)];
        position[frame.n] = r3(frame.seamPlaneCoord);
        position[frame.t] = r3(frame.mountCoord);

        const bores = group.localBores.map(b => {
          const seamDelta = (b.alongSeamMm ?? 0) * (frontPlusZ ? -1 : 1);
          const bz = r3(z + seamDelta);
          req(bz - b.d / 2 >= frame.seamMinZ - EPS && bz + b.d / 2 <= frame.seamMaxZ + EPS,
            'joinery bore exceeds seam Z bounds');

          const at = [0, 0, bz];
          const axis = [0, 0, 0];
          const tCoord = b.alongThicknessMm !== undefined
            ? frame.mountCoord + b.alongThicknessMm * frame.thicknessDir
            : frame.edgeMid;

          if (b.target === 'receiver') {
            at[frame.t] = r3(tCoord);
            if (b.fromFace === 'receiverOpposite') {
              at[frame.n] = r3(frame.receiverOppositeCoord);
              axis[frame.n] = frame.normalSign;
            } else {
              at[frame.n] = r3(frame.seamPlaneCoord);
              axis[frame.n] = -frame.normalSign;
            }
          } else {
            if (b.fromFace === 'edgeMountFace') {
              req(edgeFaceMode !== 'mid', 'edgeMountFace bore requires a concrete edge face, not mid');
              at[frame.n] = r3(frame.seamPlaneCoord + b.alongEdgeMm * frame.normalSign);
              at[frame.t] = r3(frame.mountCoord);
              axis[frame.t] = frame.thicknessDir;
            } else {
              at[frame.n] = r3(frame.seamPlaneCoord);
              at[frame.t] = r3(tCoord);
              axis[frame.n] = frame.normalSign;
            }
          }

          return {
            panelId: b.target === 'receiver' ? receiver.identity : edge.identity,
            at,
            axis,
            d: b.d,
            t: b.t,
            drillMode: b.drillMode,
            ...(b.calculatedDrillMode !== undefined ? { calculatedDrillMode: b.calculatedDrillMode } : {}),
            ...(b.edgeOpen !== undefined ? { edgeOpen: b.edgeOpen } : {})
          };
        });

        // For rigid fittings, ensure bores[0] belongs to panelIds[0] to satisfy validateFittingIntent.
        if (group.assembly !== 'composite' && bores[0].panelId !== panelIds[0]) {
          const primaryIdx = bores.findIndex(h => h.panelId === panelIds[0]);
          req(primaryIdx > 0, 'missing primary bore for panel1');
          const [primary] = bores.splice(primaryIdx, 1);
          bores.unshift(primary);
        }

        const id = `${group.idPrefix}_s${seamIdx + 1}_${offIdx + 1}`;
        sites.push({
          id,
          catalogId: group.catalogId,
          sha256: group.sha256,
          kind: group.kind,
          ...(group.assembly ? { assembly: group.assembly } : {}),
          ...(group.requiredMemberPatterns ? { requiredMemberPatterns: structuredClone(group.requiredMemberPatterns) } : {}),
          meshPolicy: group.meshPolicy,
          datumMode: group.datumMode,
          panelIds,
          position,
          ...(group.rotationAngle !== undefined ? { rotationAngle: group.rotationAngle } : {}),
          bores
        });
      });
    });
  }

  return sites;
}
