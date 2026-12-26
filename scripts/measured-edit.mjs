import {requireEdit,modules,adjustDepth,applyModuleEdit} from './measured-edit-operations.mjs';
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
  operation('setFillers',{...moduleTarget,fillers:spec.fillers.unwrap().nullable()}),
  operation('setCountertop',{...moduleTarget,countertop:spec.countertop.unwrap().nullable()}),
  operation('setNiche',{...moduleTarget,niche:spec.niche.unwrap().nullable()}),
  operation('setBack',{...moduleTarget,back:spec.back.unwrap().nullable()}),
  operation('setPlinth',{...moduleTarget,plinth:spec.plinth.unwrap().nullable()}),
  operation('setMaterial',{material:z.string().trim().min(1).max(512).regex(/^[^\n\0]+$/),panelId:id.optional()}),
  operation('setEdge',{edge:z.strictObject({thicknessMm:z.number().positive().max(20),
    material:z.string().trim().min(1).max(512).optional()}).nullable()}),
  operation('removeFitting',{id}),
  operation('addFitting',{fitting:z.record(z.string(),z.unknown())})
])).min(1).max(128);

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
