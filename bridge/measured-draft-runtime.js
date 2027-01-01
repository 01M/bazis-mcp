/* Locally prepared multi-assembly measured-carcass native draft builder for
 * BAZIS Script API 9. Reuses only verified native primitives:
 *   - pinned empty scratch document or legacy synthetic fixture removal,
 *   - per-assembly native blocks and rectangular panels,
 *   - front clipped edge bands (AddButt) and optional face veneers (AddPlastic),
 *   - native ArrangeObjects with UID-keyed Designation preservation,
 *   - native commit, candidate save, independent candidate reload,
 *   - exclusive publication, final published reload and pinned anchor restore.
 * Never claims engineering approval, manufacturing blank verification or hardware fit.
 */
function runMeasuredDraftBuild(grant, residentAuthorized) {
  'use strict';
  const fs = require('fs');
  const path = require('path').win32;
  const crypto = require('crypto');

  const IDENTITY_KEY = measuredDraftPlan.MEASURED_IDENTITY_KEY;
  const empty = Object.hasOwn(grant ?? {}, 'emptySeed');
  const startFile = empty ? grant.emptySeed : grant?.fixture;
  const MAX_TTL_MS = 8 * 60 * 60 * 1000;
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
    if (empty) {
      check(/^[a-z]:\\/i.test(filename) && !filename.slice(2).includes(':') &&
        !filename.split('\\').some(part => /^\.git[. ]*$/i.test(part)), 'Expected local path outside Git metadata.');
    }
    for (let cursor = filename; ; cursor = path.dirname(cursor)) {
      check(!fs.lstatSync(cursor).isSymbolicLink(), 'Link in draft path.');
      if (path.dirname(cursor) === cursor) break;
    }
    check(same(empty ? fs.realpathSync.native(filename) : fs.realpathSync(filename), filename), 'Noncanonical realpath.');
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
    canonical: defaultCanonical,
    digest: defaultDigest,
    writeReport(filepath, obj) {
      if (empty) io.canonical(path.dirname(filepath));
      fs.writeFileSync(filepath, JSON.stringify(obj, null, 2), { flag: 'wx' });
    }
  };

  function verifyFileMatches(filename, expected) {
    const actual = io.digest(filename);
    check(actual.bytes === expected.bytes && actual.sha256 === expected.sha256,
      'B3D digest mismatch for ' + path.basename(filename));
    return actual.buffer;
  }

  function verifyStartFile() {
    const data = verifyFileMatches(grant.startModelPath, startFile);
    if (empty) {
      check(data.subarray(0, 4).toString('latin1') === 'BZ85', 'Invalid empty seed header.');
    }
  }

  function verifyEmptyPackage() {
    const base = process.env.LOCALAPPDATA;
    const id = grant.recipe?.projectId;
    check(typeof base === 'string' && same(path.resolve(base), base) &&
      typeof id === 'string' && /^measured-[a-f0-9]{32}$/.test(id) &&
      same(grant.runDirectory, path.join(base, 'BazisMcpLab', id)) &&
      same(grant.startModelPath, path.join(grant.runDirectory, 'Start-MeasuredDraft.b3d')) &&
      same(grant.outputPath, path.join(grant.runDirectory, 'export', id + '.b3d')),
      'Invalid private empty seed paths.');
    check(grant.schemaVersion === 1 && grant.mode === 'measured-carcass-draft' && grant.identityKey === IDENTITY_KEY &&
      typeof grant.revision === 'string' && /^[a-f0-9]{40}$/.test(grant.revision) &&
      startFile.sha256 !== measuredDraftPlan.PINNED_SYNTHETIC_FIXTURE.sha256,
      'Invalid empty seed grant.');
    const data = io.digest(path.join(grant.runDirectory, 'manifest.json')).buffer;
    const m = JSON.parse(data.toString('utf8'));
    check(m.schemaVersion === 1 && m.revision === grant.revision && m.projectId === id &&
      m.grantSha256 === sha256(JSON.stringify(grant)) &&
      m.expiresAt === grant.expiresAt && m.resident === grant.resident &&
      same(m.runDirectory, grant.runDirectory) && same(m.startModelPath, grant.startModelPath) &&
      same(m.outputPath, grant.outputPath) && !Object.hasOwn(m, 'fixture') &&
      m.emptySeed?.bytes === startFile.bytes && m.emptySeed.sha256 === startFile.sha256 &&
      Object.keys(m.emptySeed).length === 2 && m.engineeringApproved === false && m.productionApproved === false &&
      m.manufacturingBlankSizesVerified === false && m.attachmentVerified === false,
      'Empty seed manifest differs from grant.');
  }

  function verifyEnvironmentAndGrant() {
    check(grant && typeof grant === 'object', 'Missing measured draft grant.');
    check(process.platform === 'win32' && apiVersion.GetRealScriptApiVersion() === 9,
      'Measured draft builder requires Windows BAZIS Script API 9.');
    check(!globalThis[Symbol.for('bazis-mcp.bridge')], 'Stop the read-only bridge before running a draft build.');
    check(Boolean(globalThis[Symbol.for('bazis-mcp.resident-host')]) === (residentAuthorized === true),
      'Measured draft runtime authorization does not match host context.');
    // The prepared route and the live execution context are separate requirements.
    check(residentAuthorized === true ? grant.resident === true : !Object.hasOwn(grant, 'resident'),
      'Measured draft grant does not authorize this execution route.');
    const now = Date.now();
    check(Number.isSafeInteger(grant.expiresAt) && grant.expiresAt > now && grant.expiresAt <= now + MAX_TTL_MS,
      'Measured draft authorization expired or exceeds TTL bound.');
    if (residentAuthorized === true) {
      check(grant.expiresAt <= now + 3600000, 'Resident measured draft exceeds 60-minute TTL bound.');
    }
    check(empty !== Object.hasOwn(grant, 'fixture'), 'Expected exactly one measured draft start pin.');
    check(typeof grant.runDirectory === 'string' && typeof grant.startModelPath === 'string' &&
      typeof grant.outputPath === 'string' && startFile && Object.keys(startFile).length === 2 &&
      Number.isSafeInteger(startFile.bytes) && startFile.bytes > 4 && startFile.bytes <= MAX_FILE_BYTES &&
      typeof startFile.sha256 === 'string' && /^[a-f0-9]{64}$/.test(startFile.sha256),
      'Incomplete measured draft grant paths or start pin.');
    if (empty) verifyEmptyPackage();
    io.canonical(grant.runDirectory);
    io.canonical(grant.startModelPath);
    check(same(path.dirname(grant.startModelPath), grant.runDirectory),
      'Start model must reside directly inside runDirectory.');
    check(same(path.dirname(path.dirname(grant.outputPath)), grant.runDirectory) &&
      same(path.basename(path.dirname(grant.outputPath)), 'export'),
      'Output path must reside inside runDirectory/export.');
    measuredDraftPlan.validateMeasuredDraftRecipe(grant.recipe,{native:true});
    if (grant.recipe.liftMotion) {
      check(grant.recipe.verdict.kinematicsOk === true, 'Blocked lift motion cannot be built.');
    }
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
    const FIXTURE_MATERIAL = 'МДФ тестовый 16 мм\rLAB-MDF16';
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

  function inspectContourSegments(panel, frontPlaneZ, axis = 2) {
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
      if (near(globalA[axis], frontPlaneZ) && near(globalB[axis], frontPlaneZ)) {
        frontIndices.push(i);
      }
      segments.push({ index: i, a, b, globalA, globalB });
    }
    return { segments, frontIndices };
  }

  function bandElemIndex(contour, p, band) {
    if (band.edge === 'front') {
      check(contour.frontIndices.length === 1, 'Unique front edge not found on ' + p.identity);
      return contour.frontIndices[0];
    }
    const axis = band.edge === 'left' || band.edge === 'right' ? 0 : 1;
    const bound = band.edge === 'left' || band.edge === 'bottom' ? 0 : p.faceSizeMm[axis];
    const matches = contour.segments.filter(s => near(s.a[axis], bound) && near(s.b[axis], bound));
    check(matches.length === 1, 'Unique ' + band.edge + ' edge not found on ' + p.identity);
    return matches[0].index;
  }

  function classifyBandEdge(seg, segments, faceW, faceH, facing, allEdges) {
    if (!seg) return 'unknown';
    const axis = facing === '+X' || facing === '-X' ? 0 : 2;
    const values = segments.flatMap(s => [s.globalA[axis], s.globalB[axis]]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (allEdges || near(min, max)) {
      if (near(seg.a[0], 0) && near(seg.b[0], 0)) return 'left';
      if (near(seg.a[0], faceW) && near(seg.b[0], faceW)) return 'right';
      if (near(seg.a[1], 0) && near(seg.b[1], 0)) return 'bottom';
      if (near(seg.a[1], faceH) && near(seg.b[1], faceH)) return 'top';
      return 'unknown';
    }
    const front = facing === '+X' || facing === '+Z' ? max : min;
    return near(seg.globalA[axis], front) && near(seg.globalB[axis], front) ? 'front' : 'other';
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
      'comparePanelCuts', 'comparePanelFaceType', 'comparePanelHoles',
      'comparePanelPlastics', 'comparePanelTexture', 'comparePanelThickness',
      'compareThroughHolesDir', 'compareMaterialAttendance'
    ]) {
      opts[key] = true;
    }
    opts.comparePanelNames = grant.recipe.numbering?.comparePanelNames !== false;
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

  const SALON_TYPE_KEYS = [
    'none', 'box', 'doorLeft', 'doorRight', 'doorFlap', 'doorLift',
    'doorSlideLeft', 'doorSlideRight', 'facade', 'handle', 'support'
  ];
  const identityOf = o => objectData.GetObjectUserProperties(o).get(IDENTITY_KEY);
  const rigid = o => !o.List && objectTypeChecker.ObjectIsFastener(o);
  const isAssemblyBlock = o => Boolean(
    o && o.List && objectTypeChecker.ObjectIsBlock(o) &&
    typeof identityOf(o) === 'string' && identityOf(o).startsWith('assembly:')
  );
  const isAnimatedSubBlock = o => Boolean(
    o && o.List && objectTypeChecker.ObjectIsBlock(o) &&
    typeof identityOf(o) === 'string' && identityOf(o).startsWith('subblock:')
  );
  const isCompositeFittingRoot = o => Boolean(
    o && o.List && !objectTypeChecker.ObjectIsPanel(o) && !objectTypeChecker.ObjectIsLimits(o) &&
    !isAssemblyBlock(o) && typeof identityOf(o) === 'string' && !identityOf(o).startsWith('assembly:')
  );
  function salonTypeName(value) {
    if (!objectData.salonType) return null;
    const matches = SALON_TYPE_KEYS.filter(k => objectData.salonType[k] === value);
    return matches.length === 1 ? matches[0] : null;
  }
  function walkAssemblyPanels(block, visitor, visitDonor) {
    for (let j = 0; j < block.Count; j++) {
      const child = block.Objects[j];
      if (objectTypeChecker.ObjectIsPanel(child)) {
        visitor(child, null);
      } else if (rigid(child)) {
        const id = identityOf(child);
        const site = grant.recipe.fittings?.find(f=>f.id===id);
        const owner = grant.recipe.assemblies.find(a=>'assembly:'+a.id===identityOf(block));
        check(site?.donor && owner && site.panelIds.every(k=>owner.panels.some(p=>p.identity===k)),
          'Unexpected or misplaced assembly fastener.');
        visitDonor?.(child,owner.id);
      } else if (isAnimatedSubBlock(child)) {
        for (let k = 0; k < child.Count; k++) {
          const leaf = child.Objects[k];
          check(objectTypeChecker.ObjectIsPanel(leaf), 'Unexpected non-panel member inside animated sub-block.');
          visitor(leaf, child);
        }
      } else {
        throw new Error('Unexpected non-panel member.');
      }
    }
  }

  // UID is local to this document. Never reuse wrappers or UID bindings across a load.
  function numberingState() {
    const model = currentFileData.model;
    const state = new Map();
    const record = (panel,donor) => {
      const uid = String(panel.UID);
      const identity = identityOf(panel);
      check(/^[1-9][0-9]*$/.test(uid) && !state.has(uid) && identity, 'Invalid numbering identity or UID.');
      state.set(uid, { panel, identity, donor, designation: donor ? null : panel.Designation, article: panel.ArtPos });
    };
    for (let i = 0; i < model.Count; i++) {
      const block = model.Objects[i];
      if (grant.recipe.fittings && (rigid(block) || isCompositeFittingRoot(block))) continue;
      check(objectTypeChecker.ObjectIsBlock(block) && block.List, 'Unexpected numbering root.');
      walkAssemblyPanels(block, panel=>record(panel,false), clone=>record(clone,true));
    }
    const donors = grant.recipe.fittings?.filter(f=>f.donor).length ?? 0;
    check(state.size === grant.recipe.totals.panels + donors, 'Numbering inventory changed.');
    return state;
  }

  const numberingEvidence = [];
  function arrangeAndVerify(mode, phase) {
    const before = numberingState();
    arrangeMeasuredModel(currentFileData.model, mode);
    const after = numberingState();
    const evidence = { phase, mode, restored: 0, verified: false };
    numberingEvidence.push(evidence);
    for (const [uid, { panel, identity, article, donor }] of after) {
      const prior = before.get(uid);
      check(prior && prior.identity === identity && prior.donor === donor, 'Numbering UID binding changed: ' + identity);
      check(typeof article === 'string' && article.trim() &&
        (mode === 'allObjects' || article === prior.article), 'Invalid or changed ArtPos: ' + identity);
      if (donor) continue;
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
  function catalogFile(f) {
    const file = grant.catalog.find(c=>c.catalogId===f.catalogId);
    const extension = f.donor ? /\.b3d$/i : /\.(f3d|fr3d)$/i;
    check(file && file.sha256===f.sha256 && extension.test(file.filename) &&
      !/^[/\\]{2}/.test(file.filename) && !file.filename.slice(2).includes(':'), 'Missing local catalog pin.');
    const bytes = verifyFileMatches(file.filename,file);
    if (f.donor) check(bytes.subarray(0,4).toString('latin1')==='BZ85','Invalid joinery donor header.');
    return file;
  }

  // The reference contains drilling-only rigid carriers. Inspect the native
  // local definitions before cloning, independently of calculated drilling.
  function checkDonor(o,f) {
    check(o && rigid(o) && o.Name===f.donor.nativeName && o.DatumMode===3 &&
      o.Holes?.Count===2 && o.TriCount()===0, 'Invalid native donor: '+f.id);
    check(Number.isSafeInteger(o.TriListsCount) && o.TriListsCount>=0 && o.TriListsCount<=10000,
      'Invalid donor mesh inventory: '+f.id);
    for (let k=0;k<o.TriListsCount;k++)
      check(o.TriLists[k].Count===0,'Unexpected donor triangles: '+f.id);
    const [a,b] = [0,1].map(i=>readHole(o.Holes.Items[i]));
    const screw = f.kind==='connector';
    check(equalVec(a.at,[screw?0:16,0,0]) && equalVec(a.axis,[1,0,0]) &&
      near(a.d,8) && near(a.t,screw?16:20) && a.drillMode===(screw?1:2) &&
      equalVec(b.at,[16,0,0]) && equalVec(b.axis,[screw?1:-1,0,0]) &&
      near(b.d,screw?5:8) && near(b.t,screw?35:10) && b.drillMode===2,
      'Incorrect local donor holes: '+f.id);
  }

  function mountDonors(sites) {
    verifyActiveDocument(grant.startModelPath);
    const file = catalogFile(sites[0]);
    const roots = () => {
      verifyActiveDocument(grant.startModelPath);
      const model = currentFileData.model;
      return Array.from({length:model.Count},(_,i)=>model.Objects[i]);
    };
    const prior = new Set(roots().map(o=>String(o.UID)));
    const staging = objects3d.NewBlock('Joinery donor staging',currentFileData.model);
    staging.Position = vec([0,0,0]);
    const uid = String(staging.UID);
    check(/^[1-9][0-9]*$/.test(uid) && !prior.has(uid),'Invalid donor staging UID.');
    // LoadFileIntoCurrentModel may invalidate native wrappers.
    function findStaging() {
      const found = roots().filter(o=>String(o.UID)===uid);
      check(found.length===1 && found[0].List && objectTypeChecker.ObjectIsBlock(found[0]) &&
        found[0].Name==='Joinery donor staging','Lost donor staging block.');
      return found[0];
    }
    let primaryFailed=false;
    try {
      check(Date.now()<grant.expiresAt,'Draft authorization expired before donor import.');
      check(modelIOOperations.LoadFileIntoCurrentModel(file.filename,staging),'Native donor import failed.');
      verifyFileMatches(file.filename,file);
      const sources = new Map();
      const requested = new Set(sites.map(f=>f.donor.identity));
      let count = 0;
      function walk(group,depth) {
        check(depth<=100 && Number.isSafeInteger(group.Count) && group.Count>=0 &&
          (count+=group.Count)<=50000,'Invalid donor tree.');
        for (let i=0;i<group.Count;i++) {
          const child = group.Objects[i], id = identityOf(child);
          if (requested.has(id)) {
            check(!sources.has(id),'Ambiguous native donor identity.');
            sources.set(id,child);
          }
          if (child.List) walk(child,depth+1);
        }
      }
      walk(findStaging(),0);
      for (const f of sites) checkDonor(sources.get(f.donor.identity),f);
      for (const f of sites) {
        const asm = grant.recipe.assemblies.find(a=>f.panelIds.every(k=>a.panels.some(p=>p.identity===k)));
        const owners = roots().filter(o=>isAssemblyBlock(o) && identityOf(o)==='assembly:'+asm?.id);
        check(asm && owners.length===1,'Missing or ambiguous donor mounting block.');
        const block = owners[0], before = block.Count;
        check(Date.now()<grant.expiresAt,'Draft authorization expired before donor clone.');
        const copy = objects3d.CloneObject(sources.get(f.donor.identity),block);
        checkDonor(copy,f);
        check(block.Count===before+1 && Array.from({length:block.Count},(_,i)=>String(block.Objects[i].UID))
          .includes(String(copy.UID)),'Native clone outside mounting block.');
        const x = f.bores[1].axis, origin = arr(block.ToGlobal(vec([0,0,0])));
        copy.Orient(vec([x[2],0,-x[0]]),vec([0,-1,0]));
        copy.Position = vec(f.position.map((v,i)=>v-16*x[i]-origin[i]));
        objectData.AddObjectUserProperties(copy,new Map([[IDENTITY_KEY,f.id]]));
        check(identityOf(copy)===f.id,'Unverified clone identity.');
      }
    } catch (error) {
      primaryFailed=true;
      throw error;
    } finally {
      try {
        objects3d.DeleteObject(findStaging());
        const after = roots();
        check(after.length===prior.size && after.every(o=>prior.delete(String(o.UID))),
          'Donor staging or extra root left in model.');
      } catch (cleanup) {
        cleanupError=String(cleanup?.message??cleanup);
        if (!primaryFailed) throw cleanup;
      }
    }
    verifyFileMatches(file.filename,file);
  }

  function mountMode(f) {
    if (typeof f.datumMode==='string') return f.datumMode;
    const matches = ['face','faceButt','faceFace','faceEdge','parallelFaces'].filter(k=>fastenerOperations.datumMode[k]===f.datumMode);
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
      if (!isAssemblyBlock(block)) continue;
      walkAssemblyPanels(block, panel => {
        check(!panels.has(identityOf(panel)), 'Invalid mount panel inventory.');
        panels.set(identityOf(panel),panel);
      });
    }
    const targetPanels = f.panelIds.map(id=>panels.get(id));
    check(targetPanels.every(Boolean), 'Mount panel missing.');
    const [panel1,panel2] = targetPanels;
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
    const composite = f.assembly === 'composite';
    const validMounted = composite
      ? mounted && mounted.List && !objectTypeChecker.ObjectIsPanel(mounted) &&
        !objectTypeChecker.ObjectIsLimits(mounted) && !isAssemblyBlock(mounted)
      : mounted && rigid(mounted);
    check(validMounted && model.Count===count+1 &&
      Array.from({length:model.Count},(_,i)=>String(model.Objects[i].UID)).includes(String(mounted.UID)),
      composite ? 'Expected one composite catalog fitting: '+f.id : 'Expected one rigid catalog fastener: '+f.id);
    if (composite && modeName==='box') {
      // MountFurniture's boxSize is catalog-local. Orient the complete
      // composite, including its elastic frame, about the carrier corner.
      const owner = grant.recipe.assemblies.find(a=>a.panels.some(p=>p.identity===f.panelIds[0]));
      const turn = owner.quarterTurn;
      if (turn) {
        const [x,y,z] = f.position;
        const reverse = f.rotate180Y === true;
        mounted.Orient(vec([reverse ? -turn : turn,0,0]), vec([0,1,0]));
        mounted.Position = vec([x,y,z - (reverse ? turn*f.boxSize[0] : 0)]);
      } else if (f.rotate180Y === true) {
        mounted.Orient(vec([0,0,-1]), vec([0,1,0]));
        mounted.Position = vec([f.position[0] + f.boxSize[0], f.position[1], f.position[2]]);
      } else {
        mounted.Position = vec(f.position);
      }
    }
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

  function readMeshTriangles(o, budget) {
    const n = typeof o.TriCount === 'function' ? o.TriCount() : 0;
    const surfaces = o.TriListsCount ?? 0;
    check(Number.isSafeInteger(n) && n>=0 && n<=budget.left &&
      Number.isSafeInteger(surfaces) && surfaces>=0 && surfaces<=10000, 'Invalid fitting mesh inventory.');
    budget.left-=n;
    if (!n) return {vertices:[],frame:'none'};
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
    check(raw.length===3*n, 'Incomplete mesh inventory.');
    return measuredDraftPlan.resolveFittingMesh(raw,transformed,arr(o.GabMin),arr(o.GabMax));
  }

  function readPanelLocalVertices(panel, budget) {
    const n = typeof panel.TriCount === 'function' ? panel.TriCount() : 0;
    const surfaces = panel.TriListsCount ?? 0;
    check(Number.isSafeInteger(n) && n > 0 && n <= budget.left &&
      Number.isSafeInteger(surfaces) && surfaces > 0 && surfaces <= 10000, 'Invalid panel mesh inventory.');
    budget.left -= n;
    const raw = [];
    for (let i = 0; i < surfaces; i++) {
      const list = panel.TriLists[i];
      check(Number.isSafeInteger(list.Count) && list.Count >= 0 && raw.length / 3 + list.Count <= n,
        'Invalid panel mesh surface.');
      for (let j = 0; j < list.Count; j++) {
        const t = list.Triangles[j];
        for (const v of [t.Vertex1, t.Vertex2, t.Vertex3]) raw.push(arr(v));
      }
    }
    check(raw.length === 3 * n, 'Incomplete panel mesh inventory.');
    return raw;
  }

  function inspectFitting(o,budget,seenUids,carriers,rawById,partial,ownerAssemblyId) {
    const id = identityOf(o);
    const site = grant.recipe.fittings.find(f=>f.id===id);
    check(site, 'Unexpected fitting.');
    uidIdentities.push({uid:String(o.UID),identity:id});
    check(Boolean(site.donor)===(ownerAssemblyId!==undefined),'Unexpected fitting owner: '+id);
    if (site.donor) checkDonor(o,site);
    const modeName = mountMode(site);
    const expectedNativeMode = fastenerOperations.datumMode[modeName];
    if (site.assembly === 'composite') {
      check(o.List && (o.DatumMode === undefined || o.DatumMode === expectedNativeMode), 'Unexpected composite fitting or datum.');
      const members = [], definitions = [], rawDefinitions = [], vertices = [], frames = new Set();
      if (partial) partial.reading={id,members,definitions,rawDefinitions,vertices};
      let carrierCount = 0, meshLeaves = 0, float32Leaves = 0, limitFrames = 0;
      const maxMembers = site.kind === 'runner' ? 128 : 64;
      function walk(node, parentIndex) {
        const nodeUid = String(node.UID);
        const isLimits = objectTypeChecker.ObjectIsLimits(node);
        if (isLimits) limitFrames++;
        check(members.length < maxMembers && !seenUids.has(nodeUid) &&
          !objectTypeChecker.ObjectIsPanel(node) &&
          (!isLimits || (site.kind === 'runner' && limitFrames <= 4)),
          'Unexpected composite fitting tree or UID.');
        seenUids.add(nodeUid);
        const pose = [[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>arr(node.ToGlobal(vec(p))));
        check(pose.every(p=>p.every(Number.isFinite)), 'Invalid fitting pose.');
        const isFastener = objectTypeChecker.ObjectIsFastener(node);
        const holeCount = isFastener && !node.List ? (node.Holes?.Count ?? 0) : 0;
        if (isFastener && !node.List) {
          check(node.Holes && Number.isSafeInteger(holeCount) && holeCount>=0 && holeCount<=32,
            'Invalid composite carrier holes.');
          if (holeCount > 0) {
            carriers.set(nodeUid, {fittingId:id,obj:node});
            if (parentIndex!==null) uidIdentities.push({uid:nodeUid,identity:id,memberIndex:members.length});
            carrierCount++;
            for (let k=0;k<holeCount;k++) {
              definitions.push(readHole(node.Holes.Items[k],node));
              rawDefinitions.push(readHole(node.Holes.Items[k]));
            }
          }
        }
        const firstTriangle=vertices.length/3;
        if (!node.List && !isLimits) {
          const mesh = readMeshTriangles(node, budget);
          if (mesh.vertices.length) {
            for (const pt of mesh.vertices) vertices.push(pt);
            frames.add(mesh.frame);
            meshLeaves++;
            if (mesh.float32Source === true) float32Leaves++;
          }
        }
        const idx = members.length;
        members.push({
          parentIndex,
          firstTriangle,
          triangleCount:vertices.length/3-firstTriangle,
          name: String(node.Name ?? ''),
          kind: isLimits ? 'frame' : isFastener ? 'fastener' : node.List ? 'assembly' : 'other',
          carrier: holeCount > 0,
          boreCount: holeCount,
          pose
        });
        if (node.List) {
          for (let k=0;k<node.Count;k++) walk(node.Objects[k],idx);
        }
      }
      walk(o, null);
      check(carrierCount > 0 && definitions.length === site.bores.length, 'Incomplete composite carrier or hole inventory.');
      rawById.set(id, rawDefinitions);
      const frame = frames.size === 0 ? 'none' : frames.size === 1 ? [...frames][0] : 'mixed';
      return {
        id,
        assembly: 'composite',
        datumMode: site.datumMode,
        resolvedDatumMode: modeName,
        pose: members[0].pose,
        name: o.Name,
        members,
        carrierCount,
        vertices,
        frame,
        ...(meshLeaves ? { float32Source: float32Leaves === meshLeaves } : {}),
        ...(site.diagnosticStud ? {rawDefinitions} : {}),
        definitions
      };
    }
    check(rigid(o) && o.DatumMode===expectedNativeMode, 'Unexpected fitting or datum.');
    const rootUid = String(o.UID);
    check(!seenUids.has(rootUid), 'Duplicate fitting UID.');
    seenUids.add(rootUid);
    carriers.set(rootUid, {fittingId:id,obj:o});
    const mesh = readMeshTriangles(o, budget);
    check(o.Holes.Count===site.bores.length, 'Incomplete mesh or hole inventory.');
    const pose = [[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>arr(o.ToGlobal(vec(p))));
    check(pose.every(p=>p.every(Number.isFinite)), 'Invalid fitting pose.');
    rawById.set(id, Array.from({length:o.Holes.Count},(_,i)=>readHole(o.Holes.Items[i])));
    return {id,datumMode:site.datumMode,resolvedDatumMode:modeName,pose,name:o.Name,...mesh,
      ...(site.donor ? {nativeDatumMode:o.DatumMode,ownerAssemblyId,articlePosition:o.ArtPos,
        rawDefinitions:rawById.get(id)} : {}),
      ...(site.kind==='shelfSupport' && site.requiredMemberPatterns?.includes('D5') ? {rawDefinitions:rawById.get(id)} : {}),
      definitions:Array.from({length:o.Holes.Count},(_,i)=>readHole(o.Holes.Items[i],o))};
  }

  function checkDonorLinks(allPanels,carriers,fittings) {
    const pairs = new Map();
    for (const f of grant.recipe.fittings) if (f.donor) {
      const key = JSON.stringify(f.panelIds);
      if (!pairs.has(key)) pairs.set(key,{ids:f.panelIds,expected:new Set()});
      pairs.get(key).expected.add(f.id);
    }
    for (const {ids,expected} of pairs.values()) {
      const targets = ids.map(id=>allPanels.find(p=>identityOf(p)===id));
      check(targets.every(Boolean),'Missing donor contact panel.');
      // UIDs are document-local. Record the queried pair and the carrier
      // map here, before recovery can invalidate these wrappers.
      linkMismatch={stage,panelIds:ids,
        expected:uidIdentities.filter(o=>expected.has(o.identity)),actual:[],
        firstDifference:{kind:'query'}};
      const linked = fastenerOperations.FindConnectedFasteners(...targets);
      linkMismatch.actualCount=linked?.length??null;
      if (Number.isSafeInteger(linked?.length)) {
        for (let i=0;i<Math.min(linked.length,expected.size+1);i++) {
          const uid=String(linked[i]?.UID);
          linkMismatch.actual.push({uid,identity:carriers.get(uid)?.fittingId??null});
        }
      }
      linkMismatch.firstDifference={kind:'count',expected:expected.size,actual:linkMismatch.actualCount};
      check(linked?.length===expected.size,'Incomplete native donor links: '+ids.join(' / '));
      for (let i=0;i<linked.length;i++) {
        const {uid,identity:id}=linkMismatch.actual[i];
        linkMismatch.firstDifference={kind:'foreign-or-duplicate',index:i,uid,identity:id};
        check(expected.delete(id),'Foreign or duplicate native donor link: '+ids.join(' / '));
        fittings.find(o=>o.id===id).connectedPanelIds = targets.map(identityOf);
      }
      linkMismatch=null;
    }
  }

  function collectSnapshot(model, numbering) {
    uidIdentities=[];
    const seenUids = new Set(), carriers = new Map(), rawById = new Map(), fittings = [], bores = [];
    // Never report an earlier document's complete mesh after a failed reload.
    // Only the current job's calibration evidence may include partial arrays.
    const captureMeshes=grant.recipe.fittings?.some(f=>f.modelGapMm===0 || f.diagnosticStud==='2574 50' || f.donor);
    lastFittingDiagnostic=captureMeshes
      ? {stage,incomplete:true,observedFittings:fittings,calculatedBores:bores} : null;
    const budget = {left:500000};
    const allPanels = [];
    const assemblies = [];
    const rootCount = model.Count;
    let hasFixtureRoot = false;

    for (let i = 0; i < model.Count; i++) {
      const root = model.Objects[i];
      const rootUid = String(root.UID);
      // New documents can independently allocate these same UIDs.
      if (!empty && (rootUid === '105' || rootUid === '106' || root.Name === 'BAZIS Lab' || root.Name === 'Габаритная рамка')) {
        hasFixtureRoot = true;
      }
      if (grant.recipe.fittings && (rigid(root) || isCompositeFittingRoot(root))) {
        fittings.push(inspectFitting(root,budget,seenUids,carriers,rawById,lastFittingDiagnostic));
        if (captureMeshes) delete lastFittingDiagnostic.reading;
        continue;
      }
      check(objectTypeChecker.ObjectIsBlock(root) && root.List, 'Unexpected draft root.');
      check(!seenUids.has(rootUid), 'Duplicate assembly UID.');
      seenUids.add(rootUid);
      const rawId = objectData.GetObjectUserProperties(root).get(IDENTITY_KEY);
      uidIdentities.push({uid:rootUid,identity:rawId??null});
      const asmId = typeof rawId === 'string' && rawId.startsWith('assembly:')
        ? rawId.slice('assembly:'.length) : null;
      const facing = grant.recipe.assemblies.find(a => a.id === asmId)?.frontFacing ?? grant.recipe.frontFacing;
      const panels = [];
      const animatedBlocks = [];

      for (let j = 0; j < root.Count; j++) {
        const member = root.Objects[j];
        if (!isAnimatedSubBlock(member)) continue;
        const subUid = String(member.UID);
        check(!seenUids.has(subUid), 'Duplicate animated sub-block UID.');
        seenUids.add(subUid);
        const subId = identityOf(member).slice('subblock:'.length);
        uidIdentities.push({uid:subUid,identity:'subblock:'+subId});
        const subPanelIds = [];
        for (let k = 0; k < member.Count; k++) {
          const leaf = member.Objects[k];
          check(objectTypeChecker.ObjectIsPanel(leaf), 'Unexpected non-panel member inside animated sub-block.');
          subPanelIds.push(identityOf(leaf) ?? null);
        }
        // Check HasAnimation() BEFORE reading member.Animation (API 9 creates an animation on first read).
        const hasAnim = typeof member.HasAnimation === 'function' && member.HasAnimation() === true;
        let animData = null;
        if (hasAnim) {
          const a = member.Animation;
          animData = {
            axisStartMm: arr(a.AxisStart),
            axisEndMm: arr(a.AxisEnd),
            doorAngleDeg: a.DoorAngle,
            doorShiftMm: a.DoorShift,
            durationSec: a.Duration
          };
          // The readback oracle adds only the assembly origin to each
          // endpoint. Confirm that the native owner really uses this frame.
          const origin = arr(root.ToGlobal(vec([0,0,0])));
          for (const point of [animData.axisStartMm,animData.axisEndMm]) {
            check(equalVec(arr(member.ToGlobal(vec(point))),point.map((n,i)=>n+origin[i])),
              'Unexpected animation coordinate frame on ' + subId);
          }
        }
        animatedBlocks.push({
          id: subId,
          name: member.Name,
          salonType: salonTypeName(member.SalonType),
          hasAnimation: hasAnim,
          panelIdentities: subPanelIds,
          animation: animData
        });
      }

      walkAssemblyPanels(root, child => {
        const childUid = String(child.UID);
        check(!seenUids.has(childUid), 'Duplicate panel UID.');
        seenUids.add(childUid);
        allPanels.push(child);
        const identity = objectData.GetObjectUserProperties(child).get(IDENTITY_KEY) ?? null;
        uidIdentities.push({uid:childUid,identity});
        const curve = recipeCurveByIdentity.get(identity) ?? null;

        const segments = [];
        for (let s = 0; s < child.Contour.Count; s++) {
          const elem = child.Contour.Objects[s];
          if (elem.IsLine()) {
            const line = elem.AsLine();
            const a = [line.Pos1.x, line.Pos1.y];
            const b = [line.Pos2.x, line.Pos2.y];
            segments.push({
              a,
              b,
              globalA: arr(child.ToGlobal(vec([a[0], a[1], 0]))),
              globalB: arr(child.ToGlobal(vec([b[0], b[1], 0])))
            });
          }
        }

        const faceSize = arr(child.GSize);
        const bands = [];
        for (let b = 0; b < child.Butts.Count; b++) {
          const butt = child.Butts.Butts[b];
          const seg = segments[butt.ElemIndex];
          const lengthMm = seg ? Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]) : 0;
          bands.push({
            edge: classifyBandEdge(seg, segments, faceSize[0], faceSize[1], facing, child.Butts.Count===4),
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

        const cutDetails = [];
        if (child.Cuts.Count > 0) {
          for (let c = 0; c < child.Cuts.Count; c++) {
            const cut = child.Cuts.Cuts[c];
            cutDetails.push({
              cutType: cut.CutType,
              freeForm: panelOperations.cutType.freeForm!==undefined &&
                cut.CutType===panelOperations.cutType.freeForm,
              name: cut.Name,
              sign: cut.Sign,
              trajectorySegments: cut.Trajectory.Count,
              contourSegments: cut.Contour.Count
            });
          }
          // Cuts are a collection. Native enumeration order can differ after
          // numbering or reload. Preserve duplicates for the bijection check.
          cutDetails.sort((a,b)=>a.sign<b.sign?-1:a.sign>b.sign?1:0);
        }

        panels.push({
          identity,
          ...(curve ? {curveEvidence:measuredDraftPlan.inspectCurvedPanel(child,curve),
            curveVertices:readPanelLocalVertices(child,budget)} : {}),
          name: child.Name,
          designation: child.Designation,
          articlePosition: child.ArtPos,
          material: child.MaterialName,
          coreThicknessMm: child.Thickness,
          finishedSizeMm: faceSize,
          positionMm: arr(child.Position),
          // Sample the actual native transform, including all parent blocks.
          // Fixed offsets avoid conflating a bent panel's GSize with its flat length.
          frameMm: [[0,0,0], [100,0,0], [0,100,0], [0,0,100]]
            .map(point => arr(child.ToGlobal(vec(point)))),
          ...(curve ? {} : { outlineMm: segments.map(s => [s.a,s.b]) }),
          boundsMinMm: arr(child.GabMin),
          boundsMaxMm: arr(child.GabMax),
          bent: child.Bent,
          cuts: child.Cuts.Count,
          ...(cutDetails.length ? {cutDetails,bevelVertices:readPanelLocalVertices(child,budget)}
            : curve ? {} : {faceVertices:readPanelLocalVertices(child,budget)}),
          contourSegments: child.Contour.Count,
          textureOrientation: child.TextureOrientation,
          frontFace: child.FrontFace,
          bands,
          veneers
        });
      }, (clone,ownerId) => {
        fittings.push(inspectFitting(clone,budget,seenUids,carriers,rawById,lastFittingDiagnostic,ownerId));
      });

      assemblies.push({
        id: asmId,
        blockName: root.Name,
        originMm: arr(root.ToGlobal(vec([0, 0, 0]))),
        panels,
        ...(animatedBlocks.length ? { animatedBlocks } : {})
      });
    }

    // Rebuild associations from this document every time, including after both loads.
    if (captureMeshes) {
      measuredDraftPlan.requireNativeCalibration(grant.recipe.fittings,fittings);
      for (const f of grant.recipe.fittings)
        measuredDraftPlan.verifyCompositeMembers(f,fittings.find(o=>o.id===f.id));
    }
    let calculatedHoles = 0;
    const calc = fastenerOperations.NewHoleDrilling();
    for (const panel of allPanels) calc.AddBody(panel);
    for (const carrier of carriers.values()) calc.AddFastener(carrier.obj);
    calc.DrillHoles();
    for (const panel of allPanels) {
      const info = calc.Bodies.FindBodyInfo(panel);
      // API 9 can omit an undrilled body. Expected bores are matched independently below.
      if (!info) continue;
      check(info && info.Holes && Number.isSafeInteger(info.Holes.Count) && info.Holes.Count>=0 &&
        info.Holes.Count<=8192, 'Missing or invalid calculated body evidence.');
      calculatedHoles += info.Holes.Count;
      if (grant.recipe.fittings) {
        for (let i=0;i<info.Holes.Count;i++) {
          const h = info.Holes.Items[i];
          const carrier = carriers.get(String(h.Fastener.UID));
          check(carrier && String(h.Body.UID)===String(panel.UID), 'Unknown calculated bore association.');
          bores.push({panelId:identityOf(panel),fittingId:carrier.fittingId,...readHole(h)});
        }
      }
    }

    if (grant.recipe.fittings) {
      // Retain the actual rows even if independent fitting validation stops here.
      if (numbering) Object.assign(numbering,{fittings,bores});
      checkDonorLinks(allPanels,carriers,fittings);
      // Calibration may stop on a mesh discrepancy before a receipt exists.
      // Keep native triangles in the private failure report for that job.
      lastFittingDiagnostic = {
        stage,
        datumModes: {
          face: fastenerOperations.datumMode.face ?? null,
          faceButt: fastenerOperations.datumMode.faceButt ?? null,
          faceFace: fastenerOperations.datumMode.faceFace ?? null,
          faceEdge: fastenerOperations.datumMode.faceEdge ?? null,
          parallelFaces: fastenerOperations.datumMode.parallelFaces ?? null,
          box: fastenerOperations.datumMode.box ?? null
        },
        observedFittings: fittings.map(({ vertices, ...meta }) => ({
          ...meta,
          ...(captureMeshes ? {vertices} : {}),
          triangleCount: Math.floor((vertices?.length ?? 0) / 3),
          rawDefinitions: rawById.get(meta.id) ?? []
        })),
        calculatedBores: bores,
        expectedFittings: grant.recipe.fittings.map(f => ({
          id: f.id,
          ...(f.assembly ? { assembly: f.assembly } : {}),
          datumMode: f.datumMode,
          position: f.position,
          ...(f.rotationAngle !== undefined ? { rotationAngle: f.rotationAngle } : {}),
          ...(f.rotate180Y !== undefined ? { rotate180Y: f.rotate180Y } : {}),
          bores: f.bores
        }))
      };
      check(calculatedHoles<=grant.recipe.totals.calculatedHoles, 'Excess calculated drilling.');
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

  // The equality decision is byte-for-byte JSON. A private diagnostic also
  // locates the field without parsing or retaining a second huge mesh.
  function snapshotDifference(before,after,expected,actual) {
    let offset=0;
    while (before[offset]===after[offset]) offset++;
    function field(a,b) {
      if (a===b) return null;
      if (Array.isArray(a) && Array.isArray(b)) {
        for (let i=0;i<Math.min(a.length,b.length);i++) {
          const key=field(a[i],b[i]);
          if (key!==null) return '['+i+']'+key;
        }
        return a.length===b.length ? null : '.length';
      }
      if (a && b && typeof a==='object' && typeof b==='object' && !Array.isArray(a) && !Array.isArray(b)) {
        const keys=o=>Object.keys(o).filter(k=>o[k]!==undefined);
        const x=keys(a),y=keys(b);
        for (let i=0;i<Math.max(x.length,y.length);i++) {
          if (x[i]!==y[i]) return '.'+(x[i]??y[i]);
          const key=field(a[x[i]],b[y[i]]);
          if (key!==null) return '.'+x[i]+key;
        }
        return null;
      }
      return '';
    }
    const context=s=>s.slice(Math.max(0,offset-64),offset+96);
    return {path:'$'+(field(expected,actual)??''),offset,
      beforeLength:before.length,afterLength:after.length,before:context(before),after:context(after)};
  }

  function assertReadback(recipe, snapshot, requirePositions, contextLabel, observed) {
    if(recipe.panelLab) lastPanelDiagnostic = {contextLabel,snapshot};
    const verdict = observed ?? measuredDraftPlan.verifyMeasuredDraftReadback(recipe, snapshot, { requirePositions });
    if (!verdict.ok) {
      throw new Error(contextLabel + ' readback failed: ' + JSON.stringify(verdict.issues.slice(0, 5)));
    }
    return verdict;
  }

  function verifyStartDocument() {
    verifyActiveDocument(grant.startModelPath);
    verifyStartFile();
    if (empty) {
      check(currentFileData.model.Count === 0, 'Empty seed document must contain exactly zero objects.');
    } else {
      verifyPinnedFixtureModel();
    }
  }

  function restoreAnchor() {
    try {
      if (empty) {
        check([grant.startModelPath, candidatePath, grant.outputPath].some(file => same(file, currentFileData.filename)),
          'Cannot restore over an unexpected active document.');
      }
      verifyStartFile();
      check(modelIOOperations.LoadModelFromFile(grant.startModelPath), 'Anchor LoadModelFromFile returned false.');
      verifyStartDocument();
      return { status: 'reopened-anchor-verified' };
    } catch (err) {
      return { status: 'not-verified', message: String(err.message).slice(0, 256) };
    }
  }

  verifyEnvironmentAndGrant();
  verifyStartDocument();
  const recipeCurveByIdentity = new Map();
  for (const asm of grant.recipe.assemblies) {
    for (const p of asm.panels) {
      if (p.curve) recipeCurveByIdentity.set(p.identity, p.curve);
    }
  }

  const dir = grant.runDirectory;
  const candidatePath = path.join(dir, 'candidate.b3d');
  const attemptMarker = path.join(dir, 'draft-attempted');
  const receiptPath = path.join(dir, 'receipt.json');
  const failurePath = path.join(dir, 'failure.json');

  check(!fs.existsSync(attemptMarker), 'Measured draft attempt already consumed.');
  if (residentAuthorized !== true) {
    check(!['measured-grant.json','host-claimed','host-request.json','host-measured-rejected.json',
      'resident-result.json','host-failure.json',
      'host-native-complete.json','host-complete.json','host-measured-acceptance.json','host-measured-acceptance.pending','worker-attempted','batch-stopped.json'].some(name => fs.existsSync(path.join(dir, name))),
      'Resident evidence prevents standalone execution.');
  }
  for (const forbidden of [candidatePath, receiptPath, failurePath, grant.outputPath]) {
    check(!fs.existsSync(forbidden), 'Output or report already exists: ' + path.basename(forbidden));
  }
  let stage = 'preflight';
  let started = false;
  let anchorRecovery = null;
  let committing = false;
  let committed = false;
  let published = false;
  let candidateFile = null;
  let lastFittingDiagnostic = null;
  let lastPanelDiagnostic = null;
  let cleanupError = null;
  let linkMismatch = null;
  let uidIdentities = [];
  let snapshotMismatch = null;
  let roundCommit = null;
  const animationDefaults = {};

  try {
    fs.writeFileSync(attemptMarker, '1', { flag: 'wx' });
    started = true;

    if (empty) verifyActiveDocument(grant.startModelPath);
    const model = currentFileData.model;
    if (!empty) {
      stage = 'remove-fixture';
      for (const uid of ['106', '105']) {
        const matches = Array.from({ length: model.Count }, (_, i) => model.Objects[i])
          .filter(o => String(o.UID) === uid);
        check(matches.length === 1, 'Pinned fixture root missing before deletion: ' + uid);
        objects3d.DeleteObject(matches[0]);
      }
    }
    check(model.Count === 0, 'Draft construction requires an empty document.');

    stage = 'construct-assemblies';
    let activeMaterialKey = null;

    for (const asm of grant.recipe.assemblies) {
      const block = objects3d.NewBlock(asm.displayName ?? asm.blockName, model);
      block.Position = vec(asm.blockOriginMm);
      objectData.AddObjectUserProperties(block, new Map([[IDENTITY_KEY, 'assembly:' + asm.id]]));

      const subBlockByPanelId = new Map();
      const createdSubBlocks = [];
      for (const ab of asm.animatedBlocks ?? []) {
        check(ab.panelIdentities.every(id => !subBlockByPanelId.has(id)), 'Duplicate opening panel');
        const sub = objects3d.NewBlock(ab.name, block);
        sub.Position = vec([0, 0, 0]);
        objectData.AddObjectUserProperties(sub, new Map([[IDENTITY_KEY, 'subblock:' + ab.id]]));
        createdSubBlocks.push({ spec: ab, obj: sub });
        for (const pid of ab.panelIdentities) subBlockByPanelId.set(pid, sub);
      }

      for (const p of asm.panels) {
        if(grant.recipe.panelLab || p.curve) lastPanelDiagnostic = {identity:p.identity,phase:'create-panel'};
        const matKey = p.material + '::' + String(p.coreThicknessMm);
        if (activeMaterialKey !== matKey) {
          materialData.SetupActiveMaterial(p.material, p.coreThicknessMm, 0);
          activeMaterialKey = matKey;
        }
        const panelOwner = subBlockByPanelId.get(p.identity) ?? block;
        const panel = objects3d.NewPanel(p.faceSizeMm[0], p.faceSizeMm[1], objects3d.PanelOrientation.front, panelOwner);
        panel.Name = p.displayName ?? p.name;
        panel.Designation = p.designation;
        panel.Orient(vec(p.localZ), vec(p.localY));
        panel.Position = vec(p.panelOriginMm);
        panel.TextureOrientation = p.textureOrientation;
        panel.FrontFace = p.frontFace;
        panel.Build();
        objectData.AddObjectUserProperties(panel, new Map([[IDENTITY_KEY, p.identity]]));
        if (p.curve) {
          measuredDraftPlan.buildCurvedPanel(panel,p.curve,lastPanelDiagnostic);
        }

        for (const band of p.bands) {
          const contour = inspectContourSegments(panel, p.frontPlaneZ, p.frontAxis);
          const elemIndex = bandElemIndex(contour, p, band);
          const buttData = materialData.CreateButtMaterialData(
            band.material, band.thicknessMm, band.widthMm, true, band.sign, 0, band.clipPanel, 0
          );
          panelOperations.AddButt(panel, elemIndex, buttData);
          panel.Build();
        }

        for (const plSpec of p.plastics) {
          if(grant.recipe.panelLab) lastPanelDiagnostic.phase='add-layer-'+panel.Plastics.Count;
          const matData = plSpec.materialWidthMm > 0
            ? materialData.CreateMaterialData(plSpec.material, plSpec.thicknessMm, plSpec.materialWidthMm)
            : materialData.CreateMaterialData(plSpec.material, plSpec.thicknessMm);
          const pl = panelOperations.AddPlastic(panel, plSpec.isFront === true, matData);
          check(pl, 'Native AddPlastic failed on ' + p.identity);
          pl.TextureOrientation = plSpec.textureOrientation;
          panel.Build();
        }

        if (p.mitreCuts?.length) {
          for (const cut of p.mitreCuts) {
            const c = panelOperations.AddCut(panel, panelOperations.cutType.freeForm, cut.name, cut.sign);
            check(c && c.Trajectory && c.Contour, 'Native AddCut failed on ' + p.identity);
            const base = cut.max ? p.faceSizeMm[cut.axis] : 0;
            const end = p.faceSizeMm[1 - cut.axis];
            const overrun = 1;
            if (cut.axis === 1) c.Trajectory.AddLine(-overrun, base, end + overrun, base);
            else c.Trajectory.AddLine(base, -overrun, base, end + overrun);
            const dir = (cut.axis ? 1 : -1) * (cut.max ? -1 : 1);
            const t = p.finishedThicknessMm;
            const zOff = p.coreOffsetZMm;
            const profile = [
              [-overrun, cut.high ? -overrun : t + overrun],
              [t + overrun, cut.high ? t + overrun : -overrun],
              [-overrun, cut.high ? t + overrun : -overrun]
            ].map(([px, py]) => [px * dir, py - zOff]);
            if (dir * (cut.high ? 1 : -1) < 0) profile.reverse();
            for (let k = 0; k < 3; k++) {
              const a = profile[k], b = profile[(k + 1) % 3];
              c.Contour.AddLine(a[0], a[1], b[0], b[1]);
            }
          }
          panel.Build();
        }

        if (p.grooves?.length) {
          for (const g of p.grooves) {
            const c = panelOperations.AddCut(panel, panelOperations.cutType.freeForm, g.name, g.sign);
            check(c && c.Trajectory && c.Contour, 'Native AddCut groove failed on ' + p.identity);
            const gOverrun = 1;
            // BAZIS API 9 expands panel GSize/GabMin if a freeForm groove trajectory starts outside [0, faceSize].
            const s0 = g.startMm;
            const s1 = g.endMm;
            if (g.axis === 0) c.Trajectory.AddLine(s0, g.centerMm, s1, g.centerMm);
            else c.Trajectory.AddLine(g.centerMm, s0, g.centerMm, s1);
            const hw = g.widthMm / 2;
            const gt = p.finishedThicknessMm;
            const gZOff = p.coreOffsetZMm;
            const v0 = g.through ? -gOverrun : g.highFace ? (gt - g.depthMm - gZOff) : (-gZOff - gOverrun);
            const v1 = g.through ? gt+gOverrun : g.highFace ? (gt - gZOff + gOverrun) : (g.depthMm - gZOff);
            const rect = [
              [-hw, v0],
              [hw, v0],
              [hw, v1],
              [-hw, v1]
            ];
            for (let k = 0; k < 4; k++) {
              const a = rect[k], b = rect[(k + 1) % 4];
              c.Contour.AddLine(a[0], a[1], b[0], b[1]);
            }
          }
          panel.Build();
        }

      }

      for (const { spec: ab, obj: sub } of createdSubBlocks) {
        check(objectData.salonType && objectData.salonType[ab.salonType] !== undefined,
          'Missing native objectData.salonType.' + ab.salonType);
        sub.SalonType = objectData.salonType[ab.salonType];
        const hadDefaultAnim = typeof sub.HasAnimation === 'function' && sub.HasAnimation() === true;
        let defaultAnim = null;
        if (hadDefaultAnim) {
          const da = sub.Animation;
          defaultAnim = {
            axisStartMm: arr(da.AxisStart),
            axisEndMm: arr(da.AxisEnd),
            doorAngleDeg: da.DoorAngle,
            doorShiftMm: da.DoorShift,
            durationSec: da.Duration
          };
        }
        animationDefaults[ab.id] = {
          salonType: ab.salonType,
          hadDefaultAnimation: hadDefaultAnim,
          defaultAnimation: defaultAnim
        };
        const anim = sub.Animation;
        if (ab.animation.kind === 'slide') {
          anim.AxisStart = vec(ab.animation.axisStartMm);
          anim.AxisEnd = vec(ab.animation.axisEndMm);
          anim.Duration = ab.animation.durationSec;
        } else {
          // Salon defaults are diagnostic only, even for linear cabinets.
          anim.AxisStart = vec(ab.animation.axisStartMm);
          anim.AxisEnd = vec(ab.animation.axisEndMm);
          anim.DoorAngle = ab.animation.doorAngleDeg;
          anim.DoorShift = ab.animation.doorShiftMm;
          anim.Duration = ab.animation.durationSec;
        }
        check(typeof sub.HasAnimation === 'function' && sub.HasAnimation() === true,
          'Native animation missing after configuration on ' + ab.id);
      }
    }

    if (grant.recipe.fittings) {
      stage = 'mount-fittings';
      const donors = new Map();
      for (const f of grant.recipe.fittings) {
        if (f.donor) {
          if (!donors.has(f.catalogId)) donors.set(f.catalogId,[]);
          donors.get(f.catalogId).push(f);
          continue;
        }
        check(Date.now()<grant.expiresAt, 'Draft authorization expired before fitting mount.');
        verifyActiveDocument(grant.startModelPath);
        mountFitting(f);
      }
      for (const sites of donors.values()) mountDonors(sites);
    }
    stage = 'pre-numbering-readback';
    const preSnapshot = collectSnapshot(currentFileData.model);
    const preIdentities = uidIdentities;
    assertReadback(grant.recipe, preSnapshot, false, 'Pre-numbering');

    stage = 'numbering';
    const designationsRestoredCount = arrangeAndVerify('allObjects', stage);

    stage = 'numbering-check';
    arrangeAndVerify('check', stage);
    let numberedSnapshot, donorNumberingTransition, donorNumberingBeforeSha256;
    const observed = {};
    const hasConnector = grant.recipe.fittings?.some(site=>site.donor && site.kind==='connector');
    const unnumbered = snapshot=>measuredDraftPlan.unnumberedSnapshot(
      hasConnector ? snapshot : {fittings:snapshot.fittings,bores:snapshot.bores});
    try {
      numberedSnapshot = collectSnapshot(currentFileData.model, observed);
      assertReadback(grant.recipe, numberedSnapshot, true, 'Post-numbering');
      if (grant.recipe.fittings) {
        const before = JSON.stringify(unnumbered(preSnapshot));
        if (before !== JSON.stringify(unnumbered(numberedSnapshot))) {
          donorNumberingTransition = hasConnector &&
            measuredDraftPlan.donorNumberingTransition(grant.recipe,preSnapshot,numberedSnapshot);
          check(donorNumberingTransition, 'Numbering changed fittings.');
          donorNumberingBeforeSha256 = sha256(before);
        }
      }
    } catch (error) {
      if (observed.fittings) {
        const expected = unnumbered(numberedSnapshot ? preSnapshot :
          {fittings:preSnapshot.fittings,bores:preSnapshot.bores});
        const actual = unnumbered(numberedSnapshot ?? observed);
        const before = JSON.stringify(expected), after = JSON.stringify(actual);
        if (before !== after) snapshotMismatch = {stage,message:String(error.message).slice(0,256),
          firstDifference:snapshotDifference(before,after,expected,actual),
          uidIdentities:{before:preIdentities,after:uidIdentities}};
      }
      throw error;
    }
    const donorReloadTransitions = [], candidatePhases = {};
    let expectedIdentities = uidIdentities;
    let expectedSnapshotJson = JSON.stringify(numberedSnapshot);
    function checkStable(snapshot, message, reloadLabel, step) {
      const actualJson = JSON.stringify(snapshot);
      const unchanged = actualJson === expectedSnapshotJson;
      if (!unchanged && stage === 'commit' &&
          measuredDraftPlan.isRoundCommitTransition(grant.recipe, JSON.parse(expectedSnapshotJson), snapshot)) {
        roundCommit = { before: JSON.parse(expectedSnapshotJson), after: JSON.parse(actualJson) };
        expectedSnapshotJson = actualJson;
        expectedIdentities = uidIdentities;
        return;
      }
      const reload = stage === 'reload-candidate' || stage === 'reload-published';
      const peer = stage === 'reload-published' && candidatePhases[step];
      const phaseMismatch = stage === 'reload-published' && peer.json !== actualJson;
      if (!unchanged || phaseMismatch) {
        const readback = measuredDraftPlan.verifyMeasuredDraftReadback(
          grant.recipe, snapshot, { requirePositions: true });
        const reference = phaseMismatch ? peer.json : expectedSnapshotJson;
        const expected = JSON.parse(reference);
        let changes;
        if (reload && hasConnector && !phaseMismatch && readback.ok) {
          assertReadback(grant.recipe, snapshot, true, reloadLabel, readback);
          changes = measuredDraftPlan.donorReloadTransition(grant.recipe, expected, snapshot);
        }
        if (!changes) {
          snapshotMismatch = { stage, message, readback, ...(step ? {step} : {}),
            firstDifference:snapshotDifference(reference,actualJson,expected,snapshot),
            uidIdentities:{before:phaseMismatch ? peer.identities : expectedIdentities,after:uidIdentities} };
          // Keep the exact serialized values independent of native wrappers and recovery.
          if (grant.recipe.panelLab || recipeCurveByIdentity.size > 0 || reference.length + actualJson.length <= 2000000) {
            snapshotMismatch.before = expected;
            snapshotMismatch.after = JSON.parse(actualJson);
          }
          if (reloadLabel && !readback.ok) assertReadback(grant.recipe, snapshot, true, reloadLabel, readback);
          throw new Error(message);
        }
        donorReloadTransitions.push({stage,step,beforeSha256:sha256(expectedSnapshotJson),changes});
        expectedSnapshotJson = actualJson;
      } else if (reloadLabel) {
        assertReadback(grant.recipe, snapshot, true, reloadLabel);
      }
      expectedIdentities = uidIdentities;
      if (stage === 'reload-candidate') candidatePhases[step] = {json:expectedSnapshotJson,identities:uidIdentities};
    }

    stage = 'commit';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before commit.');
    verifyActiveDocument(grant.startModelPath);
    verifyStartFile();
    committing = true;
    historyOperations.CommitCurrentChanges('BAZIS MCP: measured carcass draft ' + grant.recipe.projectId);
    committed = true;
    checkStable(collectSnapshot(currentFileData.model),
      'Committed measured draft changed during CommitCurrentChanges.');

    stage = 'save-candidate';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before candidate save.');
    if (empty) {
      verifyActiveDocument(grant.startModelPath);
      io.canonical(dir);
    }
    check(!fs.existsSync(candidatePath), 'Candidate file already exists.');
    modelIOOperations.SaveModelToFile(candidatePath);
    const savedDigest = io.digest(candidatePath);
    if (empty) check(savedDigest.buffer.subarray(0, 4).toString('latin1') === 'BZ85', 'Invalid candidate header.');
    candidateFile = { bytes: savedDigest.bytes, sha256: savedDigest.sha256 };
    verifyActiveDocument(grant.startModelPath);
    checkStable(collectSnapshot(currentFileData.model),
      'Active model changed during candidate save.');

    stage = 'reload-candidate';
    check(Date.now() < grant.expiresAt, 'Draft authorization expired before candidate reload.');
    if (empty) {
      verifyActiveDocument(grant.startModelPath);
      verifyStartFile();
    }
    verifyFileMatches(candidatePath, candidateFile);
    check(modelIOOperations.LoadModelFromFile(candidatePath), 'Candidate native LoadModelFromFile failed.');
    verifyActiveDocument(candidatePath);
    verifyFileMatches(candidatePath, candidateFile);
    if (empty) verifyStartFile();
    const candidateSnapshot = collectSnapshot(currentFileData.model);
    checkStable(candidateSnapshot,
      'Candidate reopened semantics differ from committed snapshot.', 'Candidate reload', 'load');
    arrangeAndVerify('check', stage);
    checkStable(collectSnapshot(currentFileData.model),
      'Candidate reopened numbering check altered snapshot.', 'Candidate check', 'check');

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
    if (empty) {
      verifyActiveDocument(candidatePath);
      verifyStartFile();
    }
    check(modelIOOperations.LoadModelFromFile(grant.outputPath), 'Published native LoadModelFromFile failed.');
    verifyActiveDocument(grant.outputPath);
    verifyFileMatches(grant.outputPath, candidateFile);
    if (empty) verifyStartFile();
    checkStable(collectSnapshot(currentFileData.model),
      'Published reopened semantics differ from committed snapshot.', 'Published reload', 'load');
    arrangeAndVerify('check', stage);
    const publishedSnapshot = collectSnapshot(currentFileData.model);
    checkStable(publishedSnapshot,
      'Published reopened numbering check altered snapshot.', 'Published check', 'check');

    stage = 'restore-anchor';
    anchorRecovery = restoreAnchor();
    check(anchorRecovery.status === 'reopened-anchor-verified',
      'Anchor model restoration failed: ' + (anchorRecovery.message ?? 'unknown'));

    const receipt = {
      schemaVersion: 1,
      status: 'MeasuredDraftReopened',
      projectId: grant.recipe.projectId,
      outputPath: grant.outputPath,
      ...(empty ? { emptySeed: startFile, revision: grant.revision, grantSha256: sha256(JSON.stringify(grant)) } : {}),
      file: candidateFile,
      totals: grant.recipe.totals,
      designationsRestoredCount,
      numberingEvidence,
      ...(Object.keys(animationDefaults).length ? { animationDefaults } : {}),
      anchorRestored: true,
      inspection: publishedSnapshot,
      ...(donorReloadTransitions.length ? {donorReloadTransitions} : {}),
      ...(donorNumberingTransition ? { donorNumberingTransition, donorNumberingBeforeSha256 } : {}),
      ...(roundCommit ? { roundCommit } : {}),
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
      // A failed restore is terminal. Never retry a load with uncertain state.
      recovery = anchorRecovery ?? restoreAnchor();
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
          message: String(error?.message??error),
          ...(cleanupError!==null ? {cleanupError} : {}),
          ...(linkMismatch ? {linkMismatch} : {}),
          ...(lastFittingDiagnostic ? { diagnostic: lastFittingDiagnostic } : {}),
          ...(lastPanelDiagnostic ? { panelDiagnostic:lastPanelDiagnostic } : {}),
          ...(snapshotMismatch ? { snapshotMismatch } : {}),
          ...(roundCommit ? { roundCommit } : {}),
          ...(Object.keys(animationDefaults).length ? { animationDefaults } : {}),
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
