import {z} from 'zod';
import {cabinetSpecSchema} from '../dist/cabinet-plan.js';
import {planMeasured} from './measured-design.mjs';
import {compileMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {diffMeasuredRecipes} from './measured-diff.mjs';

const id=z.string().min(1).max(160);
const mm=z.number().int().positive().max(100000);
const moduleTarget={moduleId:id};
const opening={...moduleTarget,sectionId:id.optional()};
const spec=cabinetSpecSchema.shape;
const operation=(op,fields)=>z.strictObject({op:z.literal(op),...fields});
const edits=z.array(z.discriminatedUnion('op',[
  operation('resize',{...moduleTarget,width:mm.optional(),height:mm.optional(),depth:mm.optional()}),
  operation('addShelf',opening),operation('removeShelf',opening),
  operation('addSection',{...moduleTarget,section:spec.sections.unwrap().element,existingId:id.optional()}),
  operation('removeSection',{...moduleTarget,sectionId:id}),
  operation('addDrawer',{...opening,drawer:spec.drawers.unwrap().element}),
  operation('removeDrawer',{...opening,drawerId:id}),
  operation('setDoors',{...opening,doors:spec.doors.unwrap().nullable()}),
  operation('setBack',{...moduleTarget,back:spec.back.unwrap().nullable()}),
  operation('setPlinth',{...moduleTarget,plinth:spec.plinth.unwrap().nullable()}),
  operation('setMaterial',{material:z.string().trim().min(1).max(512).regex(/^[^\n\0]+$/),panelId:id.optional()}),
  operation('setEdge',{edge:z.strictObject({thicknessMm:z.number().positive().max(20),
    material:z.string().trim().min(1).max(512).optional()}).nullable()}),
  operation('removeFitting',{id}),
  operation('addFitting',{fitting:z.record(z.string(),z.unknown())})
])).min(1).max(128);

function requireEdit(ok,msg) {
  if (!ok) throw Error(msg);
}

function modules(project) {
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

function rebalanceHeights(c,height,targets=c.sections??[c]) {
  const t=c.panelThicknessMm;
  for (const target of targets) {
    const n=target.shelfCount+1;
    const total=(height-(c.plinth?.heightMm??0)-2*t-(n-1)*(c.shelfThicknessMm??t))*1000;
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
  const width=unit===level?run.width:unit.width;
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

function adjustDepth(c,depth) {
  const all=[c,...(c.sections??[])];
  const front=all.find(s=>s.doors)?.doors ?? all.flatMap(s=>s.drawers??[]).find(d=>d.front?.mode==='overlay')?.front;
  const offset=front==='overlay-double16'?18:front?front.thicknessMm+(front.gapMm??2):
    c.front?c.front.thickness+c.front.gap:0;
  const rear=c.back==='overlay6'?6:c.back?.mode==='overlay'?c.back.thicknessMm:0;
  c.depthMm=depth-offset-rear;
}

function applyModuleEdit(project,mod,op) {
  requireEdit(mod,'Unknown module '+op.moduleId);
  const {c,level}=mod;
  if (op.op==='resize') return resize(project,mod,op);
  if (op.op==='addSection'||op.op==='removeSection') return changeSections(mod,op);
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

// The batch has no side effects. Validate the original, then compile the final
// state once so related edits can move anchors and fittings together.
export function editMeasuredProject(measured,operations,options={}) {
  const project=structuredClone(measured), config=structuredClone(options);
  const before=compileMeasuredDraftRecipe(planMeasured(project),config).recipe;
  const targets=modules(project);
  const bindings=new Map();
  for (const op of edits.parse(operations)) {
    if (op.op==='setMaterial') {
      if (op.panelId) {
        bindings.set(op.panelId,op.material);
      } else {
        requireEdit(!config.materialByPanel,'Use panelId with a complete material map');
        bindings.clear();
        config.materialName=op.material;
      }
    } else if (op.op==='setEdge') config.frontEdgeBand=op.edge;
    else if (op.op==='addFitting') (project.fittings??=[]).push(op.fitting);
    else if (op.op==='removeFitting') {
      const index=project.fittings?.findIndex(f=>f.id===op.id);
      requireEdit(index>=0,'Unknown fitting');
      project.fittings.splice(index,1);
    } else {
      const mod=targets.get(op.moduleId);
      applyModuleEdit(project,mod,op);
      if (op.op==='addSection'||op.op==='removeSection') adjustDepth(mod.c,project.depth);
    }
  }
  project.height=project.runs[0].levels.reduce((h,l)=>h+l.height,0);
  const plan=planMeasured(project);
  if (bindings.size) {
    if (!config.materialByPanel) {
      requireEdit(!config.veneer,'Provide a complete layer map for veneer');
      const draft=compileMeasuredDraftRecipe(plan,config).recipe;
      config.materialByPanel=Object.fromEntries(draft.assemblies.flatMap(a=>a.panels.map(p=>
        [p.identity,{material:p.material,coreMm:p.coreThicknessMm}])));
      delete config.materialName;
    }
    for (const [identity,material] of bindings) {
      requireEdit(Object.hasOwn(config.materialByPanel,identity),'Unknown panel');
      config.materialByPanel[identity].material=material;
    }
  }
  const {recipe,compliance,kinematics}=compileMeasuredDraftRecipe(plan,{
    ...config,kinematics:{...project.kinematics}
  });
  const conflicts=plan.constraints.filter(c=>['outsideRange','overrun','unallocated'].includes(c.status));
  return {ok:compliance.ok && kinematics.ok && !conflicts.length,constraints:plan.constraints,measured:project,options:config,recipe,compliance,kinematics,
    diff:diffMeasuredRecipes(before,recipe),engineeringApproved:false,productionApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false};
}
