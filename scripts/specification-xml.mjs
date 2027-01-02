// SAX events only. Retain the native item hierarchy and the fields used for
// comparison, not a second XML document or an expanded copy of each quantity.
const scalar = new Set([
  'ТипОбъекта', 'Позиция', 'Обозначение', 'Наименование', 'Код', 'Количество',
  'ID', 'ЕдИзм', 'ЕдИзмСМодели', 'Имя', 'Значение',
  'Длина', 'Ширина', 'Толщина', 'ОбщаяТолщина', 'Длина_готовой_детали', 'Ширина_готовой_детали',
  'Длина_детали_без_облицовки', 'Ширина_детали_без_облицовки', 'ДлинаБезСвеса', 'Подрезать',
  'ОриентацияТекстуры', 'Прямоугольная', 'Название', 'Тип', 'Глубина', 'Диаметр',
  'ПозицияX', 'ПозицияY', 'ПозицияZ', 'НаправлениеX', 'НаправлениеY', 'НаправлениеZ'
]);
// A container's element name is independent of its declared ТипОбъекта.
const itemTags = new Set(['Объект', 'Блок', 'Сборка']);
const groups = new Map([
  ['ПользовательскиеСвойства', 'Свойство'],
  ['СписокКромок1', 'Кромка'], ['СписокКромок2', 'Кромка'],
  ['СписокКромок3', 'Кромка'], ['СписокКромок4', 'Кромка'],
  ['ОблицовкаПласти1', 'Пласть'], ['ОблицовкаПласти2', 'Пласть'],
  ['Отверстия', 'Отверстие'], ['СписокПазов', 'Паз']
]);
const panelOperations = [...groups.keys()].filter(name => name !== 'ПользовательскиеСвойства');

export function parseNum(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const text = raw.trim();
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(text)) return NaN;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

const wholeCount = /^\d+(?:[.,]0+)?$/;
function quantityOf(raw) {
  const n = parseNum(raw);
  if (!Number.isSafeInteger(n) || n <= 0 || !wholeCount.test(raw))
    throw new Error('Invalid XML quantity');
  return n;
}

function materialQuantity(material) {
  const raw = material?.Количество;
  if (raw === undefined) return;
  // Do not round a fractional piece count into a valid integer.
  const unit = material.ЕдИзм || material.ЕдИзмСМодели;
  const pieces = unit === 'шт' || (unit === '_' && material.ЕдИзмСМодели === 'шт');
  if (pieces && !wholeCount.test(raw)) return NaN;
  return parseNum(raw);
}

function panel(row) {
  const bands = [], plastics = [];
  for (const slot of ['СписокКромок1', 'СписокКромок2', 'СписокКромок3', 'СписокКромок4']) {
    for (const b of row[slot] ?? []) {
      bands.push({
        slot, material: b.Наименование ?? '', code: b.Код ?? '', sign: b.Обозначение ?? '',
        lengthMm: parseNum(b.ДлинаБезСвеса ?? b.Длина), widthMm: parseNum(b.Ширина),
        thicknessMm: parseNum(b.Толщина),
        clipPanel: b.Подрезать === 'Y' ? true : b.Подрезать === 'N' ? false : undefined
      });
    }
  }
  // A layer is per panel, independent of the row and ancestor quantities.
  for (const [side, tag] of ['ОблицовкаПласти1', 'ОблицовкаПласти2'].entries()) {
    for (const [layerIndex, p] of (row[tag] ?? []).entries()) {
      plastics.push({
        side, layerIndex, material: p.Наименование ?? '', code: p.Код ?? '',
        thicknessMm: parseNum(p.Толщина), texture: p.ОриентацияТекстуры ?? '',
        quantity: quantityOf(p.Количество ?? '1')
      });
    }
  }
  return {
    objectCode: row.Код, containerTag: row.containerTag,
    hasDesignation: Object.hasOwn(row, 'Обозначение'),
    designation: row.Обозначение ?? '',
    material: row.ОсновнойМатериал?.Наименование ?? '',
    materialCode: row.ОсновнойМатериал?.Код ?? '',
    rectangular: row.Прямоугольная,
    rawLengthMm: row.Длина === undefined ? undefined : parseNum(row.Длина),
    rawWidthMm: row.Ширина === undefined ? undefined : parseNum(row.Ширина),
    rawThicknessMm: row.Толщина === undefined ? undefined : parseNum(row.Толщина),
    materialThicknessMm: row.ОсновнойМатериал?.Толщина === undefined ? undefined : parseNum(row.ОсновнойМатериал.Толщина),
    finishedLengthMm: parseNum(row.Длина_готовой_детали ?? row.Длина),
    finishedWidthMm: parseNum(row.Ширина_готовой_детали ?? row.Ширина),
    cutLengthMm: parseNum(row.Длина_детали_без_облицовки ?? row.Длина),
    cutWidthMm: parseNum(row.Ширина_детали_без_облицовки ?? row.Ширина),
    thicknessMm: parseNum(row.ОбщаяТолщина ?? row.Толщина),
    bands, plastics,
    holes: (row.Отверстия ?? []).map(h => ({
      x: parseNum(h.ПозицияX), y: parseNum(h.ПозицияY), z: parseNum(h.ПозицияZ),
      dx: parseNum(h.НаправлениеX), dy: parseNum(h.НаправлениеY), dz: parseNum(h.НаправлениеZ),
      type: h.Тип ?? '', d: parseNum(h.Диаметр),
      t: h.Глубина === undefined ? undefined : parseNum(h.Глубина)
    })),
    grooves: (row.СписокПазов ?? []).map(g => ({
      type: g.Тип ?? '', name: g.Название ?? '', sign: g.Обозначение ?? '',
      quantity: quantityOf(g.Количество ?? '1'),
      lengthMm: parseNum(g.Длина), widthMm: parseNum(g.Ширина), depthMm: parseNum(g.Глубина)
    }))
  };
}

function setField(fields, key, value) {
  if (Object.hasOwn(fields, key)) throw new Error('Duplicate XML field or group: ' + key);
  fields[key] = value;
  return value;
}

export function specificationReader({ measured = false, identity = item => item.code || item.name } = {}) {
  const stack = [], products = [];

  function opentag({ name }) {
    const parent = stack.at(-1);
    const node = { name };
    if (stack.length >= 96) throw new Error('XML hierarchy too deep');
    if (parent?.text !== undefined) throw new Error('Nested XML scalar or unsupported edge group');
    if (name === 'Изделие' && stack.length === 1 && parent.name === 'Проект') {
      node.product = true;
      node.fields = Object.create(null);
      products.push(node.fields);
    } else if (name === 'СписокЭлементов' && (parent?.product || parent?.item)) {
      node.items = setField(parent.fields, name, []);
    } else if (parent?.items) {
      if (measured && !itemTags.has(name)) throw new Error('Unsupported XML item');
      node.item = true;
      node.fields = Object.create(null);
      if (measured) node.fields.containerTag = name === 'Объект' ? false : name;
      parent.items.push(node.fields);
    } else if (measured && parent?.item && name === 'ОсновнойМатериал') {
      node.fields = setField(parent.fields, name, Object.create(null));
    } else if (measured && parent?.item && groups.has(name)) {
      node.entries = setField(parent.fields, name, []);
    } else if (parent?.entries) {
      if (name !== groups.get(parent.name)) throw new Error('Unsupported XML list entry');
      node.fields = Object.create(null);
      parent.entries.push(node.fields);
    } else if (measured && parent?.item && /^СписокКромок_?СМЧертеж$/.test(name)) {
      // Some exports contain an empty "СМЧертеж" list. Any data needs review.
      setField(parent.fields, name, true);
      node.text = '';
      node.unsupported = true;
    } else if (parent?.fields && scalar.has(name)) {
      node.text = '';
    } else if (measured && (itemTags.has(name) || /^(ОблицовкаПласти|СписокКромок)/.test(name) ||
        ['Изделие', 'ОсновнойМатериал', 'ТипОбъекта', 'СписокЭлементов', 'Пласть', 'Кромка',
          'Отверстие', 'Паз', 'Отверстия', 'СписокПазов'].includes(name))) {
      throw new Error('Unsupported XML hierarchy: ' + name);
    }
    stack.push(node);
  }

  function append(text) {
    const current = stack.at(-1);
    if (current?.text !== undefined) current.text += text;
    else if ((current?.entries || current?.items) && text.trim()) throw new Error('Unexpected XML list text');
  }

  function closetag() {
    const node = stack.pop();
    if (node.unsupported) {
      if (node.text.trim()) throw new Error('Unsupported XML edge list');
    } else if (node.text !== undefined) setField(stack.at(-1).fields, node.name, node.text.trim());
  }

  // Quantity can follow its child list. Walk only after the parent has closed,
  // applying the same multiplier to the measured rows and duplicate audit.
  function finish() {
    if (stack.length || !products.length || products.some(p => !p.СписокЭлементов?.length))
      throw new Error('Missing product items');
    if (measured && products.length !== 1) throw new Error('Expected one XML product');
    const zeroWidth = [], possibleDuplicates = [], panels = [], hardware = [];
    let productQuantity = null;
    for (const [product, data] of products.entries()) {
      if (measured && data.Количество !== undefined) {
        productQuantity = quantityOf(data.Количество);
        if (productQuantity !== 1) throw new Error('Expected one XML product instance');
      }
      const byArticle = new Map();
      function visit(rows, parentMultiplier, parentPath) {
        for (const [index, row] of rows.entries()) {
          const ownQuantity = quantityOf(row.Количество);
          const quantity = parentMultiplier * ownQuantity;
          if (!Number.isSafeInteger(quantity)) throw new Error('Invalid expanded XML quantity');
          const type = row.ТипОбъекта;
          if (!type) throw new Error('Missing item type');
          const path = [...parentPath, index];
          const children = row.СписокЭлементов ?? [];
          const material = row.ОсновнойМатериал;
          const code = row.Код || material?.Код;
          let widthMm;
          if (type === 'Фурнитура' || type === 'Профиль') {
            const item = { product, type, position: row.Позиция, name: row.Наименование, code, quantity };
            if (type === 'Профиль') {
              widthMm = parseNum(row.Ширина_готовой_детали ?? row.Ширина);
              if (!Number.isFinite(widthMm) || widthMm < 0) throw new Error('Invalid XML profile width');
              item.width = widthMm;
              if (widthMm === 0) zeroWidth.push(item);
            }
            const key = identity(item);
            if (key && key !== '-Отв.') {
              if (!byArticle.has(key)) byArticle.set(key, { key, profiles: [], fittings: [] });
              const group = byArticle.get(key);
              (type === 'Профиль' ? group.profiles : group.fittings).push(item);
            }
          }
          if (measured) {
            const item = { type, path, ownQuantity, parentMultiplier, quantity, hasChildren: children.length > 0,
              name: row.Наименование ?? '', position: row.Позиция ?? '' };
            for (const prop of row.ПользовательскиеСвойства ?? []) {
              if (prop.Имя === 'bazis-mcp.measured.identity') setField(item, 'identity', prop.Значение);
            }
            if (type === 'Панель') panels.push({ ...item, ...panel(row) });
            // The main material is a parallel accounting record. Its quantity
            // shares the object's ancestor multiplier, never the object's count.
            else hardware.push({ ...item, code: code ?? '', widthMm, containerTag:row.containerTag,
              hasPanelOperations:panelOperations.some(name => row[name]?.length),
              objectCode:row.Код, unit:row.ЕдИзм, materialId:material?.ID,
              materialCode:material?.Код, materialName:material?.Наименование,
              materialQuantity:materialQuantity(material),
              materialUnit:material?.ЕдИзм, materialModelUnit:material?.ЕдИзмСМодели,
              hasMainMaterial: Object.hasOwn(row, 'ОсновнойМатериал') });
          }
          if (children.length) visit(children, quantity, path);
        }
      }
      visit(data.СписокЭлементов, 1, [product]);
      for (const group of byArticle.values()) {
        if (group.profiles.length && group.fittings.length) possibleDuplicates.push(group);
      }
    }
    return { panels, hardware, productQuantity, audit: { zeroWidth, possibleDuplicates } };
  }

  return { opentag, text: append, cdata: append, closetag, finish,
    doctype() { throw new Error('Unexpected XML doctype'); } };
}
