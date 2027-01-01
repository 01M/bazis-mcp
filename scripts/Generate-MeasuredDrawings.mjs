// Deterministic CLI generator for ESKD 2D drawing packs (A3/A4 vector SVG sheets,
// offline HTML & physical-size vector PDF albums, AutoCAD/BAZIS DXF R12
// layers, BOM & independent verification report). Never launches BAZIS or grants
// engineering/production approval.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {hash} from './local-preparation.mjs';
import {drawingSources} from './order-album.mjs';
import { compileMeasuredDraftRecipe, validateMeasuredDraftRecipe } from './measured-draft-plan.mjs';
import { buildMeasuredDrawingPack } from './measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from './measured-drawings-verify.mjs';
import { pdfInstalled, renderDrawingAlbumPdf } from './measured-drawings-pdf.mjs';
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
    siteSurvey: null,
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
      case '--site-survey': args.siteSurvey = next(); break;
      case '--out': args.out = next(); break;
      case '--paper': args.paper = next().toUpperCase(); break;
      case '--layout': args.layout = next(); break;
      case '--no-panel-sheets': args.includePanelSheets = false; break;
      case '--no-dxf': args.includeDxf = false; break;
      case '--pdf': args.includePdf = true; break;
      case '--no-pdf': args.includePdf = false; break;
      case '--animate': args.animate = true; break;
      default:
        throw new Error(`Unknown argument: ${flag}`);
    }
  }
  if ((!args.recipe && !args.input) || (args.recipe && args.input) || !args.out) {
    throw new Error(
      'Usage: node scripts/Generate-MeasuredDrawings.mjs (--recipe <RECIPE_JSON> | --input <MEASURED_JSON>) --out <PRIVATE_DIR> [--receipt <RECEIPT_JSON>] [--title-block <JSON>] [--site-survey <JSON>] [--paper A3|A4] [--layout detailed|compact-rd] [--no-panel-sheets] [--no-dxf] [--pdf|--no-pdf]'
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
  siteSurvey = null,
  receipt = null,
  titleBlock = null,
  kinematics = null,
  outDir,
  paperFormat = 'A3',
  layout = 'detailed',
  appliedDefaults,
  includePanelSheets = true,
  includeDxf = true,
  includePdf = pdfInstalled()
}) {
  validateMeasuredDraftRecipe(recipe);
  const pack = buildMeasuredDrawingPack(recipe, {
    siteSurvey,
    shopProfile,
    receipt,
    titleBlock,
    kinematics,
    paperFormat,
    layout,
    includePanelSheets
  });
  const verification = verifyMeasuredDrawingPack(recipe, pack, { receipt, shopProfile, kinematics, layout, titleBlock, siteSurvey });
  const verdict = recipe.verdict ?? null;
  const ok = verification.ok && (verdict === null || verdict.ok === true);

  // A diagnostic album for a blocked design is still useful. Only expose a
  // complete set of files, never refresh a previous revision in place.
  const target = path.resolve(outDir);
  const parent = path.dirname(target);
  fs.mkdirSync(parent, { recursive: true });
  if (fs.lstatSync(target, { throwIfNoEntry: false })) throw Error('Drawings require a new output directory.');
  const staging = fs.mkdtempSync(path.join(parent, '.measured-drawings-'));
  try {
    const report = writeAlbum(staging, pack, { ok, verdict, verification, includeDxf, includePdf, appliedDefaults,
      ...drawingSources(recipe,receipt,shopProfile,siteSurvey) });
    fs.renameSync(staging, target);
    return report;
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

function writeAlbum(dir, pack, { ok, verdict, verification, includeDxf, includePdf, sourceSha256, appliedDefaults }) {
  const rendered = {};
  function write(name, data) {
    fs.writeFileSync(path.join(dir, name), data, { encoding: 'utf8', flag: 'wx' });
    if (name !== 'drawings-report.json') rendered[name] = hash(data);
  }
  fs.mkdirSync(path.join(dir, 'sheets'));
  if (includeDxf) fs.mkdirSync(path.join(dir, 'dxf'));

  const sheetFiles = [];
  for (const sheet of pack.sheets) {
    const slug = safeFileSlug(sheet);
    const svgRel = `sheets/${slug}.svg`;
    write(svgRel, renderDrawingSheetSvg(sheet));
    let dxfRel = null;
    if (includeDxf) {
      dxfRel = `dxf/${slug}.dxf`;
      write(dxfRel, renderDrawingSheetDxf(sheet, {ascii:true}));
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

  write('album.html', renderDrawingAlbumHtml(pack));
  if (includePdf) write('album.pdf', renderDrawingAlbumPdf(pack));
  // Keep diagnostic drawings on a blocked plan but never export their rows
  // for procurement. Use plain JSON to preserve codes and numeric precision.
  if (ok) write('workshop.json',JSON.stringify({projectId:pack.projectId,
    orderNumber:pack.titleBlock.orderNumber,...pack.workshop},null,2)+'\n');

  const report = {
    schemaVersion: pack.schemaVersion,
    projectId: pack.projectId,
    sourceSha256,
    ...(pack.siteFit?{siteFit:pack.siteFit}:{}),
    rendered,
    paperFormat: pack.paperFormat,
    ...(pack.layout ? {layout:pack.layout} : {}),
    ...(appliedDefaults ? {appliedDefaults} : {}),
    includePanelSheets: pack.includePanelSheets,
    includeDxf,
    albumHtml: 'album.html',
    ...(ok ? {workshopFile:'workshop.json'} : {}),
    ...(includePdf ? { albumPdf: 'album.pdf' } : {}),
    sheetFiles,
    cutting: pack.cutting,
    bomTotals: pack.bom.totals,
    ok,
    verdict,
    verification,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
  write('drawings-report.json', JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const shopProfile = args.shopProfile ? readJson(args.shopProfile) : null;
    let recipe, appliedDefaults;
    let kinematics = null;
    if (args.recipe) {
      recipe = readJson(args.recipe);
    } else {
      const { planMeasured } = await import('./measured-design.mjs');
      const measured = readJson(args.input);
      const plan = planMeasured(measured,{shopProfile});
      const compiled = compileMeasuredDraftRecipe(plan, {
        ...(args.panelMaterials ? { materialByPanel: readJson(args.panelMaterials) } : {}),
        ...(args.joinery ? { joinery: readJson(args.joinery) } : {}),
        shopProfile,
        animateOpenings: args.animate
      });
      recipe = compiled.recipe;
      appliedDefaults = compiled.appliedDefaults;
      kinematics = compiled.kinematics ?? null;
    }
    const receipt = args.receipt ? readJson(args.receipt) : null;
    const titleBlock = args.titleBlock ? readJson(args.titleBlock) : null;
    const report = generateMeasuredDrawingsDirectory({
      recipe,
      receipt,
      titleBlock,
      kinematics,
      shopProfile,
      outDir: path.resolve(args.out),
      siteSurvey: args.siteSurvey ? readJson(args.siteSurvey) : null,
      paperFormat: args.paper,
      layout: args.layout,
      appliedDefaults,
      includePanelSheets: args.includePanelSheets,
      includeDxf: args.includeDxf,
      includePdf: args.includePdf
    });
    console.log(JSON.stringify({
      ok: report.ok,
      ...(report.siteFit?{siteFitStatus:report.siteFit.status,siteFitVerified:false}:{}),
      verdict: report.verdict,
      verification: report.verification,
      projectId: report.projectId,
      paperFormat: report.paperFormat,
      albumPdf: report.albumPdf ?? null,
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
    if (!report.ok) process.exitCode = 2;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
