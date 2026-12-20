import { SaxesParser } from 'saxes';

function vector(v) {
  if (!Array.isArray(v) || v.length !== 3 || ![0, 1, 2].every(i => Number.isFinite(v[i]))) {
    throw new TypeError('Expected three finite coordinates');
  }
  return v;
}

function clip(poly, axis, plane, sign) {
  const result = [];
  let a = poly.at(-1);
  for (const b of poly) {
    const da = sign * (a[axis] - plane);
    const db = sign * (b[axis] - plane);
    if ((da < 0) !== (db < 0)) {
      result.push(a.map((x, i) => i === axis ? plane : x + (b[i] - x) * da / (da - db)));
    }
    if (db >= 0) result.push(b);
    a = b;
  }
  return result;
}

// Clip to a rectangular panel in one common frame (mm). A finite cylinder is
// convex, so all vertices of the clipped polygon must fit in the SAME bore.
export function meshPanelCollisions(vertices, { min, max, holes = [] }) {
  vector(min);
  vector(max);
  if (min.some((x, i) => x >= max[i]) || !Array.isArray(vertices) ||
      !vertices.length || vertices.length % 3 || !Array.isArray(holes)) {
    throw new RangeError('Invalid panel or triangle list');
  }
  const contains = holes.map(({ entry, axis, d, t }) => {
    vector(entry);
    const length = Math.hypot(...vector(axis));
    if (!(length > 0 && d > 0 && t > 0 && [length, d, t].every(Number.isFinite))) {
      throw new RangeError('Invalid bore');
    }
    const unit = axis.map(x => x / length);
    return point => {
      const offset = point.map((x, i) => x - entry[i]);
      const depth = offset.reduce((sum, x, i) => sum + x * unit[i], 0);
      return depth >= 0 && depth <= t &&
        Math.hypot(...offset.map((x, i) => x - depth * unit[i])) <= d / 2;
    };
  });

  const hits = [];
  for (let i = 0; i < vertices.length; i += 3) {
    let poly = [vector(vertices[i]), vector(vertices[i + 1]), vector(vertices[i + 2])];
    for (let k = 0; k < 3 && poly.length; k++) {
      poly = clip(poly, k, min[k], 1);
      poly = clip(poly, k, max[k], -1);
    }
    // A polygon confined to a boundary plane only touches the stock.
    if (!poly.length || min.some((x, k) =>
      poly.every(p => p[k] === x) || poly.every(p => p[k] === max[k]))) continue;
    if (!contains.some(inside => poly.every(inside))) hits.push(i / 3);
  }
  return hits;
}

const fields = new Set(['ТипОбъекта', 'Код', 'Наименование', 'Позиция', 'Количество',
  'Ширина', 'Ширина_готовой_детали']);

function number(value) {
  if (!/^\d+(?:[.,]\d+)?$/.test(value)) throw new Error('Invalid XML dimension or quantity');
  const n = Number(value.replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error('Non-finite XML number');
  return n;
}

// Read only direct item fields. Expand quantities after parsing so child lists
// may precede the parent's quantity. Never merge across products.
function products(xml) {
  if (typeof xml !== 'string') throw new TypeError('Expected XML text');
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
  parser.write(xml).close();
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
