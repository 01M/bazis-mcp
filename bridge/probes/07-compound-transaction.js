/* Run ONLY on a fresh lifecycle scratch copy, with the normal bridge stopped.
 * BAZIS 2026.12.3 / Script API 9. No save or export.
 */
(() => {
  'use strict';
  const fs = require('fs');
  const path = require('path').win32;
  const filename = currentFileData.filename;
  const lab = path.join(process.env.LOCALAPPDATA, 'BazisMcpLab');
  if (apiVersion.GetRealScriptApiVersion() !== 9 ||
      typeof filename !== 'string' ||
      path.dirname(filename).toLowerCase() !== lab.toLowerCase() ||
      !/^lifecycle-[a-f0-9]{32}\.b3d$/i.test(path.basename(filename)) ||
      fs.lstatSync(filename).isSymbolicLink() ||
      path.dirname(fs.realpathSync(filename)).toLowerCase() !==
        fs.realpathSync(lab).toLowerCase()) {
    throw new Error('Not an authorized laboratory model.');
  }

  function assert(value, message) {
    if (!value) throw new Error(message);
  }

  function snapshot() {
    const rows = [];
    function walk(list, parentUid) {
      for (let i = 0; i < list.Count; i++) {
        const obj = list.Objects[i];
        const row = { uid: String(obj.UID), parentUid, name: obj.Name,
          designation: obj.Designation, isList: Boolean(obj.List) };
        if (objectTypeChecker.ObjectIsPanel(obj)) {
          row.panel = {
            material: obj.MaterialName, thickness: obj.Thickness,
            size: [obj.GSize.x, obj.GSize.y, obj.GSize.z],
            position: [obj.Position.x, obj.Position.y, obj.Position.z],
            contour: obj.Contour.Count, cuts: obj.Cuts.Count,
            butts: obj.Butts.Count, plastics: obj.Plastics.Count
          };
        }
        rows.push(row);
        assert(rows.length <= 8, 'Unexpected number of objects.');
        if (row.isList) walk(obj, row.uid);
      }
    }
    walk(currentFileData.model, null);
    return rows;
  }

  function createPair(name) {
    const block = objects3d.NewBlock(name, currentFileData.model);
    const panel = objects3d.NewPanel(320, 200, objects3d.PanelOrientation.front, block);
    panel.Name = name + ' panel';
    panel.Designation = 'LAB.MUT.001';
    panel.Build();
    const rows = snapshot();
    const b = rows.find(row => row.uid === String(block.UID));
    const p = rows.find(row => row.uid === String(panel.UID));
    assert(rows.length === 5 && b && p && p.parentUid === b.uid &&
      b.parentUid === null && b.isList && p.name === name + ' panel' &&
      p.designation === 'LAB.MUT.001' && p.panel &&
      p.panel.size.every((n, i) => Math.abs(n - [320, 200, 16][i]) < 0.001) &&
      p.panel.thickness === 16 && p.panel.material === 'МДФ тестовый 16 мм\rLAB-MDF16' &&
      p.panel.contour === 4 && p.panel.cuts === 0 && p.panel.plastics === 0 &&
      p.panel.butts === 0, 'Created pair failed readback.');
    return { blockUid: b.uid, panelUid: p.uid, panel: p.panel };
  }

  // Verify a fresh baseline before keeping the script alive.
  const baseline = snapshot();
  const original = baseline.find(row => row.panel);
  assert(baseline.length === 3 && currentFileData.model.Count === 2 &&
    baseline.filter(row => row.panel).length === 1 &&
    original.name === 'Тестовая панель' && original.designation === 'LAB.01.001' &&
    original.panel.material === 'МДФ тестовый 16 мм\rLAB-MDF16' &&
    original.panel.thickness === 16 &&
    JSON.stringify(original.panel.size) === '[600,400,16.5]',
    'Expected fresh synthetic baseline; do not use a dirty model.');
  const baselineJson = JSON.stringify(baseline);
  const injected = new Error('Intentional failure after compound creation');

  execution.ContinueExecution();
  setTimeout(() => {
    try {
      assert(currentFileData.filename === filename &&
        JSON.stringify(snapshot()) === baselineJson, 'Baseline changed before callback.');
      // Active material is runtime/application state; not assumed to be reverted.
      materialData.SetupActiveMaterial(original.panel.material, 16, 0);
      try {
        const created = createPair('ROLLBACK_PAIR');
        console.log('[CREATED BEFORE FAILURE]', JSON.stringify(created));
        throw injected;
      } catch (error) {
        historyOperations.RevertCurrentChanges();
        const restored = JSON.stringify(snapshot()) === baselineJson;
        console.log('[COMPOUND ROLLBACK]', restored);
        assert(restored, 'Compound rollback failed.');
        if (error !== injected) throw error;
      }
      const committed = createPair('COMMITTED_PAIR');
      historyOperations.CommitCurrentChanges('BAZIS Lab: compound creation');
      console.log('[COMMITTED PAIR]', JSON.stringify(committed));
      console.log('[AFTER COMMIT COUNT]', snapshot().length);
      console.log('[CANCELLING WITHOUT SAVE]');
    } catch (error) {
      console.error('[ERROR]', error.message);
    } finally {
      execution.CancelExecution();
    }
  }, 50);
})();
