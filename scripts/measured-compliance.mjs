import { drawerSlots, panelSemantics } from './measured-panel-semantics.mjs';
import { compileWardrobeRails } from './wardrobe-rails.mjs';
// Pure bridge from a measured elevation plan to deterministic GOST and shop
// ProductionProfile compliance checks (zero external dependencies).
import { evaluateProductionCompliance } from './gost-rules.mjs';

function positive(n, label) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError('Expected positive finite ' + label);
  return n;
}

// All transfer layouts face -Z before reflection or a rigid corner turn.
// Y is already the installed elevation, including lower levels and reserves.
function kitchenDimensions({id, kitchenUse, spec, layout}, slots, shared) {
  if (!['base','wall'].includes(kitchenUse)) throw new TypeError('Invalid kitchen use');
  const dimension = (a,b) => {
    if (![a,b].every(n => Number.isFinite(n) && Math.round(n * 1000) / 1000 === n)) {
      throw new RangeError('Expected kitchen coordinates in whole micrometres');
    }
    return (Math.round(a * 1000) - Math.round(b * 1000)) / 1000;
  };
  const parts = role => [...layout.placements,...shared].filter(p => panelSemantics(p, slots).role === role);
  const [back] = parts('back'), doors = parts('door');
  const unit = {id, type:'kitchen-' + kitchenUse};
  // A mixed open/closed module cannot inherit the door plane of its neighbour.
  if (back && doors.length && (!spec?.sections || spec.doors ||
      spec.sections.every(s => doors.some(door => panelSemantics(door,slots).sectionId === s.id)))) {
    unit.depthMm = Math.min(...doors.map(p => dimension(back.worldMinMm[2], p.worldMaxMm[2])));
  }
  if (kitchenUse === 'base') {
    const [worktop] = parts('countertop'), [plinth] = parts('plinth'), [side] = parts('side');
    if (worktop) {
      unit.worktopHeightMm = worktop.worldMaxMm[1];
      unit.worktopDepthMm = dimension(worktop.worldMaxMm[2], worktop.worldMinMm[2]);
    }
    if (plinth) {
      unit.plinthHeightMm = dimension(plinth.worldMaxMm[1], plinth.worldMinMm[1]);
      if (side) unit.plinthSetbackMm = dimension(plinth.worldMinMm[2], side.worldMinMm[2]);
    }
  } else {
    const shelves = parts('shelf');
    if (shelves.length) unit.upperShelfHeightMm = Math.max(...shelves.map(p => p.worldMaxMm[1]));
  }
  return unit;
}

// The highest admissible mounting height is measured from the LOW floor.
// The installation check separately uses the high floor for foot clearance.
function wardrobeMeasurements(plan,compiledShop) {
  const room=plan.roomEnvelope;
  const rails=compiledShop?.wardrobeRails??compileWardrobeRails(plan.transfer.map(({id,spec,layout})=>
    ({id,spec,blockOriginMm:layout.blockOriginMm,panels:layout.placements})), '-Z',room);
  const mm=n=>Math.round(n*1000)/1000;
  return rails.map(r=>{
    const top=mm(r.axisMm[1]+r.productRef.profileHeightMm/2);
    const floor=room?mm(Math.min(...room.levels.map(s=>s.floorYMm))-room.toleranceMm):0;
    const hasPantograph=r.kind==='pantograph' && r.productRef.kind===r.kind &&
      r.motionProfileRef?.productArticle===r.productRef.article && r.motion?.sweepDeg>0;
    return {id:r.identity,type:r.use,depthMm:r.depthMm,railTopYmm:top,railToBottomMm:mm(top-r.lowerYmm),
      railToTopShelfMm:mm(r.upperYmm-top),railHeightFromFloorMm:mm(top-floor),hasPantograph};
  });
}

export function evaluateMeasuredCompliance(plan, { shopProfile = null, extras = null, compiledShop = null } = {}) {
  if (!plan || typeof plan !== 'object') throw new TypeError('Expected measured plan');
  const width = positive(plan.width, 'plan width');
  const height = positive(plan.height, 'plan height');
  const depth = positive(plan.depth, 'plan depth');
  if (!Array.isArray(plan.transfer)) throw new TypeError('Expected measured transfer list');

  const overallDimensions = [
    { id: 'overall-width', nominalMm: width },
    { id: 'overall-height', nominalMm: height },
    { id: 'overall-depth', nominalMm: depth }
  ];
  const kitchenMeasurements = [];
  const panels = compiledShop?.panels ?? [];
  const shelves = compiledShop?.shelves ?? [];

  for (const assembly of plan.transfer) {
    if (!assembly || typeof assembly.id !== 'string' || !assembly.id ||
        !Array.isArray(assembly.layout?.placements)) {
      throw new TypeError('Invalid measured transfer assembly layout');
    }
    const slots = drawerSlots(assembly.spec);
    if (assembly.kitchenUse !== undefined) kitchenMeasurements.push(kitchenDimensions(assembly, slots,
      plan.transfer.filter(other=>other!==assembly).flatMap(other=>other.layout.placements.filter(p=>
        p.sharedAssemblyIds?.includes(assembly.id)))));
    if (compiledShop) continue; // Avoid double-counting untrimmed raw placements.
    for (const p of assembly.layout.placements) {
      if (!p || typeof p.panelId !== 'string' || !p.panelId ||
          !Array.isArray(p.faceSizeMm) || p.faceSizeMm.length !== 3) {
        throw new TypeError('Invalid measured panel placement');
      }
      const lengthMm = positive(p.faceSizeMm[0], 'panel lengthMm');
      const widthMm = positive(p.faceSizeMm[1], 'panel widthMm');
      const coreMm = positive(p.faceSizeMm[2], 'panel coreMm');
      const id = assembly.id + '/' + p.panelId;
      panels.push({ id, lengthMm, widthMm, coreMm });
      if (panelSemantics(p, slots).role === 'shelf') {
        shelves.push({ id, coreMm, spanMm: lengthMm });
      }
    }
  }

  const extra = extras && typeof extras === 'object' ? extras : {};
  const wardrobe=wardrobeMeasurements(plan,compiledShop);
  const manual=(extra.compartments??[]).map(c=>{
    if (wardrobe.some(w=>w.id===c.id)) throw Error('Duplicate measured compartment '+c.id);
    return c.hasPantograph?{...c,hasPantograph:false}:c;
  });
  const payload = {
    overallDimensions: [...overallDimensions, ...(extra.overallDimensions ?? [])],
    kitchenMeasurements,
    panels: [...panels, ...(extra.panels ?? [])],
    shelves: [...shelves, ...(extra.shelves ?? [])],
    ...(extra.openingGaps ? { openingGaps: extra.openingGaps } : {}),
    ...(extra.warpageChecks ? { warpageChecks: extra.warpageChecks } : {}),
    ...(extra.glassShelves ? { glassShelves: extra.glassShelves } : {}),
    ...(extra.shelfDeflections ? { shelfDeflections: extra.shelfDeflections } : {}),
    compartments:[...wardrobe,...manual],
    ...(extra.drawingScales ? { drawingScales: extra.drawingScales } : {}),
    removableShelves: [...(compiledShop?.removableShelves ?? []), ...(extra.removableShelves ?? [])]
  };

  const result = evaluateProductionCompliance(payload, shopProfile);
  if (wardrobe.length) {
    result.unverified.push('WARDROBE_HARDWARE_NOT_VERIFIED');
    if (!plan.roomEnvelope) result.unverified.push('WARDROBE_FLOOR_NOT_SURVEYED');
  }
  return {
    source: typeof plan.source === 'string' ? plan.source : null,
    derivedPanels: panels.length,
    derivedShelves: shelves.length,
    ...(wardrobe.length?{wardrobeMeasurements:wardrobe}:{}),
    kitchenMeasurements,
    ...result
  };
}
