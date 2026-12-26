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

export const measuredEditInputSchema = z.strictObject({
  ...baseMeasuredFields,
  operations: z.array(z.record(z.string(),z.unknown())).min(1).max(128)
});

export const measuredProjectPlanInputSchema = z.strictObject(baseMeasuredFields);

export const measuredDraftPrepareInputSchema = z.strictObject({
  ...baseMeasuredFields,
  authorizeLocalLabWrite: z.literal(true),
  catalogManifest: z.array(catalogManifestEntrySchema).max(128).optional(),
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

function assertCanonicalExisting(target: string): void {
  const resolved = path.resolve(target);
  if (!path.isAbsolute(target) || resolved.toLowerCase() !== target.toLowerCase()) {
    throw new MeasuredToolError('INVALID_LAB_PATH', 'Noncanonical local lab path.');
  }
  for (let cursor = target; ; cursor = path.dirname(cursor)) {
    if (fs.lstatSync(cursor).isSymbolicLink()) {
      throw new MeasuredToolError('INVALID_LAB_PATH', 'Symlink or junction in local lab path.');
    }
    if (path.dirname(cursor) === cursor) break;
  }
  if (fs.realpathSync(target).toLowerCase() !== target.toLowerCase()) {
    throw new MeasuredToolError('INVALID_LAB_PATH', 'Noncanonical realpath for local lab path.');
  }
}

function resolveLabRoot(): string {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData || !path.isAbsolute(localAppData)) {
    throw new MeasuredToolError(
      'LOCAL_LAB_UNAVAILABLE',
      'LOCALAPPDATA is required for scoped BazisMcpLab preparation.'
    );
  }
  const resolvedBase = path.resolve(localAppData);
  if (!fs.existsSync(resolvedBase)) {
    throw new MeasuredToolError('LOCAL_LAB_UNAVAILABLE', 'LOCALAPPDATA directory does not exist.');
  }
  assertCanonicalExisting(resolvedBase);
  const labRoot = path.join(resolvedBase, 'BazisMcpLab');
  if (!fs.existsSync(labRoot)) {
    fs.mkdirSync(labRoot);
  }
  assertCanonicalExisting(labRoot);
  return labRoot;
}

function resolvePinnedFixtureBytes(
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

  for (const entry of fs.readdirSync(labRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    let candidatePath: string | null = null;
    if (/^cabinet-[a-f0-9]{32}$/i.test(entry.name)) {
      candidatePath = path.join(labRoot, entry.name, 'model.b3d');
    } else if (/^measured-[a-f0-9]{32}$/i.test(entry.name)) {
      candidatePath = path.join(labRoot, entry.name, 'Start-MeasuredDraft.b3d');
    }
    if (!candidatePath || !fs.existsSync(candidatePath)) continue;
    try {
      const st = fs.statSync(candidatePath);
      if (!st.isFile() || st.nlink !== 1 || st.size !== expectedFixture.bytes) continue;
      const data = fs.readFileSync(candidatePath);
      if (data.length === st.size && sha256Hex(data) === expectedFixture.sha256) {
        return data;
      }
    } catch {
      // Ignore unrelated entries.
    }
  }
  throw new MeasuredToolError(
    'MISSING_SYNTHETIC_FIXTURE',
    'No pinned synthetic fixture found in LOCALAPPDATA\\BazisMcpLab; never substitute a customer B3D.'
  );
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

export async function planMeasuredProject(input: unknown) {
  const parsed = measuredProjectPlanInputSchema.parse(input);
  const { measuredDesign, measuredPlan, workshopCatalog } = await loadModules();
  try {
    const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
    const plan = measuredDesign.planMeasured(parsed.measured, parsed);
    if (!plan.transfer.length) {
      const verdict = measuredPlan.measuredVerdict(plan,{ok:false},null);
      return {ok:false, verdict, plan, projectId, recipe:null, compliance:null, kinematics:null,
        materialCatalogReport:null, engineeringApproved:false, productionApproved:false,
        manufacturingBlankSizesVerified:false, attachmentVerified:false};
    }
    const compiled = measuredPlan.compileMeasuredDraftRecipe(plan, compileOptions(parsed, projectId));
    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(compiled.recipe, parsed.materialCatalog)
      : null;
    const verdict = withCatalog(compiled.verdict, materialCatalogReport);
    return {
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
  const { measuredDesign, measuredPlan, measuredBundle, workshopCatalog, workerBundle } = await loadModules();
  try {
    const labRoot = resolveLabRoot();
    const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
    const outDir = path.join(labRoot, projectId);
    const plan = measuredDesign.planMeasured(parsed.measured, parsed);
    const compiled = measuredPlan.compileMeasuredDraftRecipe(plan, compileOptions(parsed, projectId));
    const materialCatalogReport = parsed.materialCatalog
      ? workshopCatalog.validateRecipeMaterialsAgainstCatalog(compiled.recipe, parsed.materialCatalog)
      : null;
    const expectedFixture = internalOverrides?.expectedFixture ?? measuredPlan.PINNED_SYNTHETIC_FIXTURE;
    const fixtureBytes = resolvePinnedFixtureBytes(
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
    if (parsed.recipe !== undefined) {
      measuredPlan.validateMeasuredDraftRecipe(parsed.recipe);
      recipe = parsed.recipe;
    } else {
      const projectId = parsed.projectId ?? ('measured-' + crypto.randomUUID().replaceAll('-', ''));
      const plan = measuredDesign.planMeasured(parsed.measured, parsed);
      const compiled = measuredPlan.compileMeasuredDraftRecipe(
        plan,
        compileOptions(parsed as z.infer<typeof measuredProjectPlanInputSchema>, projectId)
      );
      recipe = compiled.recipe;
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
      ok: verification.ok && (verdict?.ok ?? materialCatalogReport?.ok ?? true),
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
    const result = editor.editMeasuredProject(parsed.measured, parsed.operations, options);
    if (!parsed.materialCatalog) return result;
    const {workshopCatalog} = await loadModules();
    const materialCatalogReport = workshopCatalog.validateRecipeMaterialsAgainstCatalog(result.recipe, parsed.materialCatalog);
    const verdict = withCatalog(result.verdict,materialCatalogReport);
    return {...result, options:{...result.options,materialCatalog:parsed.materialCatalog},
      materialCatalogReport, verdict, ok: verdict.ok};
  } catch (error) {
    throw new MeasuredToolError('INVALID_MEASURED_EDIT', error instanceof Error ? error.message : String(error));
  }
}
