export function requireEdit(ok,msg) {
  if (!ok) throw Error(msg);
}

export function modules(project) {
  const result=new Map();
  for (const run of project.runs) for (const level of run.levels) {
    for (const unit of level.modules??[level]) {
      if (!unit.cabinet) continue;
      const key=run.id+'/'+level.id+(unit===level?'':'/unit/'+unit.id);
      result.set(key,{run,level,unit,c:unit.cabinet});
    }
  }
  return result;
}

function sideSpace(c) {
  return ['left','right'].reduce((sum,side)=>sum+(c.niche?.[side+'GapMm']??0)+
    Math.max(c.fillers?.find(f=>f.side===side)?.widthMm??0,c.countertop?.[side+'Mm']??0),0);
}

function rebalanceHeights(c,height,targets=c.sections??[c]) {
  const t=c.panelThicknessMm;
  for (const target of targets) {
    const n=target.shelfCount+1;
    const total=(height-(c.countertop?.thicknessMm??0)-(c.plinth?.heightMm??0)-2*t-(n-1)*(c.shelfThicknessMm??t))*1000;
    requireEdit(n>=1 && n<=33 && total>=1000*n,'Insufficient clear height or invalid shelf count');
    const base=Math.floor(total/n);
    target.clearHeights=Array.from({length:n},(_,i)=>(base+Number(i<total%n))/1000);
    if (n===1) delete target.shelfFrontInsetMm;
  }
}

function resize(project,mod,op) {
  const {run,unit,level,c}=mod;
  requireEdit(op.width || op.height || op.depth,'Empty resize');
  if (op.width) {
    const delta=op.width-(level===unit?run.width:unit.width);
    if (unit!==level) unit.width=op.width;
    run.width+=delta;
    project.width+=delta;
    if (c.sections) c.sections.at(-1).openingWidthMm+=delta;
  }
  if (op.height) {
    // All runs must close at the same final height. A batch can resize several runs.
    level.height=op.height;
    for (const other of level.modules??[level])
      if (other.cabinet) rebalanceHeights(other.cabinet,level.height);
  }
  if (op.depth) {
    const delta=op.depth-project.depth;
    project.depth=op.depth;
    for (const {c:body} of modules(project).values()) body.depthMm+=delta;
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

export function adjustDepth(c,depth) {
  const all=[c,...(c.sections??[])];
  const front=all.find(s=>s.doors)?.doors ?? all.flatMap(s=>s.drawers??[]).find(d=>d.front?.mode==='overlay')?.front;
  const offset=front==='overlay-double16'?18:front?front.thicknessMm+(front.gapMm??2):
    c.front?c.front.thickness+c.front.gap:0;
  const rear=c.back==='overlay6'?6:c.back?.mode==='overlay'?c.back.thicknessMm:0;
  if (c.niche || c.countertop) {
    c.depthMm=depth-Math.max(offset,c.countertop?.frontMm??0)-Math.max(rear,c.countertop?.rearMm??0)
      -(c.niche?.frontGapMm??0)-(c.niche?.rearGapMm??0);
  } else c.depthMm=depth-offset-rear;
}

export function applyModuleEdit(project,mod,op) {
  requireEdit(mod,'Unknown module '+op.moduleId);
  const {c,level}=mod;
  if (op.op==='resize') return resize(project,mod,op);
  if (op.op==='addSection'||op.op==='removeSection') return changeSections(mod,op);
  if (['setCountertop','setFillers','setNiche'].includes(op.op)) {
    const field={setCountertop:'countertop',setFillers:'fillers',setNiche:'niche'}[op.op];
    const oldSpace=sideSpace(c), oldHeight=c.countertop?.thicknessMm??0;
    if (op[field]) c[field]=op[field]; else delete c[field];
    if (c.sections) c.sections.at(-1).openingWidthMm+=oldSpace-sideSpace(c);
    if ((c.countertop?.thicknessMm??0)!==oldHeight) rebalanceHeights(c,level.height);
    return adjustDepth(c,project.depth);
  }
  if (op.op==='setPlinth') {
    if (op.plinth) c.plinth=op.plinth; else delete c.plinth;
    return rebalanceHeights(c,level.height);
  }
  if (op.op==='setBack') {
    if (op.back) c.back=op.back; else delete c.back;
    return adjustDepth(c,project.depth);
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
  adjustDepth(c,project.depth);
}
