/* Read-only native BAZIS Script API 9 catalog hardware inspector.
 * Probes local pinned .f3d/.fr3d files against a disposable in-memory panel rig
 * started from a private empty seed or the legacy pinned fixture. Never commits
 * or saves a B3D. Reopens and checks the unchanged private anchor after probing.
 */
function runCatalogInspect(grant) {
  'use strict';
  const fs = require('fs');
  const path = require('path').win32;
  const crypto = require('crypto');

  const MAX_TTL_MS = 8 * 60 * 60 * 1000;
  const MAX_FILE_BYTES = 64 * 1024 * 1024;
  const approvals = { engineeringApproved: false, productionApproved: false,
    manufacturingBlankSizesVerified: false, attachmentVerified: false };
  const check = (ok, msg) => { if (!ok) throw new Error(msg); };
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const vec = v => geometry3d.VectorMake(v[0], v[1], v[2]);
  const arr = v => [v.x, v.y, v.z];
  const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');

  function canonical(filename) {
    check(path.isAbsolute(filename) && same(path.resolve(filename), filename), 'Noncanonical path.');
    if (empty) {
      check(/^[A-Za-z]:\\/.test(filename) && !filename.slice(2).includes(':') &&
        !filename.split('\\').some(p => /^\.git[. ]*$/i.test(p)), 'Expected local path outside Git metadata.');
    }
    for (let cursor = filename; ; cursor = path.dirname(cursor)) {
      check(!fs.lstatSync(cursor).isSymbolicLink(), 'Link in path.');
      if (path.dirname(cursor) === cursor) break;
    }
    check(same(empty ? fs.realpathSync.native(filename) : fs.realpathSync(filename), filename), 'Noncanonical realpath.');
  }

  function readFile(filename, limit = MAX_FILE_BYTES) {
    canonical(filename);
    const st = fs.statSync(filename);
    check(st.isFile() && st.nlink === 1 && st.size > 4 && st.size <= limit, 'Invalid file state.');
    const buf = fs.readFileSync(filename);
    check(buf.length === st.size, 'File changed during read.');
    return buf;
  }

  function writeReport(report) {
    canonical(grant.runDirectory);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), { flag: 'wx' });
  }

  function verifyFileMatches(filename, expected) {
    const buf = readFile(filename);
    check(buf.length === expected.bytes && sha256(buf) === expected.sha256,
      'Digest mismatch for ' + path.basename(filename));
    return buf;
  }

  function verifyAnchorFile() {
    const buf = verifyFileMatches(grant.startModelPath, empty ? grant.emptySeed : grant.fixture);
    if (empty) check(buf.toString('latin1', 0, 4) === 'BZ85', 'Invalid catalog seed header.');
  }

  function verifyAnchorModel() {
    if (empty) check(currentFileData.model.Count === 0, 'Catalog seed must have zero root objects.');
    else verifyPinnedFixture();
  }

  function verifyPinnedFixture() {
    const model = currentFileData.model;
    check(model.Count === 2, 'Expected exact two-root pinned synthetic fixture.');
    const roots = Array.from({ length: model.Count }, (_, i) => model.Objects[i]);
    const frame = roots.find(o => String(o.UID) === '105');
    const block = roots.find(o => String(o.UID) === '106');
    check(frame && objectTypeChecker.ObjectIsLimits(frame) && !frame.List && frame.Name === 'Габаритная рамка',
      'Pinned fixture frame missing or altered.');
    check(block && objectTypeChecker.ObjectIsBlock(block) && block.List &&
      block.Name === 'BAZIS Lab' && block.Count === 1,
      'Pinned fixture block missing or altered.');
  }

  function restoreAnchor() {
    try {
      check(same(currentFileData.filename, grant.startModelPath), 'Active document mismatch before restore.');
      verifyAnchorFile();
      check(modelIOOperations.LoadModelFromFile(grant.startModelPath), 'Anchor LoadModelFromFile returned false.');
      check(same(currentFileData.filename, grant.startModelPath), 'Active document mismatch after restore.');
      verifyAnchorFile();
      verifyAnchorModel();
      return { status: 'reopened-anchor-verified' };
    } catch (err) {
      return { status: 'not-verified', message: String(err.message).slice(0, 256) };
    }
  }

  function resolveDatumName(val) {
    const dm = fastenerOperations.datumMode ?? {};
    for (const key of Object.keys(dm)) {
      if (dm[key] === val) return key;
    }
    return null;
  }

  function readHole(h, owner) {
    const at = arr(h.Position), axis = arr(h.Direction);
    const data = { d: h.Diameter, t: h.Depth, drillMode: h.DrillMode };
    if (!owner) return { ...data, at, axis };
    const start = arr(owner.ToGlobal(vec(at)));
    const end = arr(owner.ToGlobal(vec(at.map((v, i) => v + axis[i]))));
    return { ...data, at: start, axis: end.map((v, i) => v - start[i]) };
  }

  function buildPanel(model, name, w, h, t, pos, localZ, localY) {
    materialData.SetupActiveMaterial('МДФ тестовый ' + t + ' мм\rLAB-MDF' + t, t, 0);
    const p = objects3d.NewPanel(w, h, objects3d.PanelOrientation.front, model);
    p.Name = name;
    p.Orient(vec(localZ), vec(localY));
    p.Position = vec(pos);
    p.Build();
    return p;
  }

  check(grant && grant.schemaVersion === 1 && grant.mode === 'catalog-inspect', 'Invalid catalog inspect grant.');
  const empty = Object.hasOwn(grant, 'emptySeed');
  check(empty !== Object.hasOwn(grant, 'fixture'), 'Expected one catalog anchor mode.');
  check(process.platform === 'win32' && apiVersion.GetRealScriptApiVersion() === 9,
    'Requires Windows BAZIS Script API 9.');
  check(!globalThis[Symbol.for('bazis-mcp.bridge')] && !globalThis[Symbol.for('bazis-mcp.resident-host')],
    'Stop the bridge and resident host before catalog inspection.');
  const now = Date.now();
  check(Number.isSafeInteger(grant.expiresAt) && grant.expiresAt > now && grant.expiresAt <= now + MAX_TTL_MS,
    'Catalog inspect authorization expired or exceeds TTL.');
  check(Array.isArray(grant.items) && grant.items.length >= 1 && grant.items.length <= 16,
    'Expected 1..16 catalog items.');
  if (empty) {
    const base = process.env.LOCALAPPDATA;
    check(typeof base === 'string' && same(path.resolve(base), base) &&
      same(path.dirname(grant.runDirectory), path.join(base, 'BazisMcpLab')) &&
      /^catalog-[a-f0-9]{32}$/.test(path.basename(grant.runDirectory)) &&
      same(grant.startModelPath, path.join(grant.runDirectory, 'Start-CatalogInspect.b3d')), 'Wrong private catalog path.');
    canonical(grant.runDirectory);
    const m = JSON.parse(readFile(path.join(grant.runDirectory, 'manifest.json'), 1024 * 1024).toString('utf8'));
    check(grant.emptySeed && m.emptySeed && !Object.hasOwn(m, 'fixture') && m.mode === grant.mode && m.schemaVersion === 1 &&
      same(m.runDirectory, grant.runDirectory) && same(m.startModelPath, grant.startModelPath) &&
      m.emptySeed.bytes === grant.emptySeed.bytes && m.emptySeed.sha256 === grant.emptySeed.sha256 &&
      Object.keys(grant.emptySeed).length === 2 && Object.keys(m.emptySeed).length === 2 &&
      m.expiresAt === grant.expiresAt && m.grantSha256 === sha256(JSON.stringify(grant)) &&
      Object.keys(approvals).every(k => m[k] === false), 'Catalog manifest or grant mismatch.');
  } else canonical(grant.runDirectory);
  check(same(currentFileData.filename, grant.startModelPath), 'Open Start-CatalogInspect.b3d first.');
  verifyAnchorFile();
  verifyAnchorModel();

  const attemptMarker = path.join(grant.runDirectory, 'inspect-attempted');
  const reportPath = path.join(grant.runDirectory, 'catalog-inspect.json');
  check(!fs.existsSync(attemptMarker) && !fs.existsSync(reportPath), 'Catalog inspect attempt already consumed.');
  fs.writeFileSync(attemptMarker, '1', { flag: 'wx' });

  const results = [];
  let recovery;
  try {
    const model = currentFileData.model;
    if (!empty) {
      for (const uid of ['106', '105']) {
        const m = Array.from({ length: model.Count }, (_, i) => model.Objects[i]).find(o => String(o.UID) === uid);
        check(m, 'Fixture root missing.');
        objects3d.DeleteObject(m);
      }
      check(model.Count === 0, 'Fixture removal left unexpected objects.');
    }

    // Build disposable +Z right-handed in-memory panel rig (never committed, never saved).
    // All horizontal panels use localZ=[0,1,0], localY=[0,0,-1] -> localX=[1,0,0] spanning X=[16..584], Z=[0..380].
    const rigPanels = new Map();
    const sideLeft = buildPanel(model, 'rig-side-left', 380, 800, 16, [16, 0, 0], [-1, 0, 0], [0, 1, 0]);
    const sideRight = buildPanel(model, 'rig-side-right', 380, 800, 16, [600, 0, 0], [-1, 0, 0], [0, 1, 0]);
    const bottom = buildPanel(model, 'rig-bottom', 568, 380, 16, [16, 0, 380], [0, 1, 0], [0, 0, -1]);
    const shelf = buildPanel(model, 'rig-shelf', 568, 380, 16, [16, 400, 380], [0, 1, 0], [0, 0, -1]);
    const top = buildPanel(model, 'rig-top', 568, 380, 16, [16, 784, 380], [0, 1, 0], [0, 0, -1]);
    const door = buildPanel(model, 'rig-door', 596, 796, 22, [2, 2, 382], [0, 0, 1], [0, 1, 0]);
    for (const [id, p] of [
      ['side-left', sideLeft], ['side-right', sideRight], ['bottom', bottom],
      ['shelf', shelf], ['top', top], ['door', door]
    ]) {
      rigPanels.set(String(p.UID), { id, obj: p });
    }
    const rigBounds = Object.fromEntries(
      Array.from(rigPanels.values()).map(({ id, obj }) => [
        id,
        obj.GabMin && obj.GabMax ? { min: arr(obj.GabMin), max: arr(obj.GabMax) } : null
      ])
    );

    for (const item of grant.items) {
      const entry = {
        catalogId: item.catalogId,
        sha256: item.sha256,
        probeMode: item.probeMode ?? 'auto',
        ok: false
      };
      try {
        verifyFileMatches(item.filename, item);
        const info = fastenerOperations.CreateFurnitureInfo(item.filename);
        check(info && same(info.FileName, item.filename), 'CreateFurnitureInfo failed.');
        verifyFileMatches(item.filename, item);
        const dmVal = info.FindDatumMode();
        const dmName = resolveDatumName(dmVal);
        entry.datumModeValue = dmVal;
        entry.datumModeName = dmName;

        const params = { furnOwner: model };
        const mode = item.probeMode ?? 'auto';
        if (dmName === 'box') {
          params.boxSize = vec(item.boxSize ?? [568, 200, 400]);
          params.position = vec(item.position ?? [16, 100, 380]);
        } else if (dmName === 'faceFace') {
          if (mode === 'hinge') {
            params.panel1 = sideLeft;
            params.panel2 = door;
            params.position = vec(item.position ?? [16, 100, 381]);
          } else if (mode === 'shelfSupportRight' || mode === 'connectorRight') {
            params.panel1 = shelf;
            params.panel2 = sideRight;
            params.position = vec(item.position ?? [584, 400, 330]);
          } else if (mode === 'connectorBottom') {
            params.panel1 = bottom;
            params.panel2 = sideLeft;
            params.position = vec(item.position ?? [16, 16, 310]);
          } else if (mode === 'connectorBottomRight') {
            params.panel1 = bottom;
            params.panel2 = sideRight;
            params.position = vec(item.position ?? [584, 16, 310]);
          } else if (mode === 'connectorTop') {
            params.panel1 = top;
            params.panel2 = sideLeft;
            params.position = vec(item.position ?? [16, 784, 310]);
          } else if (mode === 'connectorTopRight') {
            params.panel1 = top;
            params.panel2 = sideRight;
            params.position = vec(item.position ?? [584, 784, 310]);
          } else if (mode === 'ejectorBottom') {
            params.panel1 = bottom;
            params.panel2 = door;
            params.position = vec(item.position ?? [300, 8, 381]);
          } else if (mode === 'ejectorTop') {
            params.panel1 = top;
            params.panel2 = door;
            params.position = vec(item.position ?? [300, 792, 381]);
          } else {
            params.panel1 = shelf;
            params.panel2 = sideLeft;
            params.position = vec(item.position ?? [16, 400, 330]);
          }
        } else if (dmName === 'faceEdge') {
          if (mode === 'faceEdgeSingle') {
            params.panel1 = bottom;
            params.position = vec(item.position ?? [300, 8, 380]);
          } else if (mode === 'faceEdgeTop') {
            params.panel1 = top;
            params.panel2 = door;
            params.position = vec(item.position ?? [300, 792, 380]);
          } else if (mode === 'faceEdgeDoorFirst') {
            params.panel1 = door;
            params.panel2 = bottom;
            params.position = vec(item.position ?? [300, 8, 380]);
          } else {
            params.panel1 = bottom;
            params.panel2 = door;
            params.position = vec(item.position ?? [300, 8, 380]);
          }
        } else if (dmName === 'faceButt') {
          if (mode === 'ejectorBottom') {
            params.panel1 = door;
            params.panel2 = bottom;
            params.position = vec(item.position ?? [300, 8, 381]);
          } else if (mode === 'connectorRight') {
            params.panel1 = sideRight;
            params.panel2 = shelf;
            params.position = vec(item.position ?? [584, 408, 310]);
          } else if (mode === 'connectorBottom') {
            params.panel1 = sideLeft;
            params.panel2 = bottom;
            params.position = vec(item.position ?? [16, 8, 310]);
          } else if (mode === 'connectorBottomRight') {
            params.panel1 = sideRight;
            params.panel2 = bottom;
            params.position = vec(item.position ?? [584, 8, 310]);
          } else {
            params.panel1 = sideLeft;
            params.panel2 = shelf;
            params.position = vec(item.position ?? [16, 408, 330]);
          }
        } else if (dmName === 'face') {
          if (mode === 'doorFace') {
            params.panel1 = door;
            params.position = vec(item.position ?? [300, 400, 382]);
          } else if (mode === 'ejectorEdge') {
            params.panel1 = bottom;
            params.position = vec(item.position ?? [300, 8, 380]);
          } else if (mode === 'faceConnector') {
            params.panel1 = sideLeft;
            params.position = vec(item.position ?? [16, 408, 310]);
          } else if (mode === 'faceConnectorRight') {
            params.panel1 = sideRight;
            params.position = vec(item.position ?? [584, 408, 310]);
          } else if (mode === 'faceConnectorBottom') {
            params.panel1 = sideLeft;
            params.position = vec(item.position ?? [16, 8, 310]);
          } else if (mode === 'faceConnectorBottomRight') {
            params.panel1 = sideRight;
            params.position = vec(item.position ?? [584, 8, 310]);
          } else {
            params.panel1 = top;
            params.position = vec(item.position ?? [300, 792, 380]);
          }
          params.rotationAngle = item.rotationAngle ?? 0;
        } else {
          throw new Error('Unsupported datumMode for automatic rig probe: ' + String(dmVal));
        }

        const mounted = fastenerOperations.MountFurniture(info, params);
        check(mounted, 'MountFurniture returned null.');
        entry.mountedName = String(mounted.Name ?? '');
        entry.isList = Boolean(mounted.List);
        entry.isFastener = Boolean(objectTypeChecker.ObjectIsFastener(mounted));
        entry.mountedDatumMode = mounted.DatumMode ?? null;
        entry.gabMin = arr(mounted.GabMin);
        entry.gabMax = arr(mounted.GabMax);

        const members = [];
        const carriers = new Map();
        const rawDefinitions = [];
        const globalDefinitions = [];
        let triangleCount = 0;

        function walk(node, parentIndex) {
          const uid = String(node.UID);
          const isFastener = Boolean(objectTypeChecker.ObjectIsFastener(node));
          const isLimits = Boolean(objectTypeChecker.ObjectIsLimits(node));
          const holeCount = isFastener && !node.List ? (node.Holes?.Count ?? 0) : 0;
          const tris = !node.List && !isLimits && typeof node.TriCount === 'function' ? node.TriCount() : 0;
          triangleCount += tris;
          const idx = members.length;
          members.push({
            parentIndex,
            name: String(node.Name ?? ''),
            kind: isLimits ? 'frame' : isFastener ? 'fastener' : node.List ? 'assembly' : 'other',
            carrier: holeCount > 0,
            boreCount: holeCount,
            triangles: tris
          });
          if (holeCount > 0) {
            carriers.set(uid, node);
            for (let k = 0; k < holeCount; k++) {
              rawDefinitions.push({ carrier: String(node.Name ?? ''), ...readHole(node.Holes.Items[k]) });
              globalDefinitions.push({ carrier: String(node.Name ?? ''), ...readHole(node.Holes.Items[k], node) });
            }
          }
          if (node.List) {
            for (let k = 0; k < node.Count; k++) walk(node.Objects[k], idx);
          }
        }
        walk(mounted, null);

        const calculatedBores = [];
        const calc = fastenerOperations.NewHoleDrilling();
        for (const { obj } of rigPanels.values()) calc.AddBody(obj);
        for (const cObj of carriers.values()) calc.AddFastener(cObj);
        calc.DrillHoles();
        for (const { id, obj } of rigPanels.values()) {
          const bInfo = calc.Bodies.FindBodyInfo(obj);
          if (!bInfo || !bInfo.Holes) continue;
          for (let k = 0; k < bInfo.Holes.Count; k++) {
            const h = bInfo.Holes.Items[k];
            calculatedBores.push({ panelId: id, carrier: String(h.Fastener?.Name ?? ''), ...readHole(h) });
          }
        }

        entry.triangleCount = triangleCount;
        entry.members = members;
        entry.rawDefinitions = rawDefinitions;
        entry.globalDefinitions = globalDefinitions;
        entry.calculatedBores = calculatedBores;
        objects3d.DeleteObject(mounted);
        verifyFileMatches(item.filename, item);
        entry.ok = true;
      } catch (err) {
        entry.error = String(err.message);
      }
      results.push(entry);
    }

    recovery = restoreAnchor();
    const report = {
      schemaVersion: 1,
      status: recovery.status === 'reopened-anchor-verified' ? 'CatalogInspectCompleted' : 'CatalogInspectAnchorFailed',
      anchorRestored: recovery.status === 'reopened-anchor-verified',
      recovery,
      datumModes: fastenerOperations.datumMode ?? {},
      rigBounds,
      results,
      ...approvals
    };
    writeReport(report);
    return report;
  } catch (error) {
    recovery ??= restoreAnchor();
    try {
      writeReport({
        schemaVersion: 1,
        status: 'CatalogInspectFailed',
        message: String(error.message),
        results,
        recovery,
        ...approvals
      });
    } catch {
      // Preserve primary error.
    }
    throw error;
  }
}

(() => {
  const catalogInspectGrant = null; // BAZIS_CATALOG_INSPECT_GRANT
  if (!catalogInspectGrant) return;
  execution.ContinueExecution();
  setTimeout(() => {
    try {
      runCatalogInspect(catalogInspectGrant);
    } catch (error) {
      console.error('[CATALOG INSPECT ERROR]', error && error.message ? error.message : String(error));
    } finally {
      execution.CancelExecution();
    }
  }, 50);
})();
