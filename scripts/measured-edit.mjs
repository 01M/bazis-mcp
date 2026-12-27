import {requireEdit,modules,applyModuleEdit,reconcilePanelMaterials,closeCornerWalls,resizeLevel} from './measured-edit-operations.mjs';
import {z} from 'zod';
import {cabinetSpecSchema} from '../dist/cabinet-plan.js';
import {planMeasured,dishwasherSchema} from './measured-design.mjs';
import {compileMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {calibrationFromMount} from './measured-hardware-bindings.mjs';
import {diffMeasuredRecipes} from './measured-diff.mjs';

const id=z.string().min(1).max(160);
const mm=z.number().int().positive().max(100000);
const moduleTarget={moduleId:id};
const opening={...moduleTarget,sectionId:id.optional()};
const spec=cabinetSpecSchema.shape;
const operation=(op,fields)=>z.strictObject({op:z.literal(op),...fields});
const edits=z.array(z.discriminatedUnion('op',[
  operation('resize',{...moduleTarget,width:mm.optional(),height:mm.optional(),depth:mm.optional(),
    scope:z.enum(['module','project','wing']).optional()}),
  operation('resizeLevel',{levelId:id,height:mm.optional(),depth:mm.optional()}),
  operation('setDoorLimiter',{doorId:z.string().min(1).max(192),
    angleDeg:z.number().finite().min(1).max(180).nullable()}),
  operation('setCornerFiller',{wing:z.enum(['A','B']),widthMm:mm.max(3000)}),
  operation('addShelf',opening),operation('removeShelf',opening),
  operation('addSection',{...moduleTarget,section:spec.sections.unwrap().element,existingId:id.optional()}),
  operation('removeSection',{...moduleTarget,sectionId:id}),
  operation('addDrawer',{...opening,drawer:spec.drawers.unwrap().element}),
  operation('removeDrawer',{...opening,drawerId:id}),
  operation('setDoors',{...opening,doors:spec.doors.unwrap().nullable()}),
  operation('setFillers',{...moduleTarget,fillers:spec.fillers.unwrap().nullable()}),
  operation('setCountertop',{...moduleTarget,countertop:spec.countertop.unwrap().nullable()}),
  operation('setTop',{...moduleTarget,top:spec.top.unwrap().nullable()}),
  operation('setGola',{...moduleTarget,gola:spec.gola.unwrap().nullable()}),
  operation('setLedChannels',{...moduleTarget,ledChannels:spec.ledChannels.unwrap().nullable()}),
  operation('setLedDrivers',{...moduleTarget,ledDrivers:spec.ledDrivers.unwrap().nullable()}),
  operation('setWardrobeRails',{...opening,wardrobeRails:spec.wardrobeRails.unwrap().nullable()}),
  operation('setApplianceStack',{...moduleTarget,applianceStack:spec.applianceStack.unwrap().nullable()}),
  operation('setDishwasher',{...moduleTarget,dishwasher:dishwasherSchema.nullable()}),
  operation('setNiche',{...moduleTarget,niche:spec.niche.unwrap().nullable()}),
  operation('setBack',{...moduleTarget,back:spec.back.unwrap().nullable()}),
  operation('setPlinth',{...moduleTarget,plinth:spec.plinth.unwrap().nullable()}),
  operation('setMaterial',{material:z.string().trim().min(1).max(512).regex(/^[^\n\0]+$/),panelId:id.optional()}),
  operation('setEdge',{edge:z.strictObject({thicknessMm:z.number().positive().max(20),
    material:z.string().trim().min(1).max(512).optional()}).nullable()}),
  operation('addHardwareBinding',{binding:z.record(z.string(),z.unknown()),calibrateFromFittingId:id.optional()}),
  operation('removeHardwareBinding',{id}),
  operation('removeFitting',{id}),
  operation('addFitting',{fitting:z.record(z.string(),z.unknown())})
])).min(1).max(128);

// The batch has no side effects. Validate the original, then compile the final
// state once so related edits can move anchors and fittings together.
export function editMeasuredProject(measured,operations,options={}) {
  const original=planMeasured(measured,options);
  const before=compileMeasuredDraftRecipe(original,options).recipe;
  return compileMeasuredEdit(measured,operations,options,original,before).result;
}

// Each alternative starts from a private copy of the same compiled baseline.
export function compileMeasuredEdit(measured,operations,options,original,before) {
  const project=structuredClone(measured), config=structuredClone(options);
  const targets=modules(project,original);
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
    } else if (op.op==='resizeLevel') {
      resizeLevel(project,op);
    } else if (op.op==='setDoorLimiter') {
      const motion=project.kinematics??={};
      const limits=motion.doorLimiters??={};
      const overrides=config.kinematics?.doorLimiters;
      if (op.angleDeg===null) {
        requireEdit(Object.hasOwn(limits,op.doorId) || Object.hasOwn(overrides??{},op.doorId),'Missing door limiter');
        delete limits[op.doorId];
        if (!Object.keys(limits).length) delete motion.doorLimiters;
        if (overrides) delete overrides[op.doorId];
      } else {
        // The final compilation binds the full identity, including newly added doors.
        motion.doorLimiters={...limits,[op.doorId]:op.angleDeg};
        if (config.kinematics) config.kinematics.doorLimiters={...overrides,[op.doorId]:op.angleDeg};
      }
    } else if (op.op==='setCornerFiller') {
      requireEdit(project.corner,'Corner filler requires a corner');
      project.corner.fillerMm[op.wing]=op.widthMm;
    } else if (op.op==='setEdge') config.frontEdgeBand=op.edge;
    else if (op.op==='addHardwareBinding') {
      const groups=project.hardwareBindings??=[];
      requireEdit(!groups.some(group=>group.id===op.binding.id),'Duplicate hardware binding');
      const binding=structuredClone(op.binding);
      if (op.calibrateFromFittingId) binding.calibration=calibrationFromMount(before,binding,op.calibrateFromFittingId);
      groups.push(binding);
    } else if (op.op==='removeHardwareBinding') {
      const index=project.hardwareBindings?.findIndex(group=>group.id===op.id);
      requireEdit(index>=0,'Unknown hardware binding');
      project.hardwareBindings.splice(index,1);
      if (!project.hardwareBindings.length) delete project.hardwareBindings;
    } else if (op.op==='addFitting') (project.fittings??=[]).push(op.fitting);
    else if (op.op==='removeFitting') {
      const index=project.fittings?.findIndex(f=>f.id===op.id);
      requireEdit(index>=0,'Unknown fitting');
      project.fittings.splice(index,1);
    } else {
      const mod=targets.get(op.moduleId);
      applyModuleEdit(project,mod,op,config.joinery);
    }
  }
  project.height=project.runs[0].levels.reduce((um,l)=>um+Math.round(l.height*1000),0)/1000;
  if (original.corner) closeCornerWalls(project,original.corner,targets);
  const plan=planMeasured(project,config);
  if (bindings.size && !config.materialByPanel) {
    requireEdit(!config.veneer,'Provide a complete layer map for veneer');
    const draft=compileMeasuredDraftRecipe(plan,config).recipe;
    config.materialByPanel=Object.fromEntries(draft.assemblies.flatMap(a=>a.panels.map(p=>
      [p.identity,{material:p.material,coreMm:p.coreThicknessMm}])));
    delete config.materialName;
  }
  if (config.materialByPanel) reconcilePanelMaterials(plan,config,bindings);
  const {recipe,compliance,kinematics,verdict,appliedDefaults}=compileMeasuredDraftRecipe(plan,config);
  return {plan,result:{ok:verdict.ok,verdict,constraints:plan.constraints,measured:project,options:config,recipe,compliance,kinematics,
    ...(appliedDefaults?{appliedDefaults}:{}),
    diff:diffMeasuredRecipes(before,recipe),engineeringApproved:false,productionApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false}};
}
