// Deterministic CLI generator for ESKD 2D drawing packs (A3/A4 vector SVG sheets,
// single printable offline HTML album for 1:1 PDF export, AutoCAD/BAZIS DXF R12
// layers, BOM & independent verification report). Never launches BAZIS or grants
// engineering/production approval.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { planMeasured } from './measured-design.mjs';
import { compileMeasuredDraftRecipe, validateMeasuredDraftRecipe } from './measured-draft-plan.mjs';
import { buildMeasuredDrawingPack } from './measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from './measured-drawings-verify.mjs';
import {
  renderDrawingAlbumHtml,
  renderDrawingSheetDxf,
  renderDrawingSheetSvg
} from './measured-drawings-render.mjs';

function parseArgs(argv) {
  const args = {
    recipe: null,
    input: null,
    receipt: null,
    titleBlock: null,
    panelMaterials: null,
    joinery: null,
    shopProfile: null,
    out: null,
    paper: 'A3',
    includePanelSheets: true,
    includeDxf: true,
    animate: false
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value after ${flag}`);
      return argv[++i];
    };
    switch (flag) {
      case '--recipe': args.recipe = next(); break;
      case '--input': args.input = next(); break;
      case '--receipt': args.receipt = next(); break;
      case '--title-block': args.titleBlock = next(); break;
      case '--panel-materials': args.panelMaterials = next(); break;
      case '--joinery': args.joinery = next(); break;
      case '--shop-profile': args.shopProfile = next(); break;
      case '--out': args.out = next(); break;
      case '--paper': args.paper = next().toUpperCase(); break;
      case '--no-panel-sheets': args.includePanelSheets = false; break;
      case '--no-dxf': args.includeDxf = false; break;
      case '--animate': args.animate = true; break;
      default:
        throw new Error(`Unknown argument: ${flag}`);
    }
  }
  if ((!args.recipe && !args.input) || (args.recipe && args.input) || !args.out) {
    throw new Error(
      'Usage: node scripts/Generate-MeasuredDrawings.mjs (--recipe <RECIPE_JSON> | --input <MEASURED_JSON>) --out <PRIVATE_DIR> [--receipt <RECEIPT_JSON>] [--title-block <JSON>] [--paper A3|A4] [--no-panel-sheets] [--no-dxf]'
    );
  }
  return args;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
}

function safeFileSlug(sheet) {
  const num = String(sheet.sheetNumber).padStart(2, '0');
  const tag = sheet.kind === 'panel'
    ? `panel-${sheet.sourceCoverage?.profileIndex ?? sheet.sheetNumber}`
    : sheet.kind === 'module'
      ? `module-${String(sheet.sourceCoverage?.assemblyId ?? sheet.sheetNumber).replace(/[^A-Za-z0-9_-]/g, '_')}`
      : sheet.kind;
  return `${num}-${tag}`;
}

export function generateMeasuredDrawingsDirectory({
  recipe,
  shopProfile = null,
  receipt = null,
  titleBlock = null,
  kinematics = null,
  outDir,
  paperFormat = 'A3',
  includePanelSheets = true,
  includeDxf = true
}) {
  validateMeasuredDraftRecipe(recipe);
  const pack = buildMeasuredDrawingPack(recipe, {
    shopProfile,
    receipt,
    titleBlock,
    kinematics,
    paperFormat,
    includePanelSheets
  });
  const verification = verifyMeasuredDrawingPack(recipe, pack, { receipt, shopProfile });

  fs.mkdirSync(outDir, { recursive: true });
  const svgDir = path.join(outDir, 'sheets');
  fs.mkdirSync(svgDir, { recursive: true });
  const dxfDir = includeDxf ? path.join(outDir, 'dxf') : null;
  if (dxfDir) fs.mkdirSync(dxfDir, { recursive: true });

  const sheetFiles = [];
  for (const sheet of pack.sheets) {
    const slug = safeFileSlug(sheet);
    const svgRel = `sheets/${slug}.svg`;
    fs.writeFileSync(path.join(outDir, svgRel), renderDrawingSheetSvg(sheet), 'utf8');
    let dxfRel = null;
    if (dxfDir) {
      dxfRel = `dxf/${slug}.dxf`;
      fs.writeFileSync(path.join(outDir, dxfRel), renderDrawingSheetDxf(sheet), 'utf8');
    }
    sheetFiles.push({
      sheetNumber: sheet.sheetNumber,
      kind: sheet.kind,
      title: sheet.title,
      scale: sheet.scale,
      svg: svgRel,
      ...(dxfRel ? { dxf: dxfRel } : {})
    });
  }

  fs.writeFileSync(path.join(outDir, 'album.html'), renderDrawingAlbumHtml(pack), 'utf8');

  const report = {
    schemaVersion: pack.schemaVersion,
    projectId: pack.projectId,
    paperFormat: pack.paperFormat,
    includePanelSheets,
    includeDxf,
    albumHtml: 'album.html',
    sheetFiles,
    cutting: pack.cutting,
    bomTotals: pack.bom.totals,
    verification,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
  fs.writeFileSync(path.join(outDir, 'drawings-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  return report;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = parseArgs(process.argv.slice(2));
    let recipe;
    let kinematics = null;
    if (args.recipe) {
      recipe = readJson(args.recipe);
    } else {
      const measured = readJson(args.input);
      const plan = planMeasured(measured);
      const compiled = compileMeasuredDraftRecipe(plan, {
        ...(args.panelMaterials ? { materialByPanel: readJson(args.panelMaterials) } : {}),
        ...(args.joinery ? { joinery: readJson(args.joinery) } : {}),
        shopProfile: args.shopProfile ? readJson(args.shopProfile) : null,
        animateOpenings: args.animate
      });
      recipe = compiled.recipe;
      kinematics = compiled.kinematics ?? null;
    }
    const receipt = args.receipt ? readJson(args.receipt) : null;
    const titleBlock = args.titleBlock ? readJson(args.titleBlock) : null;
    const report = generateMeasuredDrawingsDirectory({
      recipe,
      receipt,
      titleBlock,
      kinematics,
      shopProfile: args.shopProfile ? readJson(args.shopProfile) : null,
      outDir: path.resolve(args.out),
      paperFormat: args.paper,
      includePanelSheets: args.includePanelSheets,
      includeDxf: args.includeDxf
    });
    console.log(JSON.stringify({
      ok: report.verification.ok && (recipe.verdict?.ok ?? true),
      verdict: recipe.verdict ?? null,
      projectId: report.projectId,
      paperFormat: report.paperFormat,
      sheets: report.sheetFiles.length,
      uniquePanelSheets: report.verification.uniquePanelSheets,
      labelOverlaps: report.verification.labelOverlaps,
      outOfBounds: report.verification.outOfBounds,
      nonStandardScales: report.verification.nonStandardScales,
      bomTotals: report.bomTotals,
      issues: report.verification.issues,
      engineeringApproved: false,
      productionApproved: false,
      manufacturingBlankSizesVerified: false,
      attachmentVerified: false
    }, null, 2));
    if (!report.verification.ok) process.exit(2);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
