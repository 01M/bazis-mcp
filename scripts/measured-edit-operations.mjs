import {measuredFrontOffsetUm} from './measured-transfer.mjs';

export function requireEdit(ok,msg) {
  if (!ok) throw Error(msg);
}

export function modules(project) {
  const result=new Map();
  for (const row of project.corner?[project,project.corner]:[project]) {
    for (const run of row.runs) for (const level of run.levels) {
      for (const unit of level.modules??[level]) {
        if (!unit.cabinet) continue;
        const key=run.id+'/'+level.id+(unit===level?'':'/unit/'+unit.id);
        result.set(key,{row,run,level,unit,c:unit.cabinet});
      }
    }
  }
  return result;
}

// No edit changes a module's identity or its wall order. Read the updated
// carcass plane from the same physical anchor, allowing for overlay backs
// and worktop overhangs. Width deltas must never be charged to both walls.
export function closeCornerWalls(project,corner,targets) {
  for (const [key,row,other] of [['A',project,corner.B],['B',project.corner,corner.A]]) {
    const peer=targets.get(other.anchorId);
    const depth=Math.round(peer.row.depth*1000);
    const face=depth-measuredFrontOffsetUm(peer.c,depth,null,other.anchorId);
    const span=row.runs.reduce((sum,r)=>sum+Math.round(r.width*1000),0);
    row.width=(span+face+project.corner.fillerMm[key]*1000)/1000;
  }
}

function sideSpace(c) {
  return ['left','right'].reduce((sum,side)=>sum+(c.niche?.[side+'GapMm']??0)+
    Math.max(c.fillers?.find(f=>f.side===side)?.widthMm??0,c.countertop?.[side+'Mm']??0),0);
}

// The original complete map has already passed recipe validation. Drop only
// retired identities and require an explicit choice for each new panel.
export function reconcilePanelMaterials(plan,config,bindings) {
  const previous=config.materialByPanel, next={};
  for (const entry of plan.transfer) for (const p of entry.layout.placements) {
    const id=entry.id+'/'+p.panelId;
    const prior=previous[id];
    if (!bindings.has(id)) {
      requireEdit(prior,'Missing material binding for '+id);
      next[id]=prior;
      continue;
    }
    const material=bindings.get(id);
    if (prior?.layers || config.veneer || config.doorVeneer || config.drawerVeneer) {
      requireEdit(prior,'Provide a complete layer map for veneer');
      next[id]={...prior,material};
    } else next[id]={material,coreMm:p.faceSizeMm[2]};
  }
  for (const id of bindings.keys()) requireEdit(Object.hasOwn(next,id),'Unknown panel '+id);
  config.materialByPanel=next;
}

function rebalanceHeights(c,height,targets=c.sections??[c]) {
  const t=c.panelThicknessMm;
  for (const target of targets) {
    const n=target.shelfCount+1;
    const total=(height-(c.countertop?.thicknessMm??0)-(c.plinth?.heightMm??0)-2*t-(n-1)*(c.shelfThicknessMm??t))*1000;
    // Explicit openings are bottom-up datums. Leave the shelves in place
    // relative to the floor panel and take the delta at the top opening.
    if (target.clearHeights?.length===n) {
      const lower=target.clearHeights.slice(0,-1).reduce((sum,h)=>sum+Math.round(h*1000),0);
      requireEdit(total>lower,'Insufficient clear height above the last shelf');
      target.clearHeights[n-1]=(total-lower)/1000;
      continue;
    }
    requireEdit(n>=1 && n<=33 && total>=1000*n,'Insufficient clear height or invalid shelf count');
    const base=Math.floor(total/n);
    target.clearHeights=Array.from({length:n},(_,i)=>(base+Number(i<total%n))/1000);
    if (n===1) delete target.shelfFrontInsetMm;
  }
}

function resize(project,mod,op,joinery) {
  const {row=project,run,unit,level,c}=mod;
  requireEdit(op.width || op.height || op.depth,'Empty resize');
  requireEdit(!op.scope || op.depth,'Resize scope requires depth');
  if (op.width) {
    const delta=op.width-(level===unit?run.width:unit.width);
    if (unit!==level) unit.width=op.width;
    run.width+=delta;
    if (!project.corner) project.width+=delta;
    if (c.sections) c.sections.at(-1).openingWidthMm+=delta;
  }
  if (op.height && op.height!==level.height) {
    // All runs must close at the same final height. A batch can resize several runs.
    level.height=op.height;
    for (const other of level.modules??[level])
      if (other.cabinet) {
        // An automatic shelf must stay automatic on subsequent height edits.
        const body=other.cabinet;
        const explicit=(body.sections??[body]).filter(target=>target.clearHeights !== undefined);
        rebalanceHeights(body,level.height,explicit);
      }
  }
  if (op.depth) {
    if (op.scope==='project' || op.scope==='wing') {
      requireEdit(op.scope===(project.corner?'wing':'project'),
        project.corner?'Use scope wing for corner depth':'Wing depth requires a corner');
      const delta=op.depth-row.depth;
      row.depth=op.depth;
      for (const {row:owner,c:body} of modules(project).values()) if (owner===row) body.depthMm+=delta;
      return;
    }
    const previous=installedDepth(c);
    if (op.depth===previous) return;
    const sole=row.runs.length===1 && run.levels.length===1 && (level.modules?.length??1)===1;
    // All modules share a rear datum. Growing the envelope changes the
    // transfer-frame origin for existing mounts and obstacles.
    if (!sole && op.depth>row.depth) {
      requireEdit(!project.fittings?.length && !joinery?.length && !project.kinematics?.obstacles?.length,
        'Cannot implicitly expand depth with existing fitting, joint or obstacle coordinates');
    }
    if (op.depth>row.depth || (sole && previous===row.depth)) row.depth=op.depth;
    adjustDepth(c,op.depth);
  }
}

function changeSections(mod,op) {
  const {c,unit,level,run}=mod, t=c.panelThicknessMm;
  const width=(unit===level?run.width:unit.width)-sideSpace(c);
  if (op.op==='addSection') {
    if (!c.sections) {
      const first={id:op.existingId??'main',openingWidthMm:width-2*t};
      for (const key of ['shelfCount','clearHeights','drawers','doors']) {
        if (key in c) { first[key]=c[key]; delete c[key]; }
      }
      c.sections=[first];
    }
    c.sections.at(-1).openingWidthMm-=op.section.openingWidthMm+t;
    c.sections.push(op.section);
    if (!op.section.clearHeights) rebalanceHeights(c,level.height,[op.section]);
  } else {
    const index=c.sections?.findIndex(s=>s.id===op.sectionId);
    requireEdit(index>=0,'Unknown section');
    const [removed]=c.sections.splice(index,1);
    c.sections[Math.max(0,index-1)].openingWidthMm+=removed.openingWidthMm+t;
    if (c.sections.length===1) {
      const {id,openingWidthMm,shelfFrontInsetMm,...rest}=c.sections[0];
      requireEdit(!shelfFrontInsetMm && !(c.doors && rest.doors),'Cannot collapse section without loss');
      Object.assign(c,rest);
      delete c.sections;
    }
  }
}

function depthAllowances(c) {
  const all=[c,...(c.sections??[])];
  const front=all.find(s=>s.doors)?.doors ?? all.flatMap(s=>s.drawers??[]).find(d=>d.front?.mode==='overlay')?.front;
  const offset=front==='overlay-double16'?18:front?front.thicknessMm+(front.gapMm??2):
    c.front?c.front.thickness+c.front.gap:0;
  const rear=c.back==='overlay6'?6:c.back?.mode==='overlay'?c.back.thicknessMm:0;
  return {offset:Math.max(offset,c.countertop?.frontMm??0)+(c.niche?.frontGapMm??0),
    rear:Math.max(rear,c.countertop?.rearMm??0)+(c.niche?.rearGapMm??0)};
}

function installedDepth(c) {
  const {offset,rear}=depthAllowances(c);
  return c.depthMm+offset+rear;
}

export function adjustDepth(c,depth) {
  const {offset,rear}=depthAllowances(c);
  c.depthMm=depth-offset-rear;
}

export function applyModuleEdit(project,mod,op,joinery=project.joinery) {
  requireEdit(mod,'Unknown module '+op.moduleId);
  const {c,level}=mod;
  if (op.op==='resize') return resize(project,mod,op,joinery);
  const depth=c.depthMm===undefined?(mod.row??project).depth:installedDepth(c);
  if (op.op==='addSection'||op.op==='removeSection') {
    changeSections(mod,op);
    return adjustDepth(c,depth);
  }
  if (['setCountertop','setFillers','setNiche'].includes(op.op)) {
    const field={setCountertop:'countertop',setFillers:'fillers',setNiche:'niche'}[op.op];
    const oldSpace=sideSpace(c), oldHeight=c.countertop?.thicknessMm??0;
    if (op[field]) c[field]=op[field]; else delete c[field];
    if (c.sections) c.sections.at(-1).openingWidthMm+=oldSpace-sideSpace(c);
    if ((c.countertop?.thicknessMm??0)!==oldHeight) rebalanceHeights(c,level.height);
    return adjustDepth(c,depth);
  }
  if (op.op==='setPlinth') {
    if (op.plinth) c.plinth=op.plinth; else delete c.plinth;
    return rebalanceHeights(c,level.height);
  }
  if (op.op==='setBack') {
    if (op.back) c.back=op.back; else delete c.back;
    return adjustDepth(c,depth);
  }
  const target=op.sectionId?c.sections?.find(s=>s.id===op.sectionId):c;
  requireEdit(target && (target!==c || !c.sections || op.op==='setDoors'),'Unknown or missing section');
  if (op.op==='addShelf'||op.op==='removeShelf') {
    target.shelfCount+=op.op==='addShelf'?1:-1;
    return rebalanceHeights(c,level.height,[target]);
  }
  if (op.op==='setDoors') {
    if (op.doors) target.doors=op.doors; else delete target.doors;
  } else if (op.op==='addDrawer') (target.drawers??=[]).push(op.drawer);
  else {
    const index=target.drawers?.findIndex(d=>d.id===op.drawerId);
    requireEdit(index>=0,'Unknown drawer');
    target.drawers.splice(index,1);
    if (!target.drawers.length) delete target.drawers;
  }
  adjustDepth(c,depth);
}
