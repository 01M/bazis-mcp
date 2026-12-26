// Reconstruct procurement groups from the recipe. Do not use BOM fields as
// the reference for the printed tables: a single bad group can corrupt both.
import { isDeepStrictEqual as same } from 'node:util';

const mm = n => String(Math.round(n * 1000) / 1000).replace('.', ',');
const title = m => m.code ? m.code + ' · ' + m.material : m.material;
const sum3 = values => values.reduce((sum, n) => sum + Math.round(n * 1000), 0) / 1000;

function stock(raw) {
  const [material, code = ''] = String(raw ?? '').split(/\r\n?|\n/);
  return { material:material.trim() || 'Не задан', code:code.trim() };
}

function article(f) {
  if (!f.requiredMemberPatterns?.length) return f.catalogId || f.kind || '—';
  return f.requiredMemberPatterns.map(member => {
    if (typeof member === 'string') return member;
    return member.count > 1 ? member.pattern + ' ×' + member.count : member.pattern;
  }).join(' + ');
}

export function verifyDrawingInventory(recipe, pack, addIssue, expectedByIdentity) {
  const panels = recipe.assemblies.flatMap(a => a.panels ?? []);
  const boards = Map.groupBy(panels, p => JSON.stringify([p.material, p.coreThicknessMm]));
  const materials = Array.from(boards.values(), group => {
    const first = group[0];
    const records = group.map(p => expectedByIdentity.get(p.identity));
    return {
      ...stock(first.material), coreThicknessMm:first.coreThicknessMm, panelCount:group.length,
      cutAreaM2:sum3(records.map(p => p.areaM2)),
      finishedAreaM2:sum3(records.map(p => p.finishedLengthMm * p.finishedWidthMm / 1e6)),
      panels:group.map(p => p.identity)
    };
  });
  const edges = Map.groupBy(panels.flatMap(p => p.bands ?? []),
    b => JSON.stringify([b.material, b.thicknessMm, b.widthMm]));
  const bands = Array.from(edges.values(), group => {
    const first = group[0];
    const lengthMm = sum3(group.map(b => b.lengthMm));
    return {
      ...stock(first.material), thicknessMm:first.thicknessMm, widthMm:first.widthMm,
      count:group.length, lengthMm, lengthM:Math.round(lengthMm) / 1000
    };
  });
  const fittings = Map.groupBy(recipe.fittings ?? [],
    f => JSON.stringify([f.catalogId || '', f.kind || '', article(f)]));
  const hardware = Array.from(fittings.values(), group => {
    const first = group[0];
    return {
      catalogId:first.catalogId || '', kind:first.kind || '',
      name:first.name || first.catalogId || first.kind || 'Фурнитура',
      article:article(first), qty:group.length,
      fittingIds:group.map((f,i) => f.fittingId || f.id || 'fit-' + (i+1)),
      boreCount:group.reduce((n,f) => n + (f.bores?.length ?? 0), 0)
    };
  });

  const bom = pack.bom ?? {};
  const observedMaterials = Array.isArray(bom.materials) && bom.materials.map(m => ({
    ...m, panels:Array.isArray(m?.panels) && m.panels.map(p => p?.identity)
  }));
  if (!same(materials, observedMaterials)) addIssue('BOM_MATERIAL_GROUPS');
  if (!same(bands, bom.edgeBands)) addIssue('BOM_BAND_GROUPS');
  if (!same(hardware, bom.hardware)) addIssue('BOM_HARDWARE_GROUPS');

  const tables = pack.sheets.filter(s => s.kind === 'spec').flatMap(s => s.tables ?? []);
  function checkTable(id, expected) {
    const matches = tables.filter(t => t.id === id || t.id.startsWith(id+'-'));
    if (!matches.length || matches.some((t,i)=>t.id!==(i?id+'-'+(i+1):id) || !t.rows.length) ||
        !same(matches.flatMap(t=>t.rows), expected)) addIssue('SPEC_INVENTORY', {id});
  }
  checkTable('spec-materials', materials.map(m => [
    title(m), mm(m.coreThicknessMm)+' мм', String(m.panelCount), m.cutAreaM2.toFixed(3)+' м²'
  ]));
  checkTable('spec-bands', bands.length ? bands.map(b => [
    title(b), mm(b.thicknessMm)+'×'+mm(b.widthMm)+' мм', String(b.count), b.lengthM.toFixed(2)+' м'
  ]) : [['Без кромления', '—', '0', '0.00 м']]);
  checkTable('spec-hardware', hardware.length ? hardware.map((h,i) => [
    String(i+1), h.article, h.name, String(h.qty), String(h.boreCount)
  ]) : [['—', '—', 'Каталожная фурнитура не задана', '0', '0']]);
  return bands;
}
