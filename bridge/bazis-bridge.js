/* Open and run this entire file in the BAZIS script editor. */
function startBazisBridge(hostConfig) {
  'use strict';

  const http = require('http');
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const crypto = require('crypto');

  // The operator's preparation script replaces this marker in a private runtime
  // copy only. Never expose a remote method that sets or refreshes it.
  const localGrant = null; // BAZIS_LOCAL_GRANT
  const cabinetRuntime = null; // BAZIS_PREPARED_CABINET
  const productGrant = null; // BAZIS_PRODUCT_WORKER
  const fixtureSha256 = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';

  const version = 3;
  const port = 18765;
  const maxBody = 4096;
  const instance = Symbol.for('bazis-mcp.bridge');
  if (globalThis[instance]) throw new Error('BAZIS bridge already active in this runtime.');

  let secret;
  try {
    secret = fs.readFileSync(path.join(os.homedir(), '.bazis-mcp-token'), 'utf8').trim();
  } catch {
    throw new Error('Cannot read the BAZIS bridge token file.');
  }
  if (!/^[0-9a-f]{64}$/.test(secret)) throw new Error('Invalid BAZIS bridge token file.');
  const auth = Buffer.from('Bearer ' + secret);
  const api = apiVersion.GetRealScriptApiVersion();
  if (api !== 9) throw new Error('BAZIS bridge requires Script API v9.');

  class BridgeError extends Error {
    constructor(status, code, message) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  const authorizedProductGrant=hostConfig?hostConfig.grant:productGrant;
  const productWorker = authorizedProductGrant ? createProductWorker(authorizedProductGrant,BridgeError,hostConfig?.canDispatch) : null;

  function invalid() {
    throw new BridgeError(400, 'INVALID_REQUEST', 'Invalid operation or parameters.');
  }

  function validContext(value) {
    return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
  }

  function validate(request) {
    if (!request || typeof request !== 'object' || Array.isArray(request)) invalid();
    if (request.version !== version) {
      throw new BridgeError(409, 'PROTOCOL_MISMATCH', 'Bridge protocol v3 required.');
    }
    const { method, params } = request;
    if (Object.keys(request).length !== 3 ||
        !params || typeof params !== 'object' || Array.isArray(params)) invalid();
    const keys = Object.keys(params);
    switch (method) {
      case 'tree':
      case 'panels':
        if (!validContext(params.modelContext) || keys.some(key =>
          key !== 'offset' && key !== 'limit' && key !== 'modelContext')) invalid();
        if (params.offset !== undefined &&
            (!Number.isInteger(params.offset) || params.offset < 0 || params.offset > 100000)) invalid();
        if (params.limit !== undefined &&
            (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > 100)) invalid();
        break;
      case 'buildPreparedCabinet':
      case 'savePreparedCabinet':
      case 'saveLabModel':
        if (keys.length !== 1 || !validContext(params.modelContext)) invalid();
        break;
      case 'createPanelInBlock':
        if (keys.length !== 5 || !validContext(params.modelContext) ||
            !['blockName', 'panelName', 'width', 'height'].every(key => Object.hasOwn(params, key)) ||
            ![params.blockName, params.panelName].every(value =>
              typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/.test(value) &&
              value === value.trim()) ||
            ![params.width, params.height].every(value =>
              Number.isInteger(value) && value >= 1 && value <= 3000) ||
            params.blockName === 'BAZIS Lab') invalid();
        break;
      case 'object':
        if (keys.length !== 2 || !validContext(params.modelContext) || typeof params.uid !== 'string' ||
            !/^-?\d{1,20}$/.test(params.uid)) invalid();
        break;
      case 'planProduct':
      case 'submitProduct': {
        const submit=method==='submitProduct';
        const dimension=v=>Number.isFinite(v)&&v>0&&v<=3000&&Math.abs(v*10-Math.round(v*10))<=0.00001;
        if(keys.some(k=>!['widthMm','depthMm','family',...(submit?['jobId']:[])].includes(k))||
          !dimension(params.widthMm)||(params.depthMm!==undefined&&!dimension(params.depthMm))||
          (params.family!==undefined&&!['movento','hinged'].includes(params.family))||
          (submit&&(typeof params.jobId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(params.jobId))))invalid();
        break;
      }
      case 'planProject':
      case 'submitProject':
        if(keys.length!==(method==='submitProject'?2:1)||typeof params.projectId!=='string'||!/^layout-[a-f0-9]{32}$/.test(params.projectId)||
          (method==='submitProject'&&(typeof params.jobId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(params.jobId))))invalid();
        break;
      case 'productJob':
        if(keys.length!==1||typeof params.jobId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(params.jobId))invalid();
        break;
      case 'productWorker':
      case 'shutdownProductWorker':
      case 'ping':
      case 'environment':
      case 'model':
      case 'shutdown':
        if (keys.length) invalid();
        break;
      default:
        invalid();
    }
    return { method, params };
  }

  class InvalidNativeValue extends Error {}

  function nonnegativeInteger(value) {
    if (!Number.isSafeInteger(value) || value < 0) throw new InvalidNativeValue('Invalid native count.');
    return value;
  }

  function count(list) {
    return nonnegativeInteger(list.Count);
  }

  function finite(value) {
    if (!Number.isFinite(value)) throw new InvalidNativeValue('Invalid native number.');
    return value;
  }

  function positive(value) {
    if (finite(value) <= 0) throw new InvalidNativeValue('Invalid native thickness.');
    return value;
  }

  function bool(value) {
    if (typeof value !== 'boolean') throw new InvalidNativeValue('Invalid native boolean.');
    return value;
  }

  function integer(value) {
    if (!Number.isSafeInteger(value)) throw new InvalidNativeValue('Invalid native integer.');
    return value;
  }

  function clip(value) {
    return typeof value === 'string' ? value.slice(0, 256) : null;
  }

  function vector(value) {
    if (value == null) return null;
    return { x: finite(value.x), y: finite(value.y), z: finite(value.z) };
  }

  function uid(object) {
    const value = object.UID;
    if (Number.isSafeInteger(value) || typeof value === 'bigint' ||
        (typeof value === 'string' && /^-?\d{1,20}$/.test(value))) return String(value);
    throw new Error('Invalid native UID.');
  }

  function* walk(model) {
    const stack = [{ list: model, index: 0, count: count(model), parentUid: null }];
    const deadline = process.hrtime.bigint() + 1_000_000_000n;
    let visited = 0;
    while (stack.length) {
      const frame = stack.at(-1);
      if (frame.index === frame.count) {
        stack.pop();
        continue;
      }
      if (++visited > 100000 || stack.length > 128 || process.hrtime.bigint() > deadline) {
        throw new BridgeError(422, 'MODEL_LIMIT', 'Traversal exceeded its work limit.');
      }
      const object = frame.list.Objects[frame.index++];
      const id = uid(object);
      const isList = Boolean(object.List);
      yield { object, uid: id, parentUid: frame.parentUid, depth: stack.length - 1, isList };
      if (isList) stack.push({ list: object, index: 0, count: count(object), parentUid: id });
    }
  }

  function classify(object, isList) {
    const check = objectTypeChecker;
    if (check.ObjectIsPanel(object)) return 'panel';
    if (check.ObjectIsLayer(object)) return 'layer';
    if (check.ObjectIsFurnAsm(object)) return 'purchasedItem';
    if (check.ObjectIsFastener(object)) return 'fastener';
    if (check.ObjectIsLimits(object)) return 'dimensionalFrame';
    if (check.ObjectIsExtrusionBody(object)) return 'extrusion';
    if (check.ObjectIsBlock(object)) return 'block';
    return isList ? 'list' : 'other';
  }

  const geometrySemantics = Object.freeze({
    lengthUnit: 'mm',
    positionFrame: 'ownerLocal',
    sizeFrame: 'objectLocal',
    boundsFrame: 'global'
  });

  // Preserve missing properties without guessing; malformed returned values still fail.
  function readField(issues, field, getter, convert) {
    try {
      const value = getter();
      if (value != null) return convert(value);
      issues.push({ field, code: 'UNAVAILABLE' });
    } catch (error) {
      if (error instanceof InvalidNativeValue) throw error;
      issues.push({ field, code: 'READ_FAILED' });
    }
    return null;
  }

  function detailText(value) {
    if (typeof value !== 'string') throw new InvalidNativeValue('Invalid native string.');
    return clip(value);
  }

  function describe(entry, kind, detailed) {
    const { object, uid: id, parentUid, depth, isList } = entry;
    const result = { uid: id, parentUid, depth, kind, name: clip(object.Name), isList };
    if (detailed) {
      const readIssues = [];
      const read = (field, getter, convert) => readField(readIssues, field, getter, convert);
      Object.assign(result, {
        geometrySemantics,
        readIssues,
        designation: read('designation', () => object.Designation, detailText),
        articlePosition: read('articlePosition', () => object.ArtPos, detailText),
        position: read('position', () => object.Position, vector),
        size: read('size', () => object.GSize, vector),
        boundsMin: read('boundsMin', () => object.GabMin, vector),
        boundsMax: read('boundsMax', () => object.GabMax, vector),
        isAssemblyUnit: read('isAssemblyUnit', () => object.IsAssemblyUnit, bool)
      });
      if (result.size && Object.values(result.size).some(value => value < 0)) {
        throw new InvalidNativeValue('Invalid native size.');
      }
      if (result.boundsMin && result.boundsMax && ['x', 'y', 'z'].some(axis =>
        result.boundsMin[axis] > result.boundsMax[axis])) throw new InvalidNativeValue('Invalid native bounds.');
      if (kind === 'panel') result.panel = {
        material: read('panel.material', () => object.MaterialName, detailText),
        thickness: read('panel.thickness', () => object.Thickness, positive),
        bent: read('panel.bent', () => object.Bent, bool),
        textureOrientation: read('panel.textureOrientation', () => object.TextureOrientation, integer),
        contourElements: read('panel.contourElements', () => object.Contour?.Count, nonnegativeInteger),
        edgeTreatments: read('panel.edgeTreatments', () => object.Butts?.Count, nonnegativeInteger),
        cuts: read('panel.cuts', () => object.Cuts?.Count, nonnegativeInteger),
        plastics: read('panel.plastics', () => object.Plastics?.Count, nonnegativeInteger)
      };
    }
    return result;
  }

  // A local grant permits at most one compound creation attempt on the known fixture.
  function verifyLocalGrant(checkBaseline = true) {
    if (localGrant === null) return false;
    function requireGrant(condition) {
      if (!condition) throw new Error('Local write-lab preflight rejected.');
    }
    const now = Date.now();
    const p = path.win32;
    const lab = p.join(process.env.LOCALAPPDATA || '', 'BazisMcpLab');
    requireGrant(process.platform === 'win32' && p.isAbsolute(lab));
    requireGrant(localGrant && typeof localGrant === 'object' &&
      Object.keys(localGrant).sort().join(',') === 'expiresAt,filename,scope,sha256' &&
      ['create-panel-in-block', 'create-panel-in-block-and-save'].includes(localGrant.scope) &&
      localGrant.sha256 === fixtureSha256 &&
      Number.isSafeInteger(localGrant.expiresAt) &&
      localGrant.expiresAt > now && localGrant.expiresAt <= now + 15 * 60 * 1000 &&
      typeof localGrant.filename === 'string');
    const filename = currentFileData.filename;
    const runDir = p.dirname(localGrant.filename);
    const same = (a, b) => typeof a === 'string' && typeof b === 'string' &&
      a.toLowerCase() === b.toLowerCase();
    requireGrant(same(filename, localGrant.filename) &&
      same(p.dirname(runDir), lab) &&
      /^write-[a-f0-9]{32}$/i.test(p.basename(runDir)) &&
      p.basename(filename).toLowerCase() === 'model.b3d' &&
      same(p.resolve(filename), filename));

    // Reject links/junctions in the path and canonical-path redirection.
    for (let cursor = filename; ; cursor = p.dirname(cursor)) {
      requireGrant(!fs.lstatSync(cursor).isSymbolicLink());
      if (p.dirname(cursor) === cursor) break;
    }
    requireGrant(same(fs.realpathSync(filename), filename));
    const stat = fs.statSync(filename);
    requireGrant(stat.isFile() && stat.size === 31158 && stat.nlink === 1);
    requireGrant(crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex') === fixtureSha256);

    if (!checkBaseline) return true;

    // Check the independently observed synthetic model projection. This is not
    // proof that arbitrary hidden native properties or dirty history are absent.
    const model = currentFileData.model;
    requireGrant(model && count(model) === 2);
    const entries = [];
    for (const entry of walk(model)) {
      requireGrant(entries.length < 3);
      const kind = classify(entry.object, entry.isList);
      entries.push(describe(entry, kind, kind === 'panel'));
    }
    const [frame, block, panel] = entries;
    requireGrant(entries.length === 3 &&
      frame.uid === '105' && frame.kind === 'dimensionalFrame' && frame.parentUid === null && !frame.isList &&
      frame.name === 'Габаритная рамка' &&
      block.uid === '106' && block.kind === 'block' && block.parentUid === null && block.name === 'BAZIS Lab' && block.isList &&
      panel.uid === '107' && panel.kind === 'panel' && panel.parentUid === block.uid &&
      !panel.isList && panel.name === 'Тестовая панель' && panel.designation === 'LAB.01.001' &&
      panel.readIssues.length === 0 &&
      panel.size.x === 600 && panel.size.y === 400 && panel.size.z === 16.5 &&
      panel.position.x === 0 && panel.position.y === 0 && panel.position.z === 0 &&
      panel.panel.material === 'МДФ тестовый 16 мм\rLAB-MDF16' &&
      panel.boundsMin.x === 0 && panel.boundsMin.y === 0 && panel.boundsMin.z === 0 &&
      panel.boundsMax.x === 600 && panel.boundsMax.y === 400 && panel.boundsMax.z === 16.5 &&
      panel.panel.thickness === 16 && panel.panel.bent === false && panel.panel.textureOrientation === 0 &&
      panel.panel.contourElements === 4 && panel.panel.edgeTreatments === 0 &&
      panel.panel.cuts === 0 && panel.panel.plastics === 1);
    return true;
  }

  let consumedPath = null;
  let writeAttempted = false;
  let saveAttempted = false;
  let committedProjection = null;
  let committedContext = null;
  let preflightPassed = false;
  try {
    if (cabinetRuntime) {
      if (localGrant !== null) throw new Error('Conflicting grants.');
      cabinetRuntime.preflight();
    }
    preflightPassed = verifyLocalGrant();
    if (preflightPassed) {
      consumedPath = path.win32.join(path.win32.dirname(localGrant.filename), 'write-attempted');
      if (fs.existsSync(consumedPath)) throw new Error('Local grant already consumed.');
    }
  } catch {
    // Do not leak local paths or details through a failed startup.
    throw new Error('Local write-lab preflight rejected. Reprepare and reopen the saved scratch model.');
  }

  // Only scalar fingerprints and opaque tokens survive a request, never native wrappers.
  let observedFingerprint = null;
  let observedContext = null;

  function invalidateContext() {
    observedFingerprint = null;
    observedContext = null;
  }

  function mutationDenied() {
    throw new BridgeError(403, 'WRITE_NOT_AUTHORIZED',
      'A fresh locally authorized synthetic session is required. Do not retry an uncertain write.');
  }

  function projection() {
    const rows = [];
    const seen = new Set();
    for (const entry of walk(currentFileData.model)) {
      if (rows.length >= 5 || seen.has(entry.uid)) throw new Error('Unexpected tree.');
      seen.add(entry.uid);
      const kind = classify(entry.object, entry.isList);
      rows.push(describe(entry, kind, kind === 'panel'));
    }
    return rows;
  }

  function createPanelInBlock(params) {
    if (!preflightPassed || writeAttempted) mutationDenied();
    try {
      if (!verifyLocalGrant() || fs.existsSync(consumedPath)) mutationDenied();
    } catch { mutationDenied(); }

    // Consume on disk before any native side effect. Never remove this marker,
    // including on failure. Restarting the same prepared bridge cannot re-arm it.
    writeAttempted = true;
    try {
      const fd = fs.openSync(consumedPath, 'wx');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    } catch { mutationDenied(); }

    let before;
    let committing = false;
    let started = false;
    try {
      before = projection();
      const model = currentFileData.model;
      const material = before.find(row => row.kind === 'panel').panel.material;
      started = true;
      materialData.SetupActiveMaterial(material, 16, 0);
      const block = objects3d.NewBlock(params.blockName, model);
      const panel = objects3d.NewPanel(params.width, params.height, objects3d.PanelOrientation.front, block);
      panel.Name = params.panelName;
      panel.Designation = 'LAB.MUT.001';
      panel.Build();
      const blockUid = uid(block), panelUid = uid(panel);
      const after = projection();
      const blockRow = after.find(row => row.uid === blockUid);
      const panelRow = after.find(row => row.uid === panelUid);
      const originalIds = new Set(before.map(row => row.uid));
      const originalRows = after.filter(row => originalIds.has(row.uid));
      const near = (a, b) => Math.abs(a - b) < 0.001;
      if (after.length !== 5 || count(model) !== 3 ||
          JSON.stringify(originalRows) !== JSON.stringify(before) ||
          originalIds.has(blockUid) || originalIds.has(panelUid) ||
          !blockRow || blockRow.kind !== 'block' || !blockRow.isList ||
          blockRow.parentUid !== null || blockRow.name !== params.blockName ||
          !panelRow || panelRow.kind !== 'panel' || panelRow.isList ||
          panelRow.parentUid !== blockUid || panelRow.name !== params.panelName ||
          panelRow.designation !== 'LAB.MUT.001' || panelRow.readIssues.length ||
          !near(panelRow.size.x, params.width) || !near(panelRow.size.y, params.height) ||
          !near(panelRow.size.z, 16) ||
          panelRow.position.x !== 0 || panelRow.position.y !== 0 || panelRow.position.z !== 0 ||
          panelRow.panel.material !== material || panelRow.panel.thickness !== 16 ||
          panelRow.panel.bent !== false || panelRow.panel.contourElements !== 4 ||
          panelRow.panel.edgeTreatments !== 0 || panelRow.panel.cuts !== 0 ||
          panelRow.panel.plastics !== 0) throw new Error('Postcondition failed.');

      // Once commit is attempted, its failure may mean an unknown outcome.
      committing = true;
      historyOperations.CommitCurrentChanges('BAZIS Lab: create panel in block');
      if (JSON.stringify(projection()) !== JSON.stringify(after)) throw new Error('Commit readback changed.');
      invalidateContext();
      const info = dispatch('model', {});
      committedProjection = JSON.stringify(after);
      committedContext = info.modelContext;
      return { modelContext: info.modelContext, blockUid, panel: panelRow, saved: false };
    } catch {
      invalidateContext();
      if (!committing && started && before) {
        try {
          historyOperations.RevertCurrentChanges();
          if (JSON.stringify(projection()) === JSON.stringify(before)) {
            throw new BridgeError(409, 'WRITE_ROLLED_BACK',
              'Creation failed; tested model projection restored. Session consumed. Prepare a new session.');
          }
        } catch (error) {
          if (error instanceof BridgeError && error.code === 'WRITE_ROLLED_BACK') throw error;
        }
      }
      throw new BridgeError(500, 'WRITE_OUTCOME_UNKNOWN',
        'Write outcome uncertain. Stop and inspect the scratch model; do not retry.');
    }
  }

  function saveAuthorized() {
    return preflightPassed && localGrant.scope === 'create-panel-in-block-and-save' &&
      writeAttempted && committedProjection !== null && !saveAttempted &&
      Date.now() < localGrant.expiresAt;
  }

  function saveDenied() {
    throw new BridgeError(403, 'SAVE_NOT_AUTHORIZED',
      'A separate local save grant and verified creation in this session are required. Do not retry an uncertain save.');
  }

  function assertCanonical(filename) {
    for (let cursor = filename; ; cursor = path.win32.dirname(cursor)) {
      if (fs.lstatSync(cursor).isSymbolicLink()) throw new Error('Link in save path.');
      if (path.win32.dirname(cursor) === cursor) break;
    }
    if (fs.realpathSync(filename).toLowerCase() !== filename.toLowerCase()) {
      throw new Error('Noncanonical save path.');
    }
  }

  function outputDigest(filename) {
    assertCanonical(filename);
    const stat = fs.statSync(filename);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size < 4 || stat.size > 64 * 1024 * 1024) {
      throw new Error('Invalid B3D output.');
    }
    const bytes = fs.readFileSync(filename);
    if (bytes.length !== stat.size || bytes.subarray(0, 4).toString('ascii') !== 'BZ85') {
      throw new Error('Invalid B3D header or size.');
    }
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (sha256 === fixtureSha256) throw new Error('Unexpected unchanged fixture output.');
    return { bytes: bytes.length, sha256 };
  }

  function saveLabModel(params) {
    if (!saveAuthorized()) saveDenied();
    const p = path.win32;
    const run = p.dirname(localGrant.filename);
    const marker = p.join(run, 'save-attempted');
    try {
      if (!verifyLocalGrant(false) || params.modelContext !== committedContext ||
          JSON.stringify(projection()) !== committedProjection || fs.existsSync(marker)) {
        throw new Error('Save precondition changed.');
      }
      assertCanonical(consumedPath);
      const stat = fs.statSync(consumedPath);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size !== 0) throw new Error('Invalid creation marker.');
    } catch {
      saveAttempted = true;
      saveDenied();
    }

    // Consume this separate permission before the native saver. No retries or
    // cleanup on uncertainty; incomplete output remains in the private run dir.
    saveAttempted = true;
    try {
      const fd = fs.openSync(marker, 'wx');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      const dir = fs.mkdtempSync(p.join(run, 'mcp-export-'));
      assertCanonical(dir);
      if (p.dirname(dir).toLowerCase() !== run.toLowerCase() ||
          !/^mcp-export-[A-Za-z0-9]{6}$/.test(p.basename(dir))) throw new Error('Invalid output directory.');
      const pending = p.join(dir, 'pending.b3d');
      const output = p.join(dir, 'result.b3d');
      if (fs.existsSync(pending) || fs.existsSync(output)) throw new Error('Output already exists.');
      modelIOOperations.SaveModelToFile(pending);
      const digest = outputDigest(pending);
      // Verify original bytes and the committed projection before publication.
      // Expiry applies at admission; a native call cannot be interrupted safely.
      assertCanonical(localGrant.filename);
      const sourceStat = fs.statSync(localGrant.filename);
      if (!sourceStat.isFile() || sourceStat.nlink !== 1 || sourceStat.size !== 31158 ||
          crypto.createHash('sha256').update(fs.readFileSync(localGrant.filename)).digest('hex') !== fixtureSha256 ||
          currentFileData.filename.toLowerCase() !== localGrant.filename.toLowerCase() ||
          JSON.stringify(projection()) !== committedProjection) throw new Error('Save changed source or model.');
      // Exclusive hard-link publication refuses an existing destination; remove
      // the staging link only after publication. Requires a supporting filesystem.
      fs.linkSync(pending, output);
      fs.unlinkSync(pending);
      const published = outputDigest(output);
      if (published.bytes !== digest.bytes || published.sha256 !== digest.sha256) {
        throw new Error('Published bytes changed.');
      }
      return { modelContext: params.modelContext, saved: true,
        relativePath: p.basename(dir) + '/result.b3d', ...published, reopenRequired: true };
    } catch {
      invalidateContext();
      throw new BridgeError(500, 'SAVE_OUTCOME_UNKNOWN',
        'Save outcome uncertain. Inspect the private laboratory output; do not retry.');
    }
  }

  let cabinetContext = null;
  function buildPreparedCabinet() {
    if (!cabinetRuntime?.canBuild()) mutationDenied();
    try {
      const r = cabinetRuntime.buildPrepared();
      invalidateContext();
      cabinetContext = dispatch('model',{}).modelContext;
      return {modelContext:cabinetContext,blockUid:r.blockUid,objects:r.objects,panelCount:r.panelCount,
        bandsApplied:r.bandsApplied,totalBandLengthMm:r.totalBandLengthMm,
        nativeCalculatedHoles:r.nativeCalculatedHoles,saved:false};
    } catch {
      invalidateContext(); cabinetContext=null;
      throw new BridgeError(500,'WRITE_OUTCOME_UNKNOWN','Inspect private cabinet reports; do not retry.');
    }
  }
  function savePreparedCabinet(params) {
    if (!cabinetRuntime?.canSave() || params.modelContext !== cabinetContext) saveDenied();
    try {
      const r = cabinetRuntime.savePrepared();
      return {modelContext:cabinetContext,saved:true,relativePath:r.relativePath,bytes:r.bytes,
        sha256:r.sha256,reopenRequired:true};
    } catch {
      invalidateContext(); cabinetContext=null;
      throw new BridgeError(500,'SAVE_OUTCOME_UNKNOWN','Inspect private cabinet reports; do not retry.');
    }
  }

  function dispatch(method, params) {
    if(hostConfig&&!hostConfig.canDispatch())throw new BridgeError(503,'WORKER_NOT_IDLE','Controller readiness not acknowledged.');
    if (method === 'ping') return { ready: true };
    if(['productWorker','planProduct','submitProduct','planProject','submitProject','productJob','shutdownProductWorker'].includes(method)){
      if(!productWorker)throw new BridgeError(403,'WORKER_NOT_AUTHORIZED','No locally authorized product worker.');
      return productWorker.dispatch(method,params);
    }
    if(productWorker&&!['environment','shutdown'].includes(method))
      throw new BridgeError(403,'WORKER_SCOPE','Dedicated product worker; ordinary model operations are unavailable.');
    if(productWorker&&method==='shutdown')return productWorker.dispatch('shutdownProductWorker',{});
    if (method === 'createPanelInBlock' && (!preflightPassed || writeAttempted)) mutationDenied();
    if (method === 'saveLabModel' && !saveAuthorized()) saveDenied();
    if (method === 'buildPreparedCabinet' && !cabinetRuntime?.canBuild()) mutationDenied();
    if (method === 'savePreparedCabinet' && !cabinetRuntime?.canSave()) saveDenied();
    if (method === 'environment') return {
      bridge: '0.1.0', protocol: version, api, node: process.version,
      platform: process.platform, arch: process.arch,
      readOnly: !productWorker && (!preflightPassed || writeAttempted || Date.now() >= localGrant.expiresAt) &&
        !saveAuthorized() && !cabinetRuntime?.canBuild() && !cabinetRuntime?.canSave()
    };
    if (method === 'shutdown') return { stopping: true };

    // Native observation: currentFileData can stay scoped to the launch document
    // when the operator attempts to switch GUI documents. Never assume GUI focus.
    const model = currentFileData.model;
    if (!model) {
      invalidateContext();
      throw new BridgeError(409, 'NO_MODEL', 'No model available in the BAZIS script context.');
    }

    // Hash the full filename and ordered exposed tree metadata. A change in the
    // observed structure invalidates the previous context, even after switching back.
    // This is NOT a native document identity or a complete geometry revision.
    const offset = params.offset ?? 0;
    const limit = params.limit ?? 25;
    const selected = [];
    let total = 0;
    let filename;
    let rootObjects;
    let fingerprint;
    try {
      filename = currentFileData.filename;
      if (typeof filename !== 'string') throw new Error('Invalid native filename.');
      rootObjects = count(model);
      const hash = crypto.createHash('sha256');
      hash.update(JSON.stringify([filename, rootObjects]) + '\n');
      const seen = new Set();
      for (const entry of walk(model)) {
        const kind = classify(entry.object, entry.isList);
        const summary = describe(entry, kind, false);
        if (seen.has(entry.uid)) throw new Error('Duplicate native UID.');
        seen.add(entry.uid);
        hash.update(JSON.stringify(summary) + '\n');
        if (method === 'model') continue;
        if (method === 'object' && entry.uid !== params.uid) continue;
        if (method === 'panels' && kind !== 'panel') continue;
        if (total >= offset && selected.length < limit) selected.push({ entry, kind, summary });
        total++;
      }
      fingerprint = hash.digest('hex');
    } catch (error) {
      invalidateContext();
      throw error;
    }
    if (fingerprint !== observedFingerprint) {
      observedFingerprint = fingerprint;
      observedContext = crypto.randomBytes(32).toString('hex');
    }
    const modelContext = observedContext;
    if (method === 'model') {
      return { filename: clip(path.win32.basename(filename)), rootObjects, modelContext };
    }
    if (params.modelContext !== modelContext) {
      throw new BridgeError(409, 'MODEL_CONTEXT_CHANGED',
        'Script model context changed. Get fresh model info and restart the inspection.');
    }

    if (method === 'buildPreparedCabinet') return buildPreparedCabinet();
    if (method === 'savePreparedCabinet') return savePreparedCabinet(params);
    if (method === 'createPanelInBlock') return createPanelInBlock(params);
    if (method === 'saveLabModel') return saveLabModel(params);
    if (method === 'object') {
      if (!selected.length) throw new BridgeError(404, 'OBJECT_NOT_FOUND', 'UID not found.');
      const { entry, kind } = selected[0];
      return { ...describe(entry, kind, true), modelContext };
    }
    const items = selected.map(({ entry, kind, summary }) =>
      method === 'tree' ? summary : describe(entry, kind, true));
    return { modelContext, offset, total,
      nextOffset: offset + items.length < total ? offset + items.length : null, items };
  }

  function send(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close' });
    res.end(body);
  }

  function fail(res, status, code, message) {
    send(res, status, { version, ok: false, error: { code, message } });
  }

  let stopping = false;
  const server = http.createServer({ maxHeaderSize: 4096, headersTimeout: 5000,
    requestTimeout: 5000, connectionsCheckingInterval: 1000 }, (req, res) => {
    res.on('error', () => req.destroy());
    if (stopping) return fail(res, 503, 'STOPPING', 'Bridge is stopping.');
    const supplied = Buffer.from(req.headers.authorization || '');
    if (supplied.length !== auth.length || !crypto.timingSafeEqual(supplied, auth)) {
      return fail(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    }
    if (req.url !== '/rpc' || req.method !== 'POST') {
      return fail(res, 404, 'NOT_FOUND', 'Use POST /rpc.');
    }
    if (req.headers['content-type'] !== 'application/json') {
      return fail(res, 415, 'INVALID_CONTENT_TYPE', 'Expected application/json.');
    }
    if (Number(req.headers['content-length']) > maxBody) {
      return fail(res, 413, 'REQUEST_TOO_LARGE', 'Request exceeds 4096 bytes.');
    }

    let size = 0;
    let rejected = false;
    const chunks = [];
    const timer = setTimeout(() => {
      if (rejected) return;
      rejected = true;
      fail(res, 408, 'REQUEST_TIMEOUT', 'Request body deadline exceeded.');
    }, 4000);
    res.once('close', () => clearTimeout(timer));
    req.on('error', () => clearTimeout(timer));
    req.on('data', chunk => {
      if (rejected) return;
      size += chunk.length;
      if (size > maxBody) {
        rejected = true;
        fail(res, 413, 'REQUEST_TOO_LARGE', 'Request exceeds 4096 bytes.');
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => {
      clearTimeout(timer);
      if (rejected) return;
      if (stopping) return fail(res, 503, 'STOPPING', 'Bridge is stopping.');
      try {
        let request;
        try {
          request = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
        } catch {
          throw new BridgeError(400, 'INVALID_JSON', 'Expected valid UTF-8 JSON.');
        }
        const { method, params } = validate(request);
        // Keep this synchronous. Native wrappers exist only inside this request.
        const result = dispatch(method, params);
        send(res, 200, { version, ok: true, result });
        if (method === 'shutdown' || method === 'shutdownProductWorker') {
          stopping = true;
          server.close(() => {
            delete globalThis[instance];
            if(hostConfig)hostConfig.onClosed(productWorker);
            else execution.CancelExecution();
          });
          const drain = setTimeout(() => server.closeAllConnections(), 5500);
          server.once('close', () => clearTimeout(drain));
        }
      } catch (error) {
        if (error instanceof BridgeError) fail(res, error.status, error.code, error.message);
        else fail(res, 500, 'NATIVE_ERROR', 'A BAZIS API read failed.');
      }
    });
  });
  server.maxConnections = 16;
  server.setTimeout(6000, socket => socket.destroy());
  server.once('error', error => {
    delete globalThis[instance];
    console.error(error.code === 'EADDRINUSE' ? 'BAZIS bridge port already in use.' : 'BAZIS bridge listen failed.');
    if(hostConfig)hostConfig.onError(error);
    else execution.CancelExecution();
  });
  // Local host-only revocation. Never call successful onClosed/reuse on abort.
  function abort(){
    if(stopping)return;
    stopping=true;
    server.close(()=>{delete globalThis[instance];});
    server.closeAllConnections();
  }
  if(hostConfig)hostConfig.onAbortReady(abort);
  globalThis[instance] = productWorker ? Symbol.for('bazis-mcp.product-worker') : true;
  if(!hostConfig)execution.ContinueExecution();
  server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
    if (preflightPassed) console.log('Local write-lab preflight passed; one compound creation attempt authorized.');
    if (preflightPassed && localGrant.scope === 'create-panel-in-block-and-save') console.log('One separate save attempt authorized after verified creation.');
    console.log('BAZIS bridge ready at 127.0.0.1:18765');
    if(stopping)return;
    if(hostConfig)hostConfig.onReady();
  });
}
startBazisBridge();
