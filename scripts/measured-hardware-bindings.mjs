import { panelSemantics } from './measured-panel-semantics.mjs';
// Offsets are measured in the finished panel frame. This source is also
// bundled into the worker for validation of the resolved, pinned recipe.
const mm = value => Math.round(value * 1000) / 1000;
const equal = (a,b) => Number.isFinite(a) && Math.abs(a-b) < 0.0005;
const size = (panel,axis) => mm(panel.worldMaxMm[axis] - panel.worldMinMm[axis]);
const positive = value => Number.isFinite(value) && value > 0 && value <= 100000 && value === mm(value);
const id = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value);
const only = (row,keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).every(key=>keys.includes(key));
function check(ok,reason) {
  if (!ok) throw Error('Hardware binding: '+reason);
}

// The 70T pin must carry its own relative calibration. The archived native
// result establishes five holes and the plate setback but omits the cup X.
function checkCalibration(c) {
  check(only(c,['cupOffsetMm','pilotOffsetMm','pilotPitchMm','platePitchMm']) &&
    positive(c.cupOffsetMm) && c.cupOffsetMm >= 6.5 && c.cupOffsetMm <= 10.5 &&
    positive(c.pilotOffsetMm) && equal(c.pilotOffsetMm-c.cupOffsetMm,9.5) &&
    c.pilotPitchMm === 45 && c.platePitchMm === 32,
    '70T3550 requires a local cup and pilot calibration for the pinned overlay hinge and 173L6100 plate');
}

export function validateHardwareBindings(bindings) {
  check(Array.isArray(bindings) && bindings.length <= 128,'invalid binding list');
  const ids = new Set(), targets = new Set(), catalogs = new Map();
  for (const b of bindings) {
    const shelf = b?.article === 'FLIPPER';
    const extra = shelf ? ['frontInsetMm','rearInsetMm'] :
      b?.article === '70T3550' ? ['calibration','endOffsetMm'] : ['endOffsetMm'];
    check(only(b,['id','article','catalogId','sha256','panelId','manualSites',...extra]) &&
      (shelf || b.article === '71B3550' || b.article === '70T3550'),'unsupported article or binding field');
    check(id(b.id) && b.id.length <= 52 && !ids.has(b.id) && id(b.catalogId) &&
      typeof b.sha256 === 'string' && /^[0-9a-f]{64}$/.test(b.sha256),'invalid or duplicate ID or catalog pin');
    ids.add(b.id);
    check(typeof b.panelId === 'string' && b.panelId.length > 0 && b.panelId.length <= 256 &&
      !targets.has(b.panelId),'missing or duplicate target panel');
    targets.add(b.panelId);
    if (shelf) {
      for (const d of [b.frontInsetMm,b.rearInsetMm]) {
        check(d === undefined || (positive(d) && d >= 7.5),'invalid FLIPPER inset');
      }
    } else {
      if (b.article === '70T3550') checkCalibration(b.calibration);
      check(b.endOffsetMm === undefined || positive(b.endOffsetMm),'invalid hinge end offset');
    }
    const c = b.calibration;
    const profile = [b.article,b.sha256,c?.cupOffsetMm,c?.pilotOffsetMm,c?.pilotPitchMm,c?.platePitchMm].join('|');
    check(!catalogs.has(b.catalogId) || catalogs.get(b.catalogId) === profile,'conflicting catalog profile');
    catalogs.set(b.catalogId,profile);
    if (b.manualSites !== undefined) {
      check(Array.isArray(b.manualSites) && b.manualSites.length > 0 && b.manualSites.length <= 4 &&
        b.manualSites.every(id) && new Set(b.manualSites).size === b.manualSites.length,'invalid manualSites');
    }
  }
}

function flat(panel,axis) {
  check(panel && !panel.curve && !panel.mitreCuts?.length &&
    (!panel.localZ || Math.abs(panel.localZ[axis]) === 1) &&
    panel.worldMinMm?.length === 3 && panel.worldMaxMm?.length === 3 &&
    [0,1,2].every(k=>Number.isFinite(panel.worldMinMm[k]) && positive(size(panel,k))),
    'expected a flat panel in the mounting frame');
}
function site(b,suffix,kind,side,panel,position,bores) {
  const support = kind === 'shelfSupport';
  return {id:b.id+'-'+suffix,catalogId:b.catalogId,sha256:b.sha256,kind,assembly:'composite',
    ...(support ? {} : {mechanism:b.article === '71B3550' ? 'sprung' : 'unsprung'}),
    requiredMemberPatterns:support ? ['2574 20','2574 36'] : [b.article,'173L6100'],
    meshPolicy:'required',datumMode:'faceFace',panelIds:[side.identity,panel.identity],position,bores};
}

function hinges(asm,b,door,f) {
  const {role, hingeSide, sectionId} = panelSemantics(door);
  check(role === 'door' && ['left','right'].includes(hingeSide),'expected an overlay door');
  const left = hingeSide === 'left', s = left ? 1 : -1;
  if (sectionId) {
    const sections = asm.spec?.sections ?? [];
    const index = sections.findIndex(sec => sec.id === sectionId && sec.doors);
    check(index >= 0 && index === (left ? 0 : sections.length-1),
      'half-overlay hinge on partition is not calibrated for '+door.identity);
  }
  const side = asm.panels.find(p=>p.panelId === 'side-'+hingeSide);
  check(side,'missing outer hinge carrier');
  flat(side,0);
  flat(door,2);
  const x = left ? side.worldMaxMm[0] : side.worldMinMm[0];
  const z = f === 1 ? door.worldMinMm[2] : door.worldMaxMm[2];
  const front = f === 1 ? side.worldMaxMm[2] : side.worldMinMm[2];
  const edge = left ? door.worldMinMm[0] : door.worldMaxMm[0];
  check(size(side,0) === 16 && equal((x-edge)*s,14) && equal((z-front)*f,2),
    'requires outer side 16 mm, overlay 14 mm and front gap 2 mm; no partition hinge');
  const h = size(door,1), t = size(door,2);
  const sprung = b.article === '71B3550';
  // Bounded draft placement policy only. The engineer still checks mass and load.
  check(size(door,0) <= 600 && (sprung ? (t === 16 || t === 18) : t === 22),
    'unsupported door width or thickness for '+b.article);
  check(sprung ? h >= 396 && h <= 856 : h >= 857 && h <= 1201,
    'door height outside calibrated policy for '+b.article);
  const offset = b.endOffsetMm ?? 98;
  check(offset >= 60 && 2*offset + (sprung ? 80 : 160) <= h,'insufficient hinge end spacing');
  const levels = [['bottom',mm(door.worldMinMm[1]+offset)],['top',mm(door.worldMaxMm[1]-offset)]];
  if (!sprung) levels.push(['middle',mm(door.worldMinMm[1]+h/2)]);
  const c = sprung ? {cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32} : b.calibration;
  return levels.map(([suffix,y])=>{
    check(y-16 >= side.worldMinMm[1] && y+16 <= side.worldMaxMm[1],'plate outside side panel');
    const doorBore = (dx,dy,d,t) => ({panelId:door.identity,at:[mm(x+s*dx),mm(y+dy),z],
      axis:[0,0,f],d,t,drillMode:2});
    const bores = [doorBore(c.cupOffsetMm,0,35,13),
      ...[-1,1].map(k=>doorBore(c.pilotOffsetMm,k*c.pilotPitchMm/2,2,10)),
      ...[-1,1].map(k=>({panelId:side.identity,at:[x,mm(y+k*c.platePitchMm/2),mm(z-37*f)],
        axis:[-s,0,0],d:2,t:10,drillMode:2}))];
    return site(b,suffix,'hinge',side,door,[x,y,z],bores);
  });
}

function supports(asm,b,shelf,f) {
  check(panelSemantics(shelf).role === 'shelf','expected a shelf');
  flat(shelf,1);
  check(size(shelf,1) === 16,'FLIPPER requires a 16 mm shelf');
  const y = shelf.worldMinMm[1];
  const front = f === 1 ? shelf.worldMaxMm[2] : shelf.worldMinMm[2];
  const rear = f === 1 ? shelf.worldMinMm[2] : shelf.worldMaxMm[2];
  const a = mm(front-f*(b.frontInsetMm ?? 37)), zBack = mm(rear+f*(b.rearInsetMm ?? 37));
  check((a-zBack)*f >= 15,'insufficient FLIPPER depth or reversed insets');
  return ['left','right'].flatMap(hand=>{
    const left = hand === 'left', s = left ? 1 : -1;
    const x = left ? shelf.worldMinMm[0] : shelf.worldMaxMm[0];
    const carriers = asm.panels.filter(p=>['side','partition'].includes(panelSemantics(p).role) &&
      equal(left ? p.worldMaxMm[0] : p.worldMinMm[0],x) &&
      p.worldMinMm[1] <= y && p.worldMaxMm[1] >= y+16);
    check(carriers.length === 1,'FLIPPER requires one adjacent carrier per side and zero shelf gap');
    const side = carriers[0];
    flat(side,0);
    check(size(side,0) === 16,'FLIPPER requires a 16 mm carrier');
    return [['front',a],['rear',zBack]].map(([edge,z])=>{
      check(side.worldMinMm[2] <= z-2.5 && side.worldMaxMm[2] >= z+2.5,'FLIPPER outside carrier depth');
      return site(b,hand+'-'+edge,'shelfSupport',side,shelf,[x,y,z],[
        {panelId:side.identity,at:[x,mm(y+7),z],axis:[-s,0,0],d:5,t:9,drillMode:0,calculatedDrillMode:2},
        {panelId:shelf.identity,at:[mm(x+s*6.5),y,z],axis:[0,1,0],d:15,t:12,drillMode:2,edgeOpen:true}
      ]);
    });
  });
}

// A named manual override can translate a site along the mounting line.
// Other hardware or drilling patterns belong in fully manual fittings.
function verifyMount(fitting,replacement) {
  check(replacement && replacement.panelIds[0] === fitting.panelIds[0] &&
    replacement.panelIds[1] === fitting.panelIds[1],'manual override must preserve the mounting pair');
  check(replacement.catalogId === fitting.catalogId && replacement.sha256 === fitting.sha256 &&
    replacement.assembly === fitting.assembly && replacement.mechanism === fitting.mechanism &&
    replacement.datumMode === fitting.datumMode && replacement.meshPolicy === fitting.meshPolicy &&
    JSON.stringify(replacement.requiredMemberPatterns) === JSON.stringify(fitting.requiredMemberPatterns),
    'manual site must preserve the pinned hardware profile');
  const free = fitting.kind === 'hinge' ? 1 : 2;
  const delta = replacement.position[free] - fitting.position[free];
  const translated = (a,b) => a.every((v,k)=>equal(v + (k === free ? delta : 0), b[k]));
  check(translated(fitting.position,replacement.position) && fitting.bores.length === replacement.bores.length &&
    fitting.bores.every(h=>replacement.bores.some(r=>
      ['panelId','d','t','drillMode','calculatedDrillMode','edgeOpen','definitionStandoffMm'].every(k=>h[k] === r[k]) &&
      h.axis.every((v,k)=>v === r.axis[k]) && translated(h.at,r.at))),
    'manual site changed the calibrated drilling pattern');
}

// Explicit migration from a previously compiled mount, using its pinned
// local offsets. This never elevates a recipe to native evidence.
export function calibrationFromMount(recipe,binding,sourceId) {
  const source = recipe.fittings?.find(f=>f.id === sourceId);
  check(binding.article === '70T3550' && binding.calibration === undefined && !binding.manualSites &&
    source?.kind === 'hinge' && source.panelIds[1] === binding.panelId,'invalid 70T3550 calibration source');
  const [x] = source.position;
  const door = source.bores.filter(h=>h.panelId === binding.panelId);
  const plate = source.bores.filter(h=>h.panelId === source.panelIds[0]);
  const cup = door.find(h=>h.d === 35), pilots = door.filter(h=>h.d === 2);
  check(cup && pilots.length === 2 && plate.length === 2,'incomplete calibration source');
  const pitch = pair => mm(Math.abs(pair[0].at[1]-pair[1].at[1]));
  const calibration = {cupOffsetMm:mm(Math.abs(cup.at[0]-x)),pilotOffsetMm:mm(Math.abs(pilots[0].at[0]-x)),
    pilotPitchMm:pitch(pilots),platePitchMm:pitch(plate)};
  const [expected] = compileHardwareBindings(recipe.assemblies,[{...binding,calibration}],{frontFacing:recipe.frontFacing});
  verifyMount(expected,source);
  return calibration;
}

export function compileHardwareBindings(assemblies,bindings,{frontFacing,manual=[]}={}) {
  validateHardwareBindings(bindings);
  check(frontFacing === '+Z' || frontFacing === '-Z','missing front orientation');
  const f = frontFacing === '+Z' ? 1 : -1;
  const resolved = [];
  for (const b of bindings) {
    const owners = assemblies.filter(a=>a.panels.some(p=>p.identity === b.panelId));
    check(owners.length === 1,'unknown or ambiguous panel '+b.panelId);
    const asm = owners[0], panel = asm.panels.find(p=>p.identity === b.panelId);
    const sites = b.article === 'FLIPPER' ? supports(asm,b,panel,f) : hinges(asm,b,panel,f);
    const overrides = new Set(b.manualSites ?? []);
    const supplied = manual.filter(m=>m.kind === sites[0].kind && m.panelIds.includes(b.panelId));
    check(supplied.length === overrides.size && supplied.every(m=>overrides.has(m.id)),
      'explicit manualSites required for additional fittings on '+b.panelId);
    for (const fitting of sites) {
      if (!overrides.delete(fitting.id)) resolved.push(fitting);
      else {
        const replacement = supplied.find(m=>m.id === fitting.id);
        verifyMount(fitting,replacement);
      }
    }
    check(!overrides.size,'unknown manual site on '+b.panelId);
  }
  return resolved;
}
