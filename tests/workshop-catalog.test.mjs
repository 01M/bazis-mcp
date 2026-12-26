import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import {
  MATERIAL_CATALOG_SCHEMA_VERSION,
  parseFdbMaterialStrings,
  parseMaterialXmlExport,
  splitMaterialSpec,
  validateMaterialCatalog,
  validateRecipeMaterialsAgainstCatalog
} from '../scripts/workshop-catalog.mjs';
import { compileMeasuredDraftRecipe } from '../scripts/measured-draft-plan.mjs';

function makeSyntheticCarcassPlan({
  widthMm = 600,
  heightMm = 800,
  depthMm = 380,
  panelThicknessMm = 16
} = {}) {
  const t = panelThicknessMm;
  const placements = [
    {
      panelId: 'side-left',
      faceSizeMm: [depthMm, heightMm, t],
      ownerOriginMm: [t, 0, 0],
      localX: [0, 0, 1],
      localY: [0, 1, 0],
      localZ: [-1, 0, 0],
      worldMinMm: [0, 0, 0],
      worldMaxMm: [t, heightMm, depthMm],
      frontPlaneZ: 0
    },
    {
      panelId: 'side-right',
      faceSizeMm: [depthMm, heightMm, t],
      ownerOriginMm: [widthMm, 0, 0],
      localX: [0, 0, 1],
      localY: [0, 1, 0],
      localZ: [-1, 0, 0],
      worldMinMm: [widthMm - t, 0, 0],
      worldMaxMm: [widthMm, heightMm, depthMm],
      frontPlaneZ: 0
    },
    {
      panelId: 'bottom',
      faceSizeMm: [widthMm - 2 * t, depthMm, t],
      ownerOriginMm: [t, 0, depthMm],
      localX: [1, 0, 0],
      localY: [0, 0, -1],
      localZ: [0, 1, 0],
      worldMinMm: [t, 0, 0],
      worldMaxMm: [widthMm - t, t, depthMm],
      frontPlaneZ: 0
    },
    {
      panelId: 'top',
      faceSizeMm: [widthMm - 2 * t, depthMm, t],
      ownerOriginMm: [t, heightMm - t, depthMm],
      localX: [1, 0, 0],
      localY: [0, 0, -1],
      localZ: [0, 1, 0],
      worldMinMm: [t, heightMm - t, 0],
      worldMaxMm: [widthMm - t, heightMm, depthMm],
      frontPlaneZ: 0
    }
  ];
  return {
    source: 'synthetic workshop catalog test',
    width: widthMm,
    height: heightMm,
    depth: depthMm,
    transfer: [{
      id: 'a/b',
      spec: { widthMm, heightMm, depthMm, panelThicknessMm, shelfCount: 0 },
      layout: { blockOriginMm: [0, 0, 0], placements }
    }]
  };
}

test('parseFdbMaterialStrings and parseMaterialXmlExport parse Cyrillic materials, sheet sizes, veneers and enamel markers', () => {
  const syntheticFdb = Buffer.from([
    '\0\0МДФ 16 мм эмаль\0\0',
    'МДФ 22 мм эмаль\0',
    'МДФ Egger шлифованная МВ 2800х2070х16 мм\0',
    'Кромка ПВХ, 19/2 мм, Белый Премиум, W1\0',
    'Кромка Эмаль\0',
    'Шпон дуб 0,5 мм GL10% (образец №1)\0',
    'Кожа 1 мм\0',
    'Шпон Дуб.jpg\0',
    'Пластиковая накладка для завесы 801\0'
  ].join('\x00'), 'utf8');

  const fdbCatalog = parseFdbMaterialStrings(syntheticFdb, { sourceSha256: 'a'.repeat(64) });
  assert.equal(fdbCatalog.schemaVersion, MATERIAL_CATALOG_SCHEMA_VERSION);
  assert.equal(fdbCatalog.sourceMode, 'fdb-text-scan');
  assert.equal(fdbCatalog.sheetLimitsConfirmed, false);
  assert.equal(fdbCatalog.engineeringApproved, false);
  assert.equal(fdbCatalog.productionApproved, false);
  assert.equal(fdbCatalog.manufacturingBlankSizesVerified, false);

  const egger = fdbCatalog.materials.find(m => m.name.includes('Egger'));
  assert.deepEqual(egger, {
    name: 'МДФ Egger шлифованная МВ 2800х2070х16 мм',
    kind: 'sheet',
    thicknessMm: 16,
    lengthMm: 2800,
    widthMm: 2070
  });
  const enamelEdge = fdbCatalog.materials.find(m => m.name === 'Кромка Эмаль');
  assert.deepEqual(enamelEdge, {
    name: 'Кромка Эмаль',
    kind: 'edge',
    thicknessMm: 0,
    enamelMarker: true
  });
  const pvc = fdbCatalog.materials.find(m => m.name.includes('Белый Премиум'));
  assert.equal(pvc.kind, 'edge');
  assert.equal(pvc.thicknessMm, 2);
  assert.equal(pvc.widthMm, 19);
  const veneer = fdbCatalog.materials.find(m => m.name.startsWith('Шпон'));
  assert.equal(veneer.kind, 'veneer');
  assert.equal(veneer.thicknessMm, 0.5);
  assert.equal(fdbCatalog.materials.some(m => m.name.endsWith('.jpg')), false);
  assert.equal(fdbCatalog.materials.some(m => m.name.startsWith('Пластиковая накладка')), false);

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<БазаМатериалов>
  <Материал Наименование="МДФ 16 мм эмаль" Артикул="MDF-16-EM" Толщина="16" Длина="2800" Ширина="2070" />
  <Материал>
    <Наименование>Кромка ПВХ 2/19</Наименование>
    <Артикул>PVC-2-19</Артикул>
    <Толщина>2</Толщина>
    <Ширина>19</Ширина>
  </Материал>
  <Материал Наименование="Кромка Эмаль" Артикул="EM-0" Толщина="0" />
</БазаМатериалов>`;
  const xmlCatalog = parseMaterialXmlExport(xml);
  assert.equal(xmlCatalog.sourceMode, 'xml-export');
  assert.equal(xmlCatalog.materials.length, 3);
  assert.equal(xmlCatalog.materials[0].article, 'MDF-16-EM');
  assert.equal(xmlCatalog.materials[2].enamelMarker, true);
  assert.deepEqual(splitMaterialSpec('МДФ 16 мм эмаль\rэмаль'), {
    baseName: 'МДФ 16 мм эмаль',
    article: 'эмаль'
  });
});

test('validateRecipeMaterialsAgainstCatalog catches unresolved materials, thickness drift, article mismatches and enamel markers', () => {
  const catalog = {
    schemaVersion: 1,
    sourceMode: 'xml-export',
    engineeringApproved: false,
    materials: [
      { name: 'МДФ 16 мм эмаль', article: 'MDF-16', kind: 'sheet', thicknessMm: 16 },
      { name: 'МДФ 18 мм эмаль', article: 'MDF-18', kind: 'sheet', thicknessMm: 18 },
      { name: 'Шпон дуб 0,5 мм', article: 'OAK-05', kind: 'veneer', thicknessMm: 0.5 },
      { name: 'Кромка ПВХ 1 мм', article: 'PVC-1', kind: 'edge', thicknessMm: 1, widthMm: 19 },
      { name: 'Кромка Эмаль', kind: 'edge', thicknessMm: 0, enamelMarker: true }
    ]
  };
  validateMaterialCatalog(catalog);

  const { recipe } = compileMeasuredDraftRecipe(makeSyntheticCarcassPlan({ panelThicknessMm: 17 }), {
    materialName: 'МДФ 16 мм эмаль\rMDF-16',
    veneer: { frontMm: 0.5, backMm: 0.5, material: 'Шпон дуб 0,5 мм\rOAK-05' },
    frontEdgeBand: { thicknessMm: 1, material: 'Кромка ПВХ 1 мм\rPVC-1' }
  });

  const ok = validateRecipeMaterialsAgainstCatalog(recipe, catalog);
  assert.equal(ok.ok, true);
  assert.equal(ok.materialCatalogVerified, true);
  assert.equal(ok.checkedPanels, 4);
  assert.equal(ok.checkedPlastics, 8);
  assert.equal(ok.checkedBands, 4);
  assert.equal(ok.engineeringApproved, false);

  // 1. Unresolved material name
  const badName = structuredClone(recipe);
  badName.assemblies[0].panels[0].material = 'Неизвестный МДФ 16 мм';
  const r1 = validateRecipeMaterialsAgainstCatalog(badName, catalog);
  assert.equal(r1.ok, false);
  assert.ok(r1.issues.some(i => i.code === 'UNRESOLVED_MATERIAL'));

  // 2. Thickness mismatch against catalog entry
  const badThick = structuredClone(recipe);
  badThick.assemblies[0].panels[0].material = 'МДФ 18 мм эмаль\rMDF-18';
  const r2 = validateRecipeMaterialsAgainstCatalog(badThick, catalog);
  assert.equal(r2.ok, false);
  assert.ok(r2.issues.some(i => i.code === 'MATERIAL_THICKNESS_MISMATCH'));

  // 3. Article mismatch when catalog entry pins an article
  const badArt = structuredClone(recipe);
  badArt.assemblies[0].panels[0].material = 'МДФ 16 мм эмаль\rWRONG-CODE';
  const r3 = validateRecipeMaterialsAgainstCatalog(badArt, catalog);
  assert.equal(r3.ok, false);
  assert.ok(r3.issues.some(i => i.code === 'MATERIAL_ARTICLE_MISMATCH'));

  // 4. Kind mismatch (edge material assigned as panel core)
  const badKind = structuredClone(recipe);
  badKind.assemblies[0].panels[0].material = 'Кромка ПВХ 1 мм';
  const r4 = validateRecipeMaterialsAgainstCatalog(badKind, catalog);
  assert.equal(r4.ok, false);
  assert.ok(r4.issues.some(i => i.code === 'MATERIAL_KIND_MISMATCH'));

  // 5. Enamel zero-thickness edge marker cannot silently pass as real tape
  const badEnamel = structuredClone(recipe);
  badEnamel.assemblies[0].panels[0].bands[0].material = 'Кромка Эмаль';
  const r5 = validateRecipeMaterialsAgainstCatalog(badEnamel, catalog);
  assert.equal(r5.ok, false);
  assert.ok(r5.issues.some(i => i.code === 'ENAMEL_EDGE_MARKER_UNVERIFIED'));

  // 6. Zero-thickness catalog entry without enamelMarker flag must fail schema validation
  assert.throws(() => validateMaterialCatalog({
    schemaVersion: 1,
    sourceMode: 'manual',
    engineeringApproved: false,
    materials: [{ name: 'Bad Zero', kind: 'edge', thicknessMm: 0 }]
  }), /enamelMarker/);
});

test('property: workshop material catalog binding accepts exact matches and rejects single-field drift', () => {
  property('workshop-catalog-binding', 32, r => {
    const coreMm = r.pick([12, 16, 18, 19, 22, 25]);
    const veneerMm = r.pick([0, 0.5, 1]);
    const bandMm = r.pick([0.4, 1, 2]);
    const finishedMm = coreMm + 2 * veneerMm;
    const sheetName = `МДФ ${coreMm} мм тестовый`;
    const sheetArt = `ART-${coreMm}`;
    const veneerName = `Шпон ${veneerMm} мм`;
    const bandName = `Кромка ${bandMm} мм`;
    const catalog = {
      schemaVersion: 1,
      sourceMode: 'xml-export',
      engineeringApproved: false,
      materials: [
        { name: sheetName, article: sheetArt, kind: 'sheet', thicknessMm: coreMm },
        ...(veneerMm > 0 ? [{ name: veneerName, kind: 'veneer', thicknessMm: veneerMm }] : []),
        { name: bandName, kind: 'edge', thicknessMm: bandMm }
      ]
    };
    const { recipe } = compileMeasuredDraftRecipe(makeSyntheticCarcassPlan({ panelThicknessMm: finishedMm }), {
      materialName: `${sheetName}\r${sheetArt}`,
      ...(veneerMm > 0 ? { veneer: { frontMm: veneerMm, backMm: veneerMm, material: veneerName } } : {}),
      frontEdgeBand: { thicknessMm: bandMm, material: bandName }
    });
    assert.equal(validateRecipeMaterialsAgainstCatalog(recipe, catalog).ok, true);

    const drifted = structuredClone(recipe);
    switch (r.int(0, 2)) {
      case 0:
        drifted.assemblies[0].panels[0].material = `${sheetName} X\r${sheetArt}`;
        break;
      case 1:
        drifted.assemblies[0].panels[0].material = `${sheetName}\r${sheetArt}-BAD`;
        break;
      case 2:
        catalog.materials[0].thicknessMm = coreMm + 1;
        break;
    }
    assert.equal(validateRecipeMaterialsAgainstCatalog(drifted, catalog).ok, false);
  });
});
