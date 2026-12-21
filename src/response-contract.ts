import { z } from 'zod';
import { legacyCabinetSpecSchema as cabinetSpecSchema, planCabinet } from './cabinet-plan.js';

const modelContext = z.string().regex(/^[0-9a-f]{64}$/);
const uid = z.string().regex(/^-?\d{1,20}$/);
const text = z.string().max(256).nullable();
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const coordinate = z.number().finite();
const vector = z.strictObject({ x: coordinate, y: coordinate, z: coordinate });
const size = z.strictObject({
  x: coordinate.nonnegative(), y: coordinate.nonnegative(), z: coordinate.nonnegative()
});
const kind = z.enum([
  'panel', 'layer', 'purchasedItem', 'fastener', 'dimensionalFrame',
  'extrusion', 'block', 'list', 'other'
]);
const base = {
  uid, parentUid: uid.nullable(), depth: count.max(127), kind, name: text,
  isList: z.boolean()
};
const validHierarchy = (item: { uid: string; parentUid: string | null; depth: number }) =>
  item.uid !== item.parentUid && (item.depth === 0) === (item.parentUid === null);
const treeItem = z.strictObject(base).refine(validHierarchy);
const detailFields = [
  'designation', 'articlePosition', 'position', 'size', 'boundsMin', 'boundsMax', 'isAssemblyUnit'
] as const;
const panelFields = [
  'material', 'thickness', 'bent', 'textureOrientation', 'contourElements',
  'edgeTreatments', 'cuts', 'plastics'
] as const;
const issue = z.strictObject({
  field: z.enum([...detailFields, 'panel.material', 'panel.thickness', 'panel.bent',
    'panel.textureOrientation', 'panel.contourElements', 'panel.edgeTreatments', 'panel.cuts', 'panel.plastics']),
  code: z.enum(['UNAVAILABLE', 'READ_FAILED'])
});
const geometrySemantics = z.strictObject({
  lengthUnit: z.literal('mm'), positionFrame: z.literal('ownerLocal'),
  sizeFrame: z.literal('objectLocal'), boundsFrame: z.literal('global')
});
const detail = {
  ...base, designation: text, articlePosition: text,
  position: vector.nullable(), size: size.nullable(),
  boundsMin: vector.nullable(), boundsMax: vector.nullable(),
  isAssemblyUnit: z.boolean().nullable(), geometrySemantics, readIssues: z.array(issue).max(15)
};
const panelData = z.strictObject({
  material: text, thickness: coordinate.positive().nullable(), bent: z.boolean().nullable(),
  textureOrientation: z.number().int().nullable(),
  contourElements: count.nullable(), edgeTreatments: count.nullable(), cuts: count.nullable(), plastics: count.nullable()
});
function validBounds(item: {
  boundsMin: z.infer<typeof vector> | null; boundsMax: z.infer<typeof vector> | null;
}) {
  const { boundsMin: a, boundsMax: b } = item;
  if (a === null || b === null) return true;
  return a.x <= b.x && a.y <= b.y && a.z <= b.z;
}
function validIssues(item: { readIssues: z.infer<typeof issue>[]; panel?: z.infer<typeof panelData> } &
  Record<typeof detailFields[number], unknown>) {
  const missing = new Set<string>();
  for (const field of detailFields) if (item[field] === null) missing.add(field);
  if (item.panel) {
    for (const field of panelFields) if (item.panel[field] === null) missing.add('panel.' + field);
  }
  return item.readIssues.length === missing.size &&
    item.readIssues.every(entry => missing.delete(entry.field));
}
const panelItem = z.strictObject({
  ...detail, kind: z.literal('panel'), panel: panelData
}).refine(validHierarchy).refine(validBounds).refine(validIssues);
const objectItem = z.union([
  z.strictObject({ ...detail, kind: z.literal('panel'), panel: panelData, modelContext }).refine(validHierarchy).refine(validBounds).refine(validIssues),
  z.strictObject({ ...detail, kind: kind.exclude(['panel']), modelContext }).refine(validHierarchy).refine(validBounds).refine(validIssues)
]);

function page<T extends z.ZodType>(item: T) {
  return z.strictObject({
    modelContext, offset: count.max(100000), total: count.max(100000),
    nextOffset: count.max(100000).nullable(), items: z.array(item).max(100)
  });
}
const treePage = page(treeItem);
const panelPage = page(panelItem);
const environment = z.strictObject({
  bridge: z.string().min(1).max(64), protocol: z.literal(3), api: z.literal(9),
  node: z.string().min(1).max(64), platform: z.literal('win32'),
  arch: z.literal('x64'), readOnly: z.boolean()
});
// The synthetic VM on non-Windows hosts reports its actual platform/arch.
// Production support remains Windows x64; permit other Node hosts in diagnostics.
const runtimeEnvironment = environment.extend({
  platform: z.string().min(1).max(32), arch: z.string().min(1).max(32)
});

const jobId=z.string().regex(/^[a-z0-9][a-z0-9_-]{0,47}$/);
const productFamily=z.enum(['movento','hinged']).optional();
const productJob=z.strictObject({jobId,widthMm:coordinate.positive(),depthMm:coordinate.positive().optional(),family:productFamily,state:z.enum(['queued','running','verified','failed']),
  outputRelativePath:z.string().regex(/^(?:movento|hinged)-[a-f0-9]{32}\/export\/result\.b3d$/).nullable(),
  sha256:z.string().regex(/^[0-9a-f]{64}$/).nullable(),bytes:count.min(5).max(64*1024*1024).nullable(),
  diagnostic:z.string().max(256).nullable(),fixtureFree:z.literal(true).optional(),positionsVerified:z.literal(true).optional()}).refine(j=>j.state==='verified'?
    j.outputRelativePath!==null&&j.outputRelativePath.startsWith((j.family??'movento')+'-')&&j.sha256!==null&&j.bytes!==null&&j.diagnostic===null&&j.positionsVerified===true&&j.fixtureFree===true:
    j.fixtureFree===undefined&&j.positionsVerified===undefined&&j.outputRelativePath===null&&j.sha256===null&&j.bytes===null&&(j.state==='failed')===(j.diagnostic!==null));
const projectId=z.string().regex(/^layout-[a-f0-9]{32}$/);
const calibratedGeometryQuality=z.strictObject({policy:z.literal('calibrated-fine-v1'),
  originalAccuracy:z.number().refine(n=>Math.abs(n-0.02711263857781887)<1e-8),verificationAccuracy:z.literal(0.00903754619260629),
  originalAccuracyRestored:z.literal(true),originalAccuracyGeometryVerified:z.literal(false)});
const projectJob=z.strictObject({jobId,projectId,state:z.enum(['queued','running','verified','failed']),
  outputRelativePath:z.string().regex(/^project-[a-f0-9]{32}\/export\/result\.b3d$/).nullable(),
  sha256:z.string().regex(/^[0-9a-f]{64}$/).nullable(),bytes:count.min(5).max(64*1024*1024).nullable(),
  diagnostic:z.string().max(256).nullable(),fixtureFree:z.literal(true).optional(),positionsVerified:z.literal(true).optional(),geometryQuality:calibratedGeometryQuality.optional(),attachmentVerified:z.boolean().optional(),physicalMeshVerified:z.literal(false).optional(),
  frontAttachmentVerified:z.literal(true).optional(),motionClearanceVerified:z.literal(false).optional()})
  .refine(j=>j.state==='verified'?j.outputRelativePath!==null&&j.sha256!==null&&j.bytes!==null&&j.diagnostic===null&&
    j.fixtureFree===true&&j.positionsVerified===true&&!(j.geometryQuality&&j.attachmentVerified!==undefined)&&
    (j.attachmentVerified===true?j.physicalMeshVerified===false:j.physicalMeshVerified===undefined)&&
    (j.frontAttachmentVerified===undefined?j.motionClearanceVerified===undefined:j.attachmentVerified===true&&j.motionClearanceVerified===false):j.fixtureFree===undefined&&j.positionsVerified===undefined&&j.geometryQuality===undefined&&j.attachmentVerified===undefined&&j.physicalMeshVerified===undefined&&j.frontAttachmentVerified===undefined&&j.motionClearanceVerified===undefined&&
    j.outputRelativePath===null&&j.sha256===null&&j.bytes===null&&(j.state==='failed')===(j.diagnostic!==null));
const provenance={revision:z.string().regex(/^[a-f0-9]{40}$/).optional(),implementationSha256:z.string().regex(/^[a-f0-9]{64}$/).optional()};
const projectWorker=z.strictObject({...provenance,workerId:z.string().regex(/^movento-worker-[a-f0-9]{32}$/),
  state:z.enum(['idle','busy','faulted','expired','stopping']),mode:z.literal('project'),projectIds:z.array(projectId).length(2),
  remainingJobs:count.max(2)}).refine(w=>new Set(w.projectIds).size===2&&(w.revision===undefined)===(w.implementationSha256===undefined));
const projectPlan=z.strictObject({schemaVersion:z.union([z.literal(1),z.literal(2)]),projectId,gapMm:coordinate.min(10).max(100),
  components:z.array(z.strictObject({id:z.string().regex(/^(?:hinged|movento|section-[1-4])$/),family:z.enum(['hinged','movento']),
    componentId:z.string().regex(/^[0-9a-f]{64}$/)})).min(2).max(4),
  panels:count.positive(),calculatedHoles:count.positive(),interSectionJoinery:z.literal(false),
  engineeringApproved:z.literal(false),manufacturingBlankSizesVerified:z.literal(false),qualityPolicy:z.literal('calibrated-fine-v1').optional()})
  .refine(p=>p.qualityPolicy===undefined||(p.components.length===2&&new Set(p.components.map(c=>c.family)).size===2))
  .refine(p=>p.schemaVersion===1?p.components.length===2&&p.components.every((c,i)=>c.id===['hinged','movento'][i]&&c.family===c.id):
    p.components.every((c,i)=>c.id==='section-'+(i+1)));
const sectionDraftPlan=z.strictObject({schemaVersion:z.literal(3),projectId,construction:z.literal('shared-carcass-open-sections'),
  spec:cabinetSpecSchema,panels:count.min(5).max(12),calculatedHoles:z.literal(0),attachmentVerified:z.literal(false),
  engineeringApproved:z.literal(false),manufacturingBlankSizesVerified:z.literal(false)}).refine(p=>{
    if(!p.spec.sections||p.spec.panelThicknessMm!==16||p.spec.frontEdgeBandThicknessMm!==1||p.spec.carcassJoinery!==undefined)return false;
    try{return planCabinet(p.spec).panels.length===p.panels;}catch{return false;}
  });
const joinedSectionPlan=z.strictObject({schemaVersion:z.literal(4),projectId,construction:z.literal('shared-carcass-open-sections'),
  spec:cabinetSpecSchema,panels:count.min(5).max(12),contacts:count.min(6).max(20),fittings:count.min(12).max(40),
  calculatedHoles:count.min(24).max(80),jointPolicy:z.literal('calibrated-dowel8x30-v1'),calibrationId:z.string().regex(/^[0-9a-f]{64}$/),
  attachmentVerified:z.literal(false),engineeringApproved:z.literal(false),manufacturingBlankSizesVerified:z.literal(false)}).refine(p=>{
    if(!p.spec.sections||p.spec.panelThicknessMm!==16||p.spec.frontEdgeBandThicknessMm!==1||p.spec.carcassJoinery!==undefined)return false;
    try{return planCabinet(p.spec).panels.length===p.panels&&p.contacts===2*p.panels-4&&p.fittings===2*p.contacts&&p.calculatedHoles===2*p.fittings;}catch{return false;}
  });
const hingedSectionPlan=z.strictObject({schemaVersion:z.literal(5),projectId,construction:z.literal('shared-carcass-open-sections'),
  spec:cabinetSpecSchema,panels:count.min(6).max(14),contacts:count.min(6).max(20),fittings:count.min(12).max(40),
  calculatedHoles:count.min(34).max(100),jointPolicy:z.literal('calibrated-dowel8x30-v1'),calibrationId:z.string().regex(/^[0-9a-f]{64}$/),
  frontSides:z.array(z.enum(['left','right'])).min(1).max(2),hingeCatalogId:z.string().regex(/^[0-9a-f]{64}$/),
  fronts:count.min(1).max(2),hinges:count.min(2).max(4),carcassPanels:count.min(5).max(12),carcassHoles:count.min(24).max(80),
  attachmentVerified:z.literal(false),engineeringApproved:z.literal(false),manufacturingBlankSizesVerified:z.literal(false)}).refine(p=>{
    if(!p.spec.sections||p.spec.panelThicknessMm!==16||p.spec.frontEdgeBandThicknessMm!==1||p.spec.carcassJoinery!==undefined||p.spec.heightMm<400)return false;
    try{return planCabinet(p.spec).panels.length===p.carcassPanels&&p.contacts===2*p.carcassPanels-4&&
      p.fittings===2*p.contacts&&p.carcassHoles===2*p.fittings&&p.fronts===p.frontSides.length&&
      new Set(p.frontSides).size===p.frontSides.length&&p.hinges===p.fronts*2&&p.panels===p.carcassPanels+p.fronts&&
      p.calculatedHoles===p.carcassHoles+5*p.hinges;}catch{return false;}
  });
const schemas: Readonly<Record<string, z.ZodType>> = {
  productWorker:z.union([projectWorker,z.strictObject({...provenance,workerId:z.string().regex(/^movento-worker-[a-f0-9]{32}$/),
    state:z.enum(['idle','busy','faulted','expired','stopping']),family:productFamily,templateWidthMm:coordinate.positive(),
    minWidthMm:coordinate.positive(),maxWidthMm:coordinate.positive(),templateDepthMm:coordinate.positive().optional(),
    minDepthMm:coordinate.positive().optional(),maxDepthMm:coordinate.positive().optional(),remainingJobs:count.max(8)})
    .refine(r=>(r.revision===undefined)===(r.implementationSha256===undefined)&&(r.templateDepthMm===undefined?
      r.minDepthMm===undefined&&r.maxDepthMm===undefined&&r.minWidthMm<r.maxWidthMm&&r.maxWidthMm<r.templateWidthMm:
      r.family==='hinged'&&((r.minWidthMm===r.maxWidthMm&&r.maxWidthMm===r.templateWidthMm)||
      (r.minWidthMm<r.maxWidthMm&&r.maxWidthMm<r.templateWidthMm))&&
      r.minDepthMm!==undefined&&r.maxDepthMm!==undefined&&r.minDepthMm<r.maxDepthMm&&r.maxDepthMm<r.templateDepthMm))]),
  planProduct:z.strictObject({widthMm:coordinate.positive(),depthMm:coordinate.positive().optional(),templateDepthMm:coordinate.positive().optional(),family:productFamily,openingWidthMm:coordinate.positive(),templateWidthMm:coordinate.positive(),
    panels:count.positive(),joinery:count.positive(),calculatedHoles:count.positive(),doors:count.positive().optional(),shelves:count.positive().optional(),hinges:count.positive().optional(),
    engineeringApproved:z.literal(false),manufacturingBlankSizesVerified:z.literal(false)}).refine(r=>r.openingWidthMm<r.widthMm&&r.widthMm<=r.templateWidthMm&&(r.depthMm===undefined?r.templateDepthMm===undefined:r.family==='hinged'&&r.templateDepthMm!==undefined&&r.depthMm<r.templateDepthMm)),
  submitProduct:productJob,planProject:z.union([projectPlan,sectionDraftPlan,joinedSectionPlan,hingedSectionPlan]),submitProject:projectJob,productJob:z.union([productJob,projectJob]),shutdownProductWorker:z.strictObject({stopping:z.literal(true)}),
  ping: z.strictObject({ ready: z.literal(true) }),
  environment: runtimeEnvironment,
  model: z.strictObject({ filename: z.string().max(256), rootObjects: count, modelContext }),
  tree: treePage,
  panels: panelPage,
  object: objectItem,
  shutdown: z.strictObject({ stopping: z.literal(true) }),
  createPanelInBlock: z.strictObject({ modelContext, blockUid: uid, panel: panelItem, saved: z.literal(false) }),
  buildPreparedCabinet: z.strictObject({modelContext,blockUid:uid,objects:count.min(16).max(27),
    panelCount:count.min(5).max(16),bandsApplied:count.min(4).max(20),
    totalBandLengthMm:coordinate.positive().max(60000),nativeCalculatedHoles:z.literal(16),saved:z.literal(false)}),
  savePreparedCabinet: z.strictObject({modelContext,saved:z.literal(true),
    relativePath:z.literal('export/result.b3d'),bytes:z.number().int().min(5).max(64*1024*1024),
    sha256:z.string().regex(/^[0-9a-f]{64}$/),reopenRequired:z.literal(true)}),
  saveLabModel: z.strictObject({ modelContext, saved: z.literal(true),
    relativePath: z.string().regex(/^mcp-export-[A-Za-z0-9]{6}\/result\.b3d$/),
    bytes: z.number().int().min(4).max(64 * 1024 * 1024),
    sha256: z.string().regex(/^[0-9a-f]{64}$/), reopenRequired: z.literal(true) })
};

export function validResult(method: string, params: object, result: unknown): boolean {
  if (!Object.hasOwn(schemas, method)) return false;
  const schema = schemas[method];
  if (!schema?.safeParse(result).success) return false;
  if(method==='planProject')return (result as {projectId:string}).projectId===(params as {projectId?:string}).projectId;
  if(method==='submitProject'||(method==='productJob'&&typeof result==='object'&&result!==null&&'projectId' in result)){
    const d=result as z.infer<typeof projectJob>,p=params as {jobId?:string;projectId?:string};
    return d.jobId===p.jobId&&(method!=='submitProject'||d.projectId===p.projectId);
  }
  if(method==='submitProduct'||method==='productJob'){
    const d=result as z.infer<typeof productJob>;
    const p=params as {jobId?:string;widthMm?:number;depthMm?:number;family?:string};
    return d.jobId===p.jobId&&(method!=='submitProduct'||(d.widthMm===p.widthMm&&d.depthMm===p.depthMm&&(!p.family||(d.family??'movento')===p.family)));
  }
  if(method==='planProduct'){
    const d=result as {widthMm:number;depthMm?:number;family?:string},p=params as {widthMm?:number;depthMm?:number;family?:string};
    return d.widthMm===p.widthMm&&d.depthMm===p.depthMm&&(!p.family||(d.family??'movento')===p.family);
  }
  if (method === 'buildPreparedCabinet') {
    const d = result as {modelContext:string;objects:number;panelCount:number;bandsApplied:number};
    return d.modelContext !== (params as {modelContext?:string}).modelContext &&
      d.objects === d.panelCount+11 &&
      [0,-1,6,5].includes(d.bandsApplied-(d.panelCount-1));
  }
  if (method === 'saveLabModel' || method === 'savePreparedCabinet') {
    return (result as { modelContext: string }).modelContext === (params as { modelContext?: string }).modelContext;
  }
  if (method === 'createPanelInBlock') {
    const data = result as { modelContext: string; blockUid: string; panel: z.infer<typeof panelItem> };
    const request = params as { modelContext?: string; panelName?: string; width?: number; height?: number };
    const p = data.panel;
    return data.modelContext !== request.modelContext && p.uid !== data.blockUid &&
      p.parentUid === data.blockUid && p.depth === 1 && p.name === request.panelName &&
      !p.isList && p.readIssues.length === 0 && p.designation === 'LAB.MUT.001' &&
      p.size !== null && request.width !== undefined && request.height !== undefined &&
      Math.abs(p.size.x - request.width) < 0.001 &&
      Math.abs(p.size.y - request.height) < 0.001 && Math.abs(p.size.z - 16) < 0.001 &&
      p.position?.x === 0 && p.position.y === 0 && p.position.z === 0 &&
      p.panel.material === 'МДФ тестовый 16 мм\rLAB-MDF16' &&
      p.panel.thickness === 16 && p.panel.bent === false && p.panel.contourElements === 4 &&
      p.panel.edgeTreatments === 0 && p.panel.cuts === 0 && p.panel.plastics === 0;
  }
  if (method === 'object') {
    const data = result as z.infer<typeof objectItem>;
    const request = params as { uid?: string; modelContext?: string };
    return data.uid === request.uid && data.modelContext === request.modelContext;
  }
  if (method === 'tree' || method === 'panels') {
    const data = result as z.infer<typeof treePage> | z.infer<typeof panelPage>;
    const { offset = 0, limit = 25, modelContext: expectedContext } = params as {
      offset?: number; limit?: number; modelContext?: string
    };
    const expectedLength = Math.min(limit, Math.max(0, data.total - offset));
    const end = offset + data.items.length;
    return data.modelContext === expectedContext && data.offset === offset && data.items.length === expectedLength &&
      data.nextOffset === (end < data.total ? end : null) &&
      new Set(data.items.map(item => item.uid)).size === data.items.length;
  }
  return true;
}
