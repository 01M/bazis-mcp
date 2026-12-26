// Pure zero-dependency workshop material catalog parser and recipe material
// validator (runs inside source-only mutation sandboxes). Never approves
// sheet blank allowances, machine rules or engineering sign-off.

export const MATERIAL_CATALOG_SCHEMA_VERSION = 1;

// Stock gauges are declared nominal sizes, not native coordinate observations.
const EPS = 0;
const VALID_SOURCE_MODES = new Set(['fdb-text-scan', 'xml-export', 'manual']);
const VALID_KINDS = new Set(['sheet', 'edge', 'veneer', 'finish', 'hardware']);
const SHEET_COMPATIBLE_KINDS = new Set(['sheet', 'finish']);
const LAYER_COMPATIBLE_KINDS = new Set(['sheet', 'veneer', 'finish']);

function check(ok, message) {
  if (!ok) throw new Error('Workshop catalog: ' + message);
}

function cleanText(raw) {
  return String(raw ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function splitMaterialSpec(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Workshop catalog: empty material string');
  }
  const parts = raw.split(/\r\n?|\n/);
  check(parts.length<=2 && !raw.includes('\0'), 'invalid material specification');
  const baseName = cleanText(parts[0]);
  const article = parts.length > 1 ? cleanText(parts.slice(1).join(' ')) : '';
  check(baseName.length > 0, 'empty base material name');
  return {
    baseName,
    article: article.length > 0 ? article : null
  };
}

export function validateMaterialCatalog(catalog) {
  check(catalog && typeof catalog === 'object' && !Array.isArray(catalog), 'expected catalog object');
  check(catalog.schemaVersion === MATERIAL_CATALOG_SCHEMA_VERSION, 'unsupported schemaVersion');
  check(VALID_SOURCE_MODES.has(catalog.sourceMode), 'unsupported sourceMode');
  check(catalog.engineeringApproved === false, 'catalog cannot pre-claim engineeringApproved');
  check(Array.isArray(catalog.materials) && catalog.materials.length > 0 && catalog.materials.length <= 10000,
    'expected non-empty materials list');

  const seen = new Set();
  for (const m of catalog.materials) {
    check(m && typeof m === 'object' && !Array.isArray(m), 'invalid material entry');
    check(typeof m.name === 'string' && m.name.trim().length > 0 && m.name.length <= 256 && !/[\r\n\0]/.test(m.name),
      'invalid material name');
    if (m.article !== undefined && m.article !== null) {
      check(typeof m.article === 'string' && m.article.trim().length > 0 && m.article.length <= 128 &&
        !/[\r\n\0]/.test(m.article), 'invalid material article');
    }
    check(VALID_KINDS.has(m.kind), 'invalid material kind on ' + m.name);
    if (m.enamelMarker !== undefined) {
      check(typeof m.enamelMarker === 'boolean', 'invalid enamelMarker flag');
    }
    if (m.thicknessInferred !== undefined) {
      check(typeof m.thicknessInferred === 'boolean', 'invalid thicknessInferred flag');
    }
    if (m.thicknessMm !== undefined && m.thicknessMm !== null) {
      check(typeof m.thicknessMm === 'number' && Number.isFinite(m.thicknessMm) &&
        m.thicknessMm >= 0 && m.thicknessMm <= 200, 'invalid thicknessMm on ' + m.name);
      if (m.thicknessMm === 0) {
        check(m.enamelMarker === true, 'zero thicknessMm allowed only on enamelMarker entries');
      }
    }
    for (const dimKey of ['widthMm', 'lengthMm']) {
      if (m[dimKey] !== undefined && m[dimKey] !== null) {
        check(typeof m[dimKey] === 'number' && Number.isFinite(m[dimKey]) &&
          m[dimKey] > 0 && m[dimKey] <= 10000, `invalid ${dimKey} on ${m.name}`);
      }
    }
    const key = cleanText(m.name).toLowerCase() + '\0' + cleanText(m.article ?? '').toLowerCase();
    check(!seen.has(key), 'duplicate material catalog entry: ' + m.name);
    seen.add(key);
  }
  return true;
}

function parseNumber(text) {
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function inferMaterialMetadata(name) {
  const lower = name.toLowerCase();
  if (/^кромка(?=$|[\s,.\-_/])/i.test(name)) {
    const enamelMarker = /эмаль/i.test(lower);
    if (enamelMarker) {
      return { kind: 'edge', thicknessMm: 0, enamelMarker: true };
    }
    // Patterns: "19/0,4 мм", "19/2 мм", "0,4/19", "2/19", "0,5 мм", "0,5"
    let thicknessMm = null;
    let widthMm = null;
    const slashMatch = name.match(/(?:^|[\s,(])(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)(?=$|[\s,.)])/);
    if (slashMatch) {
      const a = parseNumber(slashMatch[1]);
      const b = parseNumber(slashMatch[2]);
      if (a !== null && b !== null) {
        if (a <= 5 && b >= 10) { thicknessMm = a; widthMm = b; }
        else if (b <= 5 && a >= 10) { widthMm = a; thicknessMm = b; }
      }
    }
    if (thicknessMm === null) {
      const tMatch = name.match(/(?:^|[\s,\-_])(\d+(?:[.,]\d+)?)\s*(?:мм(?=$|[\s,.)])|$)/i);
      const t = tMatch ? parseNumber(tMatch[1]) : null;
      if (t !== null && t > 0 && t <= 5) thicknessMm = t;
    }
    return {
      kind: 'edge',
      ...(thicknessMm !== null ? { thicknessMm } : {}),
      ...(widthMm !== null ? { widthMm } : {})
    };
  }
  if (/^(шпон|кожа)(?=$|[\s,.\-_/])/i.test(name)) {
    const tMatch = name.match(/(?:^|[\s,\-_])(\d+(?:[.,]\d+)?)\s*(?:мм(?=$|[\s,.)])|$)/i);
    const t = tMatch ? parseNumber(tMatch[1]) : null;
    return {
      kind: /^шпон(?=$|[\s,.\-_/])/i.test(name) ? 'veneer' : 'finish',
      ...(t !== null && t > 0 && t <= 10 ? { thicknessMm: t } : {})
    };
  }
  if (/^(пластик|эмаль)(?=$|[\s,.\-_/])/i.test(name)) {
    const tMatch = name.match(/(?:^|[\s,\-_])(\d+(?:[.,]\d+)?)\s*мм(?=$|[\s,.)])/i);
    const t = tMatch ? parseNumber(tMatch[1]) : null;
    return {
      kind: 'finish',
      ...(t !== null && t > 0 && t <= 20 ? { thicknessMm: t } : {})
    };
  }
  // Sheet materials: МДФ, ЛДСП, ДСП, ХДФ, Фанера, Массив, Стекло, Зеркало
  let lengthMm = null;
  let widthMm = null;
  let thicknessMm = null;
  const dim3 = name.match(/(?:^|[\s,(])(\d{3,4})\s*[xх×]\s*(\d{3,4})\s*[xх×]\s*(\d+(?:[.,]\d+)?)(?=$|[\s,.)м])/i);
  if (dim3) {
    lengthMm = parseNumber(dim3[1]);
    widthMm = parseNumber(dim3[2]);
    thicknessMm = parseNumber(dim3[3]);
  } else {
    const tMatch = name.match(/(?:^|[\s,\-_])(\d+(?:[.,]\d+)?)\s*мм(?=$|[\s,.)])/i) ??
      name.match(/^(?:ДСП|ЛДСП|МДФ|ХДФ|Фанера|Стекло|Зеркало)[\s,\-_]+(?:[А-Яа-яЁё]+\s+)?(\d+(?:[.,]\d+)?)(?=$|[\s,.)])/i);
    const t = tMatch ? parseNumber(tMatch[1]) : null;
    if (t !== null && t > 0 && t <= 100) thicknessMm = t;
  }
  return {
    kind: 'sheet',
    ...(thicknessMm !== null ? { thicknessMm } : {}),
    ...(lengthMm !== null ? { lengthMm } : {}),
    ...(widthMm !== null ? { widthMm } : {})
  };
}

// Read-only UTF-8 text extraction for Firebird 2.5 ODS 11.2 BAZIS material DBs.
// Explicit sourceMode='fdb-text-scan' records that sheet stock limits and prices
// were not read via SQL and require workshop confirmation.
export function parseFdbMaterialStrings(input, options = {}) {
  const text = typeof input === 'string'
    ? input
    : new TextDecoder('utf-8', { fatal: false }).decode(input);
  const runs = text.match(/[А-Яа-яЁёA-Za-z0-9№][А-Яа-яЁёA-Za-z0-9 .,()/+\-×х№_"'%°=:;\u00a0]{3,140}/g) ?? [];
  const prefixRe = /^(МДФ|ЛДСП|ДСП|ХДФ|Фанера|Шпон|Кожа|Кромка|Пластик|Стекло|Зеркало|Массив|Эмаль)(?=$|[\s,.\-_/])/i;
  const excludeRe = /\.(bmp|jpg|jpeg|png|tga|dds|f3d|fr3d)$/i;
  const excludeHardwareRe = /^Пластиковая накладка|^Стеклоочиститель/i;

  const byKey = new Map();
  for (const raw of runs) {
    const name = cleanText(raw);
    if (name.length < 4 || !prefixRe.test(name) || excludeRe.test(name) || excludeHardwareRe.test(name)) {
      continue;
    }
    const key = name.toLowerCase();
    if (byKey.has(key)) continue;
    const meta = inferMaterialMetadata(name);
    byKey.set(key, { name, ...meta });
  }
  const materials = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  check(materials.length > 0, 'no materials recognized in FDB text scan');
  const catalog = {
    schemaVersion: MATERIAL_CATALOG_SCHEMA_VERSION,
    sourceMode: 'fdb-text-scan',
    ...(options.sourceSha256 ? { sourceSha256: options.sourceSha256 } : {}),
    sheetLimitsConfirmed: false,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    materials
  };
  validateMaterialCatalog(catalog);
  return catalog;
}

function decodeXmlEntities(s) {
  return String(s ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function parseMaterialXmlExport(xmlText, options = {}) {
  check(typeof xmlText === 'string' && xmlText.trim().length > 0, 'empty XML material export');
  const materials = [];
  const seen = new Set();
  const blockRe = /<(?:Материал|Material)(?=[\s/>])([^>]*?)\/>|<(?:Материал|Material)(?=[\s>])([^>]*)>([\s\S]*?)<\/(?:Материал|Material)>/gi;
  let match;
  while ((match = blockRe.exec(xmlText)) !== null) {
    const attrs = match[1] ?? match[2] ?? '';
    const body = match[3] ?? '';
    const readField = (...names) => {
      const values = new Set();
      for (const n of names) {
        const attrRe = new RegExp(`(?:^|\\s)${n}\\s*=\\s*"([^"]*)"`, 'gi');
        const tagRe = new RegExp(`<${n}(?=[\\s>])[^>]*>([\\s\\S]*?)<\\/${n}>`, 'gi');
        for (const [,value] of attrs.matchAll(attrRe)) if (value.trim()) values.add(decodeXmlEntities(value).trim());
        for (const [,value] of body.matchAll(tagRe)) if (value.trim()) values.add(decodeXmlEntities(value).trim());
      }
      check(values.size <= 1, 'conflicting XML material fields: ' + names[0]);
      return values.values().next().value ?? '';
    };
    const rawName = readField('Наименование', 'Name', 'Название');
    if (!rawName) continue;
    const { baseName, article: embeddedArticle } = splitMaterialSpec(rawName);
    const explicitArticle = cleanText(readField('Артикул', 'Article', 'Код'));
    check(!explicitArticle || !embeddedArticle || explicitArticle === embeddedArticle,
      'conflicting material articles in XML');
    const article = explicitArticle || embeddedArticle;
    const thickText = readField('Толщина', 'Thickness');
    const rawThick = parseNumber(thickText);
    check(!thickText || (rawThick !== null && rawThick >= 0), 'invalid material thickness in XML');
    const rawWidth = parseNumber(readField('Ширина', 'Width'));
    const rawLength = parseNumber(readField('Длина', 'Length'));
    const inferred = inferMaterialMetadata(baseName);
    const key = baseName.toLowerCase() + '\0' + (article ?? '').toLowerCase();
    check(!seen.has(key), 'duplicate material catalog entry in XML: ' + baseName);
    seen.add(key);
    const enamelMarker = inferred.enamelMarker === true || (inferred.kind === 'edge' && rawThick === 0);
    materials.push({
      name: baseName,
      ...(article ? { article } : {}),
      kind: inferred.kind,
      ...(enamelMarker ? { enamelMarker: true, thicknessMm: 0 } :
        rawThick !== null ? { thicknessMm: rawThick } :
        inferred.thicknessMm !== undefined ? { thicknessMm: inferred.thicknessMm, thicknessInferred: true } : {}),
      ...(rawWidth !== null && rawWidth > 0 ? { widthMm: rawWidth } :
        inferred.widthMm !== undefined ? { widthMm: inferred.widthMm } : {}),
      ...(rawLength !== null && rawLength > 0 ? { lengthMm: rawLength } :
        inferred.lengthMm !== undefined ? { lengthMm: inferred.lengthMm } : {})
    });
  }
  check(materials.length > 0, 'no material entries found in XML export');
  const catalog = {
    schemaVersion: MATERIAL_CATALOG_SCHEMA_VERSION,
    sourceMode: 'xml-export',
    ...(options.sourceSha256 ? { sourceSha256: options.sourceSha256 } : {}),
    sheetLimitsConfirmed: false,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    materials
  };
  validateMaterialCatalog(catalog);
  return catalog;
}

export function validateRecipeMaterialsAgainstCatalog(recipe, catalog) {
  check(recipe && Array.isArray(recipe.assemblies), 'expected compiled measured-draft recipe');
  validateMaterialCatalog(catalog);

  const byBase = new Map();
  for (const m of catalog.materials) {
    const k = cleanText(m.name).toLowerCase();
    const list = byBase.get(k) ?? [];
    list.push(m);
    byBase.set(k, list);
  }

  const issues = [];
  const provisionalMatches = [];
  let checkedPanels = 0;
  let checkedPlastics = 0;
  let checkedBands = 0;

  function resolve(rawMaterial, targetId, expectedThicknessMm, allowedKinds, isEdge) {
    if (!Number.isFinite(expectedThicknessMm) || expectedThicknessMm <= 0) {
      issues.push({code:'INVALID_RECIPE_THICKNESS',targetId,material:rawMaterial});
      return null;
    }
    let parsed;
    try {
      parsed = splitMaterialSpec(rawMaterial);
    } catch {
      issues.push({ code: 'UNRESOLVED_MATERIAL', targetId, material: String(rawMaterial ?? '') });
      return null;
    }
    const candidates = byBase.get(parsed.baseName.toLowerCase()) ?? [];
    if (candidates.length === 0) {
      issues.push({ code: 'UNRESOLVED_MATERIAL', targetId, material: parsed.baseName, article: parsed.article });
      return null;
    }
    let matched = null;
    if (parsed.article) {
      const exactArticle = candidates.find(
        c => c.article && cleanText(c.article).toLowerCase() === parsed.article.toLowerCase()
      );
      if (exactArticle) {
        matched = exactArticle;
      } else {
        const generic = candidates.find(c => !c.article);
        if (generic && candidates.length === 1) {
          matched = generic;
        } else {
          issues.push({
            code: 'MATERIAL_ARTICLE_MISMATCH',
            targetId,
            material: parsed.baseName,
            expectedArticle: parsed.article,
            catalogArticles: candidates.map(c => c.article)
          });
          return null;
        }
      }
    } else {
      const compatible = candidates.filter(c => allowedKinds.has(c.kind));
      if (compatible.length > 1) {
        issues.push({code:'AMBIGUOUS_MATERIAL',targetId,material:parsed.baseName,
          catalogArticles:compatible.map(c=>c.article??null)});
        return null;
      }
      matched = compatible[0] ?? candidates[0];
    }

    if (!allowedKinds.has(matched.kind)) {
      issues.push({
        code: 'MATERIAL_KIND_MISMATCH',
        targetId,
        material: parsed.baseName,
        catalogKind: matched.kind
      });
      return matched;
    }

    if (isEdge && (matched.enamelMarker === true || expectedThicknessMm <= 0)) {
      issues.push({
        code: 'ENAMEL_EDGE_MARKER_UNVERIFIED',
        targetId,
        material: parsed.baseName,
        message: 'Zero-thickness or enamel marker edge cannot be substituted for banded tape width without shop confirmation'
      });
      return matched;
    }

    if (matched.thicknessMm !== undefined && matched.thicknessMm !== null) {
      if (Math.abs(matched.thicknessMm - expectedThicknessMm) > EPS) {
        issues.push({
          code: 'MATERIAL_THICKNESS_MISMATCH',
          targetId,
          material: parsed.baseName,
          catalogThicknessMm: matched.thicknessMm,
          recipeThicknessMm: expectedThicknessMm
        });
        return null;
      }
    }
    // Keep an unambiguous draft match useful even when the data cannot
    // establish the stock article or gauge. Never upgrade an inferred value.
    const reasons = [];
    if (!parsed.article) reasons.push('RECIPE_ARTICLE_MISSING');
    if (!matched.article) reasons.push('CATALOG_ARTICLE_MISSING');
    if (matched.thicknessMm == null) reasons.push('CATALOG_THICKNESS_MISSING');
    if (matched.thicknessInferred || catalog.sourceMode === 'fdb-text-scan') reasons.push('CATALOG_TEXT_INFERENCE');
    const [name,article] = rawMaterial.split(/\r\n?|\n/);
    if (name !== matched.name || (parsed.article && matched.article && article !== matched.article)) {
      reasons.push('NORMALIZED_MATCH_ONLY');
    }
    if (reasons.length) provisionalMatches.push({targetId,material:parsed.baseName,
      matchLevel:!parsed.article || !matched.article ? 'name-only' : 'partial',reasons});
    return matched;
  }

  for (const asm of recipe.assemblies) {
    for (const p of asm.panels) {
      checkedPanels++;
      resolve(p.material, p.identity, p.coreThicknessMm, SHEET_COMPATIBLE_KINDS, false);
      for (const [idx, pl] of (p.plastics ?? []).entries()) {
        checkedPlastics++;
        resolve(pl.material, `${p.identity}#plastic-${idx}`, pl.thicknessMm, LAYER_COMPATIBLE_KINDS, false);
      }
      for (const band of p.bands ?? []) {
        checkedBands++;
        if (!Number.isFinite(band.widthMm) || band.widthMm <= 0 || band.thicknessMm <= 0) {
          issues.push({
            code: 'ENAMEL_EDGE_MARKER_UNVERIFIED',
            targetId: `${p.identity}#band-${band.edge}`,
            material: band.material,
            message: 'Non-positive edge band thickness or width'
          });
          continue;
        }
        resolve(band.material, `${p.identity}#band-${band.edge}`, band.thicknessMm, new Set(['edge']), true);
      }
    }
  }

  if (!checkedPanels) issues.push({code:'NO_MATERIAL_TARGETS'});
  const checked = checkedPanels + checkedPlastics + checkedBands;
  const matchLevel = issues.length ? 'failed' : !provisionalMatches.length ? 'exact' :
    provisionalMatches.length === checked && provisionalMatches.every(m=>m.matchLevel==='name-only')
      ? 'name-only' : 'partial';
  return {
    ok: issues.length === 0,
    sourceMode: catalog.sourceMode,
    matchLevel,
    provisionalMatches,
    checkedPanels,
    checkedPlastics,
    checkedBands,
    issues,
    materialCatalogVerified: matchLevel === 'exact',
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
}
