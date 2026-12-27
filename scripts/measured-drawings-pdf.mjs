// The only SVG input is the sheet renderer. Never accept an SVG file, external
// resource, user-supplied font path, installed browser or printer configuration.
import { createRequire } from 'node:module';
import { robotoFile } from './measured-drawings-fonts.mjs';
import { renderDrawingSheetSvg } from './measured-drawings-render.mjs';

const require = createRequire(import.meta.url);
const ptPerMm = 72 / 25.4;

// Preserve the dependency-free --recipe / HTML workflow in source-only copies.
// A partial installation or PDF conversion failure must abort publication.
export function pdfInstalled() {
  const found = ['pdfkit', 'svg-to-pdfkit', '@expo-google-fonts/roboto'].map(name => {
    try { return Boolean(require.resolve(name)); }
    catch (error) {
      if (error.code === 'MODULE_NOT_FOUND') return false;
      throw error;
    }
  });
  return found.some(Boolean);
}

// PDFKit binds an outline item to its current page. Always advance the
// physical page before recording the (possibly non-consecutive) sheet number.
export function addDrawingPage(doc,sheet) {
  const [width,height]=sheet.paperMm.map(mm=>mm*ptPerMm);
  if (![width,height].every(Number.isFinite)) throw Error('Non-finite drawing coordinate.');
  doc.addPage({size:[width,height], margin:0});
  doc.outline.addItem(`${sheet.sheetNumber}. ${sheet.title}`);
  return {width,height};
}

export function renderDrawingAlbumPdf(pack) {
  const PDFDocument = require('pdfkit');
  const svgToPdf = require('svg-to-pdfkit');
  if (!pack.sheets.length) throw Error('Empty drawing album.');
  const doc = new PDFDocument({
    autoFirstPage:false, pdfVersion:'1.7', displayTitle:true, lang:'ru',
    // Stable metadata and file ID. The epoch carries no issue date or sign-off.
    info:{ CreationDate:new Date(0), Title:String(pack.titleBlock.productName), Creator:'BAZIS MCP' }
  });
  // PDFKit 0.21 has no public setter for the actual-size print preference.
  doc._root.data.ViewerPreferences.data.PrintScaling = 'None';
  doc.registerFont('Regular', robotoFile(false));
  doc.registerFont('Bold', robotoFile(true));
  // Check coverage via the same two PDFKit faces that svg-to-pdfkit uses.
  // Never silently turn a dimension symbol or article into a .notdef box.
  const faces = ['Regular', 'Bold'].map(name => doc.font(name)._font.font);
  const denyExternal = () => { throw Error('External drawing resource.'); };
  for (const sheet of pack.sheets) {
    const {width,height}=addDrawingPage(doc,sheet);
    const svg = renderDrawingSheetSvg(sheet);
    for (const ch of new Set(svg.match(/[^\x00-\x7f]/gu))) {
      const code = ch.codePointAt(0);
      if (!faces.every(face => face.hasGlyphForCodePoint(code))) {
        throw Error(`Unsupported PDF glyph U+${code.toString(16).toUpperCase()} on sheet ${sheet.sheetNumber}.`);
      }
    }
    svgToPdf(doc, svg, 0, 0, {
      // Explicit viewport avoids two independent CSS pixel conversions.
      width, height, assumePt:true, preserveAspectRatio:'xMinYMin meet',
      fontCallback:(_family, bold) => bold ? 'Bold' : 'Regular',
      imageCallback:denyExternal, documentCallback:denyExternal,
      warningCallback:() => { throw Error(`SVG conversion failed on sheet ${sheet.sheetNumber}.`); }
    });
  }
  doc.end();
  // The pinned writer embeds local TrueType subsets synchronously. Keep the
  // existing synchronous staging transaction and reject incomplete streams.
  const chunks = [];
  for (let chunk = doc.read(); chunk !== null; chunk = doc.read()) chunks.push(chunk);
  const pdf = Buffer.concat(chunks);
  if (!pdf.subarray(-6).equals(Buffer.from('%%EOF\n'))) throw Error('Incomplete drawing PDF.');
  if(pack.layout==='compact-rd') {
    // Validate the bytes emitted by the pinned writer, not the SVG viewport.
    const boxes=[...pdf.toString('latin1').matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
    if(boxes.length!==pack.sheets.length || boxes.some(([,w,h])=>
      !(Math.abs(Number(w)/ptPerMm-420)<0.001 && Math.abs(Number(h)/ptPerMm-297)<0.001)))
      throw Error('compact-rd PDF requires A3 landscape on every page.');
  }
  return pdf;
}
