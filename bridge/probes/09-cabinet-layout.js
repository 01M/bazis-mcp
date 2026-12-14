/* Operator-run synthetic geometry probe. Stop the bridge first.
 * Only run the generated private runtime copy on its fresh prepared model.
 * Nominal or banded cabinet, edge calibration, or one synthetic drilling joint. No MCP writes or B3D save.
 */
(() => {
  'use strict';
  const localGrant = null; // BAZIS_CABINET_PROBE_GRANT
  const fs = require('fs');
  const path = require('path').win32;
  const crypto = require('crypto');
  const fixture = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
  const material = 'МДФ тестовый 16 мм\rLAB-MDF16';
  const calibration = localGrant?.layout?.stage === 'edge-calibration';
  const banded = localGrant?.layout?.stage === 'banded-cabinet';
  const drilling = localGrant?.layout?.stage === 'drilling-calibration';
  const fullDrilling = localGrant?.layout?.stage === 'drilled-cabinet';
  const applyBands = calibration || banded || drilling || fullDrilling;
  const blockName = fullDrilling ? 'DRILLED_CABINET_PROBE' : drilling ? 'DRILLING_CALIBRATION_PROBE' : calibration ? 'EDGE_CALIBRATION_PROBE' : banded ? 'BANDED_CABINET_PROBE' : 'CABINET_GEOMETRY_PROBE';
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const v = value => [value.x, value.y, value.z];
  const vec = values => geometry3d.VectorMake(...values);
  const near = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 0.001;
  const equalVec = (a, b) => a.length === b.length && a.every((n, i) => near(n, b[i]));
  const add = (a, b) => a.map((n, i) => n + b[i]);

  function verifyDisk() {
    check(localGrant && process.platform === 'win32' && apiVersion.GetRealScriptApiVersion() === 9,
      'Prepare an authorized probe on API 9.');
    check(!globalThis[Symbol.for('bazis-mcp.bridge')], 'Stop the bridge first.');
    const filename = currentFileData.filename;
    const lab = path.join(process.env.LOCALAPPDATA || '', 'BazisMcpLab');
    check(path.isAbsolute(lab) && same(filename, localGrant.filename) &&
      same(path.resolve(filename), filename) && path.basename(filename).toLowerCase() === 'model.b3d' &&
      same(path.dirname(path.dirname(filename)), lab) &&
      /^cabinet-[a-f0-9]{32}$/i.test(path.basename(path.dirname(filename))), 'Wrong laboratory document.');
    for (let cursor = filename; ; cursor = path.dirname(cursor)) {
      check(!fs.lstatSync(cursor).isSymbolicLink(), 'Link in laboratory path.');
      if (path.dirname(cursor) === cursor) break;
    }
    check(same(fs.realpathSync(filename), filename), 'Noncanonical model path.');
    const stat = fs.statSync(filename);
    check(stat.isFile() && stat.nlink === 1 && stat.size === 31158 &&
      crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex') === fixture,
      'Source fixture changed.');
    return filename;
  }

  function projection() {
    const rows = [], seen = new Set();
    function walk(list, parentUid) {
      for (let i = 0; i < list.Count; i++) {
        const o = list.Objects[i], uid = String(o.UID);
        check(rows.length < (fullDrilling ? 18 : 10) && !seen.has(uid), 'Unexpected tree.');
        seen.add(uid);
        const row = { uid, parentUid, name: o.Name, list: Boolean(o.List),
          kind: objectTypeChecker.ObjectIsPanel(o) ? 'panel' :
            objectTypeChecker.ObjectIsBlock(o) ? 'block' :
              objectTypeChecker.ObjectIsLimits(o) ? 'frame' :
              objectTypeChecker.ObjectIsFastener(o) ? 'fastener' : 'other' };
        if (row.kind === 'panel') row.panel = {
          designation: o.Designation, articlePosition: o.ArtPos, material: o.MaterialName,
          thickness: o.Thickness, size: v(o.GSize), position: v(o.Position),
          min: v(o.GabMin), max: v(o.GabMax), bent: o.Bent,
          texture: o.TextureOrientation, contour: o.Contour.Count, cuts: o.Cuts.Count,
          edges: o.Butts.Count, plastics: o.Plastics.Count, assembly: o.IsAssemblyUnit
        };
        if (row.kind === 'fastener') row.holeCount = o.Holes.Count;
        rows.push(row);
        if (row.list) walk(o, uid);
      }
    }
    walk(currentFileData.model, null);
    return rows;
  }

  function preflight() {
    const filename = verifyDisk();
    const now = Date.now();
    check(Number.isSafeInteger(localGrant.expiresAt) && localGrant.expiresAt > now &&
      localGrant.expiresAt <= now + 15 * 60 * 1000, 'Probe authorization expired.');
    const layout = localGrant.layout;
    check(layout && ((layout.stage === 'nominal-geometry-only' && layout.placements.length === 6) ||
      (calibration && layout.placements.length === 2 && layout.placements.every((p,i) =>
        p.band && p.band.thicknessMm === 1 && p.band.widthMm === 16 && p.band.lengthMm === 720 &&
        p.band.clipPanel === (i === 0))) ||
      ((banded || fullDrilling) && layout.placements.length === 6 && layout.placements.every(p =>
        p.band && p.band.thicknessMm === 1 && p.band.widthMm === 16 && p.band.clipPanel === true &&
        p.band.lengthMm === (p.panelId.startsWith('side-') ? 720 : 768))) ||
      (drilling && layout.placements.length === 2 &&
        layout.placements.map(p => p.panelId).join(',') === 'side-left,bottom' &&
        layout.placements.every(p => p.band && p.band.clipPanel === true && p.band.thicknessMm === 1 && p.band.widthMm === 16) &&
        layout.joint?.id === 'left-bottom-front' && layout.joint.holes.length === 2)), 'Wrong probe plan.');
    if (fullDrilling) {
      check(Array.isArray(layout.joints) && layout.joints.length === 8 &&
        new Set(layout.joints.map(j => j.id)).size === 8, 'Wrong full joint count.');
      for (const joint of layout.joints) validateJoint(joint);
    }
    const marker = path.join(path.dirname(filename), fullDrilling ? 'drilled-cabinet-attempted' : drilling ? 'drilling-calibration-attempted' : calibration ? 'edge-calibration-attempted' : banded ? 'banded-cabinet-attempted' : 'geometry-attempted');
    check(!fs.existsSync(marker), 'Probe already consumed.');
    for (const name of ['probe-result.json', 'probe-failure.json'])
      check(!fs.existsSync(path.join(path.dirname(filename), name)), 'Report already exists.');
    const rows = projection(), p = rows.find(row => row.uid === '107');
    check(currentFileData.model.Count === 2 && rows.length === 3 &&
      rows.some(r => r.uid === '105' && r.kind === 'frame' && r.parentUid === null && !r.list &&
        r.name === 'Габаритная рамка') &&
      rows.some(r => r.uid === '106' && r.kind === 'block' && r.parentUid === null && r.list &&
        r.name === 'BAZIS Lab') &&
      p && p.kind === 'panel' && !p.list && p.parentUid === '106' && p.name === 'Тестовая панель',
      'Wrong baseline tree.');
    const a = p.panel;
    check(a.designation === 'LAB.01.001' && a.material === material && a.thickness === 16 &&
      equalVec(a.size, [600, 400, 16.5]) && equalVec(a.position, [0, 0, 0]) &&
      equalVec(a.min, [0, 0, 0]) && equalVec(a.max, [600, 400, 16.5]) &&
      a.contour === 4 && a.cuts === 0 && a.edges === 0 && a.plastics === 1 &&
      a.bent === false && a.texture === 0 && a.assembly === false, 'Wrong baseline panel.');
    return { marker, rows };
  }

  // Check all four actual undirected segments, not only their count or bbox.
  function inspectContour(panel, placement) {
    const [w, h] = placement.faceSizeMm;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]];
    const required = new Set(['0:1', '1:2', '2:3', '0:3']);
    const front = [];
    const segments = [];
    check(panel.Contour.Count === 4, 'Expected four contour elements.');
    for (let i = 0; i < panel.Contour.Count; i++) {
      const e = panel.Contour.Objects[i];
      check(e.IsLine(), 'Nonlinear rectangular contour.');
      const line = e.AsLine();
      const a = [line.Pos1.x, line.Pos1.y], b = [line.Pos2.x, line.Pos2.y];
      const ai = corners.findIndex(c => equalVec(a, c)), bi = corners.findIndex(c => equalVec(b, c));
      check(ai >= 0 && bi >= 0 && required.delete([ai, bi].sort((x, y) => x - y).join(':')),
        'Unexpected or duplicate contour segment.');
      const ga = v(panel.ToGlobal(vec([...a, 0]))), gb = v(panel.ToGlobal(vec([...b, 0])));
      if (near(ga[2], placement.frontPlaneZ) && near(gb[2], placement.frontPlaneZ)) front.push(i);
      segments.push({ index: i, a, b, globalA: ga, globalB: gb });
    }
    check(required.size === 0 && front.length === 1, 'Front edge not uniquely identified.');
    return { segments, frontElemIndex: front[0] };
  }

  function readback(panel, placement, blockOrigin) {
    const pos = add(blockOrigin, placement.ownerOriginMm);
    check(equalVec(v(panel.ToGlobal(vec([0, 0, 0]))), pos), 'Wrong global panel origin.');
    for (const [axis, local] of [[placement.localX, [1,0,0]], [placement.localY, [0,1,0]],
      [placement.localZ, [0,0,1]]]) {
      check(equalVec(v(panel.ToGlobal(vec(local))), add(pos, axis)), 'Wrong local basis.');
    }
    check(equalVec(v(panel.Position), placement.ownerOriginMm) &&
      equalVec(v(panel.GSize), placement.faceSizeMm) &&
      equalVec(v(panel.GabMin), placement.worldMinMm) && equalVec(v(panel.GabMax), placement.worldMaxMm),
      'Wrong native geometry.');
    check(panel.MaterialName === material && panel.Thickness === 16 && panel.Bent === false &&
      panel.Butts.Count === 0 && panel.Cuts.Count === 0 && panel.Plastics.Count === 0,
      'Unexpected panel features.');
    return { panelId: placement.panelId, uid: String(panel.UID), position: v(panel.Position),
      size: v(panel.GSize), boundsMin: v(panel.GabMin), boundsMax: v(panel.GabMax),
      ...inspectContour(panel, placement) };
  }

  // Observe the rebuilt geometry without assuming which contour/size semantics
  // BAZIS uses. Manufacturing blank dimensions still need independent GUI evidence.
  function edgeReport(panel, placement, baseline) {
    check(panel.Butts.Count === 1 && panel.Cuts.Count === 0 && panel.Plastics.Count === 0 &&
      panel.Thickness === 16 && panel.MaterialName === material && !panel.Bent, 'Unexpected edge features.');
    const b = panel.Butts.Butts[0];
    const edge = { material: b.Material, thickness: b.Thickness, width: b.Width,
      clipPanel: b.ClipPanel, allowance: b.Allowance, overhung: b.Overhung,
      sign: b.Sign, elemIndex: b.ElemIndex, cutIndex: b.CutIndex };
    check(edge.material === 'LAB PVC 1' && near(edge.thickness, 1) && near(edge.width, 16) &&
      edge.clipPanel === placement.band.clipPanel && near(edge.allowance, 0) &&
      near(edge.overhung, 0) && edge.sign === 'E1' &&
      edge.elemIndex === baseline.frontElemIndex && edge.cutIndex === -1, 'Unexpected native edge data.');
    check(panel.Contour.Count === 4, 'Unexpected rebuilt contour count.');
    const segments = [];
    for (let i = 0; i < panel.Contour.Count; i++) {
      const e = panel.Contour.Objects[i];
      check(e.IsLine(), 'Unexpected rebuilt contour type.');
      const line = e.AsLine();
      const a = [line.Pos1.x, line.Pos1.y], b = [line.Pos2.x, line.Pos2.y];
      check([...a,...b].every(Number.isFinite), 'Nonfinite contour.');
      segments.push({ index: i, a, b, globalA: v(panel.ToGlobal(vec([...a,0]))),
        globalB: v(panel.ToGlobal(vec([...b,0]))) });
    }
    const size = v(panel.GSize), boundsMin = v(panel.GabMin), boundsMax = v(panel.GabMax);
    check([...size,...boundsMin,...boundsMax].every(Number.isFinite), 'Nonfinite geometry.');
    const attached = segments[edge.elemIndex];
    const lengthMm = Math.hypot(attached.b[0] - attached.a[0], attached.b[1] - attached.a[1]);
    check(near(lengthMm, placement.band.lengthMm) &&
      near(attached.globalA[2], placement.frontPlaneZ) && near(attached.globalB[2], placement.frontPlaneZ),
      'Band attached to wrong edge or wrong length.');
    check(equalVec(v(panel.Position), baseline.position), 'Panel moved during banding.');
    const nominalContour = inspectContour(panel, placement);
    check(JSON.stringify(nominalContour.segments) === JSON.stringify(baseline.segments),
      'Contour changed during banding.');
    if (placement.band.clipPanel) {
      check(equalVec(size, baseline.size) && equalVec(boundsMin, baseline.boundsMin) &&
        equalVec(boundsMax, baseline.boundsMax), 'Clipped band changed finished envelope.');
    }
    return { panelId: placement.panelId, uid: String(panel.UID), edge: { ...edge, lengthMm },
      before: baseline, after: { position: v(panel.Position), size, boundsMin, boundsMax, segments } };

  }

  // This is a synthetic drilling carrier, not a catalog dowel or a machined solid.
  // Position/direction of THole and TDrilledHole are tested rather than assumed.
  function validateJoint(joint) {
    check(joint && /^(left|right)-(bottom|top)-(front|rear)$/.test(joint.id) &&
      Array.isArray(joint.holes) && joint.holes.length === 2, 'Invalid joint.');
    const [side, horizontal, depth] = joint.id.split('-');
    const left = side === 'left';
    const entry = [left ? 16 : 784, horizontal === 'bottom' ? 8 : 712, depth === 'front' ? 40 : 520];
    const sign = left ? -1 : 1;
    check(joint.holes.every((h,i) =>
      equalVec([h.entryMm.x,h.entryMm.y,h.entryMm.z], entry) &&
      h.panelId === ['side-' + side,horizontal][i] && h.diameterMm === 8 &&
      h.depthMm === [12,20][i] &&
      equalVec([h.direction.x,h.direction.y,h.direction.z], [[sign,0,0],[-sign,0,0]][i])),
      'Wrong synthetic joint ' + joint.id);
    return entry;
  }

  function createDrillingCarrier(block, joint) {
    const expected = joint.holes;
    const entry = validateJoint(joint);
    const fastener = objects3d.NewFastener('LAB DRILLING CARRIER D8', block);
    fastener.Orient(vec([0,0,1]), vec([0,1,0]));
    fastener.Position = vec(entry);
    check(equalVec(v(fastener.ToGlobal(vec([0,0,0]))), add(localGrant.layout.blockOriginMm, entry)),
      'Wrong carrier origin.');
    for (const h of expected) {
      const hole = fastener.Holes.NewHole();
      hole.Position = vec([0,0,0]);
      hole.Direction = vec([h.direction.x,h.direction.y,h.direction.z]);
      hole.Diameter = h.diameterMm;
      hole.Depth = h.depthMm;
      hole.DrillMode = fastenerOperations.holeDrillMode.blind;
    }
    fastener.ReCalcGabarits();
    fastener.Build();
    return fastener;
  }

  function holeProjection(h) {
    const row = { position: v(h.Position), direction: v(h.Direction),
      diameterMm: h.Diameter, depthMm: h.Depth, drillMode: h.DrillMode };
    check([...row.position,...row.direction,row.diameterMm,row.depthMm].every(Number.isFinite),
      'Invalid hole projection.');
    return row;
  }

  function drillingReport(fastener, created, originalPanel, joint) {
    const inputHoles = [];
    check(fastener.Holes.Count === 2, 'Wrong carrier hole count.');
    for (let i=0; i<fastener.Holes.Count; i++) inputHoles.push(holeProjection(fastener.Holes.Items[i]));
    const targets = created.map(({panel,placement}) => ({panel, panelId:placement.panelId}));
    targets.push({panel:originalPanel,panelId:'original-fixture'});
    const calc = fastenerOperations.NewHoleDrilling();
    for (const {panel} of targets) calc.AddBody(panel);
    calc.AddFastener(fastener);
    calc.DrillHoles();
    const bodies = targets.map(({panel,panelId}) => {
      const info = calc.Bodies.FindBodyInfo(panel);
      const holes = [];
      if (info) {
        check(info.Holes.Count <= 8, 'Unexpected drilled hole count.');
        for (let i=0; i<info.Holes.Count; i++) {
          const h = info.Holes.Items[i];
          const raw = holeProjection(h);
          const expected = joint.holes.find(h => h.panelId === panelId);
          const candidates = [
            {frame:'global',position:raw.position,direction:raw.direction},
            {frame:'panel-local',position:v(panel.ToGlobal(vec(raw.position))),
              direction:v(panel.NToGlobal(vec(raw.direction)))},
            {frame:'fastener-local',position:v(fastener.ToGlobal(vec(raw.position))),
              direction:v(fastener.NToGlobal(vec(raw.direction)))}
          ];
          const entry = expected && add(localGrant.layout.blockOriginMm,
            [expected.entryMm.x,expected.entryMm.y,expected.entryMm.z]);
          const direction = expected && [expected.direction.x,expected.direction.y,expected.direction.z];
          const matchingFrames = expected ? candidates.filter(c =>
            equalVec(c.position,entry) && equalVec(c.direction,direction)).map(c=>c.frame) : [];
          holes.push({ ...raw, bodyUid:String(h.Body.UID), fastenerUid:String(h.Fastener.UID),
            oldHole:holeProjection(h.OldHole), candidates, matchingFrames,
            matchesExpected: Boolean(expected && matchingFrames.length === 1 &&
              near(raw.diameterMm,expected.diameterMm) && near(raw.depthMm,expected.depthMm) &&
              raw.drillMode === fastenerOperations.holeDrillMode.blind &&
              String(h.Body.UID) === String(panel.UID) && String(h.Fastener.UID) === String(fastener.UID)) });
        }
      }
      return { panelId, uid:String(panel.UID), hasInfo:Boolean(info), holes };
    });
    const inputMatches = inputHoles.every((h,i) => equalVec(h.position,[0,0,0]) &&
      equalVec(h.direction, [joint.holes[i].direction.x,joint.holes[i].direction.y,joint.holes[i].direction.z]) &&
      near(h.diameterMm,8) && near(h.depthMm,joint.holes[i].depthMm) &&
      h.drillMode === fastenerOperations.holeDrillMode.blind);
    const matched = inputMatches && bodies.every(b => b.panelId === 'original-fixture'
      ? b.holes.length === 0 : b.holes.length === 1 && b.holes[0].matchesExpected);
    return { jointId:joint.id, carrierUid:String(fastener.UID), expected:joint.holes, inputHoles,
      bodies, matched, calculatedHoleCount:bodies.reduce((n,b)=>n+b.holes.length,0) };
  }

  // Register all bodies and all carriers in ONE native calculation. Match each
  // result to exactly one expected (joint, target, global entry, axis, depth).
  // This catches cross-drilling, duplicate results and missing holes.
  function fullDrillingReport(carriers, created, originalPanel) {
    const origin = localGrant.layout.blockOriginMm;
    const targets = created.map(({panel,placement}) => ({panel,panelId:placement.panelId}));
    targets.push({panel:originalPanel,panelId:'original-fixture'});
    const expected = [], input = [];
    const calc = fastenerOperations.NewHoleDrilling();
    for (const {panel} of targets) calc.AddBody(panel);
    for (const {joint,fastener} of carriers) {
      const uid = String(fastener.UID), entry = validateJoint(joint);
      check(fastener.Holes.Count === 2 &&
        equalVec(v(fastener.ToGlobal(vec([0,0,0]))),add(origin,entry)), 'Wrong carrier geometry.');
      const holes = [];
      for (const [i,h] of joint.holes.entries()) {
        const raw = holeProjection(fastener.Holes.Items[i]);
        const direction = [h.direction.x,h.direction.y,h.direction.z];
        check(equalVec(raw.position,[0,0,0]) && equalVec(raw.direction,direction) &&
          equalVec(v(fastener.NToGlobal(vec(raw.direction))),direction) &&
          near(raw.diameterMm,h.diameterMm) && near(raw.depthMm,h.depthMm) &&
          raw.drillMode === fastenerOperations.holeDrillMode.blind, 'Wrong carrier hole.');
        holes.push(raw);
        expected.push({ jointId:joint.id, panelId:h.panelId, fastenerUid:uid,
          position:add(origin,entry), direction, diameterMm:h.diameterMm,depthMm:h.depthMm,
          drillMode:raw.drillMode, local:raw });
      }
      input.push({jointId:joint.id,uid,holes});
      calc.AddFastener(fastener);
    }
    check(expected.length === 16 && new Set(input.map(c=>c.uid)).size === 8, 'Wrong carrier count.');
    calc.DrillHoles();
    const seen = new Set();
    const bodies = targets.map(({panel,panelId}) => {
      const info = calc.Bodies.FindBodyInfo(panel);
      const holes = [];
      if (info) {
        check(info.Holes.Count <= 32, 'Unexpected number of drilled holes.');
        for (let i=0;i<info.Holes.Count;i++) {
          const h = info.Holes.Items[i], raw = holeProjection(h);
          const fastenerUid = String(h.Fastener.UID), bodyUid = String(h.Body.UID);
          const oldHole = holeProjection(h.OldHole);
          const candidates = expected.filter(e => e.panelId === panelId && e.fastenerUid === fastenerUid &&
            equalVec(e.position,raw.position) && equalVec(e.direction,raw.direction) &&
            near(raw.diameterMm,e.diameterMm) && near(raw.depthMm,e.depthMm) &&
            raw.drillMode === e.drillMode && bodyUid === String(panel.UID) &&
            equalVec(oldHole.position,e.local.position) && equalVec(oldHole.direction,e.local.direction) &&
            near(oldHole.diameterMm,e.local.diameterMm) && near(oldHole.depthMm,e.local.depthMm) &&
            oldHole.drillMode === e.local.drillMode);
          const key = candidates.length === 1 ? candidates[0].jointId + ':' + panelId : null;
          const matchesExpected = key !== null && !seen.has(key);
          if (matchesExpected) seen.add(key);
          holes.push({...raw,bodyUid,fastenerUid,oldHole,jointId:candidates[0]?.jointId ?? null,matchesExpected});
        }
      }
      holes.sort((a,b)=>String(a.jointId).localeCompare(String(b.jointId)) ||
        a.fastenerUid.localeCompare(b.fastenerUid));
      return {panelId,uid:String(panel.UID),hasInfo:Boolean(info),holes};
    });
    const calculatedHoleCount = bodies.reduce((n,b)=>n+b.holes.length,0);
    const matched = calculatedHoleCount === 16 && seen.size === 16 && bodies.every(b =>
      b.holes.length === expected.filter(e=>e.panelId===b.panelId).length &&
      b.holes.every(h=>h.matchesExpected));
    return { coordinateFrame:'global', input,expected,bodies,matched,calculatedHoleCount };
  }

  function publishReport(name, report) {
    const filename = verifyDisk();
    const output = path.join(path.dirname(filename), name);
    const fd = fs.openSync(output, 'wx');
    try {
      fs.writeFileSync(fd, JSON.stringify(report, null, 2), 'utf8');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
  }

  const initial = preflight();
  const before = JSON.stringify(initial.rows);
  execution.ContinueExecution();
  setTimeout(() => {
    let started = false, committing = false, drillingEvidence = null;
    try {
      const fresh = preflight();
      check(JSON.stringify(fresh.rows) === before, 'Baseline changed.');
      const fd = fs.openSync(fresh.marker, 'wx');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      started = true;
      // This may change active material selection; not assumed to be reverted.
      materialData.SetupActiveMaterial(material, 16, 0);
      const layout = localGrant.layout;
      const model = currentFileData.model;
      const block = objects3d.NewBlock(blockName, model);
      block.Position = vec(layout.blockOriginMm);
      check(equalVec(v(block.ToGlobal(vec([0,0,0]))), layout.blockOriginMm), 'Wrong block origin.');
      const created = layout.placements.map(p => {
        const panel = objects3d.NewPanel(p.faceSizeMm[0], p.faceSizeMm[1],
          objects3d.PanelOrientation.front, block);
        panel.Name = p.panelId;
        panel.Designation = 'LAB.CAB.' + p.panelId;
        panel.Orient(vec(p.localZ), vec(p.localY));
        panel.Position = vec(p.ownerOriginMm);
        panel.Build();
        return { panel, placement: p };
      });
      const report = () => created.map(({ panel, placement }) => {
        check(panel.Name === placement.panelId && panel.Designation === 'LAB.CAB.' + placement.panelId,
          'Wrong panel identity.');
        return readback(panel, placement, layout.blockOriginMm);
      });
      const nominal = report();
      if (applyBands) {
        for (const [i, {panel, placement}] of created.entries()) {
          const band = placement.band;
          const data = materialData.CreateButtMaterialData('LAB PVC 1', band.thicknessMm,
            band.widthMm, true, 'E1', 0, band.clipPanel, 0);
          panelOperations.AddButt(panel, nominal[i].frontElemIndex, data);
          panel.Build();
        }
      }
      const resultReport = () => applyBands
        ? created.map(({panel, placement}, i) => edgeReport(panel, placement, nominal[i]))
        : report();
      const actual = resultReport();
      let carrier = null, carriers = [];
      // Identify the fixture by verified UID, not by an unchecked traversal assumption.
      let fixturePanel = null;
      if (drilling || fullDrilling) {
        for (let i=0;i<model.Count;i++) {
          const o=model.Objects[i];
          if (String(o.UID)==='106') fixturePanel=o.Objects[0];
        }
        check(fixturePanel && String(fixturePanel.UID)==='107', 'Original fixture unavailable.');
        if (fullDrilling) {
          carriers = layout.joints.map(joint => ({joint,fastener:createDrillingCarrier(block,joint)}));
          drillingEvidence = fullDrillingReport(carriers,created,fixturePanel);
        } else {
          carrier = createDrillingCarrier(block, layout.joint);
          drillingEvidence = drillingReport(carrier, created, fixturePanel, layout.joint);
        }
        check(drillingEvidence.matched, 'Native drilling did not match expected blind holes.');
        check(JSON.stringify(resultReport()) === JSON.stringify(actual), 'Drilling changed panel geometry or bands.');
      }
      const after = projection();
      const originalIds = new Set(initial.rows.map(r => r.uid));
      const blockUid = String(block.UID);
      check(model.Count === 3 && after.length === 4 + created.length + Number(drilling) + carriers.length &&
        JSON.stringify(after.filter(r => originalIds.has(r.uid))) === before &&
        after.some(r => r.uid === blockUid && r.kind === 'block' && r.parentUid === null &&
          r.list && r.name === blockName) &&
        (!drilling || after.some(r => r.uid === String(carrier.UID) && r.kind === 'fastener' &&
          r.parentUid === blockUid && r.holeCount === 2)) &&
        carriers.every(({fastener}) => after.some(r=>r.uid===String(fastener.UID) &&
          r.kind==='fastener' && r.parentUid===blockUid && r.holeCount===2)) &&
        actual.every(r => !originalIds.has(r.uid) &&
          after.some(a => a.uid === r.uid && a.kind === 'panel' && a.parentUid === blockUid)),
        'Unexpected assembly tree or baseline change.');
      const totalBandLengthMm = applyBands ? actual.reduce((sum, p) => sum + p.edge.lengthMm, 0) : 0;
      if (banded || fullDrilling) check(near(totalBandLengthMm, 4512), 'Unexpected total band length.');
      verifyDisk();
      committing = true;
      historyOperations.CommitCurrentChanges(fullDrilling ? 'BAZIS Lab: drilled cabinet' : drilling ? 'BAZIS Lab: drilling calibration' : calibration ? 'BAZIS Lab: edge calibration' :
        banded ? 'BAZIS Lab: banded cabinet' : 'BAZIS Lab: cabinet nominal geometry');
      check(JSON.stringify(projection()) === JSON.stringify(after) &&
        JSON.stringify(resultReport()) === JSON.stringify(actual), 'Commit readback changed.');
      if (drilling) check(JSON.stringify(drillingReport(carrier, created, fixturePanel, layout.joint)) ===
        JSON.stringify(drillingEvidence), 'Drilling calculation changed after commit.');
      if (fullDrilling) check(JSON.stringify(fullDrillingReport(carriers,created,fixturePanel)) ===
        JSON.stringify(drillingEvidence), 'Full drilling calculation changed after commit.');
      verifyDisk();
      const result = { stage: layout.stage, status: 'committed-in-memory', sourceUnchanged: true,
        blockUid, panels: actual, tree: after, objects: 4 + created.length + Number(drilling) + carriers.length, panelCount: 1 + created.length,
        saved: false, bandsApplied: applyBands ? created.length : 0, totalBandLengthMm, holesApplied: 0,
        drilling: drillingEvidence, nativeCalculatedHoles: drillingEvidence?.calculatedHoleCount ?? 0,
        manufacturingBlankSizesVerified: false };
      publishReport('probe-result.json', result);
      console.log('[PROBE RESULT]', JSON.stringify(result));
      console.log('[SOURCE UNCHANGED] true');
      console.log('[COMMITTED IN MEMORY; INDEPENDENT READ REQUIRED]');
    } catch (error) {
      console.error('[PROBE ERROR]', error.message);
      let rollbackProjection = null;
      if (started && !committing) {
        try {
          historyOperations.RevertCurrentChanges();
          rollbackProjection = JSON.stringify(projection()) === before;
          console.log('[ROLLBACK PROJECTION]', rollbackProjection);
        } catch { console.error('[ROLLBACK UNCONFIRMED]'); }
      } else if (committing) console.error('[COMMIT OUTCOME UNKNOWN; DO NOT RETRY]');
      // Only publish after a local attempt began and the exact source still passes
      // verification. No error report is worth bypassing the document guard.
      if (started) {
        try {
          publishReport('probe-failure.json', {
            stage: localGrant.layout.stage, status: committing ? 'commit-outcome-unknown' : 'failed',
            message: String(error.message), rollbackProjection, drilling: drillingEvidence, saved: false, retryAllowed: false
          });
        } catch (reportError) { console.error('[FAILURE REPORT UNAVAILABLE]', reportError.message); }
      }
    } finally {
      execution.CancelExecution();
    }
  }, 50);
})();
