import { drawerSlots, panelSemantics, MAX_FRONT_GAP_MM } from './measured-panel-semantics.mjs';
import { compileWardrobeRails } from './wardrobe-rails.mjs';
import { installedPanelBounds } from './room-envelope.mjs';
// Pure bridge from a measured elevation plan to deterministic GOST and shop
// ProductionProfile compliance checks (zero external dependencies).
import { evaluateProductionCompliance, validateDoorGapSpec } from './gost-rules.mjs';

function positive(n, label) {
  if (!Number.isFinite(n) || n <= 0) throw new RangeError('Expected positive finite ' + label);
  return n;
}

function dimension(a,b) {
  if (![a,b].every(n => Number.isFinite(n) && Math.round(n * 1000) / 1000 === n)) {
    throw new RangeError('Expected installed coordinates in whole micrometres');
  }
  return (Math.round(a * 1000) - Math.round(b * 1000)) / 1000;
}

// All transfer layouts face -Z before reflection or a rigid corner turn.
// Y is already the installed elevation, including lower levels and reserves.
function insetDrawerGaps({id, spec, layout}, slots, gaps, unverified) {
  const sections = spec?.sections ?? [spec];
  const panel = key => layout.placements.find(p => p.panelId === key);
  for (const [i, section] of sections.entries()) {
    for (const dr of section?.drawers ?? []) {
      if (dr?.front?.mode !== 'inset') continue;
      const face = panel(dr.id + '-facade');
      const left = panel(i === 0 ? 'side-left' : 'partition-' + i);
      const right = panel(i === sections.length - 1 ? 'side-right' : 'partition-' + (i + 1));
      if (!face || !left || !right) {
        unverified.add('INSET_DRAWER_OPENING_UNVERIFIED');
        continue;
      }
      const add = (side, gapMm) => gaps.push({id:id + '/' + dr.id + '-front-gap-' + side,
        kind:'inset-drawer', gapMm});
      const lo = face.worldMinMm, hi = face.worldMaxMm;
      add('left', dimension(lo[0], left.worldMaxMm[0]));
      add('right', dimension(right.worldMinMm[0], hi[0]));

      // Only panels spanning this front in its depth interval bound the
      // opening. A set-back shelf behind the facade is not a divider here.
      const stops = layout.placements.filter(p =>
        ['bottom','top','rail-front','shelf'].includes(panelSemantics(p,slots).role) &&
        p.worldMinMm[0] <= lo[0] && p.worldMaxMm[0] >= hi[0] &&
        p.worldMinMm[2] < hi[2] && p.worldMaxMm[2] > lo[2]);
      const lower = Math.max(...stops.filter(p => p.worldMinMm[1] < lo[1]).map(p => p.worldMaxMm[1]));
      const upper = Math.min(...stops.filter(p => p.worldMaxMm[1] > hi[1]).map(p => p.worldMinMm[1]));
      // Beyond the input schema's 0..20 mm reveal range this may be a
      // partly open bay or a stack without individual horizontal dividers.
      // The design range is not the GOST limit. Check both edges together.
      if (!Number.isFinite(lower) || !Number.isFinite(upper) ||
          dimension(lo[1], lower) > MAX_FRONT_GAP_MM || dimension(upper, hi[1]) > MAX_FRONT_GAP_MM) {
        unverified.add('INSET_DRAWER_VERTICAL_GAPS_UNVERIFIED');
        continue;
      }
      add('bottom', dimension(lo[1], lower));
      add('top', dimension(upper, hi[1]));
    }
  }
}

// Read actual finished edges in the unturned transfer frame. A section
// starts/ends at the partition centreline. A free seam is the FULL distance
// between two closing edges, independent of the two outer hinge reveals.
export function installedDoorGaps({id,spec,layout}, missing = new Set()) {
  const gaps = [], hinges = [];
  const sections = spec?.doors ? [spec] : spec?.sections ?? [];
  const part = key => layout.placements.find(p => p.panelId === key);
  const partitionAxis = p => (p.worldMaxMm[0] + p.worldMinMm[0]) / 2;
  const faces = sections.map((s,i) => {
    if (!s.doors) return null;
    const d = s.doors === 'overlay-double16' ? {mode:'overlay-double'} : s.doors;
    validateDoorGapSpec(d, !!spec.gola?.top);
    const suffix = s === spec ? '' : '-' + s.id;
    const prefix = s === spec ? id : id + '/' + s.id;
    const single = d.mode === 'overlay-lift' ? 'top' : d.mode === 'overlay-single-right' ? 'right' : 'left';
    const pair = d.mode === 'overlay-double';
    const a = part('door-' + (pair ? 'left' : single) + suffix);
    const b = pair ? part('door-right' + suffix) : a;
    const left = part(i === 0 ? 'side-left' : 'partition-' + i);
    const right = part(i === sections.length-1 ? 'side-right' : 'partition-' + (i+1));
    const bottom = part('bottom'), top = part('top') ?? part('rail-front');
    if (!a || !b || !left || !right || !bottom || !top) {
      missing.add('DOOR_OPENING_UNVERIFIED');
      return null;
    }
    const add = (edge, gapMm) => {
      const limit = d.openingSpec?.[edge];
      gaps.push({id:prefix+'/door-gap-'+edge,kind:'door',gapMm,...limit});
    };
    add('left', dimension(a.worldMinMm[0], i ? partitionAxis(left) : left.worldMinMm[0]));
    add('right', dimension(i+1 < sections.length ? partitionAxis(right) : right.worldMaxMm[0], b.worldMaxMm[0]));
    for (const leaf of pair ? [a,b] : [a]) {
      const owner = id + '/' + leaf.panelId;
      gaps.push({id:owner+'/gap-bottom',kind:'door',
        gapMm:dimension(leaf.worldMinMm[1], bottom.worldMinMm[1]),...d.openingSpec?.bottom});
      if (!spec.gola?.top) gaps.push({id:owner+'/gap-top',kind:'door',
        gapMm:dimension(top.worldMaxMm[1], leaf.worldMaxMm[1]),...d.openingSpec?.top});
    }
    if (pair) gaps.push({id:prefix+'/door-center-gap',kind:'free-seam',
      gapMm:dimension(b.worldMinMm[0], a.worldMaxMm[0]),...d.centerSpec});
    const hingedLeft = pair || single === 'left', hingedRight = pair || single === 'right';
    if (d.halfOverlay && !((i && hingedLeft) || (i+1 < sections.length && hingedRight)))
      throw new TypeError('Half-overlay needs a hinge on a shared partition');
    return {a,b,hingedLeft,hingedRight,half:d.halfOverlay};
  });
  for (let i=1;i<faces.length;i++) {
    const l=faces[i-1], r=faces[i];
    if (!l?.hingedRight || !r?.hingedLeft) continue;
    const gapMm = dimension(r.a.worldMinMm[0], l.b.worldMaxMm[0]);
    if (!l.half || !r.half) {
      missing.add('HALF_OVERLAY_CLEARANCE_UNVERIFIED');
      continue;
    }
    // The selected 22 mm, 110°, C5/R1 row needs F=1.6 mm at each hinge.
    // A documented process allowance may increase either side independently.
    const minimumMm = (Math.round((l.half.minGapMm ?? 1.6)*1000) +
      Math.round((r.half.minGapMm ?? 1.6)*1000)) / 1000;
    hinges.push({id:id+'/partition-'+i,panelIds:[id+'/'+l.b.panelId,id+'/'+r.a.panelId],
      gapMm,minimumMm,ok:gapMm >= minimumMm});
  }
  const issues = hinges.filter(c => !c.ok).map(c => ({...c,code:'HALF_OVERLAY_GAP_TOO_SMALL'}));
  return {gaps,hinges,issues};
}

function kitchenDimensions({id, kitchenUse, spec, layout}, slots, shared) {
  if (!['base','wall'].includes(kitchenUse)) throw new TypeError('Invalid kitchen use');
  const parts = role => [...layout.placements,...shared].filter(p => panelSemantics(p, slots).role === role);
  const [back] = parts('back'), doors = parts('door');
  const unit = {id, type:'kitchen-' + kitchenUse};
  // A mixed open/closed module cannot inherit the door plane of its neighbour.
  if (back && doors.length && (!spec?.sections || spec.doors ||
      spec.sections.every(s => doors.some(door => panelSemantics(door,slots).sectionId === s.id)))) {
    const installed=doors.map(p=>{
      const {minMm,maxMm}=installedPanelBounds({spec},p,'-Z');
      return {worldMinMm:minMm,worldMaxMm:maxMm};
    });
    unit.depthMm = Math.min(...installed.map(p => dimension(back.worldMinMm[2], p.worldMaxMm[2])));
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
    const floor=room?mm(Math.min(...room.levels.map(s=>s.floorYMm))+(room.floorBuildUpMm??0)-room.toleranceMm):0;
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
  const drawerGaps = [], doorGaps = [], halfOverlayChecks = [], physicalGapIssues = [], missingGaps = new Set();
  const panels = compiledShop?.panels ?? [];
  const shelves = compiledShop?.shelves ?? [];

  for (const assembly of plan.transfer) {
    if (!assembly || typeof assembly.id !== 'string' || !assembly.id ||
        !Array.isArray(assembly.layout?.placements)) {
      throw new TypeError('Invalid measured transfer assembly layout');
    }
    const slots = drawerSlots(assembly.spec);
    insetDrawerGaps(assembly, slots, drawerGaps, missingGaps);
    const doors = installedDoorGaps(assembly, missingGaps);
    doorGaps.push(...doors.gaps);
    halfOverlayChecks.push(...doors.hinges);
    physicalGapIssues.push(...doors.issues);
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
    openingGaps: [...drawerGaps, ...doorGaps, ...(extra.openingGaps ?? [])],
    ...(extra.warpageChecks ? { warpageChecks: extra.warpageChecks } : {}),
    ...(extra.glassShelves ? { glassShelves: extra.glassShelves } : {}),
    ...(extra.shelfDeflections ? { shelfDeflections: extra.shelfDeflections } : {}),
    compartments:[...wardrobe,...manual],
    ...(extra.drawingScales ? { drawingScales: extra.drawingScales } : {}),
    removableShelves: [...(compiledShop?.removableShelves ?? []), ...(extra.removableShelves ?? [])]
  };

  const result = evaluateProductionCompliance(payload, shopProfile);
  if (doorGaps.length && result.gostIssues.length) {
    const installed=new Set(doorGaps.map(g=>g.id));
    const issues=result.gostIssues.filter(g=>installed.has(g.id) && (g.kind==='door' || g.kind==='free-seam'));
    if (issues.length) result.doorGapIssues=issues;
  }
  result.unverified.push(...missingGaps);
  if (halfOverlayChecks.length) {
    result.halfOverlayChecks = halfOverlayChecks;
    result.physicalGapIssues = physicalGapIssues;
    if (physicalGapIssues.length) result.ok = false;
  }
  if (wardrobe.length) {
    result.unverified.push('WARDROBE_HARDWARE_NOT_VERIFIED');
    if (!plan.roomEnvelope) result.unverified.push('WARDROBE_FLOOR_NOT_SURVEYED');
  }
  return {
    source: typeof plan.source === 'string' ? plan.source : null,
    derivedPanels: panels.length,
    derivedShelves: shelves.length,
    ...(drawerGaps.length ? {insetDrawerGaps:drawerGaps} : {}),
    ...(wardrobe.length?{wardrobeMeasurements:wardrobe}:{}),
    kitchenMeasurements,
    ...result
  };
}
