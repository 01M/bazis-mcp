import {roofDropMm} from './kitchen-carcass.mjs';
import {defaultNicheGap} from './craft-defaults.mjs';
import {measuredFrontOffsetUm} from './measured-transfer.mjs';

export function requireEdit(ok,msg) {
  if (!ok) throw Error(msg);
}

export function modules(project,original) {
  const result=new Map();
  const widths=new Map(original?.transfer.map(a=>[a.id,a.spec.widthMm]));
  for (const row of project.corner?[project,project.corner]:[project]) {
    for (const run of row.runs) for (const level of run.levels) {
      for (const unit of level.modules??[level]) {
        if (!unit.cabinet) continue;
        const key=run.id+'/'+level.id+(unit===level?'':'/unit/'+unit.id);
        const c=unit.cabinet;
        const upper=level.cornerFillerMm!==undefined || level.cornerInsetMm!==undefined;
        result.set(key,{row,run,level,unit,c,craft:original?.craft,...(upper && widths.has(key)?{spanMm:widths.get(key)+sideSpace(c)}:{})});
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
    for (const tier of corner.tiers??[]) {
      const end=tier[key];
      if (!end) continue;
      const {run,level,unit,c,spanMm}=targets.get(end.anchorId);
      const mate=targets.get(tier[key==='A'?'B':'A']?.anchorId);
      const reach=level.cornerInsetMm??(mate.c.depthMm+depthAllowances(mate.c).rear+level.cornerFillerMm);
      const otherRuns=row.runs.reduce((n,r)=>n+(r===run?0:Math.round(r.width*1000)),0);
      const otherUnits=(level.modules??[]).reduce((n,u)=>n+(u===unit?0:Math.round(u.width*1000)),0);
      const width=(Math.round(row.width*1000)-Math.round(reach*1000)-otherRuns-otherUnits)/1000;
      // A changed perpendicular depth alters only the unit nearest the
      // return. Preserve explicit openings except for its last section.
      if (unit!==level) unit.width=width;
      if (c.sections) c.sections.at(-1).openingWidthMm+=width-spanMm;
    }
  }
}

function sideSpace(c,craft) {
  const gap=defaultNicheGap(c,craft?.profile)??0;
  return ['left','right'].reduce((sum,side)=>sum+(c.niche?.[side+'GapMm']??gap)+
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
    if (prior?.layers || config.veneerByPanel?.[id] || config.veneer || config.doorVeneer || config.drawerVeneer) {
      requireEdit(prior,'Provide a complete layer map for veneer');
      next[id]={...prior,material};
    } else next[id]={material,coreMm:p.faceSizeMm[2]};
  }
  for (const id of bindings.keys()) requireEdit(Object.hasOwn(next,id),'Unknown panel '+id);
  config.materialByPanel=next;
}

// Height changes preserve automatic spacing. Only edits to the number of
// shelves/sections explicitly request a new set of opening dimensions.
function verticalSpace(c) {
  return (c.countertop?.thicknessMm??0)+(c.niche?.bottomGapMm??0)+(c.niche?.topGapMm??0);
}
function rebalanceHeights(c,height,targets=(c.sections??[c]).filter(target=>target.clearHeights !== undefined)) {
  if (c.applianceStack || c.dishwasher) return;
  const t=c.panelThicknessMm;
  for (const target of targets) {
    const n=target.shelfCount+1;
    const total=(height-verticalSpace(c)-(c.plinth?.heightMm??0)-t-roofDropMm(c)-(n-1)*(c.shelfThicknessMm??t))*1000;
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

function resizeHeight(level,op) {
  if (op.height && op.height!==level.height) {
    // All runs must close at the same final height. A batch can resize several runs.
    level.height=op.height;
    for (const other of level.modules??[level])
      if (other.cabinet) rebalanceHeights(other.cabinet,level.height);
  }
}

export function resizeLevel(project,op) {
  const [runId,id,extra]=op.levelId.split('/');
  const rows=project.corner?[project,project.corner]:[project];
  const row=rows.find(r=>r.runs.some(run=>run.id===runId));
  const level=row?.runs.find(r=>r.id===runId).levels.find(l=>l.id===id);
  requireEdit(level && extra===undefined && (level.reserve || level.cabinet || level.modules),'Unknown or unresolved level');
  requireEdit(op.height || op.depth,'Empty level resize');
  resizeHeight(level,op);
  if (op.depth) {
    requireEdit(!level.reserve && op.depth<=row.depth,'Invalid installed tier depth');
    level.depth=op.depth;
    for (const unit of level.modules??[level]) if (unit.cabinet) adjustDepth(unit.cabinet,op.depth);
  }
}

function resize(project,mod,op,joinery) {
  const {row=project,run,unit,level,c}=mod;
  requireEdit(op.width || op.height || op.depth,'Empty resize');
  requireEdit(!op.scope || op.depth,'Resize scope requires depth');
  if (op.width) {
    const delta=op.width-(mod.spanMm??(level===unit?run.width:unit.width));
    if (unit!==level) unit.width=op.width;
    if (mod.spanMm!==undefined) {
      if (level.cornerInsetMm!==undefined)
        level.cornerInsetMm=(Math.round(level.cornerInsetMm*1000)-delta*1000)/1000;
      else level.cornerFillerMm-=delta;
      mod.spanMm=op.width;
    } else run.width+=delta;
    if (!project.corner) project.width+=delta;
    if (c.sections) c.sections.at(-1).openingWidthMm+=delta;
  }
  resizeHeight(level,op);
  if (op.depth) {
    if (op.scope==='project' || op.scope==='wing') {
      requireEdit(op.scope===(project.corner?'wing':'project'),
        project.corner?'Use scope wing for corner depth':'Wing depth requires a corner');
      const delta=op.depth-row.depth;
      row.depth=op.depth;
      for (const {row:owner,c:body,level:tier} of modules(project).values())
        if (owner===row && tier.depth===undefined) body.depthMm+=delta;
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
    if (level.depth!==undefined) {
      requireEdit(unit===level || level.modules.length===1,'Use resizeLevel for a shared tier depth');
      level.depth=op.depth;
    }
    if (op.depth>row.depth || (sole && previous===row.depth)) row.depth=op.depth;
    adjustDepth(c,op.depth);
  }
}

function rebindShelfIds(c,section,split) {
  const prefix='section-'+section.id+'-';
  function rebind(record,key) {
    const id=record?.[key];
    if (!id) return;
    if (split && id.startsWith('shelf-')) record[key]=prefix+id;
    if (!split && id.startsWith(prefix+'shelf-')) record[key]=id.slice(prefix.length);
  }
  for (const rail of [...(section.wardrobeRails??[]),...(c.wardrobeRails??[])]) {
    rebind(rail,'lowerPanelId');
    rebind(rail,'upperPanelId');
  }
  for (const channel of c.ledChannels??[]) {
    rebind(channel,'panelId');
    rebind(channel.cable?.entryRef,'panelId');
  }
}

function changeSections(mod,op) {
  const {c,unit,level,run}=mod, t=c.panelThicknessMm;
  const width=(mod.spanMm??(unit===level?run.width:unit.width))-sideSpace(c,mod.craft);
  if (op.op==='addSection') {
    if (!c.sections) {
      const first={id:op.existingId??'main',openingWidthMm:width-2*t};
      for (const key of ['shelfCount','clearHeights','drawers','doors','wardrobeRails']) {
        if (key in c) { first[key]=c[key]; delete c[key]; }
      }
      rebindShelfIds(c,first,true);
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
      rebindShelfIds(c,c.sections[0],false);
      const {id,openingWidthMm,shelfFrontInsetMm,...rest}=c.sections[0];
      if (c.wardrobeRails && rest.wardrobeRails) rest.wardrobeRails=[...c.wardrobeRails,...rest.wardrobeRails];
      requireEdit(!shelfFrontInsetMm && !(c.doors && rest.doors),'Cannot collapse section without loss');
      Object.assign(c,rest);
      delete c.sections;
    }
  }
}

function depthAllowances(c) {
  const all=[c,...(c.sections??[])];
  const front=c.dishwasher?.facade ?? all.find(s=>s.doors)?.doors ?? all.flatMap(s=>s.drawers??[]).find(d=>d.front?.mode==='overlay')?.front;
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
  const equipment={setLedChannels:'ledChannels',setLedDrivers:'ledDrivers',setWardrobeRails:'wardrobeRails'}[op.op];
  if (equipment) {
    const target=op.sectionId?c.sections?.find(s=>s.id===op.sectionId):c;
    requireEdit(target,'Unknown equipment section');
    if (op[equipment]) target[equipment]=op[equipment];
    else delete target[equipment];
    return;
  }
  const depth=c.depthMm===undefined?(mod.row??project).depth:installedDepth(c);
  if (op.op==='addSection'||op.op==='removeSection') {
    changeSections(mod,op);
    return adjustDepth(c,depth);
  }
  if (['setCountertop','setFillers','setNiche'].includes(op.op)) {
    const field={setCountertop:'countertop',setFillers:'fillers',setNiche:'niche'}[op.op];
    const oldSpace=sideSpace(c,mod.craft), oldHeight=verticalSpace(c);
    if (op[field]) c[field]=op[field]; else delete c[field];
    if (c.sections) c.sections.at(-1).openingWidthMm+=oldSpace-sideSpace(c,mod.craft);
    if (verticalSpace(c)!==oldHeight) rebalanceHeights(c,level.height);
    return adjustDepth(c,depth);
  }
  const field={setTop:'top',setGola:'gola',setDishwasher:'dishwasher',setApplianceStack:'applianceStack'}[op.op];
  if (field) {
    if (field==='applianceStack' && !op.applianceStack && !c.applianceStack) return;
    if (op[field]) c[field]=op[field]; else delete c[field];
    if (field==='applianceStack') {
      c.shelfCount=c.applianceStack?c.applianceStack.bays.length-1:0;
      return;
    }
    if (field==='top') return rebalanceHeights(c,level.height);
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
