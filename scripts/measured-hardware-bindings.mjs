import { panelSemantics,doorGaps,doorSpecFor } from './measured-panel-semantics.mjs';
import { compileCarcassJoinery } from './measured-joinery.mjs';
import {checkBoreSubstrate} from './measured-fittings.mjs';
import { runnerSite,runnerCalibration,validateRunnerBinding } from './measured-runner-binding.mjs';
import { linearAssembly,rotateFitting } from './measured-corner.mjs';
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

function bindingKind(article) {
  switch(article) {
    case '71B9550': case '71B3550': case '70T3550': return 'hinge';
    case 'FLIPPER': case 'D5-collar': return 'shelfSupport';
    case '956A1002': return 'ejector';
    case '2 16230 10 BL': case 'TARGETJ10/P16/M6': return 'connector';
    case '560F5500B': case '760H3500S': case '760H4000S': return 'runner';
    default: throw Error('Hardware binding: unsupported article or binding field');
  }
}

export function bindingOwns(binding,fitting,assemblies) {
  if (fitting.kind !== bindingKind(binding.article)) return false;
  if (fitting.panelIds.includes(binding.panelId)) return true;
  if (fitting.kind !== 'runner') return false;
  // A legacy carrier-only pair cannot establish a second moving drawer.
  const asm=assemblies.find(a=>a.panels.some(p=>p.identity===binding.panelId));
  const parts=asm.panels.filter(p=>fitting.panelIds.includes(p.identity));
  if (!parts.length) return false;
  const other=parts.filter(p=>p.role==='drawer-bottom' && p.drawerId);
  check(other.length===1 && parts.every(p=>!p.drawerId || p.drawerId===other[0].drawerId),
    'manual runner requires a distinct drawer owner');
  return false;
}

export const MAX_HARDWARE_BINDINGS = 1024;
// 37/32 system row, measured inwards from the finished side's front edge.
export const PLATE_173L6100_SETBACK_MM = 37;
export function validateHardwareBindings(bindings) {
  check(Array.isArray(bindings) && bindings.length <= MAX_HARDWARE_BINDINGS,'invalid binding list');
  const ids = new Set(), targets = new Set(), catalogs = new Map(), articles = new Map();
  for (const b of bindings) {
    const kind=bindingKind(b?.article);
    const extra = kind === 'shelfSupport' ? ['frontInsetMm','rearInsetMm','reserveLevels','diagnosticStud','housingArticle'] :
      kind === 'connector' ? ['frontInsetMm','rearInsetMm'] :
      kind === 'ejector' ? ['bodyPanelId','calibration','gapMm','modelGapMm','workingGapMm'] : kind === 'runner' ? ['calibration'] :
      b.article === '71B9550' ? ['plateArticle','endOffsetMm','gapMm','modelGapMm','workingGapMm'] :
      b.article === '70T3550' ? ['calibration','endOffsetMm','gapMm','modelGapMm','workingGapMm'] : ['endOffsetMm'];
    check(only(b,['id','article','catalogId','sha256','panelId','manualSites',...extra]),
      'unsupported article or binding field');
    check(b.gapMm === undefined || [2,3].includes(b.gapMm),'expected a 2 or 3 mm gap');
    if (b.modelGapMm!==undefined || b.workingGapMm!==undefined) doorGaps(b);
    check(id(b.id) && b.id.length <= 52 && !ids.has(b.id) && id(b.catalogId) &&
      typeof b.sha256 === 'string' && /^[0-9a-f]{64}$/.test(b.sha256),'invalid or duplicate ID or catalog pin');
    ids.add(b.id);
    const target=kind+'|'+b.panelId;
    check(typeof b.panelId === 'string' && b.panelId.length > 0 && b.panelId.length <= 256 &&
      !targets.has(target),'missing or duplicate target panel');
    targets.add(target);
    const c = b.calibration;
    let profile = [b.article,b.sha256,c?.cupOffsetMm,c?.pilotOffsetMm,c?.pilotPitchMm,c?.platePitchMm].join('|');
    if (kind === 'runner') {
      profile=validateRunnerBinding(b);
    } else if (kind === 'connector') {
      check(positive(b.frontInsetMm) && positive(b.rearInsetMm),'explicit connector insets required');
    } else if (kind === 'ejector') {
      const offset=n=>n===0 || positive(n);
      check(typeof b.bodyPanelId === 'string' && b.bodyPanelId.length>0 && b.bodyPanelId.length<=256 &&
        only(c,['doorInsetMm','boreFromInnerMm','mountFromInnerMm','mountFromDoorRearMm']) &&
        positive(c.doorInsetMm) && positive(c.boreFromInnerMm) &&
        offset(c.mountFromInnerMm) && c.mountFromInnerMm<=16 &&
        offset(c.mountFromDoorRearMm) && c.mountFromDoorRearMm<=2,
        '956A1002 requires carrier and local mount calibration');
      profile=[b.article,b.sha256,c.boreFromInnerMm,c.mountFromInnerMm,c.mountFromDoorRearMm].join('|');
    } else if (kind === 'shelfSupport') {
      check(b.diagnosticStud===undefined || b.article==='FLIPPER' && b.diagnosticStud==='2574 50' && !b.manualSites,
        'invalid diagnostic FLIPPER stud');
      check(b.article!=='D5-collar' || !b.reserveLevels && !b.manualSites,'unsupported D5 option');
      check(b.housingArticle===undefined || b.diagnosticStud==='2574 50' &&
        ['2574 20','2574 23'].includes(b.housingArticle),'invalid FLIPPER housing or stud');
      profile+='|'+(b.diagnosticStud??'')+'|'+(b.housingArticle??'2574 20');
      for (const d of [b.frontInsetMm,b.rearInsetMm]) {
        check(d === undefined || (positive(d) && d >= 7.5),'invalid FLIPPER inset');
      }
      const levels=b.reserveLevels;
      check(levels===undefined || (Array.isArray(levels) && levels.length===2 &&
        [30,32].includes(levels[1]) && levels[0]===-levels[1]),'invalid FLIPPER reserveLevels');
    } else {
      if (b.article==='71B9550') {
        check(['173L6100','175H3100'].includes(b.plateArticle) && !b.manualSites && b.modelGapMm!==0,
          '71B9550 requires a pinned plate and positive model gap');
        profile+='|'+b.plateArticle;
      }
      if (b.article === '70T3550') checkCalibration(b.calibration);
      check(b.endOffsetMm === undefined || positive(b.endOffsetMm),'invalid hinge end offset');
    }
    check(!catalogs.has(b.catalogId) || catalogs.get(b.catalogId) === profile,'conflicting catalog profile');
    catalogs.set(b.catalogId,profile);
    const variant=b.diagnosticStud ? b.diagnosticStud+'|'+(b.housingArticle??'2574 20') :
      b.plateArticle ? b.article+'|'+b.plateArticle : b.article;
    check(!articles.has(b.sha256) || articles.get(b.sha256)===variant,'conflicting article for catalog file');
    articles.set(b.sha256,variant);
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
    ...(support ? {} : {mechanism:b.article !== '70T3550' ? 'sprung' : 'unsprung'}),
    requiredMemberPatterns:support ? ['2574 20','2574 36'] : [b.article,b.plateArticle??'173L6100'],
    meshPolicy:'required',datumMode:'faceFace',panelIds:[side.identity,panel.identity],position,bores};
}

// Axis to nearest shelf face, independent of the plate's half height.
// Place on the closest free boundary, retaining both end limits and order.
export function avoidShelfLevels(asm,door,levels,clearance,front,reserves=[]) {
  if (clearance===undefined) return levels;
  const left=panelSemantics(door).hingeSide==='left';
  const edge=left?door.worldMinMm[0]:door.worldMaxMm[0];
  const rear=front>0?door.worldMinMm[2]:door.worldMaxMm[2];
  const blocked=[];
  for (const p of asm.panels) {
    if (panelSemantics(p).role!=='shelf' ||
        (left?p.worldMinMm[0]-edge:edge-p.worldMaxMm[0])>=48 ||
        (left?p.worldMaxMm[0]<=edge:p.worldMinMm[0]>=edge) ||
        (front>0?rear-p.worldMaxMm[2]:p.worldMinMm[2]-rear)>=66.5) continue;
    for (const dy of [0,...(reserves.find(r=>r.panelId===p.identity)?.reserveLevels??[])])
      blocked.push([mm(p.worldMinMm[1]+dy-clearance),mm(p.worldMaxMm[1]+dy+clearance)]);
  }
  const free=y=>!blocked.some(([a,b])=>a<y && y<b);
  const edges=blocked.flat().filter(free);
  const lower=mm(door.worldMinMm[1]+60);
  let high=mm(door.worldMaxMm[1]-60);
  const limits=[];
  for (let i=levels.length-1;i>=0;i--) {
    if (!free(high)) high=Math.max(...edges.filter(y=>y<=high));
    if (high<lower) return levels; // The independent clearance audit blocks this layout.
    limits[i]=high;
    high=mm(high-80);
  }
  let low=lower;
  return levels.map((y,i)=>{
    const target=Math.min(limits[i],Math.max(low,y));
    const next=free(target)?target:edges.filter(v=>v>=low && v<=limits[i])
      .sort((a,b)=>Math.abs(a-y)-Math.abs(b-y)||a-b)[0];
    low=mm(next+80);
    return next;
  });
}

// A veneered datum is the finished face, with the substrate displaced
// only by the actual back layer in the signed local panel frame.
function veneer16(p,axis) {
  const gauge=size(p,axis);
  const layers=p.plastics;
  return [16.5,17].includes(gauge) && p.finishedThicknessMm===gauge && p.coreThicknessMm===16 &&
    Array.isArray(layers) && layers.length===(gauge-16)*2 &&
    layers.every(l=>[0,1].includes(l.side) && l.thicknessMm===.5) &&
    new Set(layers.map(l=>l.side)).size===layers.length &&
    p.coreOffsetZMm===(layers.some(l=>l.side===1) ? .5 : 0);
}

function hinges(asm,b,door,f,clearance,bindings) {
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
  const thick=b.article==='71B9550', sprung = thick || b.article === '71B3550';
  const fa = mm((x-edge)*s);
  check(sprung ? (size(side,0)===16 || veneer16(side,0)) && fa===size(side,0)-2 :
    [16,18].includes(size(side,0)) && fa >= 14 && fa <= 16,
    'unsupported outer side or overlay; no partition hinge');
  // Plate holes are measured from the leaf rear. A 3 mm model gap
  // remains a prediction for the new hinges until the reload study.
  const gapMm = (z-front)*f;
  const expectedGap = b.modelGapMm ?? b.gapMm ?? 2;
  check(equal(gapMm,expectedGap),(b.plateArticle??'173L6100')+' pin requires an actual front gap '+expectedGap+' mm, got '+mm(gapMm));
  const plateZ = mm(front-f*(PLATE_173L6100_SETBACK_MM-gapMm));
  const h = size(door,1), t = size(door,2);
  // Bounded draft placement policy only. The engineer still checks mass and load.
  check(size(door,0) <= 600 && (thick ? [32,33].includes(t) :
    sprung ? (t === 16 || t === 18 || veneer16(door,2)) : t === 22),
    'unsupported door width or thickness for '+b.article);
  check(sprung ? h >= 396 && h <= 856 : h >= 857 && h <= 2100,
    'door height outside calibrated policy for '+b.article);
  const count = sprung ? 2 : h <= 1500 ? 3 : 4;
  const offset = b.endOffsetMm ?? 98;
  check(offset >= 60 && 2*offset + 80*(count-1) <= h,'insufficient hinge end spacing');
  const levels = [['bottom',mm(door.worldMinMm[1]+offset)],['top',mm(door.worldMaxMm[1]-offset)]];
  if (count === 3) levels.push(['middle',mm(door.worldMinMm[1]+h/2)]);
  if (count === 4) {
    const step = (h-2*offset)/3;
    levels.push(['middle-1',mm(levels[0][1]+step)],['middle-2',mm(levels[1][1]-step)]);
  }
  if (clearance!==undefined && !b.manualSites) {
    const sorted=[...levels].sort((a,b)=>a[1]-b[1]);
    const adjusted=avoidShelfLevels(asm,door,sorted.map(row=>row[1]),clearance,f,bindings);
    sorted.forEach((row,i)=>row[1]=adjusted[i]);
  }
  const c = sprung ? {cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32} : b.calibration;
  // MD=0. TB is measured from the leaf edge, the cup offset from the side inner face.
  // Preserve old 2 mm recipes for diagnostics, including mismatched calibrations.
  if (!sprung && (expectedGap !== 2 || fa !== 14 || size(side,0) !== 16)) {
    const tb = mm(fa+c.cupOffsetMm-17.5);
    check(equal(11+tb,fa),'70T3550 cup calibration disagrees with overlay at MD 0');
  }
  return levels.map(([suffix,y])=>{
    check(y-16 >= side.worldMinMm[1] && y+16 <= side.worldMaxMm[1],'plate outside side panel');
    const doorBore = (dx,dy,d,t) => ({panelId:door.identity,at:[mm(x+s*dx),mm(y+dy),z],
      axis:[0,0,f],d,t,drillMode:2});
    const straight=b.plateArticle==='175H3100';
    const bores = [doorBore(c.cupOffsetMm,0,35,thick?12.5:13),
      ...[-1,1].map(k=>doorBore(c.pilotOffsetMm,k*c.pilotPitchMm/2,2,10)),
      ...[-1,1].map(k=>({panelId:side.identity,at:[x,straight?y:mm(y+k*c.platePitchMm/2),
        straight?mm(z-f*(36+k*16)):plateZ],
        axis:[-s,0,0],d:2,t:10,drillMode:2}))];
    return site(b,suffix,'hinge',side,door,[x,y,z],bores);
  });
}

function supports(asm,b,shelf,f) {
  check(panelSemantics(shelf).role === 'shelf','expected a shelf');
  flat(shelf,1);
  const d5=b.article==='D5-collar',smooth=b.diagnosticStud==='2574 50';
  check((d5?[16,18,25]:smooth?[16,18,19,22,25,33]:[16,18]).includes(size(shelf,1)) ||
    !d5 && veneer16(shelf,1),'unsupported shelf thickness');
  const y = shelf.worldMinMm[1];
  const front = f === 1 ? shelf.worldMaxMm[2] : shelf.worldMinMm[2];
  const rear = f === 1 ? shelf.worldMinMm[2] : shelf.worldMaxMm[2];
  const a = mm(front-f*(b.frontInsetMm ?? 37)), zBack = mm(rear+f*(b.rearInsetMm ?? 37));
  check((a-zBack)*f >= 15,'insufficient FLIPPER depth or reversed insets');
  return ['left','right'].flatMap(hand=>{
    const left = hand === 'left', s = left ? 1 : -1;
    const edgeX = left ? shelf.worldMinMm[0] : shelf.worldMaxMm[0];
    const carrierX=p=>left?p.worldMaxMm[0]:p.worldMinMm[0];
    const gap=p=>mm((edgeX-carrierX(p))*s);
    const carriers = asm.panels.filter(p=>['side','partition'].includes(panelSemantics(p).role) &&
      (d5 ? gap(p)===1.25 : smooth ? gap(p)>=0 && gap(p)<=1 : gap(p)===0) &&
      p.worldMinMm[1] <= y && p.worldMaxMm[1] >= shelf.worldMaxMm[1]);
    check(carriers.length === 1,'Expected one adjacent carrier per side and correct shelf gap');
    const side = carriers[0];
    const x=carrierX(side);
    flat(side,0);
    check([16,18].includes(size(side,0)) || !d5 && veneer16(side,0),'FLIPPER requires a 16 or 18 mm carrier or veneered core');
    for (const dy of b.reserveLevels??[]) {
      check(mm(y+dy)>=side.worldMinMm[1] && mm(shelf.worldMaxMm[1]+dy)<=side.worldMaxMm[1],
        'FLIPPER reserve level outside carrier');
    }
    return [['front',a],['rear',zBack]].map(([edge,z])=>{
      check(side.worldMinMm[2] <= z-2.5 && side.worldMaxMm[2] >= z+2.5,'FLIPPER outside carrier depth');
      if (d5) return {id:b.id+'-'+hand+'-'+edge,catalogId:b.catalogId,sha256:b.sha256,
        kind:'shelfSupport',assembly:'rigid',datumMode:'faceFace',meshPolicy:'required',
        requiredMemberPatterns:['D5'],panelIds:[side.identity,shelf.identity],position:[x,y,z],
        bores:[{panelId:side.identity,at:[x,mm(y-2.5),z],axis:[-s,0,0],d:5,t:9,drillMode:2}]};
      const mount=site(b,hand+'-'+edge,'shelfSupport',side,shelf,[x,y,z],[
        {panelId:side.identity,at:[x,mm(y+7),z],axis:[-s,0,0],d:5,t:smooth?13:9,drillMode:0,calculatedDrillMode:2},
        {panelId:shelf.identity,at:[mm(x+s*6.5),y,z],axis:[0,1,0],d:15,t:12,drillMode:2,edgeOpen:true}
      ]);
      return smooth?{...mount,diagnosticStud:b.diagnosticStud,requiredMemberPatterns:[b.housingArticle??'2574 20',b.diagnosticStud]}:mount;
    });
  });
}

// The 76 mm definition starts at the door rear. Stage 7.3 observed
// 74 mm in the carrier at 2 mm air. Check the predicted clip on reload.
function magnetic(asm,b,door,f) {
  const {role,hingeSide}=panelSemantics(door);
  check(role==='door' && ['left','right'].includes(hingeSide),'expected a hinged door');
  const body=asm.panels.find(p=>p.identity===b.bodyPanelId);
  const bottom=body?.panelId==='bottom';
  const left=hingeSide==='left', c=b.calibration;
  check(bottom || body?.panelId===(left?'side-right':'side-left'),'expected bottom or closing side');
  flat(door,2);
  flat(body,bottom?1:0);
  const rear=f===1?door.worldMinMm[2]:door.worldMaxMm[2];
  const front=f===1?body.worldMaxMm[2]:body.worldMinMm[2];
  const gap = b.modelGapMm ?? b.gapMm ?? 2, depth = 76-gap;
  check(size(body,bottom?1:0)===16 && equal(f*(rear-front),gap) && size(body,2)>depth,
    '956A1002 needs a 16 mm carrier, the declared gap and blind bore clearance');
  check(c.boreFromInnerMm>=5 && c.boreFromInnerMm<=11 && (!bottom || c.boreFromInnerMm===9),
    'invalid 956A1002 bore offset for carrier');
  const closingEdge=left?door.worldMaxMm[0]:door.worldMinMm[0];
  const inner=left?body.worldMinMm[0]:body.worldMaxMm[0];
  const xy=d=>bottom
    ? [mm(closingEdge+(left?-1:1)*c.doorInsetMm),mm(body.worldMaxMm[1]-d)]
    : [mm(inner+(left?1:-1)*d),mm(door.worldMaxMm[1]-c.doorInsetMm)];
  const bore=xy(c.boreFromInnerMm), mount=xy(c.mountFromInnerMm);
  check(bore.every((v,i)=>v>=door.worldMinMm[i] && v<=door.worldMaxMm[i] &&
    v-5>=body.worldMinMm[i] && v+5<=body.worldMaxMm[i]),'956A1002 misses door or carrier');
  return {id:b.id,catalogId:b.catalogId,sha256:b.sha256,kind:'ejector',assembly:'composite',
    mechanism:'magnetic',requiredMemberPatterns:['956A1002','955.1008'],meshPolicy:'required',
    datumMode:'faceFace',panelIds:[body.identity,door.identity],
    position:[...mount,mm(rear-f*c.mountFromDoorRearMm)],
    bores:[{panelId:body.identity,at:[...bore,front],axis:[0,0,-f],d:10,t:depth,drillMode:2,definitionStandoffMm:gap}]};
}

// Stage 7.4. Keep the seam frame, handedness and bore clipping in the
// existing joinery compiler. The front and rear sites retain separate datums.
function connectors(asm,b,edge,frontFacing) {
  const pad=b.article==='2 16230 10 BL';
  flat(edge,1);
  // A horizontal upper rail shares the top's flush seat and drilling hand.
  // Inset distances refer to this contact alone, never to the full side depth.
  const rail=asm.spec?.top?.mode==='rails' && edge.role===edge.panelId &&
    (edge.role==='rail-front' || edge.role==='rail-rear' && asm.spec.top.rear.orientation==='horizontal') &&
    edge.localZ?.[1]===1 && equal(edge.worldMaxMm[1],asm.blockOriginMm[1]+asm.spec.heightMm);
  check((pad?edge.panelId==='bottom':edge.panelId==='top'||rail) && (size(edge,1)===16 || pad && veneer16(edge,1)),
    'expected 16 mm bottom PAD or top TARGET J10 including a horizontal upper rail');
  const hands=['left','right'];
  const seams=hands.map(hand=>{
    const side=asm.panels.find(p=>p.panelId==='side-'+hand);
    flat(side,0);
    check((size(side,0)===16 || pad && veneer16(side,0)) && b.frontInsetMm+b.rearInsetMm <
      Math.min(side.worldMaxMm[2],edge.worldMaxMm[2])-Math.max(side.worldMinMm[2],edge.worldMinMm[2]),
      'connector needs a 16 mm side and distinct ordered offsets');
    return {receiverPanelId:side.identity,edgePanelId:edge.identity};
  });
  const mating=(target,d,t)=>({target,fromFace:'mating',d,t,drillMode:2});
  const group={catalogId:b.catalogId,sha256:b.sha256,kind:'connector',assembly:'rigid',
    meshPolicy:'drilling-only',seams,...(pad
      ? {datumMode:'face',rotationAngle:0,panelOrder:'receiver-first',edgeFace:'mid',
        localBores:[mating('receiver',5,11.5),mating('edge',8,30)]}
      : {datumMode:'faceFace',panelOrder:'edge-first',edgeFace:'inner',
        localBores:[mating('edge',10,40),
          {target:'edge',fromFace:'edgeMountFace',alongEdgeMm:20,d:10,t:8,drillMode:2},
          mating('receiver',8,13)]})};
  return ['front','rear'].flatMap(end=>{
    const offsets=end==='front'?{zOffsetsFromFrontMm:[b.frontInsetMm]}:{zOffsetsFromRearMm:[b.rearInsetMm]};
    return compileCarcassJoinery([asm],[{...group,idPrefix:end,...offsets}],{frontFacing})
      .map((mount,i)=>({...mount,id:b.id+'-'+hands[i]+'-'+end,requiredMemberPatterns:[b.article]}));
  });
}

// A named manual override can translate a site along the mounting line.
// Other hardware or drilling patterns belong in fully manual fittings.
function verifyMount(fitting,replacement,free=fitting.kind==='hinge'?1:2) {
  check(replacement && replacement.panelIds.length===2 && replacement.panelIds[0] === fitting.panelIds[0] &&
    replacement.panelIds[1] === fitting.panelIds[1],'manual override must preserve the mounting pair');
  check(replacement.catalogId === fitting.catalogId && replacement.sha256 === fitting.sha256 &&
    replacement.assembly === fitting.assembly && replacement.mechanism === fitting.mechanism &&
    replacement.rotationAngle === fitting.rotationAngle &&
    replacement.datumMode === fitting.datumMode && replacement.meshPolicy === fitting.meshPolicy &&
    JSON.stringify(replacement.requiredMemberPatterns) === JSON.stringify(fitting.requiredMemberPatterns),
    'manual site must preserve the pinned hardware profile');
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
  let source = recipe.fittings?.find(f=>f.id === sourceId);
  const owner = recipe.assemblies.find(a=>a.panels.some(p=>p.identity===binding.panelId));
  if (owner?.quarterTurn && source) {
    recipe = {...recipe,assemblies:[linearAssembly(owner)]};
    source = rotateFitting(source,-owner.quarterTurn);
  }
  if(bindingKind(binding.article)==='runner')return runnerCalibration(recipe,binding,source);
  if(binding.article==='956A1002'){
    check(binding.calibration===undefined && !binding.manualSites && source?.kind==='ejector' &&
      source.panelIds[0]===binding.bodyPanelId && source.panelIds[1]===binding.panelId &&
      source.bores.length===1,'invalid 956A1002 calibration source');
    const asm=recipe.assemblies.find(a=>a.panels.some(p=>p.identity===binding.panelId));
    const door=asm?.panels.find(p=>p.identity===binding.panelId);
    const body=asm?.panels.find(p=>p.identity===binding.bodyPanelId);
    check(door && body,'missing magnetic calibration pair');
    const bottom=body.panelId==='bottom', left=panelSemantics(door).hingeSide==='left';
    const fromInner=point=>mm(bottom?body.worldMaxMm[1]-point[1]:
      left?point[0]-body.worldMinMm[0]:body.worldMaxMm[0]-point[0]);
    const [x,y,z]=source.position;
    const calibration={
      doorInsetMm:mm(bottom?(left?door.worldMaxMm[0]-x:x-door.worldMinMm[0]):door.worldMaxMm[1]-y),
      boreFromInnerMm:fromInner(source.bores[0].at),mountFromInnerMm:fromInner(source.position),
      mountFromDoorRearMm:mm(recipe.frontFacing==='+Z'?door.worldMinMm[2]-z:z-door.worldMaxMm[2])
    };
    const [site]=compileHardwareBindings(recipe.assemblies,[{...binding,calibration}],{frontFacing:recipe.frontFacing});
    // Migrating a fixed mount cannot use the translation allowed for manual overrides.
    check(site.position.every((v,i)=>v===source.position[i]),'magnetic mount changed during calibration');
    verifyMount(site,source,bottom?0:1);
    return calibration;
  }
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

export function compileHardwareBindings(assemblies,bindings,{frontFacing,manual=[],shelfClearanceMm}={}) {
  validateHardwareBindings(bindings);
  check(frontFacing === '+Z' || frontFacing === '-Z','missing front orientation');
  const f = frontFacing === '+Z' ? 1 : -1;
  const resolved = [];
  const frames = new Map();
  for (const b of bindings) {
    const owners = assemblies.filter(a=>a.panels.some(p=>p.identity === b.panelId));
    check(owners.length === 1,'unknown or ambiguous panel '+b.panelId);
    const owner = owners[0], turn = owner.quarterTurn;
    // Catalog calibration is relative to each cabinet's width and depth.
    // Resolve it once in that frame, then publish only world datums.
    if (!frames.has(owner)) frames.set(owner,turn ? linearAssembly(owner) : owner);
    const asm = frames.get(owner), panel = asm.panels.find(p=>p.identity === b.panelId);
    const kind=bindingKind(b.article);
    if (kind==='hinge' || kind==='ejector') {
      const doors=doorSpecFor(asm,panel);
      if (doors?.modelGapMm!==undefined || b.modelGapMm!==undefined) {
        const pair=doorGaps(doors);
        check(b.modelGapMm===pair.modelGapMm && b.workingGapMm===pair.workingGapMm &&
          doors?.modelGapMm!==undefined && !b.manualSites,'pinned door gap pair mismatch');
      }
    }
    let sites;
    switch(kind){
      case 'runner': sites=[runnerSite(asm,b,panel,f)];break;
      case 'ejector': sites=[magnetic(asm,b,panel,f)];break;
      case 'connector': sites=connectors(asm,b,panel,frontFacing);break;
      case 'shelfSupport': sites=supports(asm,b,panel,f);break;
      default: sites=hinges(asm,b,panel,f,shelfClearanceMm,bindings);
    }
    const overrides = new Set(b.manualSites ?? []);
    const supplied = manual.filter(m=>bindingOwns(b,m,assemblies))
      .map(m=>turn ? rotateFitting(m,-turn) : m);
    check(supplied.length === overrides.size && supplied.every(m=>overrides.has(m.id)),
      'explicit manualSites required for additional fittings on '+b.panelId);
    for (const fitting of sites) {
      if (b.modelGapMm!==undefined) Object.assign(fitting,doorGaps(b));
      const replacement = supplied.find(m=>m.id === fitting.id);
      if (!overrides.delete(fitting.id)) resolved.push(turn ? rotateFitting(fitting,turn) : fitting);
      else {
        if(kind==='ejector'){
          const free=asm.panels.find(p=>p.identity===b.bodyPanelId).panelId==='bottom'?0:1;
          verifyMount(fitting,replacement,free);
          const v=replacement.bores[0].at[free];
          check(v>=panel.worldMinMm[free] && v<=panel.worldMaxMm[free],'manual ejector misses door');
        } else verifyMount(fitting,replacement);
      }
      for (const bore of (replacement??fitting).bores) {
        const mateId=bore.edgeOpen && fitting.panelIds.find(id=>id!==bore.panelId);
        const mate=mateId && asm.panels.find(p=>p.identity===mateId);
        checkBoreSubstrate(asm.panels.find(p=>p.identity===bore.panelId),bore,mate,b.diagnosticStud?1:0);
      }
    }
    check(!overrides.size,'unknown manual site on '+b.panelId);
    if (kind==='hinge' && supplied.length) {
      const [bottom,top,...middle]=sites.map(site=>
        (supplied.find(m=>m.id===site.id) ?? site).position[1]);
      const ordered=[bottom,...middle,top];
      check(mm(bottom-panel.worldMinMm[1])>=60 && mm(panel.worldMaxMm[1]-top)>=60 &&
        ordered.every((y,i)=>!i || mm(y-ordered[i-1])>=80),'invalid manual hinge spacing');
    }
    if (kind==='connector' && supplied.length) {
      const z=id=>(supplied.find(m=>m.id===id) ?? sites.find(m=>m.id===id)).position[2];
      for (const hand of ['left','right']) {
        const prefix=b.id+'-'+hand+'-';
        check(f*(z(prefix+'front')-z(prefix+'rear'))>0,'reversed manual connector sites');
      }
    }
  }
  return resolved;
}
