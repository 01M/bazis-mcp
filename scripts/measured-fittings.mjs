import { panelSemantics } from './measured-panel-semantics.mjs';
import { linearAssembly,rotateFitting,rotateVector } from './measured-corner.mjs';
// Recipe and readback use world millimetres, independent of catalog-local origins.
import { verifyCatalogFittingPlacement } from './catalog-fitting-check.mjs';
import { prepareMesh } from './mesh-collisions.mjs';

export const MAX_FITTINGS = 2048;
const eps = 0.001;
const near = (a,b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b) <= eps;
const triple = a => Array.isArray(a) && a.length === 3 && [0,1,2].every(i => Number.isFinite(a[i]));
const same = (a,b) => triple(a) && triple(b) && a.every((v,i)=>near(v,b[i]));
const validId = id => typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id);
function requireFit(ok, reason) {
  if (!ok) throw Error('Measured fitting: ' + reason);
}
function fields(obj, keys) {
  requireFit(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(k=>keys.includes(k)), 'unexpected field');
}
function inside(p, min, max) {
  return triple(p) && p.every((v,i)=>v >= min[i]-eps && v <= max[i]+eps);
}

// Only the two measured faceButt cards are transferable. A path, an article
// substring or the drilling-only mesh policy alone never selects this route.
export function validateDonorCard(f) {
  const c=f.donor, screw=f.kind==='connector';
  fields(c,['identity','nativeName','name','objectCode','materialCode','unit']);
  const text=s=>typeof s==='string' && s.length>0 && s.length<=120 && s.trim()===s && !/[\x00-\x1f\x7f]/.test(s);
  requireFit((screw || f.kind==='dowel') && f.assembly==='rigid' && f.meshPolicy==='drilling-only' &&
    f.datumMode==='faceButt' && f.requiredMemberPatterns===undefined &&
    text(c.identity) && /^D(?:187|219)[LR]\/(?:connector|dowel)\/[12]$/.test(c.identity) &&
    c.identity.split('/')[1]===f.kind && text(c.name) && text(c.objectCode) && text(c.materialCode) &&
    c.unit==='шт' && c.nativeName===c.name+'\r'+c.objectCode &&
    (screw?/(?:^|\s)7[xх×]50$/i:/(?:^|\s)8[xх×]30$/i).test(c.name),
    'invalid donor card');
}

function donorDrilling(f) {
  validateDonorCard(f);
  const screw=f.kind==='connector',[side,end]=f.bores;
  requireFit(f.bores.length===2 && f.panelIds.length===2 && side.panelId===f.panelIds[0] &&
    end.panelId===f.panelIds[1] && end.axis[1]===0 && same(f.position,end.at) &&
    f.bores.every(b=>b.edgeOpen===undefined && b.calculatedDrillMode===undefined && b.definitionStandoffMm===undefined) &&
    side.d===8 && side.t===(screw?16:10) && side.drillMode===(screw?1:2) &&
    end.d===(screw?5:8) && end.t===(screw?35:20) && end.drillMode===2 &&
    same(side.axis,end.axis.map(v=>screw?v:-v)) &&
    same(side.at,end.at.map((v,i)=>v-(screw?16:0)*end.axis[i])), 'invalid donor drilling');
}

export function validateFittingIntent(fittings) {
  requireFit(Array.isArray(fittings) && fittings.length <= MAX_FITTINGS, 'invalid fitting list');
  const ids = new Set(), pins = new Map();
  for (const f of fittings) {
    fields(f,['id','catalogId','sha256','kind','assembly','mechanism','requiredMemberPatterns','meshPolicy','datumMode','panelIds','position','rotationAngle','boxSize','rotate180Y','bores','modelGapMm','workingGapMm','diagnosticStud','donor']);
    requireFit(validId(f.id) && !ids.has(f.id) && validId(f.catalogId), 'invalid or duplicate ID');
    ids.add(f.id);
    requireFit(typeof f.sha256 === 'string' && /^[0-9a-f]{64}$/.test(f.sha256) &&
      (!pins.has(f.catalogId) || pins.get(f.catalogId) === f.sha256), 'missing or conflicting catalog pin');
    pins.set(f.catalogId,f.sha256);
    const composite = f.assembly === 'composite';
    if (f.diagnosticStud!==undefined) requireFit(smoothStudy(f),'invalid diagnostic stud');
    requireFit(f.assembly === undefined || f.assembly === 'rigid' || composite, 'unsupported assembly');
    requireFit(['shelfSupport','connector','dowel','hinge','runner','ejector'].includes(f.kind), 'unsupported kind');
    if (f.kind === 'hinge') requireFit(composite, 'hinge requires composite assembly');
    if (f.kind === 'runner') requireFit(composite && f.datumMode === 'box', 'runner requires composite box assembly');
    if (composite) requireFit(['hinge','connector','runner','shelfSupport','ejector'].includes(f.kind), 'composite supports hinge, connector, runner, shelfSupport or ejector only');
    if (f.mechanism !== undefined) {
      if (f.kind === 'hinge') requireFit(f.mechanism === 'sprung' || f.mechanism === 'unsprung', 'invalid hinge mechanism');
      else if (f.kind === 'ejector') requireFit(f.mechanism === 'magnetic' || f.mechanism === 'buffer', 'invalid ejector mechanism');
      else requireFit(false, 'mechanism allowed only on hinge or ejector');
    }
    if (f.requiredMemberPatterns !== undefined) {
      requireFit(Array.isArray(f.requiredMemberPatterns) &&
        f.requiredMemberPatterns.length >= 1 && f.requiredMemberPatterns.length <= 16, 'invalid requiredMemberPatterns');
      const seenPat = new Set();
      for (const entry of f.requiredMemberPatterns) {
        const pat = typeof entry === 'string' ? entry : entry?.pattern;
        const cnt = typeof entry === 'string' ? 1 : entry?.count;
        if (typeof entry !== 'string') fields(entry, ['pattern', 'count']);
        requireFit(typeof pat === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9._ \/-]{0,30}[A-Za-z0-9._\/-])?$/.test(pat) &&
          !pat.includes('  ') && Number.isSafeInteger(cnt) && cnt >= 1 && cnt <= 16 &&
          (composite || cnt === 1) && !seenPat.has(pat), 'invalid requiredMemberPatterns');
        seenPat.add(pat);
      }
    }
    if (f.modelGapMm !== undefined || f.workingGapMm !== undefined) {
      const codes = (f.requiredMemberPatterns ?? []).map(p=>p.pattern??p);
      requireFit(composite && f.datumMode==='faceFace' && [0,2,3].includes(f.modelGapMm) &&
        Number.isFinite(f.workingGapMm) && f.workingGapMm>=2 && f.workingGapMm<=3.1 &&
        (f.kind==='hinge' && codes.includes('70T3550') && codes.includes('173L6100') ||
         f.kind==='hinge' && f.modelGapMm>0 && codes.includes('71B9550') &&
           (codes.includes('173L6100') || codes.includes('175H3100')) ||
         f.kind==='ejector' && codes.includes('956A1002') && codes.includes('955.1008')),
        'invalid model and working gap pair');
    }
    requireFit(f.meshPolicy === 'required' || (!composite && (f.kind === 'dowel' || f.kind === 'connector') && f.meshPolicy === 'drilling-only'), 'invalid mesh policy');
    // Older support probes recorded FindDatumMode numerically, without the enum name.
    const pinnedMode = f.kind==='shelfSupport' && Number.isSafeInteger(f.datumMode) && f.datumMode>=0;
    const pinnedHingeMode = f.kind==='hinge' && Number.isSafeInteger(f.datumMode) && f.datumMode>=0;
    requireFit((pinnedMode || pinnedHingeMode || ['faceButt','faceFace','faceEdge','parallelFaces','face','box'].includes(f.datumMode)) && triple(f.position), 'unsupported datum');
    if (f.kind === 'hinge') requireFit(f.datumMode === 'faceFace' || pinnedHingeMode, 'hinge requires faceFace datum');
    if (f.kind === 'ejector') requireFit(['face','faceButt','faceFace','faceEdge'].includes(f.datumMode), 'ejector requires face, faceButt, faceFace or faceEdge datum');
    requireFit(pinnedMode ? f.rotationAngle===0 :
      f.datumMode === 'face' ? Number.isFinite(f.rotationAngle) : f.rotationAngle === undefined, 'rotationAngle');
    requireFit(f.datumMode === 'box' ? triple(f.boxSize) && f.boxSize.every(v=>v>0) : f.boxSize === undefined, 'boxSize');
    requireFit(f.rotate180Y === undefined || (f.kind === 'runner' && f.datumMode === 'box' && typeof f.rotate180Y === 'boolean'), 'rotate180Y');
    const maxPanels = f.kind === 'runner' ? 7 : 2;
    requireFit(Array.isArray(f.panelIds) && f.panelIds.length >= 2 && f.panelIds.length <= maxPanels &&
      f.panelIds.every(p=>typeof p === 'string' && p.length) &&
      new Set(f.panelIds).size === f.panelIds.length, 'expected distinct panel identities');
    requireFit(Array.isArray(f.bores) && f.bores.length > 0 && f.bores.length <= 32, 'missing bores');
    for (const b of f.bores) {
      fields(b,['panelId','at','axis','d','t','drillMode','calculatedDrillMode','edgeOpen','definitionStandoffMm']);
      requireFit(f.panelIds.includes(b.panelId) && triple(b.at) && triple(b.axis) &&
        b.axis.every(v=>[-1,0,1].includes(v)) && Math.hypot(...b.axis) === 1 &&
        Number.isFinite(b.d) && b.d>0 && Number.isFinite(b.t) && b.t>0 &&
        Number.isSafeInteger(b.drillMode) && b.drillMode>=0 &&
        (b.calculatedDrillMode === undefined || (b.drillMode === 0 && (b.calculatedDrillMode === 1 || b.calculatedDrillMode === 2))) &&
        (b.edgeOpen === undefined || typeof b.edgeOpen === 'boolean') &&
        (b.definitionStandoffMm === undefined || (f.kind === 'ejector' && Number.isFinite(b.definitionStandoffMm) &&
          (b.definitionStandoffMm > 0 || f.modelGapMm===0 && b.definitionStandoffMm===0) &&
          b.definitionStandoffMm <= 10)), 'invalid bore');
    }
    if (f.donor!==undefined) donorDrilling(f);
    if (f.kind === 'ejector') {
      requireFit(f.bores.some(b=>b.panelId === f.panelIds[0]), 'ejector requires bore on body panel');
    } else if (composite) {
      requireFit(f.bores.some(b=>b.panelId === f.panelIds[0]) && f.bores.some(b=>b.panelId === f.panelIds[1]),
        'composite fitting requires bores on both mating panels');
    } else {
      requireFit(f.bores[0].panelId === f.panelIds[0], 'primary bore must reference panel1');
      if (f.kind !== 'shelfSupport') requireFit(f.bores.some(b=>b.panelId === f.panelIds[1]), 'missing mating bore');
    }
  }
  return fittings;
}

function supportGap(f, panels, widthAxis = 0) {
  const [side,shelf] = f.panelIds.map(id=>panels.get(id));
  const depthAxis = 2-widthAxis;
  const b = f.assembly === 'composite'
    ? f.bores.find(h => h.panelId === f.panelIds[0])
    : f.bores[0];
  requireFit(Boolean(b), 'invalid shelf support');
  const gap = b.axis[widthAxis] === -1
    ? shelf.worldMinMm[widthAxis]-side.worldMaxMm[widthAxis]
    : side.worldMinMm[widthAxis]-shelf.worldMaxMm[widthAxis];
  const yOk = f.assembly === 'composite'
    ? b.at[1] >= shelf.worldMinMm[1] - 20 - eps && b.at[1] <= shelf.worldMaxMm[1] + eps
    : b.at[1] <= shelf.worldMinMm[1];
  const isShelf = panelSemantics(shelf).role === 'shelf';
  requireFit(isShelf && Math.abs(b.axis[widthAxis]) === 1 && gap >= -eps && yOk &&
    b.at[depthAxis] >= shelf.worldMinMm[depthAxis] - eps &&
    b.at[depthAxis] <= shelf.worldMaxMm[depthAxis] + eps, 'invalid shelf support');
  if (f.diagnosticStud || f.requiredMemberPatterns?.includes('D5')) {
    const bottom=shelf.worldMinMm[1],sign=b.axis[widthAxis];
    requireFit(near(b.at[widthAxis],(sign<0?side.worldMaxMm:side.worldMinMm)[widthAxis]) &&
      same(f.position,b.at.map((v,k)=>k===1?bottom:v)),'incorrect support datum');
    if (f.diagnosticStud) {
      const cup=f.bores[1],inner=(sign<0?side.worldMaxMm:side.worldMinMm)[widthAxis];
      requireFit(smoothStudy(f) && gap>=-1e-9 && gap<=1+1e-9 && cup.panelId===shelf.identity &&
        near(b.at[1],bottom+7) && same(cup.axis,[0,1,0]) &&
        same(cup.at,f.position.map((v,k)=>k===widthAxis?inner-sign*6.5:v)),
        'incorrect smooth FLIPPER seat');
    } else {
      requireFit(f.bores.length===1 && b.d===5 && b.t===9 && b.drillMode===2 &&
        near(b.at[1],bottom-2.5) && near(gap,1.25),'incorrect D5 seat or collar clearance');
    }
  }
  return Math.max(0, gap);
}

function validateEjectorPair(f, panels) {
  const [body, door] = f.panelIds.map(id => panels.get(id));
  requireFit(panelSemantics(door).role === 'door' && panelSemantics(body).role !== 'door', 'invalid ejector panels');
  const doorOnPlusZ = door.worldMinMm[2] >= body.worldMaxMm[2] - eps;
  const standOff = doorOnPlusZ
    ? door.worldMinMm[2] - body.worldMaxMm[2]
    : body.worldMinMm[2] - door.worldMaxMm[2];
  if (f.modelGapMm===undefined) {
    requireFit(standOff >= 1.5 - eps && standOff <= 10 + eps, 'ejector requires >= 1.5 mm front actuation gap');
  } else {
    requireFit(near(standOff,f.modelGapMm) && f.bores.length===1 && f.bores[0].definitionStandoffMm!==undefined,
      'missing or incorrect ejector model gap');
  }
  for (const b of f.bores) {
    if (b.definitionStandoffMm !== undefined) {
      requireFit(near(b.definitionStandoffMm, standOff), 'ejector definitionStandoffMm must match front actuation gap');
    }
  }
  if (f.modelGapMm!==undefined)
    checkMagnetDrilling(f,body,door,doorOnPlusZ);
  const zLo = doorOnPlusZ ? body.worldMinMm[2] : door.worldMinMm[2];
  const zHi = doorOnPlusZ ? door.worldMaxMm[2] : body.worldMaxMm[2];
  requireFit(f.position[2] >= zLo - eps && f.position[2] <= zHi + eps, 'invalid ejector mount position');
}

function checkMagnetDrilling(f,body,door,plus) {
  const [b]=f.bores;
  const sign=plus?1:-1;
  const front=plus?body.worldMaxMm[2]:body.worldMinMm[2];
  const rear=plus?door.worldMinMm[2]:door.worldMaxMm[2];
  const gap=sign*(rear-front);
  requireFit(f.bores.length===1 && b.panelId===body.identity && same(b.axis,[0,0,-sign]) &&
    near(b.at[2],front) && near(b.d,10) && b.drillMode===2 &&
    near(b.t,76-gap) && near(gap,f.modelGapMm), 'incorrect 956A1002 depth or carrier datum');
}

function smoothStudy(f) {
  return f.diagnosticStud==='2574 50' && f.kind==='shelfSupport' && f.assembly==='composite' &&
    f.meshPolicy==='required' && f.datumMode==='faceFace' &&
    f.requiredMemberPatterns?.length===2 && ['2574 20','2574 23'].includes(f.requiredMemberPatterns[0]) &&
    f.requiredMemberPatterns[1]==='2574 50' &&
    f.bores?.length===2 && f.bores[0]?.d===5 && f.bores[0].t===13 &&
    f.bores[0].drillMode===0 && f.bores[0].calculatedDrillMode===2 &&
    f.bores[1]?.d===15 && f.bores[1].t===12 && f.bores[1].drillMode===2 && f.bores[1].edgeOpen===true &&
    near(f.bores[0].at?.[1]-f.bores[1].at?.[1],7);
}

// A digest identifies a file. It cannot certify an unmeasured drilling
// pattern, even if a manual fitting carries a seemingly valid catalog pin.
export function requireNativeCalibration(fittings,actual=[]) {
  for (const f of fittings) {
    const observed=actual.find(item=>item?.id===f.id);
    const labels=fittingLabels(f,observed);
    if (f.donor!==undefined) {
      donorDrilling(f);
      requireFit(!observed || observed.name===f.donor.nativeName,'donor name mismatch');
    } else if (f.kind==='connector' && f.bores.some(b=>b.d===8 && (b.calculatedDrillMode??b.drillMode)===1))
      requireFit(!f.bores.some(b=>b.d===5 && (b.calculatedDrillMode??b.drillMode)===2),
        'catalogCalibrationRequired '+f.id);
    for (const label of labels) {
      let code=String(label).toUpperCase().replace(/[^A-Z0-9]/g,'');
      if (smoothStudy(f)) {
        requireFit(!code.includes('257436'),'conflicting FLIPPER stud '+f.id);
        code=code.replace(/257450/g,'');
      }
      if (f.kind==='hinge' && f.requiredMemberPatterns?.[0]==='71B9550' &&
          f.requiredMemberPatterns[1]==='175H3100') code=code.replace(/175H3100/g,'');
      requireFit(!/175H3100|257450|KPUSH|57004020IJ|KON70?X?(?:50|70)|71T3550|70T3550TL(?!MB)/.test(code),
        'catalogCalibrationRequired '+f.id);
    }
  }
}

function fittingLabels(f,observed) {
  return [f.catalogId,f.article,f.plateArticle,f.donor?.nativeName,...(f.requiredMemberPatterns??[]).map(p=>p.pattern??p),
    observed?.name,...(Array.isArray(observed?.members)?observed.members.map(m=>m?.name):[])]
    .filter(label=>typeof label==='string');
}

// Keep variant suffixes intact. 70T3550.OTHER cannot establish the return
// mechanism of a calibrated TL, even when both labels have a BLUM/ prefix.
export function fittingArticles(f,observed) {
  return fittingLabels(f,observed).flatMap(label=>label.toUpperCase()
    .split(/[^A-Z0-9.]+|[.](?=[0-9]{2,3}[A-Z][0-9]|955[.]1008)/));
}

export function shelfBearing(f,observed) {
  return f.kind==='shelfSupport' || fittingLabels(f,observed).some(label=>
    /(?:^|[^A-Z0-9])(?:2574[\s._/-]*(?:20|23|36|50)|FLIPPER(?:2574(?:20|23|36|50)?)?|SHELF[\s._/-]*(?:SUPPORT|PIN|PEG))(?![A-Z0-9])|полкодерж/i.test(label)) ||
    // The open underside housing and transverse stud distinguish a masked
    // FLIPPER mount even when its file and member names are generic.
    f.bores?.some(h=>h.d===15 && h.axis[1]===1 && h.edgeOpen &&
      f.bores.some(pin=>pin.panelId!==h.panelId && pin.d===5 && pin.axis[1]===0 &&
        [6,7].some(y=>near(pin.at[1]-h.at[1],y))));
}

function doorMechanism(f,observed) {
  const articles = new Set(fittingArticles(f,observed));
  const known = f.kind === 'hinge'
    ? [['71B3550', 'sprung'], ['71T3550','sprung'], ['70T3550', 'unsprung'],
      ['70T3550.TL','unsprung'], ['70T3550.TLMB', 'unsprung']]
    : [['956A1002', 'magnetic']];
  let mechanism = f.mechanism;
  for (const [article, expected] of known) {
    if (!articles.has(article)) continue;
    requireFit(mechanism === undefined || mechanism === expected, 'mechanism conflicts with ' + article);
    mechanism = expected;
  }
  // Preserve the conservative 71B family fallback for other unlabelled variants.
  if (f.kind === 'hinge' && [...articles].some(p => /^71B\d/.test(p))) {
    requireFit(mechanism !== 'unsprung','mechanism conflicts with 71B family');
    return 'sprung';
  }
  return mechanism;
}

function validateHardwareCompatibility(fittings, panels, observed = new Map()) {
  const magneticDoors = new Set(), bufferDoors = new Set();
  for (const f of fittings) {
    requireFit(f.kind==='shelfSupport' || !shelfBearing(f,observed.get(f.id)), 'shelf support kind conflicts with article or pocket');
    if (f.kind === 'ejector') {
      const type=doorMechanism(f,observed.get(f.id));
      if (type==='magnetic') magneticDoors.add(f.panelIds[1]);
      if (type==='buffer') bufferDoors.add(f.panelIds[1]);
    }
  }
  for (const f of fittings) {
    if (f.kind === 'hinge') {
      const mechanism = doorMechanism(f,observed.get(f.id));
      if (bufferDoors.has(f.panelIds[1]))
        requireFit(mechanism!=='unsprung' && !fittingArticles(f,observed.get(f.id)).some(a=>a.startsWith('70T3550')),
          'buffer ejector conflicts with unsprung hinge on ' + f.panelIds[1]);
      if (magneticDoors.has(f.panelIds[1])) {
        requireFit(mechanism !== undefined, 'unknown hinge mechanism on magnetic door ' + f.panelIds[1]);
        requireFit(mechanism !== 'sprung', 'magnetic ejector conflicts with sprung hinge on ' + f.panelIds[1]);
      }
    }
    if (f.kind === 'runner' && !observed.size) {
      const isMovento = (f.requiredMemberPatterns ?? []).some(entry => {
        const pat = typeof entry === 'string' ? entry : entry.pattern;
        return /^760H/i.test(pat);
      });
      if (isMovento) {
        for (const pid of f.panelIds) {
          const p = panels.get(pid);
          if (!p || panelSemantics(p).role !== 'drawer-side') continue;
          const sideT = p.worldMaxMm[0] - p.worldMinMm[0];
          requireFit(sideT <= 16 + eps, 'MOVENTO drawer finished side exceeds 16 mm maximum: ' + pid);
        }
      }
    }
  }
}

// Test the signed entry datums and complete screw pair in cabinet space.
// The pinned composite uses 37 from the door rear (observed at 2/3 mm,
// diagnostic only at zero). Measure both pilots from the actual side front.
export function hingeDrillingError(f,side,door,front,observed) {
  const left=panelSemantics(door).hingeSide==='left';
  const x=left?side.worldMaxMm[0]:side.worldMinMm[0];
  const rear=front?door.worldMinMm[2]:door.worldMaxMm[2];
  const z=front?side.worldMaxMm[2]:side.worldMinMm[2], sign=front?1:-1;
  const cups=f.bores.filter(b=>b.panelId===door.identity && b.d===35);
  const holes=f.bores.filter(b=>b.panelId===side.identity);
  const blind=b=>(b.calculatedDrillMode??b.drillMode)===2;
  if (!cups.every(blind)) return 'hinge cup must be blind';
  if (f.bores.some(b=>b.panelId===door.identity && (b.axis[2]!==sign || !near(b.at[2],rear))))
    return 'incorrect hinge cup face';
  if (holes.some(b=>b.axis[0] !== (left?-1:1) || !near(b.at[0],x))) return 'incorrect hinge plate face';
  const codes=fittingArticles(f,observed);
  const cross=codes.includes('173L6100'), straight=codes.includes('175H3100');
  if (!cross && !straight) return;
  if (!holes.every(blind)) return 'hinge plate must use blind holes';
  if (cups.length!==1 || holes.length!==2 || cross===straight) return 'incomplete or conflicting hinge plate pattern';
  const y=cups[0].at[1];
  const pair=(base,offsets)=>offsets.every(([dy,dz])=>holes.some(b=>
    near(b.at[1],y+dy) && near(b.at[2],base-sign*dz)));
  if (codes.includes('71B9550')) {
    const signX=left?1:-1, gap=sign*(rear-z);
    const pilots=f.bores.filter(b=>b.panelId===door.identity && b.d===2);
    if (![32,33].includes(door.finishedThicknessMm) || ![2,3].some(g=>near(g,gap)) ||
        f.bores.length!==5 || !near(cups[0].t,12.5) || !near(cups[0].at[0],x+signX*6.5) ||
        !same(f.position,[x,y,rear]) || ![...holes,...pilots].every(b=>blind(b) && near(b.d,2) && near(b.t,10)) ||
        ![-22.5,22.5].every(dy=>pilots.some(b=>near(b.at[0],x+signX*16) && near(b.at[1],y+dy))) ||
        !pair(rear,straight?[[0,20],[0,52]]:[[-16,37],[16,37]])) return 'incorrect 71B9550 drilling';
  } else if (straight) {
    if (!pair(z,[[0,20],[0,52]])) return 'incorrect 175H3100 plate pattern';
  } else {
    const gap=(rear-z)*sign;
    const setback=37-gap;
    const unsprung=codes.includes('70T3550') || codes.includes('70T3550.TLMB');
    const composite=near(gap,2) && (unsprung || codes.includes('71B3550')) || near(gap,3) && unsprung;
    const pinned=pair(z,[[-16,setback],[16,setback]]);
    if (f.modelGapMm!==undefined) {
      if (!near(gap,f.modelGapMm) || !pinned || !holes.every(b=>near(b.d,2) && near(b.t,10)))
        return 'incorrect 173L6100 plate pattern or model gap';
    } else if (!pair(z,[[-16,37],[16,37]]) && !(composite && pinned))
      return 'incorrect 173L6100 plate pattern';
  }
}

function validateHingePair(f, panels, assemblies) {
  const [side, door] = f.panelIds.map(id => panels.get(id));
  const {role, hingeSide, sectionId} = panelSemantics(door);
  requireFit(role === 'door' && ['left','right'].includes(hingeSide) &&
    ['side','partition'].includes(panelSemantics(side).role), 'invalid hinge panels');
  if (!sectionId) requireFit(side.panelId==='side-'+hingeSide,'incorrect hinge carrier');
  if (sectionId) {
    const asm = assemblies.find(a=>a.panels.includes(door));
    const sections = asm.spec?.sections ?? [];
    const index = sections.findIndex(sec=>sec.id===sectionId && sec.doors);
    const left = hingeSide === 'left';
    const boundary = index + (left ? 0 : 1);
    const carrier = boundary === 0 ? 'side-left' : boundary === sections.length ? 'side-right' : 'partition-'+boundary;
    requireFit(index >= 0 && asm.panels.includes(side) && side.panelId === carrier, 'incorrect section hinge carrier');
  }
  const doorOnPlusZ = door.worldMinMm[2] >= side.worldMaxMm[2] - eps;
  const standOff = doorOnPlusZ
    ? door.worldMinMm[2] - side.worldMaxMm[2]
    : side.worldMinMm[2] - door.worldMaxMm[2];
  requireFit(standOff >= -eps && standOff <= 10 + eps, 'invalid hinge front clearance');
  const drilling=hingeDrillingError(f,side,door,doorOnPlusZ);
  requireFit(!drilling,drilling);
  const yOverlap = Math.min(side.worldMaxMm[1], door.worldMaxMm[1]) - Math.max(side.worldMinMm[1], door.worldMinMm[1]);
  requireFit(yOverlap > eps, 'hinge panels do not overlap vertically');
  const xGap = Math.max(side.worldMinMm[0] - door.worldMaxMm[0], door.worldMinMm[0] - side.worldMaxMm[0]);
  requireFit(xGap <= 10 + eps, 'hinge panels horizontally separated');
  const zLo = doorOnPlusZ ? side.worldMaxMm[2] : door.worldMaxMm[2];
  const zHi = doorOnPlusZ ? door.worldMinMm[2] : side.worldMinMm[2];
  requireFit(
    f.position[2] >= zLo - eps && f.position[2] <= zHi + eps &&
    f.position[1] >= Math.max(side.worldMinMm[1], door.worldMinMm[1]) - eps &&
    f.position[1] <= Math.min(side.worldMaxMm[1], door.worldMaxMm[1]) + eps,
    'invalid hinge mount position'
  );
}

function validateRunnerBox(f, panels, frontPlusZ = false) {
  const leftSide = panels.get(f.panelIds[0]);
  const rightSide = panels.get(f.panelIds[1]);
  const clearW = rightSide.worldMinMm[0] - leftSide.worldMaxMm[0];
  requireFit(clearW > eps && near(f.boxSize[0], clearW), 'runner box width does not match opening');
  requireFit(near(f.position[0], leftSide.worldMaxMm[0]), 'runner X position does not align with left side');
  const sideMinZ = Math.max(leftSide.worldMinMm[2], rightSide.worldMinMm[2]);
  const sideMaxZ = Math.min(leftSide.worldMaxMm[2], rightSide.worldMaxMm[2]);
  const zOk = frontPlusZ
    ? f.position[2] <= sideMaxZ + eps && f.position[2] - f.boxSize[2] >= sideMinZ - eps
    : f.position[2] >= sideMinZ - eps && f.position[2] + f.boxSize[2] <= sideMaxZ + eps;
  requireFit(zOk, 'runner box exceeds side depth');
  if (f.requiredMemberPatterns?.includes('560F5500B TANDEM MP ZN')) {
    const z=frontPlusZ?sideMaxZ:sideMinZ;
    requireFit(f.boxSize[2]===550 && sideMaxZ-sideMinZ>=553 && near(f.position[2],z) &&
      f.bores.length===4 && [leftSide,rightSide].every((p,i)=>[37,261].every(d=>f.bores.some(b=>
        b.panelId===p.identity && same(b.axis,[i?1:-1,0,0]) && near(b.d,2) && near(b.t,10) &&
        b.drillMode===2 && near(b.at[1],f.position[1]+39) && near(b.at[2],z+(frontPlusZ?-d:d))))),
      'invalid TANDEM 560F drilling');
  }
  const sideMinY = Math.max(leftSide.worldMinMm[1], rightSide.worldMinMm[1]);
  const sideMaxY = Math.min(leftSide.worldMaxMm[1], rightSide.worldMaxMm[1]);
  requireFit(f.position[1] >= sideMinY - eps && f.position[1] + f.boxSize[1] <= sideMaxY + eps,
    'runner box exceeds side height');
}

// An open pocket has one exception: the signed edge facing its mate.
// Only the smooth faceFace mount allows a gap. Its housing stays on
// the carrier, so the opening grows by exactly the actual side gap.
function pocketEdge({worldMinMm:min,worldMaxMm:max},b,mate,clearance) {
  const end=b.at.map((v,i)=>v+b.t*b.axis[i]);
  requireFit(inside(b.at,min,max) && inside(end,min,max) &&
    b.at.every((v,k)=>b.axis[k] || (v>min[k] && v<max[k])), 'edgeOpen bore center outside panel');
  let crossedAxes=0,axis,high;
  for (let k=0;k<3;k++) {
    if (b.axis[k]) continue;
    const below=b.at[k]-b.d/2 < min[k]-1e-7,above=b.at[k]+b.d/2 > max[k]+1e-7;
    requireFit(!(below && above), 'edgeOpen bore crosses opposite panel edges');
    if (below || above) {
      crossedAxes++;
      axis=k;
      high=above;
    }
  }
  requireFit(crossedAxes === 1, 'edgeOpen bore must open exactly one lateral panel edge');
  const margin=high?max[axis]-b.at[axis]:b.at[axis]-min[axis];
  requireFit(margin<b.d/2-eps,'edgeOpen bore opening below tolerance');
  const gap=mate && (high?mate.worldMinMm[axis]-max[axis]:min[axis]-mate.worldMaxMm[axis]);
  requireFit(mate && gap>=-eps && gap<=clearance+eps &&
    b.at.every((v,i)=>i===axis || (v>=mate.worldMinMm[i]-eps && v<=mate.worldMaxMm[i]+eps)),
    'edgeOpen bore must face the mating panel');
  if (clearance) requireFit(clearance===1 && gap>=-1e-9 && gap<=1+1e-9 &&
    b.d===15 && b.t===12 && same(b.axis,[0,1,0]) && Math.abs(b.d/2-margin-(1+gap))<=1e-9,
    'incorrect smooth FLIPPER edge opening');
  return {axis,high};
}

// Drill entry is measured from the finished plane. Across the drill axis
// the entire closed circle must fit the substrate, including on a return.
export function checkBoreSubstrate(panel,bore,mate,clearance=0) {
  const open=bore.edgeOpen?pocketEdge(panel,bore,mate,clearance):null;
  for (const {edge,clipPanel,thicknessMm} of panel.bands??[]) {
    if (!clipPanel) continue;
    let k, high;
    if (edge==='front') {
      k=panel.frontAxis??2;
      high=near(panel.frontPlaneZ,panel.worldMaxMm[k]);
      requireFit(high || near(panel.frontPlaneZ,panel.worldMinMm[k]),'invalid front edge plane');
    } else {
      const direction=edge==='left' || edge==='right' ? panel.localX : panel.localY;
      k=direction.findIndex(v=>v!==0);
      high=(edge==='right' || edge==='top') === (direction[k]>0);
    }
    if (bore.axis[k]!==0 || (open?.axis===k && open.high===high)) continue;
    const margin=high ? panel.worldMaxMm[k]-bore.at[k] : bore.at[k]-panel.worldMinMm[k];
    requireFit(margin+1e-7>=thicknessMm+bore.d/2,'closed bore crosses clipped substrate on '+panel.identity);
  }
}

export function validateFittingLayout(fittings, assemblies, options = {}) {
  validateFittingIntent(fittings);
  const frontPlusZ = options.frontFacing === '+Z';
  const panels = new Map(assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
  // Calibrated mechanical clearances use cabinet axes. Check the physical
  // bores against the original world envelopes and grooves independently.
  const turns = new Map(assemblies.filter(a=>a.quarterTurn).flatMap(a=>a.panels.map(p=>[p.identity,a.quarterTurn])));
  const local = turns.size ? assemblies.map(a=>a.quarterTurn ? linearAssembly(a) : a) : assemblies;
  const carriers = turns.size ? new Map(local.flatMap(a=>a.panels.map(p=>[p.identity,p]))) : panels;
  const occupied = new Map();
  let count = 0;
  for (const f of fittings) {
    requireFit(f.panelIds.every(id=>panels.has(id)), 'unknown panel');
    requireFit(f.panelIds.every(id=>panelSemantics(panels.get(id)).hingeSide!=='top'),
      'uncalibrated lift hardware');
    const turn = turns.get(f.panelIds[0]);
    if (f.kind !== 'connector' && f.kind !== 'dowel') {
      requireFit(f.panelIds.every(id=>turns.get(id)===turn),'inconsistent mounting frame');
    }
    const mount = turn ? rotateFitting(f,-turn) : f;
    if (f.kind === 'shelfSupport') supportGap(mount,carriers);
    else if (f.kind === 'hinge') validateHingePair(mount,carriers,local);
    else if (f.kind === 'runner') validateRunnerBox(mount,carriers,frontPlusZ);
    else if (f.kind === 'ejector') validateEjectorPair(mount,carriers);
    else {
      const [a,b] = f.panelIds.map(id=>panels.get(id));
      if (f.donor) {
        const k=f.bores[1].axis.findIndex(v=>v!==0);
        requireFit(assemblies.some(owner=>owner.panels.includes(a) && owner.panels.includes(b)) &&
          panelSemantics(a).role==='side' && ['bottom','top'].includes(panelSemantics(b).role) &&
          Math.abs(a.localZ[k])===1 && Math.abs(b.localZ[1])===1 &&
          [a,b].every(p=>p.coreThicknessMm===16 && p.finishedThicknessMm===16 && !p.curve && !p.mitreCuts) &&
          near(f.position[1],(b.worldMinMm[1]+b.worldMaxMm[1])/2),'invalid donor seam');
      }
      const overlap = a.worldMinMm.map((v,i)=>Math.min(a.worldMaxMm[i],b.worldMaxMm[i])-Math.max(v,b.worldMinMm[i]));
      requireFit(overlap.filter(v=>near(v,0)).length===1 && overlap.every(v=>v>=-eps), 'panels do not mate');
      if (f.kind==='dowel') {
        const [h,k] = f.bores;
        requireFit(f.bores.length===2 && same(h.at,k.at) && same(h.axis,k.axis.map(v=>-v)) &&
          near(h.d,k.d), 'inconsistent dowel joint');
      }
    }
    for (const b of f.bores) {
      const targetPanel = panels.get(b.panelId);
      const {worldMinMm:min,worldMaxMm:max} = targetPanel;
      const axis = b.axis.findIndex(v=>v!==0);
      requireFit(near(b.at[axis], b.axis[axis]>0 ? min[axis] : max[axis]), 'entry plane');
      const end = b.at.map((v,i)=>v+b.t*b.axis[i]);
      const lo = end.map((v,i)=>Math.min(v,b.at[i])-(i===axis?0:b.d/2));
      const hi = end.map((v,i)=>Math.max(v,b.at[i])+(i===axis?0:b.d/2));
      if (Array.isArray(targetPanel.grooves) && targetPanel.grooves.length > 0) {
        for (const g of targetPanel.grooves) {
          const hitsGroove = lo.every((v, i) => v < g.worldMaxMm[i] - eps && hi[i] > g.worldMinMm[i] + eps);
          requireFit(!hitsGroove, 'bore intersects panel groove on ' + b.panelId);
        }
      }
      if (!b.edgeOpen) requireFit(inside(lo,min,max) && inside(hi,min,max), 'bore outside panel');
      const mate=b.edgeOpen && panels.get(f.panelIds.find(id=>id!==b.panelId));
      checkBoreSubstrate(targetPanel,b,mate,smoothStudy(f)?1:0);
      if ((b.calculatedDrillMode ?? b.drillMode) === 2) {
        requireFit(b.t < max[axis] - min[axis] - eps, 'blind bore penetrates opposite face');
      } else if ((b.calculatedDrillMode ?? b.drillMode) === 1) {
        requireFit(near(b.t, max[axis] - min[axis]), 'through bore depth must match panel thickness');
      }
      // Conservative exclusion of intersecting bore envelopes, permitting perpendicular
      // bores of one connector (e.g. cam/screw housing + mating bolt bore) inside the same panel.
      const prior = occupied.get(b.panelId) ?? [];
      requireFit(!prior.some(q => {
        if (!lo.every((v, i) => v < q.hi[i] && hi[i] > q.lo[i])) return false;
        const perpSameConnector = f.kind === 'connector' && q.fittingId === f.id &&
          (b.axis[0] * q.axis[0] + b.axis[1] * q.axis[1] + b.axis[2] * q.axis[2]) === 0;
        return !perpSameConnector;
      }), 'overlapping bores');
      prior.push({ fittingId: f.id, axis: b.axis, lo, hi });
      occupied.set(b.panelId, prior);
      count++;
    }
  }
  validateHardwareCompatibility(fittings, carriers);
  return count;
}

// Bounds disambiguate frames only. They may also include native hole extents.
export function resolveFittingMesh(raw, transformed, min, max) {
  requireFit(triple(min) && triple(max) && min.every((v,i)=>v<=max[i]) &&
    raw.length>0 && raw.length%3===0 && raw.length===transformed.length &&
    raw.every(triple) && transformed.every(triple), 'invalid triangle evidence');
  const global = raw.every(v=>inside(v,min,max));
  const local = transformed.every(v=>inside(v,min,max));
  requireFit(global !== local, 'ambiguous or inconsistent mesh frame');
  // Determine precision on native TriLists, before ToGlobal changes the mantissas.
  const float32Source = raw.every(p=>p.every(x=>Math.fround(x)===x));
  return {frame:global?'global':'local', vertices:global?raw:transformed, float32Source};
}

// The support axis is parallel to the cabinet width. Only the portion under the shelf
// contributes to the bearing radius. The collar is outside the footprint.
function verifyShelfContact(vertices, hole, shelf, widthAxis) {
  const depthAxis = 2-widthAxis;
  const [left, underside, front] = [widthAxis,1,depthAxis].map(i=>shelf.worldMinMm[i]);
  const [right, , rear] = [widthAxis,1,depthAxis].map(i=>shelf.worldMaxMm[i]);
  const axisY = hole.at[1], axisZ = hole.at[depthAxis];
  requireFit(axisZ >= front && axisZ <= rear, 'support axis outside shelf');
  let maxSupportRadius = 0;
  let highest = -Infinity;
  const bearing = [];
  for (const v of vertices) {
    const x = v[widthAxis], y = v[1], z = v[depthAxis];
    if (x < left || x > right || z < front || z > rear) continue;
    requireFit(y <= underside + eps, 'support penetrates shelf');
    const radius = Math.hypot(y-axisY,z-axisZ);
    highest = Math.max(highest,y);
    maxSupportRadius = Math.max(maxSupportRadius,radius);
    bearing.push({radius,angle:Math.atan2(z-axisZ,y-axisY)});
  }
  requireFit(maxSupportRadius > 0 && near(axisY + maxSupportRadius, underside), 'no contact under shelf');
  // Do not infer a cylinder from a lone off-axis vertex. Where direct
  // contact is absent, require a rim surrounding the axis at the same radius.
  if (!near(highest,underside)) {
    const angles = bearing.filter(p=>near(p.radius,maxSupportRadius)).map(p=>p.angle).sort((a,b)=>a-b);
    requireFit(angles.length>=3 && angles.every((a,i)=>
      (angles[i+1] ?? angles[0]+2*Math.PI)-a < Math.PI), 'incomplete support rim');
  }
  return maxSupportRadius;
}

function boreMatches(a,b,expectedDrillMode=b.drillMode) {
  return same(a.at,b.at) && same(a.axis,b.axis) && near(a.d,b.d) && near(a.t,b.t) && a.drillMode === expectedDrillMode;
}

function articlePatternRegex(pattern) {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('\\b' + escaped + '\\b');
  return re;
}

export function verifyCompositeMembers(f,item) {
  if (f.assembly!=='composite') {
    requireFit(item && (item.assembly===undefined || item.assembly==='rigid'),'unexpected composite fitting '+f.id);
    for (const entry of f.requiredMemberPatterns??[]) {
      const pattern=typeof entry==='string'?entry:entry.pattern;
      const re = articlePatternRegex(pattern);
      requireFit(re.test(String(item.name ?? '')), 'required member pattern mismatch ' + f.id + ' ' + pattern);
    }
    return;
  }
  const maxMembers = f.kind === 'runner' ? 128 : 64;
  requireFit(item?.assembly === 'composite' && Array.isArray(item.members) &&
    item.members.length >= 2 && item.members.length <= maxMembers &&
    item.members.every(m => m && m.kind !== 'panel' && typeof m.name === 'string') &&
    Number.isSafeInteger(item.carrierCount) && item.carrierCount > 0, 'invalid composite members ' + f.id);
  const code=m=>m.name.split('\r').at(-1).trim().replace(/\s+/gu,' ');
  if (f.requiredMemberPatterns?.[0]==='71B9550') {
    const expected=['71B9550 MB V250 NI',f.requiredMemberPatterns[1]+' MPL V500 NI'];
    const articles=item.members.map(code).filter(s=>/^(?:7[01][BT]|17[35][LH])/.test(s));
    requireFit(articles.length===2 && expected.every(a=>articles.includes(a)),
      'incorrect 71B9550 hinge or plate variant');
  }
  if (f.requiredMemberPatterns?.includes('560F5500B TANDEM MP ZN')) {
    const [root,...children]=item.members;
    requireFit(root.kind==='assembly' && root.parentIndex===null && code(root)==='550H2700.03' &&
      item.carrierCount===4 && children.filter(m=>m.kind==='fastener' && m.boreCount===1 && m.carrier).length===4 &&
      children.filter(m=>m.parentIndex===0 && m.kind==='assembly').length===3 &&
      f.requiredMemberPatterns.every(p=>children.some(m=>m.parentIndex===0 && m.kind==='assembly' && code(m)===p)) &&
      children.every(m=>!m.name.includes('\r') || code(m)==='-Отв.' || f.requiredMemberPatterns.includes(code(m))),
      'incorrect TANDEM wrapper or lock pair');
  }
  for (const entry of f.requiredMemberPatterns??[]) {
    const pattern = typeof entry === 'string' ? entry : entry.pattern;
    const expectedCount = typeof entry === 'string' ? 1 : entry.count;
    const re = articlePatternRegex(pattern);
    const matches=item.members.filter(m=>re.test(m.name.replace(/\u00a0/g,' ')));
    requireFit(matches.length === expectedCount,
      'required member pattern mismatch ' + f.id + ' ' + pattern);
    if (f.modelGapMm===0 || f.diagnosticStud) {
      const name=matches[0].name;
      const allowed=pattern==='70T3550'?['70T3550.TLMB']:[pattern];
      requireFit(allowed.some(code=>name.split(/[^A-Za-z0-9. ]+/).some(part=>
        (' '+part+' ').includes(' '+code+' '))),'unexpected calibration article '+f.id+' '+pattern);
    }
  }
}

// Native leaf meshes share one vertex array. The offsets are in triangles.
// Neither a root name nor an aggregate bounding box identifies the strike.
function checkMemberRanges(item) {
  let next=0;
  for (const [i,m] of item.members.entries()) {
    requireFit(m.firstTriangle===next && Number.isSafeInteger(m.triangleCount) && m.triangleCount>=0 &&
      (i===0 ? m.parentIndex===null : Number.isSafeInteger(m.parentIndex) && m.parentIndex>=0 &&
        m.parentIndex<i && item.members[m.parentIndex].triangleCount===0),
      'invalid member triangle range '+item.id);
    next+=m.triangleCount;
  }
  requireFit(next*3===item.vertices.length,'incomplete member triangle ranges '+item.id);
}

// 955.1008 is an extrusion. The measured 36 triangles form a ten-sided
// prism, not a rectangle with 234 mm² of adhesive. Check both end caps,
// the entire perimeter and opposite uses of every edge, in the door frame.
function checkStrike(item,body,door,bores,turn,workingGapMm) {
  const plates=item.members.filter(m=>articlePatternRegex('955.1008').test(m.name));
  const [plate]=plates;
  requireFit(plates.length===1 && plate.triangleCount>0 && triple(plate.pose?.[0]),
    'missing or ambiguous 955.1008 mesh or pose');
  const local=p=>rotateVector(p,-turn);
  const origin=local(plate.pose[0]);
  const sign=door.worldMinMm[2]>=body.worldMaxMm[2]-eps?1:-1;
  const rear=sign>0?door.worldMinMm[2]:door.worldMaxMm[2];
  const front=sign>0?body.worldMaxMm[2]:body.worldMinMm[2];
  const axis=bores.find(b=>b.panelId===body.identity && near(b.d,10) && same(b.axis,[0,0,-sign]));
  requireFit(axis,'missing 955.1008 magnet axis');
  const start=plate.firstTriangle*3;
  const vertices=item.vertices.slice(start,start+plate.triangleCount*3).map(local);
  const lower=[Infinity,Infinity,Infinity],upper=[-Infinity,-Infinity,-Infinity];
  const depth=p=>sign*(p[2]-rear)+0;
  const roundoff=1e-8;
  const xyNoise=item.float32Source===true?1e-4:roundoff;
  const close=(a,b)=>Math.abs(a-b)<=xyNoise;
  for (const p of vertices) {
    const d=depth(p);
    requireFit(d<=1+roundoff,'955.1008 penetrates door '+item.id+' by '+d+' mm');
    for (let k=0;k<3;k++) {
      lower[k]=Math.min(lower[k],k===2?d:p[k]);
      upper[k]=Math.max(upper[k],k===2?d:p[k]);
    }
  }
  const [minX,minY,minSignedMm]=lower,[maxX,maxY,maxSignedMm]=upper;
  const widthMm=maxX-minX,heightMm=maxY-minY,thicknessMm=maxSignedMm-minSignedMm;
  const center=[(minX+maxX)/2,(minY+maxY)/2,rear];
  const air=Math.abs(maxSignedMm)<=roundoff;
  const modelSide=air?'air-side':'door-side-catalog-convention';
  requireFit(Math.abs(minSignedMm-(air?-1:0))<=roundoff && Math.abs(maxSignedMm-(air?0:1))<=roundoff &&
    Math.abs(thicknessMm-1)<=roundoff,'955.1008 contact or footprint mismatch');
  requireFit(close(origin[0],center[0]) && close(origin[1],center[1]) &&
    Math.abs(depth(origin)-maxSignedMm)<=roundoff,'955.1008 pose mismatch');
  const rotated=panelSemantics(body).role==='side' && close(widthMm,13) && close(heightMm,18);
  requireFit(rotated || close(widthMm,18) && close(heightMm,13),'955.1008 footprint mismatch');
  const lowerMarginMm=minY-door.worldMinMm[1];
  requireFit(lowerMarginMm>=0 && minX>=door.worldMinMm[0] &&
    maxX<=door.worldMaxMm[0] && maxY<=door.worldMaxMm[1],'955.1008 overhang');
  // Either CAD convention represents the same physical 1 mm plate in air.
  const airMm=workingGapMm??sign*(rear-front);
  requireFit(airMm>=thicknessMm-roundoff,'955.1008 cuts carrier');
  // Intersect the observed drill line with the physical magnet-facing cap.
  const distance=(front+sign*(airMm-thicknessMm)-axis.at[2])/axis.axis[2];
  const magnet=axis.at.map((v,k)=>v+distance*axis.axis[k]);

  const rim=plate.triangleCount===12 ? [[-9,-6.5],[9,-6.5],[9,6.5],[-9,6.5]] :
    [[-7,-6.5],[7,-6.5],[8.488696,-3.400368],[9,0],[8.488696,3.400368],
      [7,6.5],[-7,6.5],[-8.488696,3.400368],[-9,0],[-8.488696,-3.400368]];
  const n=rim.length;
  requireFit(plate.triangleCount===4*n-4,'open strike surface');
  const edges=new Map(),points=new Map();
  let contactAreaMm2=0,outerArea=0,axisOnPlate=false;
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  for (let i=0;i<vertices.length;i+=3) {
    const tri=vertices.slice(i,i+3);
    const ids=tri.map(p=>{
      const u=p[0]-center[0],v=p[1]-center[1];
      const index=rim.findIndex(([x,y])=>close(rotated?v:u,x) && close(rotated?-u:v,y));
      const top=Math.abs(depth(p)-maxSignedMm)<=roundoff;
      requireFit(index>=0 && (top || Math.abs(depth(p)-minSignedMm)<=roundoff),'955.1008 distorted prism');
      const id=index+(top?n:0);
      requireFit(!points.has(id) || points.get(id).every((v,k)=>v===p[k]),'open strike surface');
      points.set(id,p);
      return id;
    });
    if (ids.every(j=>j<n) || ids.every(j=>j>=n)) {
      const top=ids[0]>=n,normal=top?sign:-sign;
      const area=normal*cross(...tri)/2;
      requireFit(area>0,'wrong 955.1008 contact normal');
      if (top===air) {
        contactAreaMm2+=area;
        if (tri.every((p,j)=>normal*cross(p,tri[(j+1)%3],magnet)>=-roundoff)) axisOnPlate=true;
      } else outerArea+=area;
    } else {
      const wall=[...new Set(ids.map(j=>j%n))];
      requireFit(wall.length===2 && [1,n-1].includes(Math.abs(wall[0]-wall[1])),'955.1008 twisted wall');
    }
    for (const [j,a] of ids.entries()) {
      const b=ids[(j+1)%3],key=Math.min(a,b)*2*n+Math.max(a,b),bit=a<b?1:2;
      const used=edges.get(key)??0;
      requireFit(a!==b && !(used&bit),'duplicate or reversed strike triangle');
      edges.set(key,used|bit);
    }
  }
  requireFit(points.size===2*n && [...edges.values()].every(bits=>bits===3),'open strike surface');
  let footprint=0;
  for (let i=0;i<n;i++) footprint+=cross(center,points.get(i),points.get((i+1)%n))/2;
  requireFit(axisOnPlate && Math.abs(contactAreaMm2-footprint)<=roundoff &&
    Math.abs(outerArea-footprint)<=roundoff,'955.1008 incomplete contact or missed magnet');
  return {centerMm:rotateVector(center,turn),widthMm,heightMm,lowerMarginMm,minSignedMm,maxSignedMm,
    contactAreaMm2,modelSide,thicknessMm,overhangMm:0};
}

// The CLIP subtree contains both the cup and moving links. Identify the
// cup by its seat in the bored leaf, never by a member index or label alone.
function checkClip(f,item,side,frontZ,bores,turn,collisions,toleranceMm,panels) {
  const holes=bores.filter(b=>b.panelId===side.identity).map(b=>({...b,entry:b.at}));
  const stock={min:side.worldMinMm,max:side.worldMaxMm,holes,toleranceMm:Math.min(toleranceMm,1e-8)};
  const hits=collisions(stock);
  const error='hinge mesh cuts side outside pilots '+f.id;
  const cup=f.bores.find(b=>b.panelId===f.panelIds[1] && b.d===35);
  requireFit(cup && Number.isFinite(f.workingGapMm) && f.workingGapMm>=2 && f.workingGapMm<=3.1,
    'invalid CLIP working gap');
  const sign=cup.axis[2];
  // Matching a bore within machining precision cannot move the side face.
  const depth=p=>sign*(p[2]-frontZ);
  const inCup=p=>Math.hypot(p[0]-cup.at[0],p[1]-cup.at[1])<=cup.d/2+toleranceMm;
  const root=item.members.findIndex(m=>articlePatternRegex('70T3550.TLMB').test(m.name));
  const leaves=item.members.filter((m,k)=>m.triangleCount && (k===root || m.parentIndex===root));
  const points=m=>item.vertices.slice(3*m.firstTriangle,3*(m.firstTriangle+m.triangleCount));
  const seats=leaves.filter(m=>points(m).some(v=>{
    const p=rotateVector(v,-turn);
    return depth(p)>cup.t/2 && depth(p)<=cup.t && inCup(p);
  }));
  requireFit(seats.length<=1,'ambiguous CLIP cup');
  const [seat]=seats;
  if (hits.length) {
    requireFit(seat && hits.every(i=>i>=seat.firstTriangle && i<seat.firstTriangle+seat.triangleCount),error);
    // A sloping triangle can join the flat rim to the bowl. Constrain all
    // three vertices so its entire intersection stays in the front 0.1 mm
    // and inside the projected Ø35 circle (both sets are convex).
    let flat=false;
    for (const i of hits) {
      const tri=item.vertices.slice(i*3,i*3+3).map(v=>rotateVector(v,-turn));
      const flange=p=>Math.abs(depth(p)+0.1)<=toleranceMm+1e-8;
      requireFit(tri.every(p=>inCup(p) && depth(p)>=-0.1-1e-8 &&
        (depth(p)>=0 || flange(p))),error);
      if (tri.every(flange)) flat=true;
    }
    requireFit(flat,error);
  }
  if (!seat) return;
  const shift=rotateVector([0,0,sign*f.workingGapMm],turn);
  const installed=prepareMesh(points(seat).map(p=>p.map((v,k)=>v+shift[k])));
  for (const [id,p] of panels) {
    if (id===f.panelIds[1]) continue;
    requireFit(installed({min:p.worldMinMm,max:p.worldMaxMm,toleranceMm:stock.toleranceMm}).length===0,
      'installed CLIP cup cuts panel '+id);
  }
}

function verifyDoorMembers(f,item,owner,bores,collisions,toleranceMm,allPanels) {
  const turn=owner.quarterTurn??0;
  const panels=linearAssembly(owner).panels;
  const [carrier,door]=f.panelIds.map(id=>panels.find(p=>p.identity===id));
  requireFit(carrier && door,'missing door fitting carrier');
  const plus=door.worldMinMm[2]>=carrier.worldMaxMm[2]-eps;
  const local=rotateFitting({...f,bores},-turn);
  if (f.kind==='hinge') {
    const drilling=hingeDrillingError(local,carrier,door,plus,item);
    requireFit(!drilling,drilling);
    if (f.modelGapMm===0) {
      const side=owner.panels.find(p=>p.identity===carrier.identity);
      const frontZ=plus?carrier.worldMaxMm[2]:carrier.worldMinMm[2];
      checkClip(local,item,side,frontZ,bores,turn,collisions,toleranceMm,allPanels);
    }
  } else {
    if (f.modelGapMm!==undefined) checkMagnetDrilling(local,carrier,door,plus);
    return {strikePlate:checkStrike(item,carrier,door,local.bores,turn,f.workingGapMm)};
  }
}

// Check the local definition on its own carrier before trusting the
// transformed definition or the independently resolved machining.
function supportDatum(item,index,pose,at,axis,bore) {
  const raw=item.rawDefinitions?.[index];
  requireFit(item.rawDefinitions?.length===item.definitions.length && raw &&
    boreMatches(raw,{...bore,at,axis}) && pose?.length===4 && pose.every(triple),
    'incorrect local support bore '+item.id);
  const transform=(v,origin)=>pose[0].map((x,k)=>v.reduce((sum,c,i)=>sum+c*(pose[i+1][k]-x),origin?x:0));
  requireFit(boreMatches(item.definitions[index],{...bore,at:transform(raw.at,true),axis:transform(raw.axis,false)}),
    'incorrect support carrier pose '+item.id);
}

// Work in the signed pin frame. Match all rings, not just the overall
// cylinder bounds. Weld sub-micrometre transform noise for edge pairing.
function supportMesh(vertices,pin,k,rings) {
  const edges=new Set(),seen=new Set();
  for (let i=0;i<vertices.length;i+=3) {
    const ids=vertices.slice(i,i+3).map(p=>{
      if (rings) {
        const along=(pin.at[k]-p[k])*pin.axis[k],radius=Math.hypot(p[1]-pin.at[1],p[2-k]-pin.at[2-k]);
        const ring=rings.findIndex(([a,r])=>near(a,along) && near(r,radius));
        requireFit(ring>=0,'unexpected shelf pin profile');
        seen.add(ring);
      }
      return p.map(x=>Math.round(x*1e6)).join(',');
    });
    for (let j=0;j<3;j++) {
      const a=ids[j],b=ids[(j+1)%3],edge=a+'|'+b;
      requireFit(a!==b && !edges.has(edge),'invalid support triangle');
      edges.add(edge);
    }
  }
  requireFit((!rings || seen.size===rings.length) &&
    [...edges].every(edge=>edges.has(edge.split('|').reverse().join('|'))),'incomplete support mesh');
}

function smoothPocket(f,item,panels,k,bores,collisions,toleranceMm) {
  supportGap(f,panels,k);
  const [root,housing,stud]=item.members,[pin,cup]=f.bores;
  const [side,shelf]=f.panelIds.map(id=>panels.get(id));
  requireFit(item.members.length===3 && root.kind==='assembly' && root.triangleCount===0 &&
    root.boreCount===0 && root.carrier===false && item.carrierCount===2 &&
    [housing,stud].every(m=>m.parentIndex===0 && m.kind==='fastener' && m.carrier && m.boreCount===1) &&
    articlePatternRegex(f.requiredMemberPatterns[0]).test(housing.name) && articlePatternRegex('2574 50').test(stud.name),
    'unexpected FLIPPER carriers');
  supportDatum(item,0,housing.pose,[6.5,0,0],[0,-1,0],cup);
  supportDatum(item,1,stud.pose,[0,0,0],[0,0,-1],pin);
  // Check both observations independently of the plan's general bore
  // tolerance. Native transforms leave about 3.3e-8 mm of width noise.
  const inner=(pin.axis[k]<0?side.worldMaxMm:side.worldMinMm)[k];
  requireFit([item.definitions[0],bores[1]].every(h=>
    Math.abs((inner-h.at[k])*pin.axis[k]-6.5)<=1e-7),'incorrect native FLIPPER pocket datum');
  const cut=stud.firstTriangle*3,plate=item.vertices.slice(0,cut);
  requireFit(plate.length && plate.length<item.vertices.length,'missing FLIPPER mesh');
  supportMesh(plate);
  supportMesh(item.vertices.slice(cut),pin,k,[[0,4.5],[1,4.5],[1,2.9],[11,2.9]]);
  const coords=plate.map(p=>[(cup.at[k]-p[k])*pin.axis[k],p[1]-cup.at[1],p[2-k]-cup.at[2-k]]);
  const bounds=op=>[0,1,2].map(i=>coords.reduce((v,p)=>op(v,p[i]),coords[0][i]));
  requireFit(same(bounds(Math.min),[-6.5,-1.2,-9]) && same(bounds(Math.max),[8.5,0,9]),
    'incorrect FLIPPER housing envelope');
  const stock=(p,b)=>({min:p.worldMinMm,max:p.worldMaxMm,holes:[{...b,entry:b.at}],toleranceMm});
  requireFit(!collisions(stock(side,bores[0])).length,'FLIPPER cuts carrier');
  let radialExcessMm=0;
  const pocket=bores[1];
  const hits=collisions({...stock(shelf,pocket),onIntersection:poly=>{
    for (const p of poly) radialExcessMm=Math.max(radialExcessMm,
      Math.hypot(p[0]-pocket.at[0],p[2]-pocket.at[2])-pocket.d/2);
  }});
  // Preserve the diagnostic geometry. A full readback rejects every hit.
  return {intersectingTriangles:hits.length,radialExcessMm};
}

function verifyDonor(f,item,assemblies) {
  const x=f.bores[1].axis, origin=f.position.map((v,i)=>v-16*x[i]);
  const owner=assemblies.find(a=>f.panelIds.every(id=>a.panels.some(p=>p.identity===id)));
  const basis=[x,[0,-1,0],[x[2],0,-x[0]]];
  requireFit(owner && item.ownerAssemblyId===owner.id && item.nativeDatumMode===3 &&
    JSON.stringify(item.connectedPanelIds)===JSON.stringify(f.panelIds) &&
    item.pose?.length===4 && same(item.pose[0],origin) &&
    basis.every((axis,i)=>same(item.pose[i+1],axis.map((v,j)=>v+origin[j]))),
    'donor owner, links, datum or pose mismatch '+f.id);
  const local=(u,sign,d,t,drillMode)=>({at:[u,0,0],axis:[sign,0,0],d,t,drillMode});
  const screw=f.kind==='connector';
  const raw=screw?[local(0,1,8,16,1),local(16,1,5,35,2)]:[local(16,1,8,20,2),local(16,-1,8,10,2)];
  requireFit(Array.isArray(item.rawDefinitions) && item.rawDefinitions.length===2 &&
    raw.every((h,i)=>boreMatches(item.rawDefinitions[i],h) &&
      boreMatches(item.definitions[i],f.bores[screw?i:1-i])), 'donor local definition mismatch '+f.id);
}

export function verifyFittingEvidence(fittings, assemblies, actual, calculated, observedBores) {
  requireFit(Array.isArray(actual) && actual.length===fittings.length && Array.isArray(calculated), 'inventory mismatch');
  requireNativeCalibration(fittings,actual);
  const panels = new Map(assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
  validateHardwareCompatibility(fittings,panels,new Map(actual.map(item=>[item.id,item])));
  const remaining = calculated.slice();
  const results = fittings.map(f=>{
    const item = actual.find(o=>o.id===f.id);
    const composite = f.assembly === 'composite';
    requireFit(item && item.datumMode===f.datumMode && Array.isArray(item.definitions) &&
      item.definitions.length===f.bores.length, 'missing fitting or native definitions');
    verifyCompositeMembers(f,item);
    if (f.donor) verifyDonor(f,item,assemblies);
    const definitions = item.definitions.slice(), matched=[];
    let nativeHole;
    for (const b of f.bores) {
      const defBore = b.definitionStandoffMm !== undefined
        ? {
            ...b,
            at: b.at.map((v, i) => v - b.definitionStandoffMm * b.axis[i]),
            t: b.t + b.definitionStandoffMm
          }
        : b;
      const index = definitions.findIndex(h=>boreMatches(h,defBore,b.drillMode));
      requireFit(index>=0, 'native hole mismatch ' + f.id);
      const [definition] = definitions.splice(index,1);
      nativeHole ??= definition;
      const calcDrillMode = b.calculatedDrillMode ?? b.drillMode;
      const matches = remaining.filter(h=>h.fittingId===f.id && h.panelId===b.panelId && boreMatches(h,b,calcDrillMode));
      requireFit(matches.length===1, 'calculated bore mismatch ' + f.id);
      observedBores?.set(b,matches[0]);
      matched.push(matches[0]);
      remaining.splice(remaining.indexOf(matches[0]),1);
    }
    const {vertices,frame} = item;
    requireFit(Array.isArray(vertices), 'missing mesh evidence');
    if (f.meshPolicy==='drilling-only') {
      requireFit((f.kind==='dowel' || f.kind==='connector') && !composite && vertices.length===0 && frame==='none',
        f.kind==='dowel' ? 'unexpected dowel mesh' : 'unexpected connector mesh');
      return {id:f.id,physicalMeshVerified:false};
    }
    const toleranceMm = item.float32Source === true ? 1e-4 : 0;
    const collisions = prepareMesh(vertices);
    const supportWidth = f.kind==='shelfSupport' &&
      assemblies.some(a=>a.quarterTurn && a.panels.includes(panels.get(f.panelIds[1]))) ? 2 : 0;
    if (composite) {
      requireFit(vertices.length>0 && vertices.length%3===0 && ['global','local','mixed'].includes(frame), 'physical mesh required');
      const strike=fittingArticles(f,item).includes('955.1008');
      requireFit(!strike || f.kind==='ejector','955.1008 requires an ejector');
      requireFit(!strike || fittingArticles(f).includes('955.1008'),'unexpected adhesive strike');
      if (strike || f.modelGapMm===0 || f.diagnosticStud || item.members.some(m=>m.firstTriangle!==undefined || m.triangleCount!==undefined))
        checkMemberRanges(item);
      const shelfPocket=f.diagnosticStud && smoothPocket(f,item,panels,supportWidth,matched,collisions,toleranceMm);
      const detail=(strike || f.kind==='hinge') && verifyDoorMembers(f,item,
        assemblies.find(a=>a.panels.includes(panels.get(f.panelIds[1]))),matched,collisions,toleranceMm,panels);
      for (const [id,p] of panels) {
        if (f.panelIds.includes(id)) continue;
        requireFit(collisions({id,min:p.worldMinMm,max:p.worldMaxMm,toleranceMm}).length===0,
          'composite mesh cuts foreign panel ' + f.id + ' ' + id);
      }
      return {id:f.id,assembly:'composite',physicalMeshVerified:!shelfPocket?.intersectingTriangles,frame,toleranceMm,
        ...(shelfPocket?{shelfPocket}:{}),
        memberCount:item.members.length,carrierCount:item.carrierCount,...detail};
    }
    requireFit(vertices.length>0 && ['global','local'].includes(frame), 'physical mesh required');
    const foreignPanels = [];
    for (const [id,p] of panels) {
      const panel = {id,min:p.worldMinMm,max:p.worldMaxMm};
      if (f.kind==='shelfSupport' && id===f.panelIds[1]) panel.toleranceMm = toleranceMm;
      const holes = f.bores.filter(b=>b.panelId===id).map(b=>({...b,entry:b.at}));
      if (!holes.length) foreignPanels.push(panel);
      else requireFit(collisions({...panel,holes,toleranceMm}).length===0, 'mesh cuts panel outside bore');
    }
    const multiAxisConnector = f.kind === 'connector' &&
      f.bores.some(b => Math.abs(b.axis[0] * f.bores[0].axis[0] + b.axis[1] * f.bores[0].axis[1] + b.axis[2] * f.bores[0].axis[2]) < 1 - eps);
    if (f.kind==='ejector' || multiAxisConnector) {
      for (const panel of foreignPanels) {
        requireFit(collisions({...panel,toleranceMm}).length===0,
          (f.kind==='ejector' ? 'ejector' : 'connector') + ' mesh cuts foreign panel ' + f.id + ' ' + panel.id);
      }
      return {id:f.id,physicalMeshVerified:true,frame,toleranceMm};
    }
    const gap = f.kind==='shelfSupport' ? supportGap(f,panels,supportWidth) : null;
    const result = verifyCatalogFittingPlacement({vertices,nativeHole,expectedBore:f.bores[0],
      collarClearanceMm:gap,foreignPanels});
    requireFit(result.ok, 'placement ' + f.id + ' ' + result.issues.map(i=>i.code).join(','));
    if (gap!==null) {
      const shelf = panels.get(f.panelIds[1]);
      result.metrics.supportRadiusMm = verifyShelfContact(vertices,nativeHole,shelf,supportWidth);
      if (f.requiredMemberPatterns?.includes('D5')) {
        supportDatum(item,0,item.pose,[0,2.5,0],[-1,0,0],f.bores[0]);
        supportMesh(vertices,f.bores[0],supportWidth,[[-8,2.5],[0,2.5],[0,3.5],[1,3.5],[1,2.5],[9,2.5]]);
        const m=result.metrics;
        requireFit(near(m.collarDiameterMm,7) && near(m.collarThicknessMm,1) && near(m.depthMm,8) &&
          near(m.projectionMm,9) && near(m.shaftDiameterMm,5) && near(m.supportRadiusMm,2.5),'incorrect D5 mesh');
      }
    }
    return {id:f.id,physicalMeshVerified:true,frame,toleranceMm,metrics:result.metrics};
  });
  requireFit(remaining.length===0,'extra calculated bore');
  return results;
}
