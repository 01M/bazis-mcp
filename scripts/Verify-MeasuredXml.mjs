// Parse a real BAZIS specification XML export (UTF-8 with optional BOM) and
// independently verify panels, cut sizes, bands, veneers, local bores, hardware
// and double-counting against a compiled measured-draft recipe.json.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SaxesParser } from 'saxes';
import { auditSpecificationXml } from './xml-audit.mjs';
import { verifyMeasuredXmlAgainstRecipe } from './measured-xml-verify.mjs';

function parseNum(raw) {
  const n = Number(String(raw ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

export function parseMeasuredBazisXml(xmlText) {
  if (typeof xmlText !== 'string' || !xmlText.trim()) {
    throw new TypeError('Expected non-empty BAZIS XML text');
  }
  const clean = xmlText.replace(/^\uFEFF/, '');
  const audit = auditSpecificationXml(clean);
  const parser = new SaxesParser();
  const stack = [];
  const objStack = [];
  const allObjects = [];
  let curEdge = null;
  let curHole = null;
  let curPlastic = null;
  let curGroove = null;
  let text = '';

  parser.on('opentag', tag => {
    stack.push(tag.name);
    text = '';
    if (tag.name === 'Объект') {
      const obj = { fields: {}, mat: {}, bands: [], holes: [], plastics: [], grooves: [], edgeSlot: null };
      objStack.push(obj);
      allObjects.push(obj);
    } else if (/^СписокКромок[1-4]$/.test(tag.name) && objStack.length) {
      objStack[objStack.length - 1].edgeSlot = tag.name;
    } else if (tag.name === 'Кромка' && objStack.length && objStack[objStack.length - 1].edgeSlot) {
      curEdge = { slot: objStack[objStack.length - 1].edgeSlot };
    } else if (tag.name === 'Отверстие' && objStack.length && stack[stack.length - 2] === 'Отверстия') {
      curHole = {};
    } else if (tag.name === 'ОблицовкаПласти' && objStack.length) {
      curPlastic = {};
    } else if (tag.name === 'Паз' && objStack.length && stack[stack.length - 2] === 'СписокПазов') {
      curGroove = {};
    }
  });

  parser.on('text', t => { text += t; });

  parser.on('closetag', tag => {
    const val = text.trim();
    const cur = objStack[objStack.length - 1] ?? null;
    if (curHole) {
      if (tag.name === 'Отверстие') {
        cur.holes.push({
          x: parseNum(curHole['ПозицияX']),
          y: parseNum(curHole['ПозицияY']),
          z: parseNum(curHole['ПозицияZ']),
          d: parseNum(curHole['Диаметр']),
          t: parseNum(curHole['Глубина']),
          type: curHole['Тип'] ?? '',
          dx: parseNum(curHole['НаправлениеX']),
          dy: parseNum(curHole['НаправлениеY']),
          dz: parseNum(curHole['НаправлениеZ'])
        });
        curHole = null;
      } else {
        curHole[tag.name] = val;
      }
    } else if (curEdge) {
      if (tag.name === 'Кромка') {
        cur.bands.push({
          slot: curEdge.slot,
          material: curEdge['Наименование'] ?? '',
          lengthMm: parseNum(curEdge['ДлинаБезСвеса'] || curEdge['Длина']),
          widthMm: parseNum(curEdge['Ширина']),
          thicknessMm: parseNum(curEdge['Толщина']),
          clipPanel: curEdge['Подрезать'] === 'Y',
          sign: curEdge['Обозначение'] ?? ''
        });
        curEdge = null;
      } else {
        curEdge[tag.name] = val;
      }
    } else if (curPlastic) {
      if (tag.name === 'ОблицовкаПласти') {
        cur.plastics.push({
          material: curPlastic['Наименование'] ?? '',
          thicknessMm: parseNum(curPlastic['Толщина']),
          side: curPlastic['Сторона'] ?? ''
        });
        curPlastic = null;
      } else {
        curPlastic[tag.name] = val;
      }
    } else if (curGroove) {
      if (tag.name === 'Паз') {
        cur.grooves.push({
          type: curGroove['Тип'] ?? '',
          name: curGroove['Название'] ?? '',
          sign: curGroove['Обозначение'] ?? '',
          quantity: parseNum(curGroove['Количество'] || '1'),
          lengthMm: parseNum(curGroove['Длина']),
          widthMm: curGroove['Ширина']?.trim() ? parseNum(curGroove['Ширина']) : NaN,
          depthMm: curGroove['Глубина']?.trim() ? parseNum(curGroove['Глубина']) : NaN
        });
        curGroove = null;
      } else {
        curGroove[tag.name] = val;
      }
    } else if (/^СписокКромок[1-4]$/.test(tag.name) && cur) {
      cur.edgeSlot = null;
    } else if (cur && stack[stack.length - 2] === 'Объект' && val) {
      cur.fields[tag.name] = val;
    } else if (cur && stack[stack.length - 2] === 'ОсновнойМатериал' && val) {
      cur.mat[tag.name] = val;
    }

    stack.pop();
    if (tag.name === 'Объект') objStack.pop();
    text = '';
  });

  parser.write(clean).close();

  const panels = [];
  const hardware = [];
  for (const o of allObjects) {
    const type = o.fields['ТипОбъекта'] ?? '';
    if (type === 'Панель') {
      panels.push({
        name: o.fields['Наименование'] ?? '',
        position: o.fields['Позиция'] ?? '',
        designation: o.fields['Обозначение'] ?? '',
        quantity: Number(o.fields['Количество'] ?? 1),
        material: o.mat['Наименование'] ?? '',
        finishedLengthMm: parseNum(o.fields['Длина_готовой_детали'] ?? o.fields['Длина']),
        finishedWidthMm: parseNum(o.fields['Ширина_готовой_детали'] ?? o.fields['Ширина']),
        cutLengthMm: parseNum(o.fields['Длина_детали_без_облицовки'] ?? o.fields['Длина']),
        cutWidthMm: parseNum(o.fields['Ширина_детали_без_облицовки'] ?? o.fields['Ширина']),
        thicknessMm: parseNum(o.fields['ОбщаяТолщина'] ?? o.fields['Толщина']),
        bands: o.bands,
        plastics: o.plastics,
        holes: o.holes,
        grooves: o.grooves
      });
    } else if (type && (o.fields['Наименование'] || o.fields['Код'] || o.mat['Код'])) {
      hardware.push({
        type,
        position: o.fields['Позиция'] ?? '',
        name: o.fields['Наименование'] ?? '',
        code: o.fields['Код'] || o.mat['Код'] || '',
        quantity: Number(o.fields['Количество'] ?? 1)
      });
    }
  }

  return { panels, hardware, audit };
}

function runCli(argv) {
  let recipePath = null;
  let xmlPath = null;
  let receiptPath = null;
  let failOnZeroWidthProfiles = false;

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error('Missing value for ' + flag);
      return argv[++i];
    };
    if (flag === '--recipe') recipePath = next();
    else if (flag === '--xml') xmlPath = next();
    else if (flag === '--receipt') receiptPath = next();
    else if (flag === '--strict-zero-width') failOnZeroWidthProfiles = true;
    else throw new Error('Unknown argument: ' + flag);
  }
  if (!recipePath || !xmlPath) {
    throw new Error('Usage: node scripts/Verify-MeasuredXml.mjs --recipe <RECIPE_JSON> --xml <BAZIS_XML> [--receipt <RECEIPT_JSON>] [--strict-zero-width]');
  }

  const recipe = JSON.parse(fs.readFileSync(path.resolve(recipePath), 'utf8').replace(/^\uFEFF/, ''));
  const receipt = receiptPath ? JSON.parse(fs.readFileSync(path.resolve(receiptPath), 'utf8').replace(/^\uFEFF/, '')) : null;
  const parsed = parseMeasuredBazisXml(fs.readFileSync(path.resolve(xmlPath), 'utf8'));
  const verdict = verifyMeasuredXmlAgainstRecipe(recipe, parsed, { receipt, failOnZeroWidthProfiles });
  console.log(JSON.stringify(verdict, null, 2));
  if (!verdict.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli(process.argv.slice(2));
}
