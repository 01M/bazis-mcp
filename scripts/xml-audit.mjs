import { SaxesParser } from 'saxes';

const fields = new Set(['ТипОбъекта', 'Код', 'Наименование', 'Позиция', 'Количество',
  'Ширина', 'Ширина_готовой_детали']);

function number(value) {
  if (typeof value !== 'string' || !/^\d+(?:[.,]\d+)?$/.test(value)) {
    throw new Error('Invalid XML dimension or quantity');
  }
  const n = Number(value.replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error('Non-finite XML number');
  return n;
}

// Read only direct item fields. Expand quantities after parsing so child lists
// may precede the parent's quantity. Never merge across products.
function products(xml) {
  if (typeof xml !== 'string') throw new TypeError('Expected XML text');
  const source = xml.replace(/^\uFEFF/, '');
  const parser = new SaxesParser();
  const stack = [], result = [];
  parser.on('doctype', () => { throw new Error('Unexpected XML doctype'); });
  parser.on('opentag', ({ name }) => {
    const parent = stack.at(-1);
    const node = { name, text: '' };
    if (name === 'Изделие' && parent?.name === 'Проект') {
      node.items = [];
      result.push(node.items);
    } else if (name === 'СписокЭлементов' && parent?.items) {
      node.list = parent.items;
    } else if (parent?.list) {
      node.items = [];
      node.row = {};
      parent.list.push(node);
    }
    stack.push(node);
  });
  const append = s => { if (fields.has(stack.at(-1)?.name)) stack.at(-1).text += s; };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    const { name, text } = stack.pop();
    const row = stack.at(-1)?.row;
    if (row && fields.has(name)) {
      if (Object.hasOwn(row, name)) throw new Error('Duplicate XML field');
      row[name] = text.trim();
    }
  });
  parser.write(source).close();
  if (!result.length || result.some(items => !items.length)) throw new Error('Missing product items');
  return result;
}

// Provide a shared identity for differently labelled representations.
// Matches are review candidates only. No quantities are removed.
export function auditSpecificationXml(xml, identity = item => item.code || item.name) {
  const zeroWidth = [], possibleDuplicates = [];
  for (const [product, items] of products(xml).entries()) {
    const groups = new Map();
    function visit(nodes, multiplier) {
      for (const { row, items: children } of nodes) {
        const quantity = multiplier * number(row.Количество);
        if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('Invalid item quantity');
        const type = row.ТипОбъекта;
        if (!type) throw new Error('Missing item type');
        if (type === 'Профиль' || type === 'Фурнитура') {
          const item = { product, type, position: row.Позиция, name: row.Наименование,
            code: row.Код, quantity };
          if (type === 'Профиль') {
            item.width = number(row.Ширина_готовой_детали ?? row.Ширина);
            if (item.width === 0) zeroWidth.push(item);
          }
          const key = identity(item);
          if (key && key !== '-Отв.') {
            if (!groups.has(key)) groups.set(key, { key, profiles: [], fittings: [] });
            const group = groups.get(key);
            (type === 'Профиль' ? group.profiles : group.fittings).push(item);
          }
        }
        visit(children, quantity);
      }
    }
    visit(items, 1);
    for (const g of groups.values()) {
      if (g.profiles.length && g.fittings.length) possibleDuplicates.push(g);
    }
  }
  return { zeroWidth, possibleDuplicates };
}
