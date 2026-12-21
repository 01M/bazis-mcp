/* Locally prepared multi-assembly measured-carcass native draft builder for
 * BAZIS Script API 9. Reuses only verified native primitives:
 *   - pinned synthetic fixture guard and removal by UID (never customer B3D),
 *   - per-assembly native blocks and rectangular panels,
 *   - front clipped edge bands (AddButt) and optional face veneers (AddPlastic),
 *   - native ArrangeObjects with UID-keyed Designation preservation,
 *   - native commit, candidate save, independent candidate reload,
 *   - exclusive publication, final published reload and pinned anchor restore.
 * Never claims engineering approval, manufacturing blank verification or hardware fit.
 */
function runMeasuredDraftBuild(grant, ioOverride) {
  'use strict';
  const fs = require('fs');
  const path = require('path').win32;
  const crypto = require('crypto');

  const IDENTITY_KEY = measuredDraftPlan.MEASURED_IDENTITY_KEY;
  const FIXTURE_MATERIAL = 'МДФ тестовый 16 мм\rLAB-MDF16';
  const MAX_TTL_MS = 60 * 60 * 1000;
  const MAX_FILE_BYTES = 64 * 1024 * 1024;
  const COORD_EPS = 0.001;

  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const vec = values => geometry3d.VectorMake(values[0], values[1], values[2]);
  const arr = v => [v.x, v.y, v.z];
  const near = (a, b) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) <= COORD_EPS;
  const equalVec = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
    a.every((n, i) => near(n, b[i]));
  const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');

  function defaultCanonical(filename) {
    check(path.isAbsolute(filename) && same(path.resolve(filename), filename), 'Noncanonical path.');
    for (let cursor = filename; ; cursor = path.dirname(cursor)) {
      check(!fs.lstatSync(cursor).isSymbolicLink(), 'Link in draft path.');
      if (path.dirname(cursor) === cursor) break;
    }
    check(same(fs.realpathSync(filename), filename), 'Noncanonical realpath.');
  }

  function defaultDigest(filename) {
    io.canonical(filename);
    const st = fs.statSync(filename);
    check(st.isFile() && st.nlink === 1 && st.size > 4 && st.size <= MAX_FILE_BYTES, 'Invalid B3D file state.');
    const buf = fs.readFileSync(filename);
    check(buf.length === st.size, 'B3D file changed during read.');
    return { bytes: st.size, sha256: sha256(buf), buffer: buf };
  }

  const io = {
    canonical: ioOverride?.canonical ?? defaultCanonical,
    digest: ioOverride?.digest ?? defaultDigest,
    writeReport(filepath, obj) {
      if (ioOverride?.writeReport) return ioOverride.writeReport(filepath, obj);
      fs.writeFileSync(filepath, JSON.stringify(obj, null, 2), { flag: 'wx' });
    }
  };

  function verifyFileMatches(filename, expected) {
    const actual = io.digest(filename);
    check(actual.bytes === expected.bytes && actual.sha256 === expected.sha256,
      'B3D digest mismatch for ' + path.basename(filename));
    return actual.buffer;
  }

  function verifyEnvironmentAndGrant() {
    check(grant && typeof grant === 'object', 'Missing measured draft grant.');
    check(process.platform === 'win32' && apiVersion.GetRealScriptApiVersion() === 9,
      'Measured draft builder requires Windows BAZIS Script API 9.');
    check(grant.allowActiveBridge === true || !globalThis[Symbol.for('bazis-mcp.bridge')],
      'Stop the read-only bridge before running a standalone draft build.');
    const now = Date.now();
    check(Number.isSafeInteger(grant.expiresAt) && grant.expiresAt > now && grant.expiresAt <= now + MAX_TTL_MS,
      'Measured draft authorization expired or exceeds TTL bound.');
    check(typeof grant.runDirectory === 'string' && typeof grant.startModelPath === 'string' &&
      typeof grant.outputPath === 'string' && grant.fixture &&
      Number.isSafeInteger(grant.fixture.bytes) && typeof grant.fixture.sha256 === 'string',
      'Incomplete measured draft grant paths or fixture pin.');
    io.canonical(grant.runDirectory);
    io.canonical(grant.startModelPath);
    check(same(path.dirname(grant.startModelPath), grant.runDirectory),
      'Start model must reside directly inside runDirectory.');
    check(same(path.dirname(path.dirname(grant.outputPath)), grant.runDirectory) &&
      same(path.basename(path.dirname(grant.outputPath)), 'export'),
      'Output path must reside inside runDirectory/export.');
    measuredDraftPlan.validateMeasuredDraftRecipe(grant.recipe);
    if (grant.recipe.fittings) {
      check(Array.isArray(grant.catalog) && grant.catalog.length===new Set(grant.recipe.fittings.map(f=>f.catalogId)).size,
        'Invalid catalog inventory.');
      for (const f of grant.recipe.fittings) catalogFile(f);
    }
  }

  function verifyActiveDocument(expectedPath) {
    check(same(currentFileData.filename, expectedPath),
      'Active BAZIS document does not match expected path: ' + path.basename(expectedPath));
  }

  function verifyPinnedFixtureModel() {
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
    const panel = block.Objects[0];
    check(panel && String(panel.UID) === '107' && objectTypeChecker.ObjectIsPanel(panel) && !panel.List &&
      panel.Name === 'Тестовая панель' && panel.Designation === 'LAB.01.001' &&
      panel.MaterialName === FIXTURE_MATERIAL && near(panel.Thickness, 16) &&
      equalVec(arr(panel.GSize), [600, 400, 16.5]) &&
      equalVec(arr(panel.Position), [0, 0, 0]) &&
      equalVec(arr(panel.GabMin), [0, 0, 0]) &&
      equalVec(arr(panel.GabMax), [600, 400, 16.5]) &&
      panel.Contour.Count === 4 && panel.Cuts.Count === 0 &&
      panel.Butts.Count === 0 && panel.Plastics.Count === 1 && panel.Bent === false,
      'Pinned fixture test panel differs; refusing to modify non-fixture document.');
  }

  function inspectContourSegments(panel, frontPlaneZ) {
    check(panel.Contour.Count === 4, 'Expected rectangular four-segment contour.');
    const segments = [];
    const frontIndices = [];
    for (let i = 0; i < panel.Contour.Count; i++) {
      const elem = panel.Contour.Objects[i];
      check(elem.IsLine(), 'Nonlinear panel contour element.');
      const line = elem.AsLine();
      const a = [line.Pos1.x, line.Pos1.y];
      const b = [line.Pos2.x, line.Pos2.y];
      const globalA = arr(panel.ToGlobal(vec([a[0], a[1], 0])));
      const globalB = arr(panel.ToGlobal(vec([b[0], b[1], 0])));
      if (near(globalA[2], frontPlaneZ) && near(globalB[2], frontPlaneZ)) {
        frontIndices.push(i);
      }
      segments.push({ index: i, a, b, globalA, globalB });
    }
    return { segments, frontIndices };
  }

  function arrangeMeasuredModel(model, mode) {
    const arranger = arrangePositions.NewArranger();
    const params = arranger.parameters;
    const opts = params.options;
    params.list = model;
    params.selectedOnly = false;
    opts.LoadFromSettings();
    for (const key of [
      'arrangeAssemblies', 'arrangeFasteners', 'comparePanelButts', 'comparePanelButtOrder',
      'comparePanelCuts', 'comparePanelFaceType', 'comparePanelHoles', 'comparePanelNames',
      'comparePanelPlastics', 'comparePanelTexture', 'comparePanelThickness',
      'compareThroughHolesDir', 'compareMaterialAttendance'
    ]) {
      opts[key] = true;
    }
    opts.compareUserProperties = false;
    opts.comparisonAccuracyType = arrangePositions.ArrangeAccuarcy.thousandth;
    params.arrangeMode = arrangePositions.ArrangeMode[mode];
    const ok = arranger.ArrangeObjects();
    if (ok !== true || !Array.isArray(arranger.errors) || arranger.errors.length > 0) {
      const msg = Array.isArray(arranger.errors)
        ? arranger.errors.slice(0, 5).map(e => String(e.message)).join('; ')
        : 'missing errors array';
      throw new Error('Native position ' + mode + ' failed: ' + msg);
    }
  }

  // UID is local to this document. Never reuse wrappers or UID bindings across a load.
  function numberingState() {
    const model = currentFileData.model;
    const state = new Map();
    for (let i = 0; i < model.Count; i++) {
      const block = model.Objects[i];
      if (grant.recipe.fittings && rigid(block)) continue;
      check(objectTypeChecker.ObjectIsBlock(block) && block.List, 'Unexpected numbering root.');
      for (let j = 0; j < block.Count; j++) {
        const panel = block.Objects[j];
        check(objectTypeChecker.ObjectIsPanel(panel), 'Unexpected numbering child.');
        const uid = String(panel.UID);
        const identity = objectData.GetObjectUserProperties(panel).get(IDENTITY_KEY);
        check(/^[1-9][0-9]*$/.test(uid) && !state.has(uid) && identity, 'Invalid numbering identity or UID.');
        state.set(uid, { panel, identity, designation: panel.Designation, article: panel.ArtPos });
      }
    }
    check(state.size === grant.recipe.totals.panels, 'Numbering panel count changed.');
    return state;
  }

  const numberingEvidence = [];
  function arrangeAndVerify(mode, phase) {
    const before = numberingState();
    arrangeMeasuredModel(currentFileData.model, mode);
    const after = numberingState();
    const evidence = { phase, mode, restored: 0, verified: false };
    numberingEvidence.push(evidence);
    for (const [uid, { panel, identity, article }] of after) {
      const prior = before.get(uid);
      check(prior && prior.identity === identity, 'Numbering UID binding changed: ' + identity);
      check(typeof article === 'string' && article.trim() &&
        (mode === 'allObjects' || article === prior.article), 'Invalid or changed ArtPos: ' + identity);
      const expectedDesignation = prior.designation;
      if (panel.Designation !== expectedDesignation) {
        check(panel.Designation === '', 'Unexpected replacement Designation: ' + identity);
        panel.Designation = expectedDesignation;
        evidence.restored++;
      }
    }
    for (const [uid, item] of numberingState()) {
      const prior = before.get(uid);
      check(prior && prior.identity === item.identity && prior.designation === item.designation &&
        item.article === after.get(uid).article, 'Numbering readback changed: ' + item.identity);
    }
    evidence.verified = true;
    return evidence.restored;
  }

  const identityOf = o => objectData.GetObjectUserProperties(o).get(IDENTITY_KEY);
  const rigid = o => !o.List && objectTypeChecker.ObjectIsFastener(o);
  function catalogFile(f) {
    const file = grant.catalog.find(c=>c.catalogId===f.catalogId);
    check(file && file.sha256===f.sha256 && /\.f3d$/i.test(file.filename) &&
      !/^[/\\]{2}/.test(file.filename) && !file.filename.slice(2).includes(':'), 'Missing local catalog pin.');
    verifyFileMatches(file.filename,file);
    return file;
  }

  function mountMode(f) {
    if (typeof f.datumMode==='string') return f.datumMode;
    const matches = ['face','faceButt','faceFace'].filter(k=>fastenerOperations.datumMode[k]===f.datumMode);
    check(matches.length===1, 'Unknown or ambiguous support datum: '+f.id);
    return matches[0];
  }

  function mountFitting(f) {
    const file = catalogFile(f);
    const info = fastenerOperations.CreateFurnitureInfo(file.filename);
    const modeName = mountMode(f);
    const mode = fastenerOperations.datumMode[modeName];
    check(info && same(info.FileName,file.filename) && Number.isInteger(mode) &&
      info.FindDatumMode()===mode, 'Catalog datum mismatch: '+f.id);
    verifyFileMatches(file.filename,file);
    const model = currentFileData.model;
    const panels = new Map();
    for (let i=0;i<model.Count;i++) {
      const block = model.Objects[i];
      if (!objectTypeChecker.ObjectIsBlock(block)) continue;
      for (let j=0;j<block.Count;j++) {
        const panel = block.Objects[j];
        check(objectTypeChecker.ObjectIsPanel(panel) && !panels.has(identityOf(panel)), 'Invalid mount panel inventory.');
        panels.set(identityOf(panel),panel);
      }
    }
    const [panel1,panel2] = f.panelIds.map(id=>panels.get(id));
    check(panel1 && panel2, 'Mount panel missing.');
    const params = {position:vec(f.position),furnOwner:model};
    if (modeName==='box') params.boxSize = vec(f.boxSize);
    else if (modeName==='faceFace' && f.kind==='shelfSupport') {
      // Live BAZIS API 9 faceFace shelf supports orient local +Y from panel1 (shelf underside)
      // and drill along -localX into panel2 (receiving side panel).
      params.panel1 = panel2;
      params.panel2 = panel1;
    } else {
      params.panel1 = panel1;
      if (modeName==='face') params.rotationAngle = f.rotationAngle;
      else params.panel2 = panel2;
    }
    const count = model.Count;
    const mounted = fastenerOperations.MountFurniture(info,params);
    check(mounted && rigid(mounted) && model.Count===count+1 &&
      Array.from({length:model.Count},(_,i)=>String(model.Objects[i].UID)).includes(String(mounted.UID)),
      'Expected one rigid catalog fastener: '+f.id);
    objectData.AddObjectUserProperties(mounted,new Map([[IDENTITY_KEY,f.id]]));
    verifyFileMatches(file.filename,file);
  }

  function readHole(h, owner) {
    const at = arr(h.Position), axis = arr(h.Direction);
    const data = {d:h.Diameter,t:h.Depth,drillMode:h.DrillMode};
    if (!owner) return {...data,at,axis};
    // Definition points are local. Transform a direction by subtracting transformed endpoints.
    const start = arr(owner.ToGlobal(vec(at)));
    const end = arr(owner.ToGlobal(vec(at.map((v,i)=>v+axis[i]))));
    return {...data,at:start,axis:end.map((v,i)=>v-start[i])};
  }

  function inspectFitting(o,budget) {
    const id = identityOf(o);
    const site = grant.recipe.fittings.find(f=>f.id===id);
    check(site && o.DatumMode===fastenerOperations.datumMode[mountMode(site)], 'Unexpected fitting or datum.');
    const n = o.TriCount(), surfaces = o.TriListsCount;
    check(Number.isSafeInteger(n) && n>=0 && n<=budget.left &&
      Number.isSafeInteger(surfaces) && surfaces>=0 && surfaces<=10000, 'Invalid fitting mesh inventory.');
    budget.left-=n;
    const raw = [], transformed = [];
    for (let i=0;i<surfaces;i++) {
      const list = o.TriLists[i];
      check(Number.isSafeInteger(list.Count) && list.Count>=0 && raw.length/3+list.Count<=n, 'Invalid mesh surface.');
      for (let j=0;j<list.Count;j++) {
        const t = list.Triangles[j];
        for (const v of [t.Vertex1,t.Vertex2,t.Vertex3]) {
          raw.push(arr(v));
          transformed.push(arr(o.ToGlobal(vec(arr(v)))));
        }
      }
    }
    check(raw.length===3*n && o.Holes.Count===site.bores.length, 'Incomplete mesh or hole inventory.');
    const mesh = n ? measuredDraftPlan.resolveFittingMesh(raw,transformed,arr(o.GabMin),arr(o.GabMax))
      : {vertices:[],frame:'none'};
    const pose = [[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>arr(o.ToGlobal(vec(p))));
    check(pose.every(p=>p.every(Number.isFinite)), 'Invalid fitting pose.');
    return {id,datumMode:site.datumMode,resolvedDatumMode:mountMode(site),pose,name:o.Name,...mesh,
      definitions:Array.from({length:o.Holes.Count},(_,i)=>readHole(o.Holes.Items[i],o))};
  }

  function collectSnapshot(model) {
    const mounted = new Map(), fittings = [], bores = [];
    const budget = {left:100000};
    const allPanels = [];
    const assemblies = [];
    const rootCount = model.Count;
    let hasFixtureRoot = false;

    for (let i = 0; i < model.Count; i++) {
      const root = model.Objects[i];
      const rootUid = String(root.UID);
      if (rootUid === '105' || rootUid === '106' || root.Name === 'BAZIS Lab' || root.Name === 'Габаритная рамка') {
        hasFixtureRoot = true;
      }
      if (grant.recipe.fittings && rigid(root)) {
        check(!mounted.has(rootUid), 'Duplicate fitting UID.');
        mounted.set(rootUid,root);
        fittings.push(inspectFitting(root,budget));
        continue;
      }
      check(objectTypeChecker.ObjectIsBlock(root) && root.List, 'Unexpected draft root.');
      const rawId = objectData.GetObjectUserProperties(root).get(IDENTITY_KEY);
      const asmId = typeof rawId === 'string' && rawId.startsWith('assembly:')
        ? rawId.slice('assembly:'.length) : null;
      const panels = [];

      for (let j = 0; j < root.Count; j++) {
        const child = root.Objects[j];
        check(objectTypeChecker.ObjectIsPanel(child), 'Unexpected non-panel member.');
        allPanels.push(child);
        const identity = objectData.GetObjectUserProperties(child).get(IDENTITY_KEY) ?? null;

        const segments = [];
        for (let s = 0; s < child.Contour.Count; s++) {
          const elem = child.Contour.Objects[s];
          if (elem.IsLine()) {
            const line = elem.AsLine();
            segments.push({ a: [line.Pos1.x, line.Pos1.y], b: [line.Pos2.x, line.Pos2.y] });
          }
        }

        const bands = [];
        for (let b = 0; b < child.Butts.Count; b++) {
          const butt = child.Butts.Butts[b];
          const seg = segments[butt.ElemIndex];
          const lengthMm = seg ? Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]) : 0;
          bands.push({
            material: butt.Material,
            thicknessMm: butt.Thickness,
            widthMm: butt.Width,
            lengthMm,
            clipPanel: butt.ClipPanel,
            sign: butt.Sign,
            elemIndex: butt.ElemIndex,
            cutIndex: butt.CutIndex
          });
        }

        const veneers = [];
        for (let p = 0; p < child.Plastics.Count; p++) {
          const pl = child.Plastics.Plastics[p];
          const frontVal = panelOperations.faceType?.front ?? 0;
          const backVal = panelOperations.faceType?.back ?? 1;
          const side = pl.Side === frontVal ? 0 : pl.Side === backVal ? 1 : pl.Side;
          veneers.push({
            material: pl.Material,
            thicknessMm: pl.Thickness,
            materialWidthMm: pl.MaterialWidth ?? 0,
            side,
            textureOrientation: pl.TextureOrientation
          });
        }

        panels.push({
          identity,
          name: child.Name,
          designation: child.Designation,
          articlePosition: child.ArtPos,
          material: child.MaterialName,
          coreThicknessMm: child.Thickness,
          finishedSizeMm: arr(child.GSize),
          positionMm: arr(child.Position),
          boundsMinMm: arr(child.GabMin),
          boundsMaxMm: arr(child.GabMax),
          bent: child.Bent,
          cuts: child.Cuts.Count,
          contourSegments: child.Contour.Count,
          textureOrientation: child.TextureOrientation,
          frontFace: child.FrontFace,
          bands,
          veneers
        });
      }

      assemblies.push({
        id: asmId,
        blockName: root.Name,
        originMm: arr(root.ToGlobal(vec([0, 0, 0]))),
        panels
      });
    }

    // Rebuild associations from this document every time, including after both loads.
    let calculatedHoles = 0;
    const calc = fastenerOperations.NewHoleDrilling();
    for (const panel of allPanels) calc.AddBody(panel);
    for (const fitting of mounted.values()) calc.AddFastener(fitting);
    calc.DrillHoles();
    for (const panel of allPanels) {
      const info = calc.Bodies.FindBodyInfo(panel);
      // API 9 can omit an undrilled body. Expected bores are matched independently below.
      if (!info) continue;
      check(info && info.Holes && Number.isSafeInteger(info.Holes.Count) && info.Holes.Count>=0 &&
        info.Holes.Count<=8192, 'Missing or invalid calculated body evidence.');
      calculatedHoles += info.Holes.Count;
      if (grant.recipe.fittings) {
        check(calculatedHoles<=grant.recipe.totals.calculatedHoles, 'Excess calculated drilling.');
        for (let i=0;i<info.Holes.Count;i++) {
          const h = info.Holes.Items[i];
          const fitting = mounted.get(String(h.Fastener.UID));
          check(fitting && String(h.Body.UID)===String(panel.UID), 'Unknown calculated bore association.');
          bores.push({panelId:identityOf(panel),fittingId:identityOf(fitting),...readHole(h)});
        }
      }
    }

    if (grant.recipe.fittings) {
      const rawById = new Map();
      for (const o of mounted.values()) {
        rawById.set(identityOf(o), Array.from({ length: o.Holes.Count }, (_, i) => readHole(o.Holes.Items[i])));
      }
      lastFittingDiagnostic = {
        stage,
        datumModes: {
          face: fastenerOperations.datumMode.face ?? null,
          faceButt: fastenerOperations.datumMode.faceButt ?? null,
          faceFace: fastenerOperations.datumMode.faceFace ?? null,
          box: fastenerOperations.datumMode.box ?? null
        },
        observedFittings: fittings.map(({ vertices, ...meta }) => ({
          ...meta,
          triangleCount: Math.floor((vertices?.length ?? 0) / 3),
          rawDefinitions: rawById.get(meta.id) ?? []
        })),
        calculatedBores: bores,
        expectedFittings: grant.recipe.fittings.map(f => ({
          id: f.id,
          datumMode: f.datumMode,
          position: f.position,
          ...(f.rotationAngle !== undefined ? { rotationAngle: f.rotationAngle } : {}),
          bores: f.bores
        }))
      };
    }

    return {
      ...(grant.recipe.fittings ? {fittings,bores,placement:measuredDraftPlan.verifyFittingEvidence(
        grant.recipe.fittings,grant.recipe.assemblies,fittings,bores)} : {}),
      fixtureFree: !hasFixtureRoot,
      rootCount,
      calculatedHoles,
      assemblies
    };
  }

  function assertReadback(recipe, snapshot, requirePositions, contextLabel) {
    const verdict = measuredDraftPlan.verifyMeasuredDraftReadback(recipe, snapshot, { requirePositions });
    if (!verdict.ok) {
      throw new Error(contextLabel + ' readback failed: ' + JSON.stringify(verdict.issues.slice(0, 5)));
    }
    return verdict;
  }

  function restoreAnchor() {
    try {
      verifyFileMatches(grant.startModelPath, grant.fixture);
      check(modelIOOperations.LoadModelFromFile(grant.startModelPath), 'Anchor LoadModelFromFile returned false.');
      verifyActiveDocument(grant.startModelPath);
      verifyPinnedFixtureModel();
      return { status: 'reopened-anchor-verified' };
    } catch (err) {
      return { status: 'not-verified', message: String(err.message).slice(0, 256) };
    }
  }

  verifyEnvironmentAndGrant();
  verifyActiveDocument(grant.startModelPath);
  verifyFileMatches(grant.startModelPath, grant.fixture);

  const dir = grant.runDirectory;
  const candidatePath = path.join(dir, 'candidate.b3d');
  const attemptMarker = path.join(dir, 'draft-attempted');
  const receiptPath = path.join(dir, 'receipt.json');
  const failurePath = path.join(dir, 'failure.json');

  check(!fs.existsSync(attemptMarker), 'Measured draft attempt already consumed.');
  for (const forbidden of [candidatePath, receiptPath, failurePath, grant.outputPath]) {
    check(!fs.existsSync(forbidden), 'Output or report already exists: ' + path.basename(forbidden));
  }
  verifyPinnedFixtureModel();

  let stage = 'preflight';
  let started = false;
  let committing = false;
  let committed = false;
  let published = false;
  let candidateFile = null;
  let lastFittingDiagnostic = null;

  try {
    fs.writeFileSync(attemptMarker, '1', { flag: 'wx' });
    started = true;

    stage = 'remove-fixture';
    const model = currentFileData.model;
    for (const uid of ['106', '105']) {
      const matches = Array.from({ length: model.Count }, (_, i) => model.Objects[i])
        .filter(o => String(o.UID) === uid);
      check(matches.length === 1, 'Pinned fixture root missing before deletion: ' + uid);
      objects3d.DeleteObject(matches[0]);
    }
    check(model.Count === 0, 'Pinned fixture removal left stray root objects.');

    stage = 'construct-assemblies';
    let activeMaterialKey = null;

    for (const asm of grant.recipe.assemblies) {
      const block = objects3d.NewBlock(asm.blockName, model);
      block.Position = vec(asm.blockOriginMm);
      objectData.AddObjectUserProperties(block, new Map([[IDENTITY_KEY, 'assembly:' + asm.id]]));

      for (const p of asm.panels) {
        const matKey = p.material + '::' + String(p.coreThicknessMm);
        if (activeMaterialKey !== matKey) {
          materialData.SetupActiveMaterial(p.material, p.coreThicknessMm, 0);
          activeMaterialKey = matKey;
        }
        const panel = objects3d.NewPanel(p.faceSizeMm[0], p.faceSizeMm[1], objects3d.PanelOrientation.front, block);
        panel.Name = p.name;
        panel.Designation = p.designation;
        panel.Orient(vec(p.localZ), vec(p.localY));
        panel.Position = vec(p.panelOriginMm);
        panel.TextureOrientation = p.textureOrientation;
        panel.FrontFace = p.frontFace;
        panel.Build();
        objectData.AddObjectUserProperties(panel, new Map([[IDENTITY_KEY, p.identity]]));

        for (const band of p.bands) {
          const contour = inspectContourSegments(panel, p.frontPlaneZ);
          check(contour.frontIndices.length === 1, 'Unique front edge not found on ' + p.identity);
          const buttData = materialData.CreateButtMaterialData(
            band.material, band.thicknessMm, band.widthMm, true, band.sign, 0, band.clipPanel, 0
          );
          panelOperations.AddButt(panel, contour.frontIndices[0], buttData);
          panel.Build();
        }

        for (const plSpec of p.plastics) {
          const matData = plSpec.materialWidthMm > 0
            ? materialData.CreateMaterialData(plSpec.material, plSpec.thicknessMm, plSpec.materialWidthMm)
            : materialData.CreateMaterialData(plSpec.material, plSpec.thicknessMm);
          const pl = panelOperations.AddPlastic(panel, plSpec.isFront === true, matData);
          check(pl, 'Native AddPlastic failed on ' + p.identity);
          pl.TextureOrientation = plSpec.textureOrientation;
          panel.Build();
        }

      }
    }

    if (grant.recipe.fittings) {
      stage = 'mount-fittings';
      for (const f of grant.recipe.fittings) {
        check(Date.now()<grant.expiresAt, 'Draft authorization expired before fitting mount.');
        verifyActiveDocument(grant.startModelPath);
        mountFitting(f);
      }
    }
    stage = 'pre-numbering-readback';
    const preSnapshot = collectSnapshot(currentFileData.model);
    assertReadback(grant.recipe, preSnapshot, false, 'Pre-numbering');

    stage = 'numbering';
    const designationsRestoredCount = arrangeAndVerify('allObjects', stage);

    stage = 'numbering-check';
    arrangeAndVerify('check', stage);
    const numberedSnapshot = collectSnapshot(currentFileData.model);
    assertReadback(grant.recipe, numberedSnapshot, true, 'Post-numbering');
    if (grant.recipe.fittings) check(JSON.stringify(preSnapshot.fittings)===JSON.stringify(numberedSnapshot.fittings) &&
      JSON.stringify(preSnapshot.bores)===JSON.stringify(numberedSnapshot.bores), 'Numbering changed fittings.');
    const expectedSnapshotJson = JSON.stringify(numberedSnapshot);

    stage = 'commit';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before commit.');
    verifyActiveDocument(grant.startModelPath);
    verifyFileMatches(grant.startModelPath, grant.fixture);
    committing = true;
    historyOperations.CommitCurrentChanges('BAZIS MCP: measured carcass draft ' + grant.recipe.projectId);
    committed = true;
    check(JSON.stringify(collectSnapshot(currentFileData.model)) === expectedSnapshotJson,
      'Committed measured draft changed during CommitCurrentChanges.');

    stage = 'save-candidate';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before candidate save.');
    check(!fs.existsSync(candidatePath), 'Candidate file already exists.');
    modelIOOperations.SaveModelToFile(candidatePath);
    const savedDigest = io.digest(candidatePath);
    candidateFile = { bytes: savedDigest.bytes, sha256: savedDigest.sha256 };
    verifyActiveDocument(grant.startModelPath);
    check(JSON.stringify(collectSnapshot(currentFileData.model)) === expectedSnapshotJson,
      'Active model changed during candidate save.');

    stage = 'reload-candidate';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before candidate reload.');
    check(modelIOOperations.LoadModelFromFile(candidatePath), 'Candidate native LoadModelFromFile failed.');
    verifyActiveDocument(candidatePath);
    verifyFileMatches(candidatePath, candidateFile);
    const candidateSnapshot = collectSnapshot(currentFileData.model);
    assertReadback(grant.recipe, candidateSnapshot, true, 'Candidate reload');
    check(JSON.stringify(candidateSnapshot) === expectedSnapshotJson,
      'Candidate reopened semantics differ from committed snapshot.');
    arrangeAndVerify('check', stage);
    check(JSON.stringify(collectSnapshot(currentFileData.model)) === expectedSnapshotJson,
      'Candidate reopened numbering check altered snapshot.');

    stage = 'publish-exclusive';
    const exportDir = path.dirname(grant.outputPath);
    if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir);
    io.canonical(exportDir);
    const stagingPath = path.join(exportDir, 'pending.b3d');
    const candidateBytes = verifyFileMatches(candidatePath, candidateFile);
    fs.writeFileSync(stagingPath, candidateBytes, { flag: 'wx' });
    verifyFileMatches(stagingPath, candidateFile);
    fs.linkSync(stagingPath, grant.outputPath);
    published = true;
    fs.unlinkSync(stagingPath);
    verifyFileMatches(grant.outputPath, candidateFile);

    stage = 'reload-published';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before published reload.');
    check(modelIOOperations.LoadModelFromFile(grant.outputPath), 'Published native LoadModelFromFile failed.');
    verifyActiveDocument(grant.outputPath);
    verifyFileMatches(grant.outputPath, candidateFile);
    const publishedSnapshot = collectSnapshot(currentFileData.model);
    assertReadback(grant.recipe, publishedSnapshot, true, 'Published reload');
    check(JSON.stringify(publishedSnapshot) === expectedSnapshotJson,
      'Published reopened semantics differ from committed snapshot.');
    arrangeAndVerify('check', stage);
    check(JSON.stringify(collectSnapshot(currentFileData.model)) === expectedSnapshotJson,
      'Published reopened numbering check altered snapshot.');

    stage = 'restore-anchor';
    const anchorRecovery = restoreAnchor();
    check(anchorRecovery.status === 'reopened-anchor-verified',
      'Anchor model restoration failed: ' + (anchorRecovery.message ?? 'unknown'));

    const receipt = {
      schemaVersion: 1,
      status: 'MeasuredDraftReopened',
      projectId: grant.recipe.projectId,
      outputPath: grant.outputPath,
      file: candidateFile,
      totals: grant.recipe.totals,
      designationsRestoredCount,
      numberingEvidence,
      anchorRestored: true,
      inspection: publishedSnapshot,
      engineeringApproved: false,
      productionApproved: false,
      manufacturingBlankSizesVerified: false,
      attachmentVerified: false
    };
    io.writeReport(receiptPath, receipt);
    return receipt;
  } catch (error) {
    let recovery = { status: 'not-attempted' };
    let publication = published ? 'unverified-output-retained' : 'not-published';
    if (started) {
      recovery = restoreAnchor();
      if (published && candidateFile) {
        try {
          verifyFileMatches(grant.outputPath, candidateFile);
          fs.unlinkSync(grant.outputPath);
          publication = 'unverified-output-removed';
        } catch (unlinkErr) {
          publication = 'unverified-output-retained: ' + String(unlinkErr.message).slice(0, 120);
        }
      }
      try {
        io.writeReport(failurePath, {
          schemaVersion: 1,
          status: 'MeasuredDraftFailed',
          stage,
          numberingEvidence,
          message: String(error.message),
          ...(lastFittingDiagnostic ? { diagnostic: lastFittingDiagnostic } : {}),
          committing,
          committed,
          recovery,
          publication,
          retryAllowed: false
        });
      } catch {
        // Failure report publication must never mask the primary failure.
      }
    }
    throw error;
  }
}

(() => {
  const measuredDraftGrant = null; // BAZIS_MEASURED_DRAFT_GRANT
  if (!measuredDraftGrant) return;
  execution.ContinueExecution();
  setTimeout(() => {
    try {
      runMeasuredDraftBuild(measuredDraftGrant);
    } catch (error) {
      console.error('[MEASURED DRAFT ERROR]', error && error.message ? error.message : String(error));
    } finally {
      execution.CancelExecution();
    }
  }, 50);
})();
