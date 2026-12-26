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
  measured: z.record(z.string(), z.unknown()),
  projectId: z.string().regex(/^measured-[a-f0-9]{32}$/).optional(),
  materialName: label.optional(),
  materialByPanel: z.record(z.string(), panelMaterialBindingSchema).optional(),
  joinery: z.array(z.record(z.string(), z.unknown())).min(1).max(64).optional(),
  frontEdgeBand: frontEdgeBandSchema.optional(),
  veneer: veneerSchema.optional(),
  removableShelfSideGapMm: z.number().finite().min(0).max(10).optional(),
  comparePanelNames: z.boolean().optional(),
  animateOpenings: z.boolean().optional(),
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
    throw new MeasuredToolError('INVALID_ORDER_REVISION', error instanceof Error ? error.message : String(error));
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
    throw new MeasuredToolError('INVALID_ORDER_REVIEW', error instanceof Error ? error.message : String(error));
  }
}

export const measuredEditInputSchema = z.strictObject({
  ...baseMeasuredFields,
  compact,
  operations: z.array(z.record(z.string(),z.unknown())).min(1).max(128)
});

export const measuredProjectPlanInputSchema = z.strictObject({ ...baseMeasuredFields, compact });

export const measuredDraftPrepareInputSchema = z.strictObject({
  ...baseMeasuredFields,
  authorizeLocalLabWrite: z.literal(true),
  catalogManifest: z.array(catalogManifestEntrySchema).max(1024).optional(),
  fixtureBase64: z.string().min(1).max(64 * 1024).optional(),
  expiresMinutes: z.number().int().min(1).max(480).optional(),
  allowComplianceWarnings: z.boolean().optional(),
  allowPartial: z.boolean().optional(),
  resident: z.boolean().optional()
});

export const measuredXmlVerifyInputSchema = z.strictObject({
  recipe: z.record(z.string(), z.unknown()),
  xmlText: z.string().min(1).max(32 * 1024 * 1024),
  receipt: z.record(z.string(), z.unknown()).optional(),
  failOnZeroWidthProfiles: z.boolean().optional(),
  ignoreNames: z.boolean().optional()
});

const titleBlockSchema = z.strictObject({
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
  ...baseMeasuredFields,
  compact,
  measured: z.record(z.string(), z.unknown()).optional(),
  recipe: z.record(z.string(), z.unknown()).optional(),
  receipt: z.record(z.string(), z.unknown()).optional(),
  titleBlock: titleBlockSchema.optional(),
  paperFormat: z.enum(['A3', 'A4']).optional(),
  includePanelSheets: z.boolean().optional(),
  includeSvg: z.boolean().optional(),
  includeDxf: z.boolean().optional(),
  includeHtml: z.boolean().optional()
}).refine(
  v => (v.recipe !== undefined) !== (v.measured !== undefined),
  { message: 'Provide exactly one of recipe or measured.' }
).refine(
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
  verdict: DraftVerdict;
  recipe: { projectId: string; [key: string]: unknown };
  compliance: ComplianceSummary;
  kinematics?: KinematicsSummary | null;
}

interface LoadedModules {
  localFiles: {
    localLabPath(): string;
    canonical(target: string): void;
    findPinnedFixture(lab: string, pin: FixturePin): Buffer;
  };
  measuredDesign: { planMeasured(input: unknown, options?: {frontFacing?: string | undefined}): {transfer: unknown[]} };
  measuredPlan: {
    measuredVerdict(plan: unknown, compliance: {ok:boolean}, kinematics: null): DraftVerdict;
    PINNED_SYNTHETIC_FIXTURE: FixturePin;
    compileMeasuredDraftRecipe(plan: unknown, options: Record<string, unknown>): CompiledDraft;
    validateMeasuredDraftRecipe(recipe: unknown): unknown;
  };
  measuredBundle: {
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
    currentCleanRevision(): string;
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
      'No pinned synthetic fixture found in LOCALAPPDATA\\BazisMcpLab. Never substitute a customer B3D.'
    );
  }
}

function compileOptions(parsed: z.infer<typeof measuredProjectPlanInputSchema>, projectId: string): Record<string, unknown> {
  return {
    projectId,
    ...(parsed.materialName !== undefined ? { materialName: parsed.materialName } : {}),
    ...(parsed.materialByPanel !== undefined ? { materialByPanel: parsed.materialByPanel } : {}),
    ...(parsed.joinery !== undefined ? { joinery: parsed.joinery } : {}),
    ...(parsed.frontEdgeBand !== undefined ? { frontEdgeBand: parsed.frontEdgeBand } : {}),
    ...(parsed.veneer !== undefined ? { veneer: parsed.veneer } : {}),
    ...(parsed.removableShelfSideGapMm !== undefined
      ? { removableShelfSideGapMm: parsed.removableShelfSideGapMm }
      : {}),
    ...(parsed.comparePanelNames !== undefined ? { comparePanelNames: parsed.comparePanelNames } : {}),
    ...(parsed.animateOpenings !== undefined ? { animateOpenings: parsed.animateOpenings } : {}),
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

export async function planMeasuredProject(input: unknown) {
  const parsed = measuredProjectPlanInputSchema.parse(input);
  const { measuredDesign, measuredPlan, workshopCatalog } = await loadModules();
  try {
    const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
    const plan = measuredDesign.planMeasured(parsed.measured, parsed);
    if (!plan.transfer.length) {
      const verdict = measuredPlan.measuredVerdict(plan,{ok:false},null);
      const result = {ok:false, verdict, plan, projectId, recipe:null, compliance:null, kinematics:null,
        materialCatalogReport:null, engineeringApproved:false, productionApproved:false,
        manufacturingBlankSizesVerified:false, attachmentVerified:false};
      return parsed.compact ? await compactResult(result) : result;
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
      recipe: compiled.recipe,
      compliance: compiled.compliance,
      kinematics: compiled.kinematics ?? null,
      materialCatalogReport,
      engineeringApproved: false as const,
      productionApproved: false as const,
      manufacturingBlankSizesVerified: false as const,
      attachmentVerified: false as const
    };
    return parsed.compact ? await compactResult(result) : result;
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError(
      'INVALID_MEASURED_PROJECT',
      error instanceof Error ? error.message : String(error)
    );
  }
}

export async function prepareMeasuredDraft(
  input: unknown,
  internalOverrides?: { expectedFixture?: FixturePin; revisionOverride?: string }
) {
  const parsed = measuredDraftPrepareInputSchema.parse(input);
  const { localFiles, measuredDesign, measuredPlan, measuredBundle, workshopCatalog, workerBundle } = await loadModules();
  try {
    const labRoot = resolveLabRoot(localFiles);
    const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
    const outDir = path.join(labRoot, projectId);
    const plan = measuredDesign.planMeasured(parsed.measured, parsed);
    const compiled = measuredPlan.compileMeasuredDraftRecipe(plan, compileOptions(parsed, projectId));
    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(compiled.recipe, parsed.materialCatalog)
      : null;
    const expectedFixture = internalOverrides?.expectedFixture ?? measuredPlan.PINNED_SYNTHETIC_FIXTURE;
    const fixtureBytes = resolvePinnedFixtureBytes(
      localFiles,
      labRoot,
      expectedFixture,
      parsed.fixtureBase64
    );
    const resident = parsed.resident === true;
    const revision = resident
      ? (internalOverrides?.revisionOverride ?? workerBundle.currentCleanRevision())
      : null;
    const manifest = measuredBundle.prepareMeasuredDraftDirectory({
      outDir,
      plan,
      recipe: compiled.recipe,
      compliance: compiled.compliance,
      kinematics: compiled.kinematics ?? null,
      materialCatalogReport,
      fixtureBytes,
      catalogManifest: parsed.catalogManifest ?? [],
      expectedFixture,
      expiresMinutes: parsed.expiresMinutes ?? 60,
      complianceOverride: parsed.allowComplianceWarnings === true,
      allowPartial: parsed.allowPartial === true,
      resident,
      revision
    });
    return {
      ...manifest,
      engineeringApproved: false as const,
      productionApproved: false as const,
      manufacturingBlankSizesVerified: false as const,
      attachmentVerified: false as const
    };
  } catch (error) {
    if (error instanceof MeasuredToolError) throw error;
    throw new MeasuredToolError(
      'MEASURED_DRAFT_PREPARE_FAILED',
      error instanceof Error ? error.message : String(error)
    );
  }
}

export async function verifyMeasuredXml(input: unknown) {
  const parsed = measuredXmlVerifyInputSchema.parse(input);
  const { measuredPlan, xmlCli, xmlVerify } = await loadModules();
  try {
    measuredPlan.validateMeasuredDraftRecipe(parsed.recipe);
    const parsedXml = xmlCli.parseMeasuredBazisXml(parsed.xmlText);
    const verdict = xmlVerify.verifyMeasuredXmlAgainstRecipe(parsed.recipe, parsedXml, {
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
      error instanceof Error ? error.message : String(error)
    );
  }
}

export async function generateMeasuredDrawings(input: unknown) {
  const parsed = measuredDrawingsInputSchema.parse(input);
  const { measuredDesign, measuredPlan, drawingsModel, drawingsVerify, drawingsRender, workshopCatalog } = await loadModules();
  try {
    let recipe: Record<string, unknown>;
    let kinematics: KinematicsSummary | null = null;
    let plan: {transfer: unknown[]} | undefined;
    let compliance: ComplianceSummary | undefined;
    if (parsed.recipe !== undefined) {
      measuredPlan.validateMeasuredDraftRecipe(parsed.recipe);
      recipe = parsed.recipe;
    } else {
      const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
      plan = measuredDesign.planMeasured(parsed.measured, parsed);
      const compiled = measuredPlan.compileMeasuredDraftRecipe(
        plan,
        compileOptions(parsed as z.infer<typeof measuredProjectPlanInputSchema>, projectId)
      );
      recipe = compiled.recipe;
      compliance = compiled.compliance;
      kinematics = compiled.kinematics ?? null;
    }

    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(recipe, parsed.materialCatalog) : null;
    const verdict = recipe.verdict ? withCatalog(recipe.verdict as DraftVerdict,materialCatalogReport) : null;
    const pack = drawingsModel.buildMeasuredDrawingPack(recipe, {
      shopProfile: parsed.shopProfile,
      receipt: parsed.receipt ?? null,
      titleBlock: parsed.titleBlock ?? null,
      kinematics,
      paperFormat: parsed.paperFormat ?? 'A3',
      includePanelSheets: parsed.includePanelSheets !== false
    });
    const verification = drawingsVerify.verifyMeasuredDrawingPack(recipe, pack, {
      shopProfile: parsed.shopProfile,
      receipt: parsed.receipt ?? null
    });

    const ok = verification.ok && (verdict?.ok ?? materialCatalogReport?.ok ?? true);
    if (parsed.compact) return await compactResult({
      ok, verdict, materialCatalogReport, recipe, plan, compliance, verification,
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
      schemaVersion: pack.schemaVersion,
      projectId: pack.projectId,
      paperFormat: pack.paperFormat,
      cutting: pack.cutting,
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
      error instanceof Error ? error.message : String(error)
    );
  }
}

export async function editMeasuredProject(input: unknown) {
  const parsed = measuredEditInputSchema.parse(input);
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
    return parsed.compact ? await compactResult(result) : result;
  } catch (error) {
    throw new MeasuredToolError('INVALID_MEASURED_EDIT', error instanceof Error ? error.message : String(error));
  }
}
