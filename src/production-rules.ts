import { z } from 'zod';

const posMm = z.number().finite().positive().max(100000);
const nonNegMm = z.number().finite().min(0).max(100000);
const label = z.string().trim().min(1).max(128);

const overallDimensionSchema = z.strictObject({
  id: label.optional(),
  nominalMm: posMm,
  actualMm: posMm.optional()
});

const openingGapSchema = z.strictObject({
  id: label.optional(),
  kind: z.enum(['door', 'inset-drawer', 'free-seam']),
  gapMm: z.number().finite().min(-100).max(1000),
  basis: z.enum(['drawing','shop-profile','standard-rf']).optional(),
  customSpecMaxMm: posMm.optional()
});

const warpageSchema = z.strictObject({
  id: label.optional(),
  category: z.enum(['door', 'tabletop', 'panel']),
  lengthMm: posMm,
  widthMm: posMm,
  measuredMm: nonNegMm.optional()
});

const glassShelfSchema = z.strictObject({
  id: label.optional(),
  spanMm: posMm,
  thicknessMm: posMm,
  intermediateSupports: z.boolean().optional()
});

const shelfDeflectionSchema = z.strictObject({
  id: label.optional(),
  spanMm: posMm,
  measuredDeflectionMm: nonNegMm
});

const compartmentSchema = z.strictObject({
  id: label.optional(),
  type: z.enum([
    'long-clothing', 'short-clothing', 'bed-linen', 'other-linen', 'books',
    'dishes-small', 'dishes-medium', 'dishes-large',
    'cutlery-drawer', 'table-linen-drawer', 'hat-compartment',
    'kitchen-base', 'kitchen-wall'
  ]),
  widthMm: posMm.optional(),
  depthMm: posMm.optional(),
  lengthMm: posMm.optional(),
  heightMm: posMm.optional(),
  railToBottomMm: posMm.optional(),
  railToTopShelfMm: posMm.optional(),
  railHeightFromFloorMm: posMm.optional(),
  hasPantograph: z.boolean().optional(),
  shelfClearHeightMm: posMm.optional(),
  horizontalAlbums: z.boolean().optional(),
  worktopHeightMm: posMm.optional(),
  plinthHeightMm: posMm.optional(),
  plinthSetbackMm: nonNegMm.optional()
});

const drawingScaleEntrySchema = z.union([
  label,
  z.strictObject({ id: label.optional(), scale: label })
]);

const panelSchema = z.strictObject({
  id: label,
  lengthMm: posMm,
  widthMm: posMm,
  cutLengthMm: posMm.optional(),
  cutWidthMm: posMm.optional(),
  coreMm: posMm,
  material: z.string().min(1).max(512).optional(),
  textureOrientation: z.number().int().min(0).max(2).optional(),
  frontVeneerMm: nonNegMm.optional(),
  backVeneerMm: nonNegMm.optional(),
  edgeBanded: z.boolean().optional()
}).refine(p => (p.cutLengthMm === undefined) === (p.cutWidthMm === undefined),
  'Supply both cutLengthMm and cutWidthMm');

const removableShelfSchema = z.strictObject({
  id: label,
  sideGapMm: nonNegMm
});

const shelfSpanSchema = z.strictObject({
  id: label,
  coreMm: posMm,
  spanMm: posMm
});

const projectComplianceSchema = z.strictObject({
  overallDimensions: z.array(overallDimensionSchema).max(64).optional(),
  openingGaps: z.array(openingGapSchema).max(256).optional(),
  warpageChecks: z.array(warpageSchema).max(256).optional(),
  glassShelves: z.array(glassShelfSchema).max(128).optional(),
  shelfDeflections: z.array(shelfDeflectionSchema).max(128).optional(),
  compartments: z.array(compartmentSchema).max(128).optional(),
  drawingScales: z.array(drawingScaleEntrySchema).max(128).optional(),
  panels: z.array(panelSchema).max(512).optional(),
  removableShelves: z.array(removableShelfSchema).max(256).optional(),
  shelves: z.array(shelfSpanSchema).max(256).optional()
});

const grain = z.enum(['x', 'y', 'none']);
const sheetDimension = posMm.max(10000);
const shopProfileSchema = z.strictObject({
  allowedCoreThicknessesMm: z.array(posMm).min(1).max(32).optional(),
  minWebMm: posMm.optional(),
  maxSheetLengthMm: posMm.optional(),
  maxSheetWidthMm: posMm.optional(),
  sheetSizeMm: z.union([
    z.tuple([sheetDimension, sheetDimension]),
    z.strictObject({ lengthMm: sheetDimension, widthMm: sheetDimension })
  ]).optional(),
  trimMm: nonNegMm.max(10000).optional(),
  kerfMm: nonNegMm.max(10000).optional(),
  grain: grain.optional(),
  grainByMaterial: z.record(z.string().min(1).max(512), grain).optional(),
  minEdgeBandablePartMm: posMm.optional(),
  minRemovableShelfSideGapMm: nonNegMm.optional(),
  maxUnsupportedShelfSpanMm: z.record(z.string().regex(/^\d+(?:\.\d+)?$/), posMm).optional()
});

const mirrorRecordSchema = z.strictObject({
  id: label,
  artPos: z.string().max(64),
  frontFace: z.number().int(),
  bevelHigh: z.boolean()
});

const mirrorPairSchema = z.strictObject({
  first: mirrorRecordSchema,
  second: mirrorRecordSchema
});

export const productionRulesInputSchema = z.strictObject({
  project: projectComplianceSchema,
  shopProfile: shopProfileSchema.optional(),
  mirroredBevels: z.array(mirrorPairSchema).min(1).max(128).optional()
});

export class ProductionRulesError extends Error {}

interface GostComplianceResult {
  ok: boolean;
  openingGapChecks?: unknown[];
  standardsChecked: string[];
  shopRulesChecked: string[];
  gostIssues: unknown[];
  gostWarnings: unknown[];
  shopIssues: unknown[];
  unverified: string[];
  productionApproved: false;
  engineeringApproved: false;
}

interface MirrorResult {
  ok: boolean;
  issues: unknown[];
}

interface GostRulesModule {
  evaluateProductionCompliance(project: unknown, shopProfile: unknown): GostComplianceResult;
}

interface PanelFinishModule {
  verifyMirroredBevelSeparation(pairs: unknown): MirrorResult;
}

let loadedModules: Promise<{ gost: GostRulesModule; finish: PanelFinishModule }> | null = null;

function loadVerifiers() {
  if (!loadedModules) {
    const gostUrl = new URL('../scripts/gost-rules.mjs', import.meta.url).href;
    const finishUrl = new URL('../scripts/panel-finish-geometry.mjs', import.meta.url).href;
    loadedModules = Promise.all([
      import(gostUrl) as Promise<GostRulesModule>,
      import(finishUrl) as Promise<PanelFinishModule>
    ]).then(([gost, finish]) => ({ gost, finish }));
  }
  return loadedModules;
}

export async function checkProductionRules(input: unknown) {
  const parsed = productionRulesInputSchema.parse(input);
  const { gost, finish } = await loadVerifiers();
  try {
    const compliance = gost.evaluateProductionCompliance(parsed.project, parsed.shopProfile ?? null);
    const mirror = parsed.mirroredBevels
      ? finish.verifyMirroredBevelSeparation(parsed.mirroredBevels)
      : { ok: true, issues: [] };
    return {
      ok: compliance.ok && mirror.ok,
      standardsChecked: compliance.standardsChecked,
      shopRulesChecked: compliance.shopRulesChecked,
      gostIssues: compliance.gostIssues,
      gostWarnings: compliance.gostWarnings,
      ...(compliance.openingGapChecks ? {openingGapChecks:compliance.openingGapChecks} : {}),
      shopIssues: compliance.shopIssues,
      mirroredBevelIssues: mirror.issues,
      unverified: compliance.unverified,
      productionApproved: false as const,
      engineeringApproved: false as const
    };
  } catch (error) {
    if (error instanceof RangeError || error instanceof TypeError) {
      throw new ProductionRulesError(error.message);
    }
    throw error;
  }
}
