// Thin Zod-validated MCP adapters over the deterministic measured-draft
// planning, joinery, workshop material catalog, scoped lab preparation and
// production XML verification modules. Never grants engineering or production
// approval and never reads or writes arbitrary customer paths.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const label = z.string().trim().min(1).max(200);

const frontEdgeBandSchema = z.union([
  z.null(),
  z.strictObject({
    thicknessMm: z.number().finite().positive().max(20),
    clipPanel: z.boolean().optional(),
    material: label.optional()
  })
]);

const veneerSchema = z.union([
  z.null(),
  z.strictObject({
    frontMm: z.number().finite().min(0).max(20),
    backMm: z.number().finite().min(0).max(20),
    material: label.optional()
  })
]);

const catalogManifestEntrySchema = z.strictObject({
  catalogId: z.string().trim().min(1).max(128),
  filename: z.string().trim().min(1).max(512)
});

const panelMaterialBindingSchema = z.strictObject({
  material: z.string().trim().min(1).max(512),
  coreMm: z.number().finite().positive().max(200),
  layers: z.array(z.record(z.string(), z.unknown())).max(16).optional()
});

const baseMeasuredFields = {
  measured: z.record(z.string(), z.unknown()).describe(
    'Optional cabinet.ledChannels and ledDrivers use panel-local cutter dimensions, cabinet XYZ routes and explicit electrical profiles. wardrobeRails on a cabinet or section require product, support, load and hanging dimensions. Pantographs also require a matching motion profile. Equipment remains calculated and unverified. ' +
    'mm: source, width, height, depth, runs[{id,width,levels:[{id,height,cabinet:{depthMm,panelThicknessMm,shelfCount or sections}}]}]. Optional cabinet.kitchenUse=base|wall requests functional checks for domestic kitchen storage with floor at Y=0. Exclude appliance niches. Base options: top.mode=rails with front/rear, gola with top L and/or middle C and minWebMm, applianceStack with bays and explicit shaft/inlet, or dishwasher (450/600, applied facade and pivot) between two under-sides bases. Optional corner {turn:left|right,width,depth,runs,fillerMm:{A,B},handleMm:{A,B},clearanceMm}. Widths include the return body plane plus filler. Wing depth bounds all tiers. Use reserve:true for a gap, level.depth for installed tier depth, cornerFillerMm on paired upper levels or cornerInsetMm for an independent return. doors.mode=overlay-lift opens upward. Supply site.height with commonDatum or kinematics.ceilingYMm.'
  ),
  projectId: z.string().regex(/^measured-[a-f0-9]{32}$/).optional(),
  preset: z.enum(['standard-rf','workshop-v1','italian-2-4']).optional().describe('Fill missing niche and front gaps, edge and grain choices before planning. Returns appliedDefaults.'),
  materialName: label.optional(),
  materialByPanel: z.record(z.string(), panelMaterialBindingSchema).optional(),
  joinery: z.array(z.record(z.string(), z.unknown())).min(1).max(64).optional(),
  frontEdgeBand: frontEdgeBandSchema.optional(),
  veneer: veneerSchema.optional(),
  removableShelfSideGapMm: z.number().finite().min(0).max(10).optional(),
  comparePanelNames: z.boolean().optional(),
  displayNames: z.literal('ru').optional(),
  displayNameByPanel: z.record(z.string(), z.string()).optional().describe('Panel labels by exact semantic identity.'),
  displayNameByAssembly: z.record(z.string(), z.string()).optional().describe('Block labels by exact assembly ID.'),
  animateOpenings: z.boolean().optional(),
  kinematics: z.strictObject({ceilingYMm: z.number().finite().positive().max(100000)}).optional()
    .describe('Optional ceiling cap on the common Y datum. Cannot relax a measured clearance.'),
  frontFacing: z.enum(['+Z', '-Z']).optional(),
  shopProfile: z.record(z.string(), z.unknown()).optional(),
  materialCatalog: z.record(z.string(), z.unknown()).optional()
};

const compact = z.boolean().optional().describe('Report bounded counts, questions and discrepancies without raw arrays. Omit for the full result.');

const record = z.record(z.string(), z.unknown());
export const orderRevisionInputSchema = z.strictObject({
  passport: record.describe('Immutable private order-revision v1 JSON from local issue.'),
  current: record.describe('Independent current observations from OrderRevision.mjs observe.'),
  compact
});

export async function checkOrderRevision(input: unknown) {
  const parsed = orderRevisionInputSchema.parse(input);
  try {
    const revision = await import(new URL('../scripts/order-revision.mjs', import.meta.url).href);
    return revision.checkOrderRevision(parsed);
  } catch (error) {
    throw new MeasuredToolError('INVALID_ORDER_REVISION', detail(error));
  }
}

export const reviewOrderInputSchema = z.strictObject({
  snapshot: record.describe('API 9 read-only-order-reference v1 captured from a saved copy.'),
  base: z.strictObject({ recipe: record, receipt: record }).optional(),
  nextRecipe: record.optional(),
  bindings: z.array(record).max(256).optional(),
  compact
}).refine(v => v.base ? v.bindings === undefined : v.nextRecipe === undefined,
  { message: 'Use bindings for an audit or base with optional nextRecipe for reconciliation.' });

export async function reviewOrder(input: unknown) {
  const parsed = reviewOrderInputSchema.parse(input);
  try {
    if (parsed.base) {
      const { reconcileOrder } = await import(new URL('../scripts/order-reconcile.mjs', import.meta.url).href);
      return reconcileOrder({ ...parsed.base, snapshot: parsed.snapshot,
        nextRecipe: parsed.nextRecipe, compact: parsed.compact });
    }
    const { auditOrderReference } = await import(new URL('../scripts/order-audit.mjs', import.meta.url).href);
    return auditOrderReference(parsed.snapshot, { bindings: parsed.bindings, compact: parsed.compact });
  } catch (error) {
    throw new MeasuredToolError('INVALID_ORDER_REVIEW', detail(error));
  }
}

const draftReference = {
  draftHandle: z.string().regex(/^draft-[0-9a-f]{32}$/).optional(),
  revision: z.number().int().positive().optional(),
  measuredSha256: z.string().regex(/^[a-f0-9]{64}$/).optional()
};

type Reference = {draftHandle?: string | undefined; revision?: number | undefined; measuredSha256?: string | undefined};

const sourceFields = { ...baseMeasuredFields, measured: baseMeasuredFields.measured.optional(), ...draftReference };
function oneSource(value: Reference & {measured?: unknown; recipe?: unknown}) {
  if (value.draftHandle === undefined) {
    return value.revision === undefined && value.measuredSha256 === undefined &&
      (value.measured !== undefined) !== (value.recipe !== undefined);
  }
  return value.recipe === undefined && !Object.keys(baseMeasuredFields).some(key => Object.hasOwn(value, key));
}
const sourceMessage = 'Use one direct input or a draftHandle without compiler overrides. Revision and digest require a handle.';

export const measuredEditInputSchema = z.strictObject({
  ...sourceFields,
  compact,
  operations: z.array(z.record(z.string(),z.unknown())).min(1).max(128).describe(
    'Batch edits include resizeLevel {levelId:run/level, height?, depth?}, setDoors {moduleId, sectionId?, doors}, setDoorLimiter {doorId, angleDeg:number|null}, setLedChannels, setLedDrivers and setWardrobeRails (moduleId, optional sectionId for rails, corresponding array or null).'
  )
}).refine(oneSource, sourceMessage);

export const measuredProjectPlanInputSchema = z.strictObject({ ...baseMeasuredFields, compact });

export const measuredVariantsInputSchema = z.strictObject({
  ...sourceFields,
  variants: z.array(z.strictObject({
    id: z.string().trim().min(1).max(64),
    operations: z.array(record).max(128).describe('Independent measured edit batch. Use [] for the original.')
  })).min(2).max(5)
}).refine(oneSource, sourceMessage);

export const measuredDraftPrepareInputSchema = z.strictObject({
  ...sourceFields,
  authorizeLocalLabWrite: z.literal(true),
  catalogManifest: z.array(catalogManifestEntrySchema).max(1024).optional(),
  emptySeed: z.literal(true).optional().describe('Use the local BAZIS_EMPTY_SEED file. No path or seed bytes accepted from MCP.'),
  fixtureBase64: z.string().min(1).max(64 * 1024).optional(),
  expiresMinutes: z.number().int().min(1).max(480).optional(),
  allowComplianceWarnings: z.boolean().optional(),
  allowPartial: z.boolean().optional(),
  resident: z.boolean().optional()
}).refine(oneSource, sourceMessage).refine(v => !v.emptySeed || v.fixtureBase64 === undefined,
  'Choose exactly one start document.');

export const measuredXmlVerifyInputSchema = z.strictObject({
  ...draftReference,
  recipe: record.optional(),
  xmlText: z.string().min(1).max(32 * 1024 * 1024),
  receipt: z.record(z.string(), z.unknown()).optional(),
  failOnZeroWidthProfiles: z.boolean().optional(),
  ignoreNames: z.boolean().optional()
}).refine(oneSource, sourceMessage);

const titleBlockSchema = z.strictObject({
  revision: label.optional(),
  company: label.optional(),
  orderNumber: label.optional(),
  customer: label.optional(),
  productName: label.optional(),
  address: label.optional(),
  designer: label.optional(),
  notes: z.string().trim().min(1).max(400).optional(),
  date: z.string().trim().min(1).max(32).optional()
});

export const measuredDrawingsInputSchema = z.strictObject({
  ...sourceFields,
  compact,
  recipe: z.record(z.string(), z.unknown()).optional(),
  receipt: z.record(z.string(), z.unknown()).optional(),
  titleBlock: titleBlockSchema.optional(),
  paperFormat: z.enum(['A3', 'A4']).optional(),
  layout: z.enum(['detailed','compact-rd']).optional(),
  includePanelSheets: z.boolean().optional(),
  includeSvg: z.boolean().optional(),
  includeDxf: z.boolean().optional(),
  includeHtml: z.boolean().optional()
}).refine(oneSource, sourceMessage).refine(
  v => !v.compact || !(v.includeSvg || v.includeDxf || v.includeHtml),
  { message: 'Compact drawings cannot include SVG, DXF or HTML.' }
);

export class MeasuredToolError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

type DraftInput = Omit<z.infer<typeof measuredProjectPlanInputSchema>, 'compact'>;
type DraftKey = {draftHandle: string; revision: number; measuredSha256: string};

// Store only the survey and compiler options. Each read reconstructs a private
// copy. Neither a lab grant nor a caller-supplied receipt enters this cache.
export class MeasuredDraftStore {
  private readonly slots = new Map<string, {json: string; bytes: number; key: DraftKey}>();
  private used = 0;
  constructor(private readonly count = 32, private readonly capacity = 64 * 1024 * 1024) {
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(capacity) || capacity < 1)
      throw RangeError('Invalid draft store limits.');
  }

  save(input: DraftInput, revision: number): DraftKey {
    const json = JSON.stringify(input);
    const bytes = Buffer.byteLength(json);
    if (bytes > this.capacity) throw new MeasuredToolError('DRAFT_TOO_LARGE', 'Draft exceeds the session byte limit.');
    // Repeated requests with the same explicit project id are idempotent.
    for (const [handle, entry] of this.slots) {
      if (entry.key.revision === revision && entry.json === json) {
        this.slots.delete(handle);
        this.slots.set(handle,entry);
        return {...entry.key};
      }
    }
    while (this.slots.size >= this.count || this.used + bytes > this.capacity) {
      const oldest = this.slots.keys().next().value!;
      this.used -= this.slots.get(oldest)!.bytes;
      this.slots.delete(oldest);
    }
    const key = {draftHandle: 'draft-' + crypto.randomUUID().replaceAll('-', ''), revision,
      measuredSha256: sha256Hex(Buffer.from(JSON.stringify(input.measured)))};
    this.slots.set(key.draftHandle,{json,bytes,key});
    this.used += bytes;
    return {...key};
  }

  read(ref: Reference) {
    const handle = ref.draftHandle!;
    const entry = this.slots.get(handle);
    if (!entry) throw new MeasuredToolError('UNKNOWN_DRAFT', 'Unknown or evicted draft. Plan again in this session.');
    if ((ref.revision !== undefined && ref.revision !== entry.key.revision) ||
        (ref.measuredSha256 !== undefined && ref.measuredSha256 !== entry.key.measuredSha256))
      throw new MeasuredToolError('DRAFT_MISMATCH', 'Draft revision or measured digest differs.');
    this.slots.delete(handle);
    this.slots.set(handle,entry);
    return {input: JSON.parse(entry.json) as DraftInput, revision: entry.key.revision};
  }
}

// Direct JavaScript calls share a store. Each MCP server gets a separate one.
const localDrafts = new MeasuredDraftStore();

function resolveDraft<T extends Reference>(request: T, store: MeasuredDraftStore): T & Partial<DraftInput> & {revision: number} {
  if (!request.draftHandle) return {...request, revision: 0};
  const {input,revision} = store.read(request);
  return {...request,...input,revision};
}

export function validationSummary(issues: readonly {path?: readonly unknown[] | undefined; message: string}[]) {
  const rows = issues.slice(0, 10).map(issue => {
    const path = (issue.path ?? []).map(p => typeof p === 'number' ? '[' + p + ']' : '.' + String(p))
      .join('').replace(/^\./, '').slice(0, 100);
    return (path || 'input') + ' — ' + issue.message.replace(/\s+/g, ' ').slice(0, 140);
  });
  // Handled validation errors travel twice (text JSON and structured JSON).
  // Keep whole diagnostics and the omitted count within the response budget.
  while (rows.length > 1 && Buffer.byteLength(JSON.stringify(rows.join('\n'))) > 1000) rows.pop();
  if (issues.length > rows.length) rows.push('… +' + (issues.length - rows.length));
  return rows.join('\n').slice(0, 1536);
}

function detail(error: unknown) {
  if (error instanceof z.ZodError) return validationSummary(error.issues);
  return error instanceof Error ? error.message : String(error);
}

interface FixturePin {
  bytes: number;
  sha256: string;
}

interface ComplianceSummary {
  ok: boolean;
  [key: string]: unknown;
}

interface KinematicsSummary {
  ok: boolean;
  [key: string]: unknown;
}

interface MaterialCatalogReport {
  ok: boolean;
  [key: string]: unknown;
}

interface DraftVerdict {
  ok: boolean;
  status: string;
  [key: string]: unknown;
}

interface CompiledDraft {
  appliedDefaults?: unknown[];
  verdict: DraftVerdict;
  recipe: { projectId: string; [key: string]: unknown };
  compliance: ComplianceSummary;
  kinematics?: KinematicsSummary | null;
}

interface LoadedModules {
  localFiles: {
    localLabPath(): string;
    ensureLocalLab(): string;
    canonical(target: string): void;
    findPinnedFixture(lab: string, pin: FixturePin): Buffer;
  };
  measuredDesign: { planMeasured(input: unknown, options?: {frontFacing?: string | undefined}): {transfer: unknown[],appliedDefaults?: unknown[]} };
  measuredPlan: {
    measuredVerdict(plan: unknown, compliance: {ok:boolean}, kinematics: null): DraftVerdict;
    PINNED_SYNTHETIC_FIXTURE: FixturePin;
    compileMeasuredDraftRecipe(plan: unknown, options: Record<string, unknown>): CompiledDraft;
    validateMeasuredDraftRecipe(recipe: unknown, options?: {review: ComplianceSummary}): unknown;
  };
  measuredBundle: {
    requireMeasuredMaterials(options: Record<string, unknown>): void;
    prepareMeasuredDraftDirectory(options: Record<string, unknown>): Record<string, unknown>;
  };
  workshopCatalog: {
    validateRecipeMaterialsAgainstCatalog(recipe: unknown, catalog: unknown): MaterialCatalogReport;
  };
  xmlCli: {
    parseMeasuredBazisXml(xmlText: string): unknown;
  };
  xmlVerify: {
    verifyMeasuredXmlAgainstRecipe(
      recipe: unknown,
      parsed: unknown,
      options: Record<string, unknown>
    ): Record<string, unknown>;
  };
  workerBundle: {
    currentCleanRevision(options?: {includeUntracked: boolean}): string;
  };
  drawingsModel: {
    buildMeasuredDrawingPack(recipe: unknown, options: Record<string, unknown>): {
      schemaVersion: number;
      projectId: string;
      paperFormat: string;
      bom: { totals: Record<string, unknown>; [key: string]: unknown };
      sheets: Array<{
        sheetNumber: number;
        kind: string;
        title: string;
        scale: string | null;
        sourceCoverage: Record<string, unknown>;
      }>;
      [key: string]: unknown;
    };
  };
  drawingsVerify: {
    verifyMeasuredDrawingPack(recipe: unknown, pack: unknown, options: Record<string, unknown>): {
      ok: boolean;
      [key: string]: unknown;
    };
  };
  drawingsRender: {
    renderDrawingSheetSvg(sheet: unknown): string;
    renderDrawingSheetDxf(sheet: unknown): string;
    renderDrawingAlbumHtml(pack: unknown): string;
  };
}

let cachedModules: Promise<LoadedModules> | null = null;

function loadModules(): Promise<LoadedModules> {
  if (!cachedModules) {
    const load = (rel: string) => import(new URL(rel, import.meta.url).href);
    cachedModules = Promise.all([
      load('../scripts/local-files.mjs'),
      load('../scripts/measured-design.mjs'),
      load('../scripts/measured-draft-plan.mjs'),
      load('../scripts/measured-draft-bundle.mjs'),
      load('../scripts/workshop-catalog.mjs'),
      load('../scripts/Verify-MeasuredXml.mjs'),
      load('../scripts/measured-xml-verify.mjs'),
      load('../scripts/product-worker-bundle.mjs'),
      load('../scripts/measured-drawings-model.mjs'),
      load('../scripts/measured-drawings-verify.mjs'),
      load('../scripts/measured-drawings-render.mjs')
    ]).then(([
      localFiles,
      measuredDesign,
      measuredPlan,
      measuredBundle,
      workshopCatalog,
      xmlCli,
      xmlVerify,
      workerBundle,
      drawingsModel,
      drawingsVerify,
      drawingsRender
    ]) => ({
      localFiles,
      measuredDesign,
      measuredPlan,
      measuredBundle,
      workshopCatalog,
      xmlCli,
      xmlVerify,
      workerBundle,
      drawingsModel,
      drawingsVerify,
      drawingsRender
    }) as LoadedModules);
  }
  return cachedModules;
}

function sha256Hex(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function resolveLabRoot(files: LoadedModules['localFiles']): string {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData || !path.isAbsolute(localAppData)) {
    throw new MeasuredToolError('LOCAL_LAB_UNAVAILABLE', 'LOCALAPPDATA is required for local lab preparation.');
  }
  let labRoot: string;
  try {
    labRoot = files.localLabPath();
    if (!fs.existsSync(localAppData)) {
      throw new MeasuredToolError('LOCAL_LAB_UNAVAILABLE', 'LOCALAPPDATA directory does not exist.');
    }
    files.canonical(path.resolve(localAppData));
    if (!fs.existsSync(labRoot)) fs.mkdirSync(labRoot);
    files.canonical(labRoot);
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError('INVALID_LAB_PATH', 'Invalid or inaccessible local lab path.');
  }
  return labRoot;
}

function resolvePinnedFixtureBytes(
  files: LoadedModules['localFiles'],
  labRoot: string,
  expectedFixture: FixturePin,
  fixtureBase64?: string
): Buffer {
  if (fixtureBase64 !== undefined) {
    const decoded = Buffer.from(fixtureBase64, 'base64');
    if (decoded.length !== expectedFixture.bytes || sha256Hex(decoded) !== expectedFixture.sha256) {
      throw new MeasuredToolError(
        'INVALID_SYNTHETIC_FIXTURE',
        'Provided fixtureBase64 does not match the pinned synthetic fixture digest.'
      );
    }
    return decoded;
  }

  try {
    return files.findPinnedFixture(labRoot, expectedFixture);
  } catch {
    throw new MeasuredToolError(
      'MISSING_SYNTHETIC_FIXTURE',
      'No pinned fixture found. To use an empty model configure BAZIS_EMPTY_SEED locally and select emptySeed=true.'
    );
  }
}

function compileOptions(parsed: Omit<DraftInput, 'measured'>, projectId: string): Record<string, unknown> {
  return {
    projectId,
    ...(parsed.preset ? {preset:parsed.preset} : {}),
    ...(parsed.materialName !== undefined ? { materialName: parsed.materialName } : {}),
    ...(parsed.materialByPanel !== undefined ? { materialByPanel: parsed.materialByPanel } : {}),
    ...(parsed.joinery !== undefined ? { joinery: parsed.joinery } : {}),
    ...(parsed.frontEdgeBand !== undefined ? { frontEdgeBand: parsed.frontEdgeBand } : {}),
    ...(parsed.veneer !== undefined ? { veneer: parsed.veneer } : {}),
    ...(parsed.removableShelfSideGapMm !== undefined
      ? { removableShelfSideGapMm: parsed.removableShelfSideGapMm }
      : {}),
    ...(parsed.comparePanelNames !== undefined ? { comparePanelNames: parsed.comparePanelNames } : {}),
    ...(parsed.displayNames ? { displayNames: parsed.displayNames } : {}),
    ...(parsed.displayNameByPanel ? { displayNameByPanel: parsed.displayNameByPanel } : {}),
    ...(parsed.displayNameByAssembly ? { displayNameByAssembly: parsed.displayNameByAssembly } : {}),
    ...(parsed.animateOpenings !== undefined ? { animateOpenings: parsed.animateOpenings } : {}),
    ...(parsed.kinematics !== undefined ? { kinematics: parsed.kinematics } : {}),
    ...(parsed.frontFacing !== undefined ? { frontFacing: parsed.frontFacing } : {}),
    ...(parsed.shopProfile !== undefined ? {shopProfile: parsed.shopProfile} : {})
  };
}

function withCatalog(verdict: DraftVerdict, report: MaterialCatalogReport | null) {
  return report && !report.ok ? {...verdict, ok:false, status:'blocked', catalogOk:false} : verdict;
}

async function compactResult(result: object) {
  const { compactMeasuredResult } = await import(new URL('../scripts/measured-compact.mjs', import.meta.url).href);
  return compactMeasuredResult(result);
}

export async function planMeasuredProject(input: unknown, store = localDrafts) {
  const parsed = measuredProjectPlanInputSchema.parse(input);
  const { measuredDesign, measuredPlan, workshopCatalog } = await loadModules();
  try {
    const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
    const {compact, ...inputFields} = parsed;
    const publish = async (result: object) => ({
      ...(compact ? await compactResult(result) : result),
      ...store.save({...inputFields, projectId}, 1)
    });
    const plan = measuredDesign.planMeasured(parsed.measured, parsed);
    if (!plan.transfer.length) {
      const verdict = measuredPlan.measuredVerdict(plan,{ok:false},null);
      const result = {ok:false, verdict, plan, projectId, recipe:null, compliance:null, kinematics:null,
        ...(plan.appliedDefaults ? {appliedDefaults:plan.appliedDefaults} : {}),
        materialCatalogReport:null, engineeringApproved:false, productionApproved:false,
        manufacturingBlankSizesVerified:false, attachmentVerified:false};
      return await publish(result);
    }
    const compiled = measuredPlan.compileMeasuredDraftRecipe(plan, compileOptions(parsed, projectId));
    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(compiled.recipe, parsed.materialCatalog)
      : null;
    const verdict = withCatalog(compiled.verdict, materialCatalogReport);
    const result = {
      ok: verdict.ok, verdict,
      projectId: compiled.recipe.projectId,
      plan,
      ...(compiled.appliedDefaults ? {appliedDefaults:compiled.appliedDefaults} : {}),
      recipe: compiled.recipe,
      compliance: compiled.compliance,
      kinematics: compiled.kinematics ?? null,
      materialCatalogReport,
      engineeringApproved: false as const,
      productionApproved: false as const,
      manufacturingBlankSizesVerified: false as const,
      attachmentVerified: false as const
    };
    return await publish(result);
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError(
      'INVALID_MEASURED_PROJECT',
      detail(error)
    );
  }
}

export async function compareMeasuredVariants(input: unknown, store = localDrafts) {
  const parsed = resolveDraft(measuredVariantsInputSchema.parse(input), store);
  try {
    const compare = await import(new URL('../scripts/measured-variants.mjs', import.meta.url).href);
    return compare.compareMeasuredVariants(parsed.measured, parsed.variants,
      compileOptions(parsed, parsed.projectId ?? 'measured-' + '0'.repeat(32)), parsed.materialCatalog);
  } catch (error) {
    throw new MeasuredToolError('INVALID_MEASURED_VARIANTS', detail(error));
  }
}

export async function prepareMeasuredDraft(
  input: unknown,
  internalOverrides?: { expectedFixture?: FixturePin; revisionOverride?: string },
  store = localDrafts
) {
  const parsed = resolveDraft(measuredDraftPrepareInputSchema.parse(input), store);
  const { localFiles, measuredDesign, measuredPlan, measuredBundle, workshopCatalog, workerBundle } = await loadModules();
  try {
    const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
    const options = compileOptions(parsed, projectId);
    if (parsed.emptySeed) measuredBundle.requireMeasuredMaterials(options);
    const plan = measuredDesign.planMeasured(parsed.measured, parsed);
    const compiled = measuredPlan.compileMeasuredDraftRecipe(plan, options);
    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(compiled.recipe, parsed.materialCatalog)
      : null;
    const resident = parsed.resident === true;
    const revision = resident || parsed.emptySeed
      ? (internalOverrides?.revisionOverride ?? workerBundle.currentCleanRevision({includeUntracked:!!parsed.emptySeed}))
      : null;
    let labRoot: string;
    let start: {emptySeedBytes: Buffer} | {fixtureBytes: Buffer; expectedFixture: FixturePin};
    if (parsed.emptySeed) {
      const {readEmptySeed} = await import(new URL('../scripts/empty-seed.mjs', import.meta.url).href);
      try {
        start = {emptySeedBytes:readEmptySeed(process.env.BAZIS_EMPTY_SEED)};
        labRoot = localFiles.ensureLocalLab();
      } catch {
        throw new MeasuredToolError('INVALID_EMPTY_SEED', 'Check the local BAZIS_EMPTY_SEED file and private lab directory.');
      }
    } else {
      labRoot = resolveLabRoot(localFiles);
      const expectedFixture = internalOverrides?.expectedFixture ?? measuredPlan.PINNED_SYNTHETIC_FIXTURE;
      start = {expectedFixture,fixtureBytes:resolvePinnedFixtureBytes(localFiles, labRoot, expectedFixture, parsed.fixtureBase64)};
    }
    const manifest = measuredBundle.prepareMeasuredDraftDirectory({
      outDir: path.join(labRoot, projectId),
      plan,
      recipe: compiled.recipe,
      compliance: compiled.compliance,
      kinematics: compiled.kinematics ?? null,
      materialCatalogReport,
      ...start,
      catalogManifest: parsed.catalogManifest ?? [],
      expiresMinutes: parsed.expiresMinutes ?? 60,
      complianceOverride: parsed.allowComplianceWarnings === true,
      allowPartial: parsed.allowPartial === true,
      resident,
      revision
    });
    return {
      ...manifest,
      ...(compiled.appliedDefaults ? {appliedDefaults:compiled.appliedDefaults} : {}),
      engineeringApproved: false as const,
      productionApproved: false as const,
      manufacturingBlankSizesVerified: false as const,
      attachmentVerified: false as const
    };
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError(
      'MEASURED_DRAFT_PREPARE_FAILED',
      detail(error)
    );
  }
}

export async function verifyMeasuredXml(input: unknown, store = localDrafts) {
  const parsed = resolveDraft(measuredXmlVerifyInputSchema.parse(input), store);
  const { measuredDesign, measuredPlan, xmlCli, xmlVerify } = await loadModules();
  try {
    const recipe = parsed.recipe ?? measuredPlan.compileMeasuredDraftRecipe(
      measuredDesign.planMeasured(parsed.measured, parsed), compileOptions(parsed, parsed.projectId!)
    ).recipe;
    measuredPlan.validateMeasuredDraftRecipe(recipe);
    const parsedXml = xmlCli.parseMeasuredBazisXml(parsed.xmlText);
    const verdict = xmlVerify.verifyMeasuredXmlAgainstRecipe(recipe, parsedXml, {
      receipt: parsed.receipt ?? null,
      failOnZeroWidthProfiles: parsed.failOnZeroWidthProfiles === true,
      ignoreNames: parsed.ignoreNames === true
    });
    return {
      ...verdict,
      engineeringApproved: false as const,
      productionApproved: false as const,
      manufacturingBlankSizesVerified: false as const,
      attachmentVerified: false as const
    };
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError(
      'INVALID_MEASURED_XML',
      detail(error)
    );
  }
}

export async function generateMeasuredDrawings(input: unknown, store = localDrafts) {
  const parsed = resolveDraft(measuredDrawingsInputSchema.parse(input), store);
  const { measuredDesign, measuredPlan, drawingsModel, drawingsVerify, drawingsRender, workshopCatalog } = await loadModules();
  try {
    let recipe: Record<string, unknown>;
    let kinematics: KinematicsSummary | null = null;
    let plan: {transfer: unknown[]} | undefined;
    let compliance: ComplianceSummary | undefined;
    let appliedDefaults: unknown[] | undefined;
    if (parsed.recipe !== undefined) {
      compliance = {ok: false};
      measuredPlan.validateMeasuredDraftRecipe(parsed.recipe, {review: compliance});
      if (parsed.kinematics !== undefined) throw new Error('A recipe already binds its ceiling inputs.');
      recipe = parsed.recipe;
    } else {
      const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
      plan = measuredDesign.planMeasured(parsed.measured, parsed);
      const compiled = measuredPlan.compileMeasuredDraftRecipe(
        plan,
        compileOptions(parsed, projectId)
      );
      recipe = compiled.recipe;
      compliance = compiled.compliance;
      appliedDefaults = compiled.appliedDefaults;
      kinematics = compiled.kinematics ?? null;
    }

    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(recipe, parsed.materialCatalog) : null;
    const verdict = recipe.verdict ? withCatalog(recipe.verdict as DraftVerdict,materialCatalogReport) : null;
    const pack = drawingsModel.buildMeasuredDrawingPack(recipe, {
      layout: parsed.layout ?? 'detailed',
      shopProfile: parsed.shopProfile,
      receipt: parsed.receipt ?? null,
      titleBlock: parsed.titleBlock ?? null,
      kinematics,
      paperFormat: parsed.paperFormat ?? 'A3',
      includePanelSheets: parsed.includePanelSheets !== false
    });
    const verification = drawingsVerify.verifyMeasuredDrawingPack(recipe, pack, {
      layout: parsed.layout ?? 'detailed', titleBlock: parsed.titleBlock ?? null,
      shopProfile: parsed.shopProfile,
      kinematics,
      receipt: parsed.receipt ?? null
    });

    const ok = verification.ok && (verdict?.ok ?? materialCatalogReport?.ok ?? true);
    if (parsed.compact) return await compactResult({
      ok, verdict, materialCatalogReport, recipe, plan, compliance, verification, kinematics, appliedDefaults,
      projectId: pack.projectId, paperFormat: pack.paperFormat, cutting: pack.cutting
    });

    const sheets = pack.sheets.map(sheet => ({
      sheetNumber: sheet.sheetNumber,
      kind: sheet.kind,
      title: sheet.title,
      scale: sheet.scale,
      sourceCoverage: sheet.sourceCoverage,
      ...(parsed.includeSvg === true ? { svg: drawingsRender.renderDrawingSheetSvg(sheet) } : {}),
      ...(parsed.includeDxf === true ? { dxf: drawingsRender.renderDrawingSheetDxf(sheet) } : {})
    }));

    return {
      ok,
      verdict, materialCatalogReport,
      ...(compliance ? {compliance} : {}),
      ...(appliedDefaults ? {appliedDefaults} : {}),
      ...(pack.layout ? {layout:pack.layout} : {}),
      schemaVersion: pack.schemaVersion,
      projectId: pack.projectId,
      paperFormat: pack.paperFormat,
      cutting: pack.cutting,
      ...(ok && (recipe.roomEnvelope || recipe.deliveryAndErection) ? {workshop:pack.workshop} : {}),
      bomTotals: pack.bom.totals,
      bom: {
        materials: pack.bom.materials,
        edgeBands: pack.bom.edgeBands,
        hardware: pack.bom.hardware
      },
      verification,
      sheets,
      ...(parsed.includeHtml === true ? { albumHtml: drawingsRender.renderDrawingAlbumHtml(pack) } : {}),
      engineeringApproved: false as const,
      productionApproved: false as const,
      manufacturingBlankSizesVerified: false as const,
      attachmentVerified: false as const
    };
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError(
      'INVALID_MEASURED_DRAWINGS',
      detail(error)
    );
  }
}

export async function editMeasuredProject(input: unknown, store = localDrafts) {
  const parsed = resolveDraft(measuredEditInputSchema.parse(input), store);
  try {
    const editor = await import(new URL('../scripts/measured-edit.mjs', import.meta.url).href);
    const options = compileOptions(parsed, parsed.projectId ?? 'measured-' + '0'.repeat(32));
    let result = editor.editMeasuredProject(parsed.measured, parsed.operations, options);
    if (parsed.materialCatalog) {
      const {workshopCatalog} = await loadModules();
      const materialCatalogReport = workshopCatalog.validateRecipeMaterialsAgainstCatalog(result.recipe, parsed.materialCatalog);
      const verdict = withCatalog(result.verdict,materialCatalogReport);
      result = {...result, options:{...result.options,materialCatalog:parsed.materialCatalog},
        materialCatalogReport, verdict, ok: verdict.ok};
    }
    return {...(parsed.compact ? await compactResult(result) : result),
      ...store.save({measured: result.measured, ...result.options}, parsed.revision + 1)};
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError('INVALID_MEASURED_EDIT', detail(error));
  }
}
