import {analyzeOpeningKinematics} from './opening-kinematics.mjs';
import {verifyKitchenHardware} from './kitchen-carcass.mjs';
import {operationSign,usesOperationSigns} from './panel-finish-geometry.mjs';

function requireBay(ok,reason) {
  if (!ok) throw Error('Dishwasher '+reason);
}
const exact=n=>Number.isFinite(n) && n>=0 && n<=3000 && Math.round(n*1000)/1000===n;
const same=(a,b)=>a?.length===3 && b.every((x,i)=>Math.abs(a[i]-x)<1e-6);
const mm=n=>Math.round(n*1000)/1000;

export function checkDishwasher(s) {
  const {dishwasher:d,countertop:c,plinth:p,widthMm:w,heightMm:h,depthMm:z}=s;
  const f=d.facade;
  requireBay(s.shelfCount===0 && !s.sections && !s.back && !s.doors && !s.drawers &&
    !s.fillers && !s.niche && !s.applianceStack && !s.top && !s.gola && !s.shelfThicknessMm &&
    c && !c.leftMm && !c.rightMm && !c.cutouts?.length && p?.sideMode==='under-sides',
    'requires an empty opening, worktop and continuous toe board');
  requireBay([450,600].includes(w) && d.openingWidthMm===w &&
    [d.minHeightMm,d.minDepthMm,d.clearanceMm,d.pivotHeightMm,f.sideGapMm,f.topGapMm,f.thicknessMm,
      h,z,p.heightMm,c.thicknessMm,p.thicknessMm??s.panelThicknessMm].every(n=>exact(n)&&n>0) &&
    [f.bottomGapMm,f.gapMm,d.plinthDropMm,p.frontInsetMm,d.pivotInsetMm,c.rearMm??0,c.frontMm??0].every(exact) &&
    h>=d.minHeightMm && z>=d.minDepthMm && p.heightMm>d.plinthDropMm &&
    d.pivotInsetMm<z && p.heightMm+f.bottomGapMm<d.pivotHeightMm &&
    d.pivotHeightMm<h-f.topGapMm && f.sideGapMm*2<w && f.sideGapMm>=d.clearanceMm &&
    p.frontInsetMm+(p.thicknessMm??s.panelThicknessMm)<=z,'invalid dimensions or insufficient opening');
}

// Horizontal axis fixed to the appliance. Depth is taken from the carcass
// front plane, not from a handle or the possibly relieved toe board.
export function dishwasherDoor(s,p,facing) {
  const {dishwasher:d}=s, axis=facing.endsWith('X')?0:2, plus=facing[0]==='+';
  const back=(plus?p.minMm:p.maxMm)[axis];
  return {...p,frontFacing:facing,hingeSide:'bottom',dishwasher:true,maxAngleDeg:90,
    pivotYMm:d.pivotHeightMm,pivotDepthMm:back+(plus?-1:1)*(d.facade.gapMm+d.pivotInsetMm)};
}

// Establish the incidence graph from the installed supports. Verify the
// physical boards first, then restrict them to each cabinet for the existing
// independent roof, obstruction and side elevation checks.
export function dishwasherViews(rows,plus,bounds,corner,pull=0) {
  const local=new Map();
  const shared=new Set(rows.flatMap(a=>a.panels.filter(p=>p.sharedAssemblyIds!==undefined)));
  for (const unit of rows) {
    const s=unit.spec,d=s?.dishwasher;
    if (!d) {
      requireBay(!unit.panels.some(p=>p.role==='dishwasher-facade'),'undeclared front');
      continue;
    }
    checkDishwasher(s);
    const [x,y,z]=unit.blockOriginMm,W=s.widthMm,D=s.depthMm,H=s.heightMm;
    const toe=s.plinth,T=toe.thicknessMm??s.panelThicknessMm,c=s.countertop,f=d.facade;
    const front=plus?z+D:z, depth=(offset,t)=>mm(plus?front-offset-t:front+offset);
    const limit=corner?.[unit.wing]??{spanMm:bounds.width,depthMm:bounds.depth};
    requireBay(y===0 && x>=0 && x+W<=limit.spanMm && z>=0 && z+D<=limit.depthMm &&
      H+c.thicknessMm<=bounds.height && unit.panels.length===1,'position or inventory');
    const [leaf]=unit.panels;
    const low=toe.heightMm+f.bottomGapMm,high=H-f.topGapMm;
    const back=depth(-f.thicknessMm-f.gapMm,f.thicknessMm);
    requireBay(leaf.panelId==='dishwasher-facade' && leaf.role==='dishwasher-facade' &&
      !leaf.grooves?.length && !leaf.curve && !leaf.mitreCuts?.length &&
      same(leaf.localX,[1,0,0]) && same(leaf.localY,[0,1,0]) &&
      same(leaf.worldMinMm,[x+f.sideGapMm,low,back]) &&
      same(leaf.worldMaxMm,[x+W-f.sideGapMm,high,back+f.thicknessMm]),'incorrect applied front');
    const adjacent=rows.filter(a=>a!==unit && a.wing===unit.wing && a.blockOriginMm[1]===0);
    const left=adjacent.find(a=>a.blockOriginMm[0]+a.spec.widthMm===x);
    const right=adjacent.find(a=>a.blockOriginMm[0]===x+W);
    const owner=right?.id===corner?.[unit.wing]?.anchorId?right:left;
    for (const a of [left,right]) {
      const b=a?.spec;
      requireBay(b && !b.dishwasher && !b.applianceStack && !b.niche && !b.fillers &&
        b.plinth?.sideMode==='under-sides' && b.countertop && b.heightMm===H &&
        b.depthMm===D && a.blockOriginMm[2]===z && !local.has(a.id),'missing or mismatched support');
      local.set(a.id,{...a,panels:a.panels.filter(p=>!['countertop','plinth'].includes(p.panelId))});
    }
    requireBay(!left.spec.countertop.rightMm && !right.spec.countertop.leftMm,'overhang in clear opening');
    const members=[left,unit,right];
    const boards=members.flatMap(a=>a.panels.filter(p=>['countertop','plinth'].includes(p.panelId)));
    requireBay(boards.length===2,'shared stock count');
    for (const id of ['countertop','plinth']) {
      const p=owner.panels.find(p=>p.panelId===id), top=id==='countertop';
      const l=left.blockOriginMm[0]-(top?left.spec.countertop.leftMm??0:0);
      const r=x+W+right.spec.widthMm+(top?right.spec.countertop.rightMm??0:0);
      const span=D+(c.frontMm??0)+(c.rearMm??0);
      const rear=top?depth(-(c.frontMm??0),span):depth(toe.frontInsetMm,T);
      requireBay(p && shared.delete(p) && Array.isArray(p.sharedAssemblyIds) &&
        p.sharedAssemblyIds.length===3 && members.every((a,i)=>a.id===p.sharedAssemblyIds[i]) &&
        !p.curve && !p.mitreCuts?.length && same(p.localX,[1,0,0]) &&
        same(p.localY,top?[0,0,-1]:[0,1,0]) &&
        same(p.worldMinMm,[l,top?H:0,rear]) &&
        same(p.worldMaxMm,[r,top?H+c.thicknessMm:toe.heightMm,rear+(top?span:T)]),
        'invalid shared '+id);
      const holes=p.grooves??[];
      if (!top) {
        const drop=d.plinthDropMm,g=holes[0];
        requireBay(holes.length===Number(drop>0) && (!drop || (g.through===true &&
          (g.role===undefined || (g.role==='dishwasher' && g.opId==='dishwasher')) &&
          g.sign===['DW',x-l,W,drop,T].join('-') && g.name==='Dishwasher relief' &&
          g.stopped && g.highFace && g.axis===0 && g.startMm===x-l && g.endMm===x+W-l &&
          Math.abs(g.centerMm-(toe.heightMm-drop/2))<1e-7 && g.widthMm===drop && g.depthMm===T &&
          same(g.worldMinMm,[x,toe.heightMm-drop,rear]) &&
          same(g.worldMaxMm,[x+W,toe.heightMm,rear+T]))),'missing or shifted plinth relief');
        const margin=d.clearanceMm;
        const handleProjectionMm=Math.max(pull,corner?.handleMm[unit.wing]??0);
        const check=analyzeOpeningKinematics({doors:[dishwasherDoor(s,
          {id:leaf.identity,minMm:leaf.worldMinMm,maxMm:leaf.worldMaxMm,handleProjectionMm},plus?'+Z':'-Z')],
          obstacles:[{id:p.identity,minMm:[x,0,rear-margin],maxMm:[x+W,toe.heightMm-drop+margin,rear+T+margin]}]});
        requireBay(check.ok && check.liftSweeps[0].minMm[1]>=margin,'front fouls plinth or floor');
      }
      let assigned=0;
      for (const [a,start,end] of [[left,l,x],[right,x+W,r]]) {
        const slots=top?holes.filter(g=>g.worldMinMm[0]>=start && g.worldMaxMm[0]<=end):[];
        assigned+=slots.length;
        local.get(a.id).panels.push({...p,worldMinMm:[start,...p.worldMinMm.slice(1)],
          worldMaxMm:[end,...p.worldMaxMm.slice(1)],faceSizeMm:[end-start,...p.faceSizeMm.slice(1)],
          grooves:slots.map(g=>{
            if (usesOperationSigns(holes)) {
              requireBay(g.sign===operationSign(g) && g.role==='countertop' &&
                (start===l || g.opId.startsWith('right-')),'shared cut identity');
              const local={...g,opId:start===l?g.opId:g.opId.slice(6),
                startMm:mm(g.startMm-start+l),endMm:mm(g.endMm-start+l)};
              const hole=a.spec.countertop.cutouts?.find(h=>'countertop-'+h.id===local.opId);
              requireBay(hole,'shared cut target');
              local.sign=slots.length>1?operationSign(local):
                ['RECT',hole.id,hole.xMm,hole.frontMm,hole.widthMm,hole.depthMm,g.depthMm].join('-');
              return local;
            }
            if (start===l) return g;
            const suffix='-X'+g.startMm;
            requireBay(g.sign.endsWith(suffix),'shared cut profile or position');
            if (g.opId!==undefined) requireBay(g.opId.startsWith('right-'),'shared cut identity');
            return {...g,...(g.opId!==undefined?{opId:g.opId.slice(6)}:{}),
              sign:g.sign.slice(0,-suffix.length),startMm:g.startMm-(start-l),endMm:g.endMm-(start-l)};
          })});
      }
      if (top) requireBay(assigned===holes.length,'unowned worktop cut');
    }
  }
  requireBay(shared.size===0,'unclaimed shared stock');
  return local;
}

export function verifyDishwasherVolume(recipe,actual) {
  function reserve(a,min,max) {
    verifyKitchenHardware(recipe,[{id:a.id,min,max}],actual);
    for (const box of [...(recipe.ledObstacles??[]),...(recipe.wardrobeRails??[]).flatMap(r=>r.parts)])
      requireBay(min.some((v,k)=>box.maxMm[k]<=v+1e-6 || box.minMm[k]>=max[k]-1e-6),
        'equipment in appliance bay '+box.id);
    for (const b of recipe.assemblies) for (const p of b.panels) requireBay(
      min.some((n,i)=>p.worldMaxMm[i]<=n+1e-6 || p.worldMinMm[i]>=max[i]-1e-6),'obstructed clear volume');
  }
  for (const a of recipe.assemblies) {
    if (!a.spec?.dishwasher) continue;
    const s=a.spec,w=a.quarterTurn?2:0,k=2-w,plus=(a.frontFacing??recipe.frontFacing)[0]==='+';
    const min=[...a.panels[0].worldMinMm],max=[...a.panels[0].worldMaxMm];
    min[w]-=s.dishwasher.facade.sideGapMm;
    max[w]+=s.dishwasher.facade.sideGapMm;
    min[1]=s.plinth.heightMm;
    max[1]=s.heightMm;
    min[k]=mm((plus?min[k]:max[k])+(plus?-s.dishwasher.facade.gapMm-s.depthMm:s.dishwasher.facade.gapMm));
    max[k]=mm(min[k]+s.depthMm);
    reserve(a,min,max);
    // Below the toe top the machine still needs the floor behind the stock.
    // The setback is measured inward from the installed carcass front.
    const setback=s.plinth.frontInsetMm+(s.plinth.thicknessMm??s.panelThicknessMm);
    if (setback<s.depthMm) {
      min[1]=0;
      max[1]=s.plinth.heightMm;
      if (plus) max[k]=mm(max[k]-setback);
      else min[k]=mm(min[k]+setback);
      reserve(a,min,max);
    }
    for (const f of recipe.fittings??[]) requireBay(!f.panelIds.includes(a.panels[0].identity),
      'unexpected mounting in appliance bay');
  }
}
