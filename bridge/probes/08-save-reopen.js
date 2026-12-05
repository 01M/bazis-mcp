/* Independent, operator-run save probe for the exact first native MCP result.
 * Stop HTTP bridge, keep successful synthetic document open and unedited.
 * No MCP save endpoint; never use on customer files.
 */
(() => {
  'use strict';
  const fs = require('fs');
  const path = require('path').win32;
  const crypto = require('crypto');
  const fixture = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
  const material = 'МДФ тестовый 16 мм\rLAB-MDF16';
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }
  function same(a, b) { return a.toLowerCase() === b.toLowerCase(); }
  function inspectPath(filename) {
    for (let cursor = filename; ; cursor = path.dirname(cursor)) {
      check(!fs.lstatSync(cursor).isSymbolicLink(), 'Path contains a link.');
      if (path.dirname(cursor) === cursor) break;
    }
    check(same(fs.realpathSync(filename), filename), 'Unexpected canonical path.');
  }
  function digest(filename) {
    const stat = fs.statSync(filename);
    check(stat.isFile() && stat.nlink === 1 && stat.size > 0 &&
      stat.size <= 64 * 1024 * 1024, 'Unexpected file.');
    const bytes = fs.readFileSync(filename);
    return { bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      magic: bytes.subarray(0, 4).toString('ascii') };
  }
  function v(obj) { return [obj.x, obj.y, obj.z]; }
  function scan(model) {
    const rows = [];
    function walk(list, parent) {
      for (let i = 0; i < list.Count; i++) {
        const obj = list.Objects[i];
        const row = { uid: String(obj.UID), parent, name: obj.Name,
          list: Boolean(obj.List),
          kind: objectTypeChecker.ObjectIsPanel(obj) ? 'panel' :
            objectTypeChecker.ObjectIsBlock(obj) ? 'block' :
              objectTypeChecker.ObjectIsLimits(obj) ? 'frame' : 'other' };
        if (row.kind === 'panel') row.panel = {
          designation: obj.Designation, material: obj.MaterialName, thickness: obj.Thickness,
          size: v(obj.GSize), position: v(obj.Position), min: v(obj.GabMin), max: v(obj.GabMax),
          contour: obj.Contour.Count, cuts: obj.Cuts.Count, edges: obj.Butts.Count,
          plastics: obj.Plastics.Count, bent: obj.Bent, texture: obj.TextureOrientation
        };
        rows.push(row);
        check(rows.length <= 5, 'Unexpected object count.');
        if (row.list) walk(obj, row.uid);
      }
    }
    walk(model, null);
    return rows;
  }
  function exactPanel(row, name, designation, size, plastics, owner) {
    check(row && row.kind === 'panel' && row.parent === owner &&
      row.name === name && !row.list, 'Unexpected panel identity.');
    const p = row.panel;
    check(p.designation === designation && p.material === material && p.thickness === 16 &&
      JSON.stringify(p.size) === JSON.stringify(size) &&
      JSON.stringify(p.position) === '[0,0,0]' &&
      JSON.stringify(p.min) === '[0,0,0]' &&
      JSON.stringify(p.max) === JSON.stringify(size) &&
      p.contour === 4 && p.cuts === 0 && p.edges === 0 && p.plastics === plastics &&
      p.bent === false && p.texture === 0, 'Unexpected panel projection.');
  }

  let attempted = false;
  try {
    check(apiVersion.GetRealScriptApiVersion() === 9, 'Wrong Script API.');
    const filename = currentFileData.filename;
    const lab = path.join(process.env.LOCALAPPDATA || '', 'BazisMcpLab');
    check(typeof filename === 'string' && path.isAbsolute(lab) &&
      path.basename(filename).toLowerCase() === 'model.b3d', 'Wrong source model.');
    const run = path.dirname(filename);
    check(same(path.dirname(run), lab) && /^write-[a-f0-9]{32}$/i.test(path.basename(run)),
      'Wrong laboratory directory.');
    inspectPath(filename);
    const before = digest(filename);
    check(before.bytes === 31158 && before.sha256 === fixture, 'Source fixture changed.');
    const marker = path.join(run, 'write-attempted');
    inspectPath(marker);
    const markerStat = fs.statSync(marker);
    check(markerStat.isFile() && markerStat.nlink === 1 && markerStat.size === 0, 'Invalid consumption marker.');
    const model = currentFileData.model;
    check(model && model.Count === 3, 'Expected committed model.');
    const rows = scan(model);
    check(rows.length === 5 && new Set(rows.map(r => r.uid)).size === 5, 'Wrong tree.');
    const byId = id => rows.find(r => r.uid === id);
    const frame = byId('105'), first = byId('106'), second = byId('108');
    check(frame && frame.kind === 'frame' && frame.parent === null &&
      first && first.kind === 'block' && first.parent === null && first.name === 'BAZIS Lab' &&
      second && second.kind === 'block' && second.parent === null && second.name === 'MCP First Block',
      'Wrong root objects.');
    exactPanel(byId('107'), 'Тестовая панель', 'LAB.01.001', [600,400,16.5], 1, '106');
    exactPanel(byId('109'), 'MCP First Panel', 'LAB.MUT.001', [800,450,16], 0, '108');

    // Reserve a new directory, never pass an existing file to the native saver.
    // The marker makes even an uncertain save attempt non-repeatable for this probe.
    const saveMarker = path.join(run, 'save-probe-attempted');
    const fd = fs.openSync(saveMarker, 'wx');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    attempted = true;
    const outputDir = fs.mkdtempSync(path.join(run, 'save-probe-'));
    inspectPath(outputDir);
    const output = path.join(outputDir, 'result.b3d');
    check(!fs.existsSync(output), 'Output already exists.');
    console.log('[SAVE DESTINATION]', output);
    modelIOOperations.SaveModelToFile(output);
    inspectPath(output);
    const result = digest(output);
    check(result.magic === 'BZ85' && result.sha256 !== fixture, 'Unexpected output bytes.');
    const unchanged = digest(filename).sha256 === fixture;
    console.log('[SOURCE UNCHANGED]', unchanged);
    check(unchanged, 'Source hash changed.');
    console.log('[SAVED]', JSON.stringify(result));
    console.log('[CURRENT FILENAME AFTER SAVE]', currentFileData.filename);
    console.log('[REOPEN REQUIRED]');
  } catch (error) {
    console.error(attempted ? '[SAVE OUTCOME UNCERTAIN]' : '[PRECONDITION FAILED]', error.message);
  } finally {
    if (attempted) execution.CancelExecution();
  }
})();
