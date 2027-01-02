// Offsets in the carrier's width/depth frame are pinned to the local box-mode catalog file. The
// fixture with eight holes in fixtures/measured-fittings.mjs is not a native
// drilling template. E2 and the 400 mm catalog inspection each have four.
const mm = x => Math.round(x * 1000) / 1000;
const exact = n => Number.isFinite(n) && n === mm(n);
const same = (x,y) => exact(x) && x === mm(y);
const span = (p,k) => mm(p.worldMaxMm[k]-p.worldMinMm[k]);
const front = (p,f) => (f === 1 ? p.worldMaxMm : p.worldMinMm)[2];
const keys = ['bodyDepthMm','drawerHeightMm','bottomRecessMm','boxHeightMm','boxDepthMm',
  'offsetYmm','offsetInwardMm','boreYmm','frontBoreMm','rearBoreMm'];
function check(valid,reason) {
  if (!valid) throw Error('MOVENTO binding: '+reason);
}

export function validateRunnerBinding(b) {
  if (b.article==='560F5500B') {
    if (Object.keys(b).some(k=>!['id','article','catalogId','sha256','panelId'].includes(k)))
      throw Error('TANDEM 560F requires fixed box drilling');
    return [b.article,b.sha256].join('|');
  }
  const c = b.calibration, short = b.article === '760H3500S';
  check((short || b.article === '760H4000S') &&
    Object.keys(b).every(k=>['id','article','catalogId','sha256','panelId','calibration'].includes(k)),
    'unsupported article or binding fields');
  check(c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length === keys.length &&
    keys.every(k=>Object.prototype.hasOwnProperty.call(c,k) && exact(c[k])), 'explicit local calibration required');
  // E2 installed 400 incl. 18+2 overlay. Package 1 installed 480 with an
  // inset front. The 500 mm dresser instead needs its explicit overlay gap.
  check(short ? c.bodyDepthMm === 380 : c.bodyDepthMm >= 500-19-20 && c.bodyDepthMm <= 480,
    'uncalibrated body depth');
  check(c.drawerHeightMm >= 40 && c.drawerHeightMm <= 600 &&
    (short ? c.bottomRecessMm === 12 : c.bottomRecessMm >= 12 && c.bottomRecessMm <= 15) &&
    c.boxHeightMm > 0 && c.boxHeightMm <= c.drawerHeightMm &&
    c.boxDepthMm >= (short ? 350 : 400) && c.boxDepthMm <= c.bodyDepthMm &&
    c.boreYmm >= 1 && c.boreYmm <= c.boxHeightMm-1 &&
    c.frontBoreMm >= 1 && c.rearBoreMm >= c.frontBoreMm+2 &&
    c.rearBoreMm <= c.boxDepthMm-1 &&
    mm(c.offsetYmm+c.boreYmm) >= 1 && mm(c.offsetYmm+c.boreYmm) <= c.drawerHeightMm-1 &&
    mm(c.offsetInwardMm+c.frontBoreMm) >= 1 && mm(c.offsetInwardMm+c.rearBoreMm) <= (short ? 340 : 390)-1, 'invalid box or drilling calibration');
  if (!short) check(c.boreYmm === 39 && c.frontBoreMm === 37 && c.rearBoreMm === 293,
    '760H4000S differs from archived catalog drilling');
  return [b.article,b.sha256,...keys.map(k=>c[k])].join('|');
}

function drawerFrame(asm,panel,f) {
  const {spec,panels} = asm;
  check(panel?.role === 'drawer-bottom' && panel.drawerId && (f === 1 || f === -1),
    'expected a declared drawer bottom');
  const sections = spec.sections ?? [spec];
  const index = sections.findIndex(s=>s.drawers?.some(d=>d.id === panel.drawerId));
  check(index >= 0 && (!spec.sections || sections[index].id === panel.sectionId),
    'missing or wrong drawer owner');
  const group = sections[index];
  const drawer = group.drawers.find(d=>d.id === panel.drawerId);
  const tandem=drawer.runner==='blum-tandem-560f';
  const get = (id,axis,role) => {
    const gauge=!tandem ? 16 : role==='drawer-side' ? drawer.sideThicknessMm :
      role==='drawer-bottom' ? drawer.bottomThicknessMm : role.startsWith('drawer-') ?
        drawer.frontBackThicknessMm : spec.panelThicknessMm;
    const p = panels.find(p=>p.panelId === id);
    check(p?.role === role && p.identity === asm.id+'/'+id && !p.curve && !p.mitreCuts?.length &&
      Math.abs(p.localZ?.[axis]) === 1 && p.finishedThicknessMm === gauge &&
      [0,1,2].every(k=>exact(p.worldMinMm?.[k]) && exact(p.worldMaxMm?.[k]) && span(p,k)>0) &&
      span(p,axis) === gauge, 'expected a flat 16 mm panel or declared TANDEM gauge '+id);
    return p;
  };
  const left = index === 0 ? get('side-left',0,'side') : get('partition-'+index,0,'partition');
  const right = index === sections.length-1 ? get('side-right',0,'side') : get('partition-'+(index+1),0,'partition');
  const part = (name,axis,role) => {
    const p = get(drawer.id+'-'+name,axis,'drawer-'+role);
    check(p.drawerId === drawer.id && p.sectionId === panel.sectionId,'wrong drawer part owner');
    return p;
  };
  const a = part('side-left',0,'side'), b = part('side-right',0,'side');
  const bottom = part('bottom',1,'bottom'), face = part('front',2,'front'), back = part('back',2,'back');
  check(bottom === panel,'ambiguous drawer bottom');
  return {drawer,group,left,right,a,b,bottom,face,back};
}

// Check the actual facade separately from its declaration. It remains a
// foreign panel for the independent catalog mesh collision check.
function checkFacade(asm,d,left,right,f,short,datum,sectionId) {
  const cfg = d.front, depth = asm.spec.depthMm;
  const inset = cfg?.mode === 'inset', overlay = cfg?.mode === 'overlay';
  const gap = cfg?.gapMm, edge = cfg?.perimeterGapMm ?? (inset ? 1.5 : 2);
  const t = cfg?.thicknessMm;
  check(cfg && exact(gap) && gap > 0 && gap <= 20 && exact(edge) && edge > 0 && edge <= 20 &&
    exact(cfg.bottomYmm) && cfg.bottomYmm >= 0 && exact(cfg.heightMm) && cfg.heightMm > 0 &&
    cfg.bottomYmm+cfg.heightMm <= asm.spec.heightMm &&
    (short ? overlay && t === 18 && gap === 2 && edge === 2 && depth === 380 :
      inset ? t === 16 && edge === 1.5 && depth === 480 && d.boxFrontZmm >= mm(t+gap) :
      overlay && t === 19 && same(500,depth+t+gap)),
    'missing or uncalibrated drawer facade, gap or installed depth');
  const matches = asm.panels.filter(p=>p.role === 'drawer-facade' && p.drawerId === d.id);
  const p = matches[0];
  const x0 = mm(left.worldMaxMm[0]+edge-(inset ? 0 : left.role === 'side' ? 16 : 8));
  const x1 = mm(right.worldMinMm[0]-edge+(inset ? 0 : right.role === 'side' ? 16 : 8));
  const y0 = mm(asm.blockOriginMm[1]+cfg.bottomYmm);
  const outer = mm(datum+(overlay ? f*(t+gap) : 0));
  const z0 = mm(outer-(f===1 ? t : 0));
  const vec = (a,v)=>Array.isArray(a) && a.length === 3 && v.every((n,i)=>same(a[i],n));
  check(matches.length === 1 && p.panelId === d.id+'-facade' && p.identity === asm.id+'/'+p.panelId &&
    p.sectionId === sectionId &&
    !p.curve && !p.mitreCuts?.length && p.finishedThicknessMm === t && p.frontPlaneZ === outer &&
    vec(p.localX,[1,0,0]) && vec(p.localY,[0,1,0]) && vec(p.localZ,[0,0,1]) &&
    vec(p.faceSizeMm,[x1-x0,cfg.heightMm,t]) && vec(p.worldMinMm,[x0,y0,z0]) &&
    vec(p.worldMaxMm,[x1,y0+cfg.heightMm,z0+t]), 'actual drawer facade does not match its owner or geometry');
}

export function runnerSite(asm,binding,panel,f) {
  // The binding compiler projects both carriers, all five drawer parts and
  // the actual facade into one frame. Box dimensions stay in catalog axes
  // even after the mount and drilling points return to the room frame.
  check(!asm.quarterTurn && panel.frontAxis === undefined,'expected a cabinet-frame drawer');
  const {drawer:d,group,left,right,a,b,bottom,face,back} = drawerFrame(asm,panel,f);
  const tandem=binding.article==='560F5500B', short=binding.article==='760H3500S';
  const c=tandem ? {offsetYmm:0,offsetInwardMm:0,boxHeightMm:d.boxHeightMm,boxDepthMm:550,
    boreYmm:39,frontBoreMm:37,rearBoreMm:261} : binding.calibration;
  const {spec,blockOriginMm:origin} = asm;
  const nl = tandem ? 550 : short ? 350 : 400, length = nl-10;
  if (tandem) {
    check(d.runner==='blum-tandem-560f' && d.nominalLengthMm===550 && [17,18,19].includes(d.sideThicknessMm) &&
      Number.isInteger(d.frontBackThicknessMm) && d.frontBackThicknessMm>=8 && d.frontBackThicknessMm<=32 &&
      Number.isInteger(d.bottomThicknessMm) && d.bottomThicknessMm>=4 && d.bottomThicknessMm<=20 &&
      [12,13,14,15].includes(d.bottomRecessMm) && d.boxHeightMm>=40 && d.boxHeightMm<=600 &&
      !d.front && !asm.panels.some(p=>p.drawerId===d.id && p.role==='drawer-facade') &&
      (d.boxFrontZmm??0)===0 && spec.depthMm>=553,'TANDEM 560F requires an internal 550 mm drawer with 17-19 mm sides');
  } else check(d.runner === 'blum-movento-760h' && d.nominalLengthMm === nl &&
    d.sideThicknessMm === 16 && d.frontBackThicknessMm === 16 && d.bottomThicknessMm === 16 &&
    d.bottomRecessMm === c.bottomRecessMm && d.boxHeightMm === c.drawerHeightMm &&
    spec.panelThicknessMm === 16 && spec.depthMm === c.bodyDepthMm,
    'drawer SKU, thickness, height, recess or depth differs from calibration');
  const innerLeft = left.worldMaxMm[0], innerRight = right.worldMinMm[0];
  const width = mm(innerRight-innerLeft);
  const y = a.worldMinMm[1], z = front(a,f);
  const datum = mm(origin[2]+(f===1 ? spec.depthMm : 0));
  if (!tandem) checkFacade(asm,d,left,right,f,short,datum,panel.sectionId);
  const allowance=tandem?49:42;
  const lo = mm(innerLeft+allowance/2), hi = mm(innerRight-allowance/2);
  check(width > allowance && width === (spec.sections ? group.openingWidthMm : spec.widthMm-2*spec.panelThicknessMm) &&
    a.worldMaxMm[0] === lo && b.worldMinMm[0] === hi &&
    exact(d.boxBottomYmm) && exact(d.boxFrontZmm ?? 0) && (d.boxFrontZmm ?? 0) >= 0 &&
    same(y,origin[1]+d.boxBottomYmm) && same(z,datum-f*(d.boxFrontZmm ?? 0)),
    'incorrect opening, side clearance or drawer datum');
  check([a,b].every(p=>p.worldMinMm[1] === y && span(p,1) === d.boxHeightMm &&
    front(p,f) === z && span(p,2) === length) && [bottom,face,back].every(p=>
      p.worldMinMm[0] === lo && p.worldMaxMm[0] === hi) &&
    front(bottom,f) === z && span(bottom,2) === length && same(bottom.worldMinMm[1],y+d.bottomRecessMm) &&
    [face,back].every(p=>p.worldMinMm[1] === bottom.worldMaxMm[1] && p.worldMaxMm[1] === a.worldMaxMm[1]) &&
    front(face,f) === z && same(front(back,f),z-f*(length-d.frontBackThicknessMm)), 'drawer box does not match its five parts');
  const rear = spec.back;
  const usable = mm(spec.depthMm - (rear?.mode === 'grooved'
    ? rear.rearOffsetMm+(rear.grooveWidthMm ?? rear.thicknessMm)
    : rear?.mode === 'inset' ? rear.thicknessMm : 0));
  const Y = mm(y+c.offsetYmm), Z = mm(z-f*c.offsetInwardMm);
  const inset = mm(f*(datum-Z)), reserve = d.minDepthReserveMm ?? 3;
  check(exact(reserve) && reserve >= 3 && mm((d.boxFrontZmm ?? 0)+nl+reserve) <= usable &&
    inset >= 0 && mm(inset+c.boxDepthMm) <= usable &&
    Y >= mm(origin[1]+(spec.plinth?.heightMm ?? 0)+spec.panelThicknessMm) &&
    mm(Y+c.boxHeightMm) <= mm(origin[1]+spec.heightMm-spec.panelThicknessMm) &&
    [left,right].every(p=>front(p,f) === datum && span(p,2) === (p.role === 'side' ? spec.depthMm : usable) &&
      p.worldMinMm[1] <= Y && p.worldMaxMm[1] >= mm(Y+c.boxHeightMm)),
    'runner exceeds opening or carrier depth');
  const bores = [left,right].flatMap((p,i)=>[c.frontBoreMm,c.rearBoreMm].map(distance=>({
    panelId:p.identity, at:[i ? innerRight : innerLeft,mm(Y+c.boreYmm),mm(Z-f*distance)],
    axis:[i ? 1 : -1,0,0], d:2,t:10,drillMode:2
  })));
  return {id:binding.id,catalogId:binding.catalogId,sha256:binding.sha256,kind:'runner',
    assembly:'composite',meshPolicy:'required',datumMode:'box',rotate180Y:f===-1,
    requiredMemberPatterns:tandem ? ['560F5500B TANDEM MP ZN','T51.1700.04KUPP L 100 OR','T51.1700.04KUPP R 100 OR'] :
      [binding.article,{pattern:'T51.7601',count:2}],
    panelIds:[left,right,a,b,bottom,back,...(short ? [] : [face])].map(p=>p.identity),
    boxSize:[width,c.boxHeightMm,c.boxDepthMm],position:[innerLeft,Y,Z],bores};
}

// Transfer a pinned manual site only when the entire fit is reproduced,
// including its two carriers and each blind bore. This is not native approval.
export function runnerCalibration(recipe,binding,source) {
  check(binding.calibration === undefined && source?.kind === 'runner' &&
    source.sha256 === binding.sha256 && source.catalogId === binding.catalogId,
    'invalid calibration source');
  const f = recipe.frontFacing === '+Z' ? 1 : recipe.frontFacing === '-Z' ? -1 : 0;
  const asm = recipe.assemblies.find(a=>a.panels.some(p=>p.identity === binding.panelId));
  check(asm,'missing calibration assembly');
  const panel = asm.panels.find(p=>p.identity === binding.panelId);
  const {drawer,left,a} = drawerFrame(asm,panel,f);
  const bores = source.bores.filter(h=>h.panelId === left.identity);
  check(bores.length === 2 && source.bores.length === 4,'expected exactly four side bores');
  const [frontBoreMm,rearBoreMm] = bores.map(h=>mm(f*(source.position[2]-h.at[2]))).sort((a,b)=>a-b);
  const calibration = {bodyDepthMm:asm.spec.depthMm,drawerHeightMm:drawer.boxHeightMm,
    bottomRecessMm:drawer.bottomRecessMm,boxHeightMm:source.boxSize[1],boxDepthMm:source.boxSize[2],
    offsetYmm:mm(source.position[1]-a.worldMinMm[1]),offsetInwardMm:mm(f*(front(a,f)-source.position[2])),
    boreYmm:mm(bores[0].at[1]-source.position[1]),frontBoreMm,rearBoreMm};
  const b = {...binding,calibration};
  validateRunnerBinding(b);
  const expected = runnerSite(asm,b,panel,f);
  const equal = (x,y)=>x.length === y.length && x.every((v,k)=>v === y[k]);
  const patterns = site=>site.requiredMemberPatterns?.map(p=>typeof p === 'string' ? p+':1' : p.pattern+':'+p.count).sort();
  check(source.assembly === expected.assembly && source.meshPolicy === expected.meshPolicy &&
    source.datumMode === expected.datumMode && source.rotate180Y === expected.rotate180Y &&
    equal(source.position,expected.position) && equal(source.boxSize,expected.boxSize) &&
    source.panelIds.slice(0,2).every((p,i)=>p === expected.panelIds[i]) &&
    equal([...source.panelIds].sort(),[...expected.panelIds].sort()) &&
    source.requiredMemberPatterns && equal(patterns(source),patterns(expected)) &&
    expected.bores.every(h=>source.bores.some(r=>r.panelId === h.panelId && equal(h.axis,r.axis) &&
      equal(h.at,r.at) && h.d === r.d && h.t === r.t && h.drillMode === r.drillMode &&
      r.calculatedDrillMode === undefined && r.edgeOpen === undefined && r.definitionStandoffMm === undefined)),
    'original runner does not reproduce the calibrated placement');
  return calibration;
}
