/* Open and run this entire file in the BAZIS script editor. */
(() => {
  'use strict';

  const http = require('http');
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const crypto = require('crypto');

  // The operator's preparation script replaces this marker in a private runtime
  // copy only. Never expose a remote method that sets or refreshes it.
  const localGrant = null; // BAZIS_LOCAL_GRANT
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
      case 'object':
        if (keys.length !== 2 || !validContext(params.modelContext) || typeof params.uid !== 'string' ||
            !/^-?\d{1,20}$/.test(params.uid)) invalid();
        break;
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

  // Preflight only: successful verification does not enable mutation in v3.
  function verifyLocalGrant() {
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
      localGrant.scope === 'create-pair-preview' &&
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

  let preflightPassed = false;
  try {
    preflightPassed = verifyLocalGrant();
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

  function dispatch(method, params) {
    if (method === 'ping') return { ready: true };
    if (method === 'environment') return {
      bridge: '0.1.0', protocol: version, api, node: process.version,
      platform: process.platform, arch: process.arch, readOnly: true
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
        if (method === 'shutdown') {
          stopping = true;
          server.close(() => {
            delete globalThis[instance];
            execution.CancelExecution();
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
    execution.CancelExecution();
  });
  globalThis[instance] = true;
  execution.ContinueExecution();
  server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
    if (preflightPassed) console.log('Local write-lab preflight passed; mutations remain disabled.');
    console.log('BAZIS bridge ready at 127.0.0.1:18765');
  });
})();
