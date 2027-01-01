// Integration tests for scripts/Verify-MeasuredXml.mjs (real saxes XML parser + UTF-8 BOM + CLI).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseMeasuredBazisXml } from '../scripts/Verify-MeasuredXml.mjs';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';

const sampleXml = `\uFEFF<?xml version="1.0" encoding="utf-8"?>
<Проект>
  <Изделие>
    <СписокЭлементов>
      <Объект>
        <ТипОбъекта>Панель</ТипОбъекта>
        <Наименование>side-left</Наименование>
        <Длина>379</Длина>
        <Ширина>450</Ширина>
        <Длина_детали_без_облицовки>379</Длина_детали_без_облицовки>
        <Ширина_детали_без_облицовки>450</Ширина_детали_без_облицовки>
        <Длина_готовой_детали>380</Длина_готовой_детали>
        <Ширина_готовой_детали>450</Ширина_готовой_детали>
        <ОбщаяТолщина>16</ОбщаяТолщина>
        <Количество>1</Количество>
        <Позиция>5</Позиция>
        <Прямоугольная>Y</Прямоугольная>
        <ОсновнойМатериал><Наименование>МДФ тестовый 16 мм</Наименование><Код>LAB-MDF16</Код><Толщина>16</Толщина></ОсновнойМатериал>
        <СписокКромок1>
          <Кромка>
            <Наименование>LAB PVC 1</Наименование>
            <Код>LAB-EDGE1</Код>
            <ДлинаБезСвеса>450</ДлинаБезСвеса>
            <Ширина>16</Ширина>
            <Толщина>1</Толщина>
            <Подрезать>Y</Подрезать>
            <Обозначение>E1</Обозначение>
          </Кромка>
        </СписокКромок1>
        <Отверстия>
          <Отверстие>
            <ПозицияX>38</ПозицияX><ПозицияY>61</ПозицияY><ПозицияZ>0</ПозицияZ>
            <Диаметр>2</Диаметр><Тип>Глухое</Тип><Глубина>10</Глубина>
            <НаправлениеX>0</НаправлениеX><НаправлениеY>0</НаправлениеY><НаправлениеZ>1</НаправлениеZ>
          </Отверстие>
        </Отверстия>
      </Объект>
      <Объект>
        <ТипОбъекта>Сборка</ТипОбъекта>
        <Наименование>MOVENTO L=350</Наименование>
        <Код>760H3500S\u00A0MOVENTO</Код>
        <ОсновнойМатериал><Наименование>MOVENTO L=350</Наименование><Код>760H3500S\u00A0MOVENTO</Код>
          <Количество>1</Количество><ЕдИзм/><ЕдИзмСМодели>шт</ЕдИзмСМодели></ОсновнойМатериал>
        <Количество>1</Количество>
      </Объект>
      <Объект>
        <ТипОбъекта>Профиль</ТипОбъекта>
        <Наименование>Профиль1</Наименование>
        <Код>T60.1125W</Код>
        <Длина>301</Длина>
        <Ширина>0</Ширина>
        <Количество>1</Количество>
      </Объект>
    </СписокЭлементов>
  </Изделие>
</Проект>`;

const sampleRecipe = {
  assemblies: [{
    id: 'r1/cab',
    blockOriginMm: [0, 0, 0],
    panels: [{
      identity: 'r1/cab/side-left',
      name: 'side-left',
      material: 'МДФ тестовый 16 мм\rLAB-MDF16',
      faceSizeMm: [380, 450, 16],
      coreThicknessMm: 16, finishedThicknessMm: 16,
      panelOriginMm: [16, 0, 20], frontPlaneZ: 20,
      localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
      bands: [{ edge: 'front', material: 'LAB PVC 1\rLAB-EDGE1', thicknessMm: 1, widthMm: 16, lengthMm: 450, clipPanel: true, sign: 'E1' }],
      plastics: []
    }]
  }],
  fittings: [{
    id: 'movento-1', assembly: 'composite', kind: 'runner',
    requiredMemberPatterns: [{ pattern: '760H3500S', count: 1 }],
    bores: [{ panelId: 'r1/cab/side-left', at: [16, 61, 58], axis: [-1, 0, 0], d: 2, t: 10, drillMode: 2 }]
  }]
};

test('parses BOM-prefixed BAZIS specification XML and verifies recipe via CLI', () => {
  const parsed = parseMeasuredBazisXml(sampleXml);
  assert.equal(parsed.panels.length, 1);
  assert.equal(parsed.panels[0].holes.length, 1);
  assert.equal(parsed.audit.zeroWidth.length, 1);
  const verdict = verifyMeasuredXmlAgainstRecipe(sampleRecipe, parsed);
  assert.equal(verdict.ok, true);
  assert.equal(verdict.edgeSideStatus, 'verified');
  assert.equal(verdict.totals.matchedPanels, 1);
  assert.equal(verdict.totals.xmlBores, 1);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bazis-xml-cli-'));
  try {
    const rPath = path.join(dir, 'recipe.json');
    const xPath = path.join(dir, 'export.xml');
    fs.writeFileSync(rPath, JSON.stringify(sampleRecipe));
    fs.writeFileSync(xPath, sampleXml);
    const out = JSON.parse(execFileSync('node', [
      'scripts/Verify-MeasuredXml.mjs', '--recipe', rPath, '--xml', xPath
    ], { encoding: 'utf8' }));
    assert.equal(out.ok, true);
    assert.equal(out.zeroWidthProfiles.length, 1);
    assert.throws(() => execFileSync('node', [
      'scripts/Verify-MeasuredXml.mjs', '--recipe', rPath, '--xml', xPath, '--strict-zero-width'
    ], { stdio: 'pipe' }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('measured SAX to verdict checks material, bores, quantities, faces, edge sides and hardware', () => {
  const verify = text => verifyMeasuredXmlAgainstRecipe(sampleRecipe,parseMeasuredBazisXml(text));
  for (const article of ['LAB-MDF16', 'LAB-EDGE1']) {
    assert.equal(verify(sampleXml.replace(article, 'foreign')).ok, false);
    assert.equal(verify(sampleXml.replace(`<Код>${article}</Код>`, '')).ok, false);
  }
  const axis = '<НаправлениеX>0</НаправлениеX>';
  for (const replacement of ['', '<НаправлениеX> </НаправлениеX>']) {
    assert.equal(verify(sampleXml.replace(axis,replacement)).ok,false);
  }
  const inBlock = quantity => sampleXml.replace('<СписокЭлементов>',
    '<СписокЭлементов><Объект><ТипОбъекта>Блок</ТипОбъекта><СписокЭлементов>')
    .replace('</СписокЭлементов>',`</СписокЭлементов><Количество>${quantity}</Количество></Объект></СписокЭлементов>`);
  assert.equal(verify(inBlock(1)).ok,true);
  const doubled = verify(inBlock(2));
  assert.equal(doubled.ok,false);
  assert.equal(doubled.totals.xmlPanels,2);
  assert.equal(doubled.hardwarePatterns[0].observedCount,2);
  const extraFace = '<ОблицовкаПласти1><Пласть><Наименование>V</Наименование><Толщина>0.6</Толщина></Пласть></ОблицовкаПласти1>';
  assert.equal(verify(sampleXml.replace('<Отверстия>',extraFace+'<Отверстия>')).ok,false);
  const moved = verify(sampleXml.replaceAll('СписокКромок1','СписокКромок3'));
  assert.equal(moved.ok,false);
  assert.equal(moved.edgeSideStatus,'mismatch');
  assert.ok(moved.issues.some(i => i.code === 'BAND_SLOT_MISMATCH'));
  assert.equal(moved.edgeSlots[0].slots.length,1);
  assert.match(moved.edgeSlots[0].slots[0],/3$/);
  const extra = '<Объект><ТипОбъекта>Фурнитура</ТипОбъекта><Код>OTHER</Код><Количество>100</Количество></Объект>';
  const surplus = verify(sampleXml.replace('</СписокЭлементов>',extra+'</СписокЭлементов>'));
  assert.equal(surplus.ok,false);
  assert.deepEqual(surplus.hardwareInventory.unexpected.map(item=>item.quantity),[100]);
});
