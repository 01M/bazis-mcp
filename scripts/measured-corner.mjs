import {doorGaps,doorSpecFor} from './measured-panel-semantics.mjs';

// Rigid quarter turns around Y. Keep the contour, edge numbers, face coordinates
// and drilling definitions local. Only world points receive a translation.
export function rotateVector([x,y,z],turn) {
  if (!turn) return [x,y,z];
  if (turn!==1 && turn!==-1) throw Error('Invalid quarter turn');
  return [turn*z+0,y,-turn*x+0];
}

export function rotateFitting(f,turn) {
  if (!turn) return f;
  return {...f,position:rotateVector(f.position,turn),bores:f.bores.map(h=>({...h,
    at:rotateVector(h.at,turn),axis:rotateVector(h.axis,turn)}))};
}

export function cornerFrame(c,wing,frontFacing) {
  const left=c.turn==='left', plus=frontFacing==='+Z';
  const b=wing==='B', w=c[wing];
  const turn=b?(left?1:-1)*(plus?1:-1):0;
  const x=left!==b?w.lengthMm-w.spanMm:-w.lengthMm;
  const shift=rotateVector([x,0,plus?0:-w.depthMm],turn)
    .map((v,i)=>Math.round((v+c.datumMm[i])*1000)/1000);
  return {turn,shift,facing:b?(left?'+X':'-X'):frontFacing};
}

function cornerTransform(asm,turn,shift,inverse) {
  const vector=v=>rotateVector(v,turn);
  const point=v=>vector(v).map((n,i)=>shift[i]===0?n:Math.round((n+shift[i])*1000)/1000);
  function bounds(p) {
    const a=point(p.worldMinMm), b=point(p.worldMaxMm);
    return {worldMinMm:a.map((n,i)=>Math.min(n,b[i])),worldMaxMm:a.map((n,i)=>Math.max(n,b[i]))};
  }
  const panels=asm.panels.map(p=>{
    const result={...p,...bounds(p),panelOriginMm:vector(p.panelOriginMm),
      localX:vector(p.localX),localY:vector(p.localY),localZ:vector(p.localZ),
      frontPlaneZ:point(inverse && turn?[p.frontPlaneZ,0,0]:[0,0,p.frontPlaneZ])[inverse || !turn?2:0]};
    if (p.grooves) result.grooves=p.grooves.map(g=>({...g,...bounds(g)}));
    if (inverse) delete result.frontAxis;
    else if (turn) result.frontAxis=0;
    return result;
  });
  const result={...asm,blockOriginMm:point(asm.blockOriginMm),panels};
  if (inverse) delete result.quarterTurn;
  else if (turn) result.quarterTurn=turn;
  if (asm.animatedBlocks) result.animatedBlocks=asm.animatedBlocks.map(ab=>{
    const a=ab.animation;
    return !a.axisStartMm?ab:{...ab,animation:{...a,
      axisStartMm:vector(a.axisStartMm),axisEndMm:vector(a.axisEndMm)}};
  });
  return result;
}

export function rotateAssembly(asm,turn,shift=[0,0,0]) {
  return cornerTransform(asm,turn,shift,false);
}

export function linearAssembly(asm,shift) {
  if (!asm.quarterTurn && !shift) return asm;
  const turn=-(asm.quarterTurn??0);
  return cornerTransform(asm,turn,shift?rotateVector(shift.map(n=>-n),turn):[0,0,0],true);
}

// Admission oracle uses distances from the two actual walls, independent
// of the builder's rotation and local offsets. U runs along A, V along B.
export function verifyCorner(recipe) {
  const {corner:c,projectBoundsMm:bounds,assemblies,frontFacing}=recipe;
  const globalPull=(recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion)?.handleProjectionMm??0;
  const requireJoint=(ok,why)=>{if (!ok) throw Error('Corner '+why)};
  const eq=(x,y)=>Number.isFinite(x) && Number.isFinite(y) && Math.abs(x-y)<1e-6;
  const dim=n=>Number.isFinite(n) && n>0 && n<=100000 && Math.round(n*1000)/1000===n;
  requireJoint(c && ['left','right'].includes(c.turn) && ['+Z','-Z'].includes(frontFacing) &&
    dim(c.clearanceMm) && c.A?.lengthMm===bounds.width && c.B?.lengthMm===bounds.depth &&
    dim(bounds.height) && Array.isArray(c.datumMm) && c.datumMm.length===3,'invalid wall definition');
  const left=c.turn==='left',plus=frontFacing==='+Z';
  const origin=[left?0:bounds.width,0,plus?0:bounds.depth];
  requireJoint(origin.every((n,i)=>n===c.datumMm[i]),'datum mismatch');
  // Distances from either wall increase outwards. Restore the service plane
  // only along the depth of that wing, keeping the native frame checks below.
  const shifts=new Map();
  for (const asm of assemblies) for (const p of asm.panels) if (p.role==='door') {
    const {workingGapMm,modelGapMm}=doorGaps(doorSpecFor(asm,p));
    shifts.set(p,workingGapMm-modelGapMm);
  }
  const distance=(p,k)=>{
    const shift=k===(p.frontAxis??2)?shifts.get(p)??0:0;
    return k===1 || (k===0?left:plus)
      ?[p.worldMinMm[k]+shift,p.worldMaxMm[k]+shift]
      :[origin[k]-p.worldMaxMm[k]+shift,origin[k]-p.worldMinMm[k]+shift];
  };
  const upper=new Map(), elevations=new Set();
  requireJoint(c.tiers===undefined || (Array.isArray(c.tiers) && c.tiers.length>0 &&
    c.tiers.length<=assemblies.length),'invalid upper joints');
  for (const tier of c.tiers??[]) {
    const y=tier.bottomMm;
    requireJoint(dim(y) && !elevations.has(y) && (tier.A || tier.B),'invalid upper elevation');
    elevations.add(y);
    for (const [key,other,k] of [['A','B',0],['B','A',2]]) {
      const end=tier[key];
      if (!end) continue;
      const peer=tier[other], asm=assemblies.find(a=>a.id===end.anchorId);
      const {heightMm:h,faceMm:face,startMm:start,fillerMm:f}=end;
      requireJoint(asm?.wing===key && !upper.has(asm.id) && asm.id!==c[key].anchorId &&
        (start===0 || dim(start)) && dim(face) && dim(h) && h===asm.spec.heightMm &&
        !asm.spec.plinth && !asm.spec.countertop && !asm.spec.niche,'invalid upper anchor');
      upper.set(asm.id,end);
      const t=asm.spec.panelThicknessMm;
      function match(id,lo,hi,rear) {
        const p=asm.panels.find(v=>v.panelId===id);
        requireJoint(p && [...distance(p,k),...distance(p,1),...distance(p,2-k)]
          .every((v,i)=>eq(v,[lo,hi,y,y+h,rear,face][i])),'upper '+id+' mismatch');
      }
      const side=(key==='A')===left?'left':'right';
      match('side-'+side,start,start+t,face-asm.spec.depthMm);
      const rear=asm.spec.back;
      requireJoint(eq(face,asm.spec.depthMm+(rear==='overlay6'?6:rear?.mode==='overlay'?rear.thicknessMm:0)),
        'upper wall datum mismatch');
      const strips=asm.panels.filter(p=>p.panelId.startsWith('corner-'));
      requireJoint(strips.length===Number(f!==undefined),'upper joint inventory mismatch');
      if (f!==undefined) {
        const mate=assemblies.find(a=>a.id===peer?.anchorId);
        requireJoint(Number.isSafeInteger(f) && f>0 && f<=3000 && mate && peer.fillerMm &&
          peer.heightMm===h && eq(start,peer.faceMm+f),'upper wall chain mismatch');
        match('corner-filler',peer.faceMm-(key==='A'?mate.spec.panelThicknessMm:0),start,face-t);
        const projection=Math.max(0,...mate.panels
          .filter(p=>['door','drawer-facade'].includes(p.role))
          .map(p=>distance(p,k)[1]-peer.faceMm));
        const pull=Math.max(c.handleMm[other],globalPull);
        requireJoint(f+1e-6>=projection+pull+c.clearanceMm,'upper front clearance on '+key);
      }
    }
  }
  const tierOf=asm=>upper.get(asm.id)??[...upper.values()].find(v=>
    asm.id.startsWith(v.anchorId.split('/').slice(0,2).join('/')+'/unit/'));
  for (const asm of assemblies) {
    requireJoint(['A','B'].includes(asm.wing),'unknown wing');
    const b=asm.wing==='B', turn=left===plus?1:-1;
    requireJoint(asm.quarterTurn===(b?turn:undefined) &&
      asm.frontFacing===(b?(left?'+X':'-X'):frontFacing),'frame mismatch');
    const row=c[asm.wing],anchor=asm.id===row.anchorId, end=upper.get(asm.id);
    const level=tierOf(asm);
    const right=b?[0,0,-turn]:[1,0,0], up=[0,1,0], depth=b?[turn,0,0]:[0,0,1];
    for (const p of asm.panels) {
      const side=['side','partition','drawer-side'].includes(p.role);
      const flat=['shelf','top','bottom','countertop','drawer-bottom','rail-front','rail-rear','appliance-support'].includes(p.role);
      const axes=side?[depth,up,right.map(n=>-n)]:flat?[right,depth.map(n=>-n),up]:[right,up,depth];
      const front=(asm.frontFacing[0]==='+'?p.worldMaxMm:p.worldMinMm)[b?0:2];
      requireJoint(p.role && p.role!=='panel' && eq(front,p.frontPlaneZ) &&
        [p.localX,p.localY,p.localZ].every((v,i)=>axes[i].every((n,j)=>v[j]===n)),
        'missing physical role or inconsistent panel frame');
      requireJoint(p.frontAxis===(b?0:undefined) && [bounds.width,bounds.height,bounds.depth].every((limit,i)=>
        p.worldMinMm[i]>=-1e-6 && p.worldMaxMm[i]<=limit+1e-6),'panel outside project or wrong axis');
      const special=['corner-filler','corner-plinth','corner-support'].includes(p.panelId);
      requireJoint(!special || anchor || end,'unexpected joint panel');
      if (!special && !(anchor && p.panelId==='countertop')) {
        requireJoint(distance(p,b?2:0)[0]>=(level?.startMm??row.lengthMm-row.spanMm)-1e-6 &&
          distance(p,b?0:2)[1]<=row.depthMm+1e-6,'panel outside wing');
      }
    }
  }
  const a=assemblies.find(m=>m.id===c.A.anchorId), b=assemblies.find(m=>m.id===c.B.anchorId);
  requireJoint(a?.wing==='A' && b?.wing==='B' && a.spec.heightMm===b.spec.heightMm &&
    a.spec.plinth?.heightMm===b.spec.plinth?.heightMm &&
    a.spec.countertop?.thicknessMm===b.spec.countertop?.thicknessMm,'incompatible anchors');
  for (const [key,other,asm,peer,k] of [['A','B',a,b,0],['B','A',b,a,2]]) {
    const row=c[key], across=c[other],s=asm.spec,op=peer.spec;
    const f=c.fillerMm[key], handle=Math.max(c.handleMm[other],globalPull), start=across.faceMm+f;
    requireJoint([row.lengthMm,row.depthMm,row.faceMm,row.spanMm,f].every(dim) &&
      (c.handleMm[other]===0 || dim(c.handleMm[other])) &&
      eq(start+row.spanMm,row.lengthMm),'wall chain mismatch');
    const installed=Math.max(...asm.panels.filter(p=>p.role!=='corner-support').map(p=>distance(p,2-k)[1]));
    requireJoint(row.depthMm<=across.lengthMm && installed<=row.depthMm+1e-6 &&
      (!(s.countertop || s.back || s.doors || s.fillers || s.sections?.some(v=>v.doors) ||
        [s,...(s.sections??[])].some(v=>v.drawers?.some(d=>d.front?.mode==='overlay'))) ||
        eq(installed,row.depthMm)),'installed depth mismatch');
    const h=s.heightMm,t=s.panelThicknessMm, pl=s.plinth, y=pl?.heightMm??0;
    function box(id,lo,hi,y0,y1,back,front) {
      const p=asm.panels.find(v=>v.panelId===id);
      requireJoint(p && [...distance(p,k),...distance(p,1),...distance(p,2-k)]
        .every((v,i)=>eq(v,[lo,hi,y0,y1,back,front][i])),id+' joint mismatch');
    }
    box((key==='A')===left?'side-left':'side-right',start,start+t,
      pl?.sideMode==='under-sides'?y:0,h,row.faceMm-s.depthMm,row.faceMm);
    // Upper fronts share the return clearance even on an open base.
    const projection=Math.max(0,...assemblies.filter(m=>m.wing===other && !tierOf(m)).flatMap(m=>m.panels)
      .filter(p=>['door','drawer-facade','dishwasher-facade'].includes(p.role)).map(p=>distance(p,k)[1]-across.faceMm));
    requireJoint(f+1e-6>=projection+handle+c.clearanceMm,'insufficient front and handle clearance on '+key);
    const through=key==='A';
    box('corner-filler',across.faceMm-(through?op.panelThicknessMm:0),start,y,h,row.faceMm-t,row.faceMm);
    const toe=op.plinth, toeT=toe?.thicknessMm??op.panelThicknessMm;
    const toePlane=across.faceMm-(toe?.frontInsetMm??0);
    if (pl) box('corner-plinth',toePlane-(through?toeT:0),start,0,y,
      row.faceMm-pl.frontInsetMm-(pl.thicknessMm??t),row.faceMm-pl.frontInsetMm);
    const ct=s.countertop;
    const support=through && !!ct;
    if (ct) {
      const top=asm.panels.find(p=>p.panelId==='countertop');
      const end=row.faceMm+(ct.frontMm??0), seam=across.faceMm+(op.countertop.frontMm??0);
      requireJoint(top && eq(distance(top,k)[0],through?0:seam) && end<=row.depthMm &&
        eq(distance(top,2-k)[0],0) && eq(distance(top,2-k)[1],end) &&
        eq(top.worldMinMm[1],h),'worktop seam mismatch');
      if (support) box('corner-support',0,Math.min(across.faceMm-op.panelThicknessMm,toePlane-toeT),
        0,h,end-t/2,end+t/2);
    }
    requireJoint(asm.panels.filter(p=>['corner-filler','corner-plinth','corner-support'].includes(p.panelId))
      .length===1+Number(!!pl)+Number(support),'joint inventory mismatch');
  }
}
