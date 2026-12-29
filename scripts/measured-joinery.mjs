// Pure zero-dependency deterministic carcass joinery compiler (suitable for
// source-only mutation sandboxes and bundled native drafts).
// Never invents offsets, clearances, catalog pins or workshop preferences:
// every seam pair, connector template, bore geometry and Z offset is explicit.
import { linearAssembly,rotateFitting } from './measured-corner.mjs';
import {checkBoreSubstrate,validateDonorCard} from './measured-fittings.mjs';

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
  const cards = new Map();
  for (const group of joinery) {
    checkFields(group, [
      'idPrefix', 'catalogId', 'sha256', 'kind', 'assembly', 'requiredMemberPatterns',
      'meshPolicy', 'datumMode', 'rotationAngle', 'panelOrder', 'edgeFace', 'jointType',
      'seams', 'zOffsetsFromFrontMm', 'zOffsetsFromRearMm',
      'seamOffsetsFromStartMm', 'seamOffsetsFromEndMm',
      'yOffsetsFromBottomMm', 'yOffsetsFromTopMm',
      'localBores', 'donor'
    ]);
    req(validId(group.idPrefix) && !seenPrefixes.has(group.idPrefix), 'invalid or duplicate idPrefix');
    seenPrefixes.add(group.idPrefix);
    req(validId(group.catalogId), 'invalid catalogId');
    req(typeof group.sha256 === 'string' && /^[0-9a-f]{64}$/.test(group.sha256), 'invalid sha256');
    req(group.kind === 'connector' || group.kind === 'dowel', 'joinery supports connector or dowel only');
    const jointType = group.jointType ?? 'perpendicular';
    if (group.donor!==undefined) {
      validateDonorCard(group);
      const {kind,catalogId,sha256,donor}=group;
      const previous=cards.get(kind);
      const other=cards.get(kind==='connector'?'dowel':'connector');
      req(!previous || previous.catalogId===catalogId && previous.sha256===sha256 &&
        Object.keys(donor).every(k=>donor[k]===previous.donor[k]),'inconsistent donor card');
      req(!other || other.sha256===sha256 && other.catalogId===catalogId &&
        other.donor.objectCode!==donor.objectCode && other.donor.materialCode!==donor.materialCode,
        'invalid donor pair');
      cards.set(kind,group);
      req(jointType==='perpendicular' && (group.panelOrder??'receiver-first')==='receiver-first' &&
        group.zOffsetsFromFrontMm && (group.edgeFace??'mid')==='mid',
        'donor requires side first and front offsets at mid thickness');
    }
    req(jointType === 'perpendicular' || jointType === 'parallel', 'invalid jointType');
    const composite = group.assembly === 'composite';
    req(group.assembly === undefined || group.assembly === 'rigid' || composite, 'invalid assembly');
    req(!(group.kind === 'dowel' && composite), 'dowel cannot be composite');
    req(
      group.meshPolicy === 'required' || (!composite && group.meshPolicy === 'drilling-only'),
      'invalid meshPolicy'
    );
    const allowedModes = jointType === 'parallel'
      ? ['face', 'parallelFaces']
      : ['face', 'faceFace', 'faceButt'];
    req(allowedModes.includes(group.datumMode), 'unsupported joinery datumMode');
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
    if (jointType === 'parallel') {
      req(group.edgeFace === undefined, 'parallel joinery does not accept edgeFace');
    } else {
      req(
        ['mid', 'low', 'high', 'inner', 'outer'].includes(group.edgeFace ?? 'mid'),
        'invalid edgeFace'
      );
    }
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
      if (jointType === 'parallel') {
        req(seam.edgeFace === undefined, 'parallel seam does not accept edgeFace');
      } else {
        req(
          seam.edgeFace === undefined || ['mid', 'low', 'high', 'inner', 'outer'].includes(seam.edgeFace),
          'invalid seam edgeFace'
        );
      }
      const key = `${seam.receiverPanelId}::${seam.edgePanelId}`;
      req(!seenSeams.has(key), 'duplicate seam pair');
      seenSeams.add(key);
    }
    const validateOffsetList = (arr, label) => {
      req(
        Array.isArray(arr) && arr.length >= 1 && arr.length <= 16 &&
        arr.every(v => Number.isFinite(v) && v > 0),
        `invalid ${label}`
      );
      const rounded = arr.map(r3);
      req(new Set(rounded).size === rounded.length, `duplicate ${label}`);
    };
    const hasFront = group.zOffsetsFromFrontMm !== undefined;
    const hasRear = group.zOffsetsFromRearMm !== undefined;
    const hasSeamStart = group.seamOffsetsFromStartMm !== undefined;
    const hasSeamEnd = group.seamOffsetsFromEndMm !== undefined;
    const hasYBottom = group.yOffsetsFromBottomMm !== undefined;
    const hasYTop = group.yOffsetsFromTopMm !== undefined;
    if (jointType === 'parallel') {
      req(!hasSeamStart && !hasSeamEnd, 'parallel joinery uses zOffsets and yOffsets, not seamOffsets');
      req(hasFront !== hasRear, 'specify exactly one of zOffsetsFromFrontMm or zOffsetsFromRearMm');
      req(hasYBottom !== hasYTop, 'parallel joinery requires exactly one of yOffsetsFromBottomMm or yOffsetsFromTopMm');
      validateOffsetList(hasFront ? group.zOffsetsFromFrontMm : group.zOffsetsFromRearMm, 'Z offsets');
      validateOffsetList(hasYBottom ? group.yOffsetsFromBottomMm : group.yOffsetsFromTopMm, 'Y offsets');
    } else {
      req(!hasYBottom && !hasYTop, 'perpendicular joinery does not accept yOffsets');
      const countOffsetModes = [hasFront, hasRear, hasSeamStart, hasSeamEnd].filter(Boolean).length;
      req(countOffsetModes === 1, 'specify exactly one of zOffsetsFromFrontMm, zOffsetsFromRearMm, seamOffsetsFromStartMm or seamOffsetsFromEndMm');
      if (hasFront || hasRear) {
        validateOffsetList(hasFront ? group.zOffsetsFromFrontMm : group.zOffsetsFromRearMm, 'Z offsets');
      } else {
        validateOffsetList(hasSeamStart ? group.seamOffsetsFromStartMm : group.seamOffsetsFromEndMm, 'seam offsets');
      }
    }
    req(Array.isArray(group.localBores) && group.localBores.length >= 2 && group.localBores.length <= 16,
      'expected at least two local bores');
    let hasReceiver = false, hasEdge = false;
    for (const b of group.localBores) {
      checkFields(b, [
        'target', 'fromFace', 'alongEdgeMm', 'alongThicknessMm', 'alongSeamMm', 'alongTransverseMm',
        'd', 't', 'drillMode', 'calculatedDrillMode', 'edgeOpen'
      ]);
      req(b.target === 'receiver' || b.target === 'edge', 'invalid bore target');
      if (b.target === 'receiver') {
        hasReceiver = true;
        req(b.fromFace === 'mating' || b.fromFace === 'receiverOpposite' || (jointType === 'parallel' && b.fromFace === 'opposite'),
          'invalid receiver fromFace');
      } else {
        hasEdge = true;
        if (jointType === 'parallel') {
          req(b.fromFace === 'mating' || b.fromFace === 'opposite', 'invalid parallel edge fromFace');
        } else {
          req(b.fromFace === 'mating' || b.fromFace === 'edgeMountFace', 'invalid edge fromFace');
        }
      }
      req(b.alongEdgeMm === undefined || (Number.isFinite(b.alongEdgeMm) && b.alongEdgeMm > 0), 'invalid alongEdgeMm');
      if (b.fromFace === 'edgeMountFace') req(Number.isFinite(b.alongEdgeMm) && b.alongEdgeMm > 0, 'edgeMountFace requires positive alongEdgeMm');
      else req(b.alongEdgeMm === undefined, 'alongEdgeMm only valid for edgeMountFace');
      req(b.alongThicknessMm === undefined || (jointType === 'perpendicular' && Number.isFinite(b.alongThicknessMm)), 'invalid alongThicknessMm');
      req(b.alongSeamMm === undefined || Number.isFinite(b.alongSeamMm), 'invalid alongSeamMm');
      req(b.alongTransverseMm === undefined || (jointType === 'parallel' && Number.isFinite(b.alongTransverseMm)), 'invalid alongTransverseMm');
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

export function resolveSeamFrame(receiver, edge, edgeFaceMode) {
  const n = thicknessAxis(receiver);
  const t = thicknessAxis(edge);
  req(n !== t, 'perpendicular joinery seam requires orthogonal panels');
  const seamAxis = 3 - n - t;

  const rMin = receiver.worldMinMm, rMax = receiver.worldMaxMm;
  const eMin = edge.worldMinMm, eMax = edge.worldMaxMm;

  const plusTouch = near(rMax[n], eMin[n]);
  const minusTouch = near(eMax[n], rMin[n]);
  req(plusTouch !== minusTouch, 'receiver and edge panels do not share a planar seam face');

  const normalSign = plusTouch ? 1 : -1;
  const seamPlaneCoord = plusTouch ? rMax[n] : rMin[n];
  const receiverOppositeCoord = plusTouch ? rMin[n] : rMax[n];

  const seamMin = Math.max(rMin[seamAxis], eMin[seamAxis]);
  const seamMax = Math.min(rMax[seamAxis], eMax[seamAxis]);
  req(seamMax - seamMin > EPS, 'panels have no positive seam overlap along seam axis');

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
    n, t, seamAxis, normalSign, seamPlaneCoord, receiverOppositeCoord,
    edgeLow, edgeHigh, edgeMid, mountCoord, thicknessDir,
    seamMin, seamMax,
    seamMinZ: seamMin, seamMaxZ: seamMax
  };
}

function resolveParallelSeamFrame(receiver, edge) {
  const n = thicknessAxis(receiver);
  const t = thicknessAxis(edge);
  req(n === t && n !== 2, 'parallel joinery requires two abutting panels sharing an X or Y thickness axis');
  const transAxis = 1 - n;

  const rMin = receiver.worldMinMm, rMax = receiver.worldMaxMm;
  const eMin = edge.worldMinMm, eMax = edge.worldMaxMm;

  const plusTouch = near(rMax[n], eMin[n]);
  const minusTouch = near(eMax[n], rMin[n]);
  req(plusTouch !== minusTouch, 'parallel panels do not share a planar mating face');

  const faceSign = plusTouch ? 1 : -1;
  const seamPlaneCoord = plusTouch ? rMax[n] : rMin[n];
  const receiverOppositeCoord = plusTouch ? rMin[n] : rMax[n];
  const edgeOppositeCoord = plusTouch ? eMax[n] : eMin[n];

  const minU = Math.max(rMin[transAxis], eMin[transAxis]);
  const maxU = Math.min(rMax[transAxis], eMax[transAxis]);
  req(maxU - minU > EPS, 'parallel panels have no positive transverse overlap');

  const minZ = Math.max(rMin[2], eMin[2]);
  const maxZ = Math.min(rMax[2], eMax[2]);
  req(maxZ - minZ > EPS, 'parallel panels have no positive Z overlap');

  return { n, transAxis, faceSign, seamPlaneCoord, receiverOppositeCoord, edgeOppositeCoord, minU, maxU, minZ, maxZ };
}

export function compileCarcassJoinery(assemblies, joinery, options = {}) {
  validateJoinerySpec(joinery);
  const frontPlusZ = options.frontFacing === '+Z';
  const panels = new Map(
    assemblies.flatMap(a => (a.panels ?? []).map(p => [p.identity, {panel:p,owner:a}]))
  );
  // A seam is measured from its receiver. Use one frame for both parts
  // even where a perpendicular neighbour supplies the mating edge.
  function seamPanels({receiverPanelId,edgePanelId}) {
    const first = panels.get(receiverPanelId), second = panels.get(edgePanelId);
    req(first && second, `unknown seam panel ${receiverPanelId} or ${edgePanelId}`);
    const turn = first.owner.quarterTurn;
    const pair = [first.panel,second.panel];
    const [receiver,edge] = turn ? linearAssembly({...first.owner,panels:pair}).panels : pair;
    return {receiver,edge,turn};
  }
  const sites = [];

  for (const group of joinery) {
    const jointType = group.jointType ?? 'perpendicular';
    const panelOrder = group.panelOrder ?? 'receiver-first';

    if (jointType === 'parallel') {
      const useFront = group.zOffsetsFromFrontMm !== undefined;
      const zOffsets = useFront ? group.zOffsetsFromFrontMm : group.zOffsetsFromRearMm;
      const useBottom = group.yOffsetsFromBottomMm !== undefined;
      const yOffsets = useBottom ? group.yOffsetsFromBottomMm : group.yOffsetsFromTopMm;

      group.seams.forEach((seam, seamIdx) => {
        const {receiver,edge,turn} = seamPanels(seam);
        const frame = resolveParallelSeamFrame(receiver, edge);
        const panelIds = panelOrder === 'edge-first'
          ? [edge.identity, receiver.identity]
          : [receiver.identity, edge.identity];

        let siteCounter = 0;
        for (const yOff of yOffsets) {
          const u = useBottom ? frame.minU + yOff : frame.maxU - yOff;
          req(u > frame.minU + EPS && u < frame.maxU - EPS,
            `parallel joinery transverse offset ${yOff} mm falls outside [${frame.minU}, ${frame.maxU}]`);
          for (const zOff of zOffsets) {
            siteCounter++;
            const z = useFront
              ? (frontPlusZ ? frame.maxZ - zOff : frame.minZ + zOff)
              : (frontPlusZ ? frame.minZ + zOff : frame.maxZ - zOff);
            req(z > frame.minZ + EPS && z < frame.maxZ - EPS,
              `parallel joinery Z offset ${zOff} mm falls outside [${frame.minZ}, ${frame.maxZ}]`);

            const position = [0, 0, r3(z)];
            position[frame.n] = r3(frame.seamPlaneCoord);
            position[frame.transAxis] = r3(u);

            const bores = group.localBores.map(b => {
              const bz = r3(z + (b.alongSeamMm ?? 0) * (frontPlusZ ? -1 : 1));
              const bu = r3(u + (b.alongTransverseMm ?? 0));
              req(bz - b.d / 2 >= frame.minZ - EPS && bz + b.d / 2 <= frame.maxZ + EPS,
                'parallel joinery bore exceeds Z overlap bounds');
              req(bu - b.d / 2 >= frame.minU - EPS && bu + b.d / 2 <= frame.maxU + EPS,
                'parallel joinery bore exceeds transverse overlap bounds');

              const at = [0, 0, bz];
              const axis = [0, 0, 0];
              at[frame.transAxis] = bu;
              if (b.target === 'receiver') {
                if (b.fromFace === 'opposite' || b.fromFace === 'receiverOpposite') {
                  at[frame.n] = r3(frame.receiverOppositeCoord);
                  axis[frame.n] = frame.faceSign;
                } else {
                  at[frame.n] = r3(frame.seamPlaneCoord);
                  axis[frame.n] = -frame.faceSign;
                }
              } else {
                if (b.fromFace === 'opposite') {
                  at[frame.n] = r3(frame.edgeOppositeCoord);
                  axis[frame.n] = -frame.faceSign;
                } else {
                  at[frame.n] = r3(frame.seamPlaneCoord);
                  axis[frame.n] = frame.faceSign;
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

            if (group.assembly !== 'composite' && bores[0].panelId !== panelIds[0]) {
              const primaryIdx = bores.findIndex(h => h.panelId === panelIds[0]);
              req(primaryIdx > 0, 'missing primary bore for panel1');
              const [primary] = bores.splice(primaryIdx, 1);
              bores.unshift(primary);
            }

            sites.push(rotateFitting({
              id: `${group.idPrefix}_s${seamIdx + 1}_${siteCounter}`,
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
            },turn));
          }
        }
      });
      continue;
    }

    const useFront = group.zOffsetsFromFrontMm !== undefined;
    const useRear = group.zOffsetsFromRearMm !== undefined;
    const useStart = group.seamOffsetsFromStartMm !== undefined;
    const offsets = useFront ? group.zOffsetsFromFrontMm
      : useRear ? group.zOffsetsFromRearMm
      : useStart ? group.seamOffsetsFromStartMm : group.seamOffsetsFromEndMm;

    group.seams.forEach((seam, seamIdx) => {
      const {receiver,edge,turn} = seamPanels(seam);
      const edgeFaceMode = seam.edgeFace ?? group.edgeFace ?? 'mid';
      if (group.donor) req(edgeFaceMode==='mid','invalid donor edge datum');
      const frame = resolveSeamFrame(receiver, edge, edgeFaceMode);
      if (useFront || useRear) {
        req(frame.seamAxis === 2, 'zOffsets require a seam running along world Z');
      } else {
        req(frame.seamAxis !== 2, 'use zOffsetsFromFrontMm/zOffsetsFromRearMm for Z-axis seams');
      }

      const panelIds = panelOrder === 'edge-first'
        ? [edge.identity, receiver.identity]
        : [receiver.identity, edge.identity];

      offsets.forEach((offsetMm, offIdx) => {
        const seamCoord = (useFront || useRear)
          ? (useFront
            ? (frontPlusZ ? frame.seamMaxZ - offsetMm : frame.seamMinZ + offsetMm)
            : (frontPlusZ ? frame.seamMinZ + offsetMm : frame.seamMaxZ - offsetMm))
          : (useStart ? frame.seamMin + offsetMm : frame.seamMax - offsetMm);
        req(seamCoord > frame.seamMin + EPS && seamCoord < frame.seamMax - EPS,
          `joinery offset ${offsetMm} mm falls outside seam [${frame.seamMin}, ${frame.seamMax}]`);

        const position = [0, 0, 0];
        position[frame.n] = r3(frame.seamPlaneCoord);
        position[frame.t] = r3(frame.mountCoord);
        position[frame.seamAxis] = r3(seamCoord);

        const bores = group.localBores.map(b => {
          const seamDelta = (b.alongSeamMm ?? 0) * (frame.seamAxis === 2 && frontPlusZ ? -1 : 1);
          const bz = r3(seamCoord + seamDelta);
          req(bz - b.d / 2 >= frame.seamMinZ - EPS && bz + b.d / 2 <= frame.seamMaxZ + EPS,
            'joinery bore exceeds seam Z bounds');

          const at = [0, 0, 0];
          const axis = [0, 0, 0];
          at[frame.seamAxis] = bz;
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
        sites.push(rotateFitting({
          id,
          ...(group.donor ? {donor:{...group.donor}} : {}),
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
        },turn));
      });
    });
  }

  for (const site of sites) for (const bore of site.bores) {
    const mate=bore.edgeOpen && panels.get(site.panelIds.find(id=>id!==bore.panelId)).panel;
    checkBoreSubstrate(panels.get(bore.panelId).panel,bore,mate);
  }
  return sites;
}
