import { McpServer, type CallToolResult, type ServerContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { BridgeError, createBridgeClient } from './bridge-client.js';
import { CabinetGeometryError, cabinetSpecSchema, planCabinet } from './cabinet-plan.js';

import { DrawerGeometryError, drawerSpecSchema, planDrawer } from './drawer-plan.js';
import { FurnitureIntentError, furnitureIntentSchema, planFurnitureIntent } from './furniture-plan.js';
import { ProductionRulesError, productionRulesInputSchema, checkProductionRules } from './production-rules.js';
import {
  MeasuredToolError,
  MeasuredDraftStore,
  validationSummary,
  checkOrderRevision,
  orderRevisionInputSchema,
  reviewOrderInputSchema,
  reviewOrder,
  measuredEditInputSchema,
  editMeasuredProject,
  measuredVariantsInputSchema,
  compareMeasuredVariants,
  measuredProjectPlanInputSchema,
  measuredDraftPrepareInputSchema,
  measuredXmlVerifyInputSchema,
  measuredDrawingsInputSchema,
  planMeasuredProject,
  prepareMeasuredDraft,
  verifyMeasuredXml,
  generateMeasuredDrawings
} from './measured-tools.js';

const empty = z.strictObject({});
const modelContext = z.string().regex(/^[0-9a-f]{64}$/);
const page = z.strictObject({
  modelContext,
  offset: z.number().int().min(0).max(100000).optional(),
  limit: z.number().int().min(1).max(100).optional()
});
const object = z.strictObject({ modelContext, uid: z.string().regex(/^-?\d{1,20}$/) });
const labName = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/)
  .refine(value => value === value.trim());
const saveLab = z.strictObject({ modelContext });
const jobId=z.string().regex(/^[a-z0-9][a-z0-9_-]{0,47}$/);
const widthMm=z.number().finite().min(1).max(3000).refine(n=>Math.abs(n*10-Math.round(n*10))<0.00001);
const family=z.enum(['movento','hinged']).optional();
const depthMm=widthMm.optional();
const productPlan=z.strictObject({widthMm,depthMm,family});
const productSubmit=z.strictObject({jobId,widthMm,depthMm,family});
const productJob=z.strictObject({jobId});
const projectId=z.string().regex(/^layout-[a-f0-9]{32}$/);
const projectPlan=z.strictObject({projectId});
const projectSubmit=z.strictObject({projectId,jobId});
const createPair = z.strictObject({
  modelContext, blockName: labName.refine(value => value !== 'BAZIS Lab'),
  panelName: labName, width: z.number().int().min(1).max(3000),
  height: z.number().int().min(1).max(3000)
});

// Pass only the validated input. The SDK's second argument is not an internal override.
function measuredHandler(run: (args: unknown) => Promise<unknown>, structured = false) {
  return async (args: object): Promise<CallToolResult> => {
    try {
      const result = await run(args);
      const text = JSON.stringify(result);
      // The same JSON value on both wires. Avoid duplicating full drawing albums.
      return { content: [{ type: 'text', text }],
        ...(structured || ('compact' in args && args.compact === true)
          ? {structuredContent: JSON.parse(text)} : {}) };
    } catch (error) {
      if (!(error instanceof MeasuredToolError)) throw error;
      if ('compact' in args && args.compact === true) {
        return { isError: true, content: [{ type: 'text', text: JSON.stringify({
          compact: true, ok: false, code: error.code, message: error.message.slice(0, 512),
          truncated: error.message.length > 512, engineeringApproved: false, productionApproved: false,
          manufacturingBlankSizesVerified: false, attachmentVerified: false
        }) }] };
      }
      return { isError: true, content: [{ type: 'text',
        text: JSON.stringify({ code: error.code, message: error.message }) }] };
    }
  };
}

// Use the SDK's Standard Schema interface so errors rejected before dispatch
// are bounded too. Keep the original validation and JSON Schema conversion.
function boundedInput<T extends z.ZodType>(schema: T) {
  const standard = schema['~standard'];
  return { '~standard': { ...standard, async validate(input: unknown) {
    const result = await standard.validate(input);
    return result.issues?.length ? {issues: [{message: validationSummary(result.issues)}]} : result;
  } } };
}

function registerFullTools(server: McpServer, callBridge: ReturnType<typeof createBridgeClient>) {
  function register(
    name: string, method: string, description: string, inputSchema: typeof empty | typeof page | typeof object | typeof createPair | typeof saveLab | typeof productPlan | typeof productSubmit | typeof productJob | typeof projectPlan | typeof projectSubmit
  ) {
    const modifies = ['createPanelInBlock','saveLabModel','buildPreparedCabinet','savePreparedCabinet','submitProduct','submitProject','shutdownProductWorker'].includes(method);
    server.registerTool(name, {
      description, inputSchema: boundedInput(inputSchema),
      annotations: { readOnlyHint: !modifies,
        idempotentHint: !modifies, openWorldHint: false }
    }, async (args: object, context: ServerContext): Promise<CallToolResult> => {
      try {
        const result = await callBridge(method, args, context.mcpReq.signal);
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        const detail = error instanceof BridgeError
          ? { code: error.code, message: error.message }
          : (method === 'saveLabModel' || method === 'savePreparedCabinet')
            ? { code: 'SAVE_OUTCOME_UNKNOWN', message: 'Save outcome not confirmed. Inspect laboratory output; do not retry.' }
            : (method === 'createPanelInBlock' || method === 'buildPreparedCabinet')
            ? { code: 'WRITE_OUTCOME_UNKNOWN', message: 'Write outcome not confirmed. Inspect the scratch model; do not retry.' }
            : (method === 'submitProduct'||method === 'submitProject')
              ? {code:'JOB_OUTCOME_UNKNOWN',message:'Query the original job ID; do not submit a replacement.'}
              : { code: 'INTERNAL_ERROR', message: 'Unexpected bridge client error.' };
        return { isError: true, content: [{ type: 'text', text: JSON.stringify(detail) }] };
      }
    });
  }

  register('bazis_ping', 'ping', 'Check whether the authenticated local BAZIS bridge is ready.', empty);
  register('bazis_get_environment', 'environment', 'Read native runtime, Script API and bridge protocol versions.', empty);
  register('bazis_get_model_info', 'model', 'Get the script-owning model basename, top-level object count and opaque modelContext. Not necessarily the visible GUI tab. Verify the intended document before inspection; stop and restart the bridge to change documents.', empty);
  register('bazis_get_model_tree', 'tree', 'Read a page of the script-owning model tree in depth-first order with parent UIDs. Pass the modelContext from model info on every request. Restart inspection on MODEL_CONTEXT_CHANGED.', page);
  register('bazis_get_object', 'object', 'Read metadata by UID from the script-owning model. geometrySemantics describes native coordinate frames; readIssues lists unavailable fields as null, never zero. Pass the same modelContext and a UID from a fresh tree or panel page.', object);
  register('bazis_list_panels', 'panels', 'Read a page of native panels in the script-owning document with dimensions, material and feature counts. Check geometrySemantics and readIssues before interpreting any geometry. Pass modelContext from model info.', page);
  register('bazis_create_panel_in_block', 'createPanelInBlock', 'EXPERIMENTAL: one locally authorized creation of a root block and its rectangular front-facing panel, with fixed synthetic MDF 16 mm and designation LAB.MUT.001, at origin. Width and height are integer mm. Commits native history only; never saves B3D. Requires a fresh operator-prepared laboratory session and current modelContext. Never retry after an uncertain result. Verify by reading the model again.', createPair);
  register('bazis_save_lab_model', 'saveLabModel', 'EXPERIMENTAL: save the verified committed laboratory creation in this same bridge session to a new B3D in the private run directory. Requires separate local -AuthorizeSave permission, fresh modelContext and one unused save attempt. No path argument; never overwrites source. Returns relative output path and SHA-256; independent reopen required. Never retry an uncertain result.', saveLab);
  register('bazis_build_prepared_cabinet','buildPreparedCabinet',
    'Build the exact locally prepared synthetic cabinet plan once. Requires current modelContext and operator-prepared MCP cabinet session. No spec or path from RPC. Native panels, bands and calculated drillings verified before commit. No save. Never retry an uncertain build.',saveLab);
  register('bazis_save_prepared_cabinet','savePreparedCabinet',
    'Save the verified prepared cabinet once using the separately authorized local save scope in the same live session. Pass fresh post-build modelContext. No path argument. Independent reopen required. Never retry uncertain save.',saveLab);
  register('bazis_product_worker','productWorker','Read the locally authorized furniture family, supported dimension ranges and remaining product jobs.',empty);
  register('bazis_plan_product','planProduct','Plan a dimension variant of the locally authorized furniture family; depthMm is required only for a depth-scoped worker. Geometry draft only; no B3D write.',productPlan);
  register('bazis_submit_product','submitProduct','Submit one locally authorized dimension variant. Choose a unique stable jobId before calling. Returns quickly with admission status; poll bazis_product_job using the same ID. Reusing the same ID only reads its status. Never submit a replacement for an uncertain outcome. Saves and reloads a private B3D automatically.',productSubmit);
  register('bazis_plan_project','planProject','Read a locally prepared versioned project layout; no native write. Use projectIds from bazis_product_worker. A qualityPolicy restricts verification to the declared calibrated model accuracy. Version 3 is a shared-carcass geometry draft with no mounting or drilling. Version 4 plans calibrated dowel contacts; version 5 adds calibrated outer hinged fronts. All plans have attachmentVerified=false until build.',projectPlan);
  register('bazis_build_project','submitProject','Submit one locally authorized project composition; poll the original jobId with bazis_get_job. Never replace an uncertain job. If geometryQuality is returned, exact mesh verification applies only at its verificationAccuracy, not the restored original setting. If attachmentVerified=false, only geometry and numbering are verified. If attachmentVerified=true and physicalMeshVerified=false, native drilling-only dowels are verified, not physical solids or production approval. For v5, frontAttachmentVerified=true confirms scoped native front mounting; motionClearanceVerified=false leaves movement unverified.',projectSubmit);
  register('bazis_get_job','productJob','Read the existing product or project job by stable jobId.',productJob);
  register('bazis_product_job','productJob','Read the state of an existing product job and verified relative B3D path/hash if complete. Status reads may time out during synchronous native work; retry only status.',productJob);
  register('bazis_shutdown_product_worker','shutdownProductWorker','Stop the dedicated worker when no job is active. Does not close BAZIS.',empty);
  server.registerTool('bazis_plan_cabinet', {
    description: 'Offline rectangular cabinet draft in mm. Choose shelfCount or 2–4 sections with exact opening widths, shelf counts, insets and shared partitions. Options include shelfThicknessMm, plinth, back (overlay, inset or grooved), overlay doors, MOVENTO or TANDEM drawer boxes with optional fronts, fillers, countertop, top.mode rails, gola L/C and applianceStack. Legacy overlay6 and overlay-double16 remain available. depthMm measures the carcass. Returns placements and nominal cuts for every panel. Optional fabricationDraft reports cores, front edges, four edges per door or drawer front and optional synthetic 8×30 carcass dowels. Internal attachments, hardware and manufacturing allowances remain unverified. No BAZIS access, build authorization or B3D output.',
    inputSchema: boundedInput(cabinetSpecSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, async (args): Promise<CallToolResult> => {
    try {
      return { content: [{ type: 'text', text: JSON.stringify(planCabinet(args)) }] };
    } catch (error) {
      if (!(error instanceof CabinetGeometryError)) throw error;
      return { isError: true, content: [{ type: 'text',
        text: JSON.stringify({ code: 'INVALID_CABINET_GEOMETRY', message: error.message }) }] };
    }
  });
  server.registerTool('bazis_plan_drawer', {
    description: 'Offline four-sided wooden drawer draft for Blum TANDEM 560H runners. Calculates nominal box parts and groove volumes from an explicitly specified cabinet opening and construction. Not a complete machining plan; no catalog installation or BAZIS write.',
    inputSchema: boundedInput(drawerSpecSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, async (args): Promise<CallToolResult> => {
    try {
      return {content:[{type:'text',text:JSON.stringify(planDrawer(args))}]};
    } catch (error) {
      if (!(error instanceof DrawerGeometryError)) throw error;
      return {isError:true,content:[{type:'text',text:JSON.stringify({code:'INVALID_DRAWER_GEOMETRY',message:error.message})}]};
    }
  });
  server.registerTool('bazis_plan_furniture', {
    description: 'Offline combined shared-carcass design intent: identified sections, outer overlay hinged front candidates using measured 71B3550/173L6100 bore pattern, TANDEM drawer drafts in named openings, exact MOVENTO component requests and optional rear overlay. Explicit geometry and attachment exclusions. Not a native build plan or production approval; nativeBuildReady=false, no local file access, no B3D writes.',
    inputSchema: boundedInput(furnitureIntentSchema),
    annotations: {readOnlyHint:true,idempotentHint:true,openWorldHint:false}
  }, async (args):Promise<CallToolResult>=>{
    try{return {content:[{type:'text',text:JSON.stringify(planFurnitureIntent(args))}]};}
    catch(error){
      if(!(error instanceof FurnitureIntentError)&&!(error instanceof DrawerGeometryError))throw error;
      return {isError:true,content:[{type:'text',text:JSON.stringify({code:'INVALID_FURNITURE_INTENT',message:error.message})}]};
    }
  });
  server.registerTool('bazis_check_production_rules', {
    description: 'Offline deterministic compliance check against Russian furniture standards (GOST 16371-2014, GOST 13025.1-85, ESKD GOST 2.302-68), optional caller-supplied shop ProductionProfile rules and optional mirrored 45-degree bevel ArtPos pairs. Never reads local files, writes B3D or grants engineering/production approval.',
    inputSchema: boundedInput(productionRulesInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, async (args): Promise<CallToolResult> => {
    try {
      return { content: [{ type: 'text', text: JSON.stringify(await checkProductionRules(args)) }] };
    } catch (error) {
      if (!(error instanceof ProductionRulesError)) throw error;
      return { isError: true, content: [{ type: 'text',
        text: JSON.stringify({ code: 'INVALID_PRODUCTION_RULES_INPUT', message: error.message }) }] };
    }
  });
}

export function createServer(callBridge = createBridgeClient(), profile = 'full') {
  if (profile !== 'full' && profile !== 'measured') throw Error('Expected MCP profile full or measured.');
  const server = new McpServer({ name: 'bazis-mcp', version: '0.1.0' });
  const drafts = new MeasuredDraftStore();
  if (profile === 'full') registerFullTools(server, callBridge);
  server.registerTool('bazis_plan_measured_project', {
    description: 'Offline measured plan with joinery, GOST, shop, motion and catalog checks. Optional roomEnvelope {commonDatum:true,toleranceMm,scribeReserveMm,leftAngleDeg,rightAngleDeg,sections:[{yMm,leftMm,widthMm}],levels:[{xMm,zMm,floorYMm,ceilingYMm}],zones:[{id,kind,minMm,maxMm}]} in world mm, cabinet.shadowGap and liftOffClearanceMm. Optional deliveryAndErection {doors,turns,elevator,minCeilingMm,clearanceMm}. Use compact=true for structured questions, verdict and totals. Returns draftHandle, revision and measuredSha256. No approvals or BAZIS access.',
    inputSchema: boundedInput(measuredProjectPlanInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(input => planMeasuredProject(input, drafts)));
  server.registerTool('bazis_compare_measured_variants', {
    description: 'Compare 2–5 independent edit batches on one measured input or draftHandle. Keep fixed reserves and room dimensions. Physical quantities, storage, issues and installation risks only. Supply shopProfile.sheetSizeMm, trimMm and kerfMm for sheet yield. No writes or approvals.',
    inputSchema: boundedInput(measuredVariantsInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(input => compareMeasuredVariants(input, drafts), true));
  server.registerTool('bazis_check_order_revision', {
    description: 'Read-only freshness check of a private order passport against independently observed current inputs and byte pins. Returns per-artifact reasons and open question count. compact=true omits order identifiers, code revisions and question text. No file access, native execution or approvals.',
    inputSchema: boundedInput(orderRevisionInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(checkOrderRevision));
  server.registerTool('bazis_review_order', {
    description: 'Read-only offline review of an existing B3D snapshot. Supply snapshot alone (optional mechanism bindings) to audit panels and joints for defects, ambiguities and missing evidence. Supply base {recipe, receipt} from a verified package to compare manual changes by semantic ID with optional nextRecipe. No automatic merge, file access or native execution. compact=true bounds the findings.',
    inputSchema: boundedInput(reviewOrderInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(reviewOrder));
  server.registerTool('bazis_edit_measured_project', {
    description: 'Read-only in-memory measured project batch. Address moduleId run/level[/unit/id] and optional sectionId. Operations use op resize (width,height,depth, optional scope project for linear depth or wing for one corner row), setCornerFiller (wing A or B, widthMm), addShelf, removeShelf, addSection (section), removeSection, addDrawer (drawer), removeDrawer (drawerId), setDoors, setPlinth, setFillers, setCountertop, setTop (top.mode rails), setGola, setApplianceStack, setDishwasher, setNiche, setBack (respective field or null), setMaterial (material, optional panelId), setEdge (edge or null), addHardwareBinding (binding, optional calibrateFromFittingId for 70T3550, 956A1002 or MOVENTO) or removeHardwareBinding (id), addFitting or removeFitting. measured.hardwareBindings resolves pinned hinges, FLIPPER, 956A1002 (door and bodyPanelId), MOVENTO (drawer bottom), PAD or TARGET J10 from panelId after resize. Returns revised project, compliance, kinematics and semantic diff. Set compact=true for verdict, change counts, open questions and discrepancies only. Returns a new immutable session draftHandle. Supply either measured and options or draftHandle with optional revision and measuredSha256.',
    inputSchema: boundedInput(measuredEditInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(input => editMeasuredProject(input, drafts)));
  server.registerTool('bazis_prepare_measured_draft', {
    description: 'Use measured or a session draftHandle. Prepare a native API 9 draft in a fresh private measured directory. Select emptySeed=true for the locally configured BAZIS_EMPTY_SEED, explicit sheet materials and named frontEdgeBand or null. Otherwise the legacy pinned fixture is required. Requires authorizeLocalLabWrite=true and explicit allowPartial=true for incomplete zones. Design conflicts block preparation. Supports optional joinery, materialCatalog, SHA-256-pinned .f3d/.fr3d catalogManifest and resident=true for Resident Host dispatch. Never writes customer paths or launches BAZIS. All four approvals stay false.',
    inputSchema: boundedInput(measuredDraftPrepareInputSchema),
    annotations: { readOnlyHint: false, idempotentHint: false, openWorldHint: false }
  }, measuredHandler(input => prepareMeasuredDraft(input, undefined, drafts)));
  server.registerTool('bazis_verify_measured_xml', {
    description: 'Offline production XML verifier for recipe or session draftHandle. Parses UTF-8 BAZIS specification XML and independently verifies panels, cut sizes, edge bands, veneers, calculated bores, panel grooves, hardware article counts, double-counting and optional strict zero-width profiles. Purely read-only and keeps all four approval flags false.',
    inputSchema: boundedInput(measuredXmlVerifyInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(input => verifyMeasuredXml(input, drafts)));
  server.registerTool('bazis_generate_measured_drawings', {
    description: 'Use measured, recipe or session draftHandle. Offline deterministic ESKD 2D drawing pack generator (GOST 2.302-68 scales, GOST 2.104 A3/A4 sheets, assembly overview, vertical sections, module sheets with isometric callouts, collision-free panel drilling/machining cards, material/hardware BOM, independent zero-overlap verification, and optional SVG/HTML/DXF R12 output). Set compact=true for verified counts, verdict, open questions and discrepancies without sheets. Omit artifact flags in this mode. Purely read-only in memory: never touches disk, never launches BAZIS, and keeps all four approval flags false.',
    inputSchema: boundedInput(measuredDrawingsInputSchema),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
  }, measuredHandler(input => generateMeasuredDrawings(input, drafts)));
  return server;
}

