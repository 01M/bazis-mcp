/* Operator-run synthetic geometry probe. Stop the bridge first.
 * Only run the generated private runtime copy on its fresh prepared model.
 * Nominal cabinet or two isolated edge calibration panels. No MCP writes, drilling or file save.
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
  const blockName = calibration ? 'EDGE_CALIBRATION_PROBE' : 'CABINET_GEOMETRY_PROBE';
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
        check(rows.length < 10 && !seen.has(uid), 'Unexpected tree.');
        seen.add(uid);
        const row = { uid, parentUid, name: o.Name, list: Boolean(o.List),
          kind: objectTypeChecker.ObjectIsPanel(o) ? 'panel' :
            objectTypeChecker.ObjectIsBlock(o) ? 'block' :
              objectTypeChecker.ObjectIsLimits(o) ? 'frame' : 'other' };
        if (row.kind === 'panel') row.panel = {
          designation: o.Designation, articlePosition: o.ArtPos, material: o.MaterialName,
          thickness: o.Thickness, size: v(o.GSize), position: v(o.Position),
          min: v(o.GabMin), max: v(o.GabMax), bent: o.Bent,
          texture: o.TextureOrientation, contour: o.Contour.Count, cuts: o.Cuts.Count,
          edges: o.Butts.Count, plastics: o.Plastics.Count, assembly: o.IsAssemblyUnit
        };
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
        p.band.clipPanel === (i === 0)))), 'Wrong probe plan.');
    const marker = path.join(path.dirname(filename), calibration ? 'edge-calibration-attempted' : 'geometry-attempted');
    check(!fs.existsSync(marker), 'Probe already consumed.');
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
      sign: b.Sign, elemIndex: b.ElemIndex };
    check(edge.material === 'LAB PVC 1' && near(edge.thickness, 1) && near(edge.width, 16) &&
      edge.clipPanel === placement.band.clipPanel && near(edge.allowance, 0) &&
      near(edge.overhung, 0) && edge.sign === 'E1' &&
      edge.elemIndex === baseline.frontElemIndex, 'Unexpected native edge data.');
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
    return { panelId: placement.panelId, uid: String(panel.UID), edge,
      before: baseline, after: { size, boundsMin, boundsMax, segments } };
  }

  const initial = preflight();
  const before = JSON.stringify(initial.rows);
  execution.ContinueExecution();
  setTimeout(() => {
    let started = false, committing = false;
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
      if (calibration) {
        for (const [i, {panel, placement}] of created.entries()) {
          const band = placement.band;
          const data = materialData.CreateButtMaterialData('LAB PVC 1', band.thicknessMm,
            band.widthMm, true, 'E1', 0, band.clipPanel, 0);
          panelOperations.AddButt(panel, nominal[i].frontElemIndex, data);
          panel.Build();
        }
      }
      const resultReport = () => calibration
        ? created.map(({panel, placement}, i) => edgeReport(panel, placement, nominal[i]))
        : report();
      const actual = resultReport();
      const after = projection();
      const originalIds = new Set(initial.rows.map(r => r.uid));
      const blockUid = String(block.UID);
      check(model.Count === 3 && after.length === 4 + created.length &&
        JSON.stringify(after.filter(r => originalIds.has(r.uid))) === before &&
        after.some(r => r.uid === blockUid && r.kind === 'block' && r.parentUid === null &&
          r.list && r.name === blockName) &&
        actual.every(r => !originalIds.has(r.uid) &&
          after.some(a => a.uid === r.uid && a.kind === 'panel' && a.parentUid === blockUid)),
        'Unexpected assembly tree or baseline change.');
      verifyDisk();
      committing = true;
      historyOperations.CommitCurrentChanges(calibration ? 'BAZIS Lab: edge calibration' : 'BAZIS Lab: cabinet nominal geometry');
      check(JSON.stringify(projection()) === JSON.stringify(after) &&
        JSON.stringify(resultReport()) === JSON.stringify(actual), 'Commit readback changed.');
      verifyDisk();
      console.log(calibration ? '[EDGE CALIBRATION]' : '[CABINET GEOMETRY]', JSON.stringify({ blockUid, panels: actual,
        objects: 4 + created.length, panelCount: 1 + created.length, saved: false,
        bandsApplied: calibration ? 2 : 0, holesApplied: 0 }));
      console.log('[SOURCE UNCHANGED] true');
      console.log('[COMMITTED IN MEMORY; INDEPENDENT READ REQUIRED]');
    } catch (error) {
      console.error('[PROBE ERROR]', error.message);
      if (started && !committing) {
        try {
          historyOperations.RevertCurrentChanges();
          console.log('[ROLLBACK PROJECTION]', JSON.stringify(projection()) === before);
        } catch { console.error('[ROLLBACK UNCONFIRMED]'); }
      } else if (committing) console.error('[COMMIT OUTCOME UNKNOWN; DO NOT RETRY]');
    } finally {
      execution.CancelExecution();
    }
  }, 50);
})();
