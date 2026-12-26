import { drawerSlots, panelSemantics } from './measured-panel-semantics.mjs';
// Pure bridge from a measured elevation plan to deterministic GOST and shop
// ProductionProfile compliance checks (zero external dependencies).
import { evaluateProductionCompliance } from './gost-rules.mjs';

function positive(n, label) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError('Expected positive finite ' + label);
  return n;
}

export function evaluateMeasuredCompliance(plan, { shopProfile = null, extras = null } = {}) {
  if (!plan || typeof plan !== 'object') throw new TypeError('Expected measured plan');
  const width = positive(plan.width, 'plan width');
  const height = positive(plan.height, 'plan height');
  const depth = positive(plan.depth, 'plan depth');
  if (!Array.isArray(plan.transfer)) throw new TypeError('Expected measured transfer list');

  const overallDimensions = [
    { id: 'overall-width', nominalMm: width, actualMm: width },
    { id: 'overall-height', nominalMm: height, actualMm: height },
    { id: 'overall-depth', nominalMm: depth, actualMm: depth }
  ];
  const panels = [];
  const shelves = [];

  for (const assembly of plan.transfer) {
    if (!assembly || typeof assembly.id !== 'string' || !assembly.id ||
        !Array.isArray(assembly.layout?.placements)) {
      throw new TypeError('Invalid measured transfer assembly layout');
    }
    const slots = drawerSlots(assembly.spec);
    for (const p of assembly.layout.placements) {
      if (!p || typeof p.panelId !== 'string' || !p.panelId ||
          !Array.isArray(p.faceSizeMm) || p.faceSizeMm.length !== 3) {
        throw new TypeError('Invalid measured panel placement');
      }
      const lengthMm = positive(p.faceSizeMm[0], 'panel lengthMm');
      const widthMm = positive(p.faceSizeMm[1], 'panel widthMm');
      const coreMm = positive(p.faceSizeMm[2], 'panel coreMm');
      const id = assembly.id + '/' + p.panelId;
      panels.push({ id, lengthMm, widthMm, coreMm, edgeBanded: false });
      if (panelSemantics(p, slots).role === 'shelf') {
        shelves.push({ id, coreMm, spanMm: lengthMm });
      }
    }
  }

  const extra = extras && typeof extras === 'object' ? extras : {};
  const payload = {
    overallDimensions: [...overallDimensions, ...(extra.overallDimensions ?? [])],
    panels: [...panels, ...(extra.panels ?? [])],
    shelves: [...shelves, ...(extra.shelves ?? [])],
    ...(extra.openingGaps ? { openingGaps: extra.openingGaps } : {}),
    ...(extra.warpageChecks ? { warpageChecks: extra.warpageChecks } : {}),
    ...(extra.glassShelves ? { glassShelves: extra.glassShelves } : {}),
    ...(extra.shelfDeflections ? { shelfDeflections: extra.shelfDeflections } : {}),
    ...(extra.compartments ? { compartments: extra.compartments } : {}),
    ...(extra.drawingScales ? { drawingScales: extra.drawingScales } : {}),
    ...(extra.removableShelves ? { removableShelves: extra.removableShelves } : {})
  };

  const result = evaluateProductionCompliance(payload, shopProfile);
  return {
    source: typeof plan.source === 'string' ? plan.source : null,
    derivedPanels: panels.length,
    derivedShelves: shelves.length,
    ...result
  };
}
