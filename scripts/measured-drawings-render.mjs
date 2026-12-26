// Pure zero-dependency vector renderers for measured ESKD drawing packs:
// - Standalone physical-mm SVG per sheet
// - Self-contained offline multi-sheet printable A3/A4 HTML album (1:1 PDF via Print)
// - AutoCAD / BAZIS compatible ASCII DXF R12 (AC1009) with semantic CAD layers and Y-up frame.

function escXml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

const LAYER_STYLE = Object.freeze({
  FRAME: { stroke: '#111111', width: 0.45, aci: 7, ltype: 'CONTINUOUS' },
  TITLEBLOCK: { stroke: '#111111', width: 0.25, aci: 7, ltype: 'CONTINUOUS' },
  TABLE: { stroke: '#222222', width: 0.2, aci: 7, ltype: 'CONTINUOUS' },
  CONTOUR: { stroke: '#111111', width: 0.45, aci: 7, ltype: 'CONTINUOUS' },
  HIDDEN: { stroke: '#6b7280', width: 0.22, dash: '2.2,1.2', aci: 8, ltype: 'DASHED' },
  DIMENSION: { stroke: '#1d4ed8', width: 0.2, aci: 5, ltype: 'CONTINUOUS' },
  CUT_PART: { stroke: '#174d65', width: 0.22, aci: 4, ltype: 'CONTINUOUS' },
  GROOVE: { stroke: '#b45309', width: 0.3, aci: 30, ltype: 'DASHED' },
  BORE_FACE: { stroke: '#047857', width: 0.28, aci: 3, ltype: 'CONTINUOUS' },
  BORE_THROUGH: { stroke: '#b91c1c', width: 0.3, aci: 1, ltype: 'CONTINUOUS' },
  BORE_EDGE: { stroke: '#6d28d9', width: 0.28, dash: '1.6,1.0', aci: 6, ltype: 'DASHED' },
  KINEMATICS: { stroke: '#2563eb', width: 0.22, dash: '2.5,1.5', aci: 5, ltype: 'DASHED' },
  SECTION_LINE: { stroke: '#111111', width: 0.5, dash: '5,1.5,1,1.5', aci: 1, ltype: 'CENTER' },
  CALLOUT: { stroke: '#b91c1c', width: 0.25, aci: 1, ltype: 'CONTINUOUS' },
  TEXT: { stroke: '#111111', width: 0.2, aci: 7, ltype: 'CONTINUOUS' }
});

function strokeAttrs(layer, style) {
  const st = LAYER_STYLE[layer] ?? LAYER_STYLE.CONTOUR;
  const width = style === 'thin' ? Math.max(0.16, round3(st.width * 0.7)) : style === 'tick' ? 0.35 : st.width;
  const dash = style === 'dashed' ? '2.0,1.2' : style === 'dashdot' ? '5,1.5,1,1.5' : st.dash;
  return `stroke="${st.stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}`;
}

function fillForRect(fill) {
  if (fill === 'facade') return '#f8fafc';
  if (fill === 'panel') return '#ffffff';
  if (fill === 'section') return '#e2e8f0';
  if (fill === 'groove') return '#ffedd5';
  return 'none';
}

function arcPathSvg(a) {
  const toRad = deg => (deg * Math.PI) / 180;
  const x1 = round3(a.cx + a.r * Math.cos(toRad(a.startDeg)));
  const y1 = round3(a.cy + a.r * Math.sin(toRad(a.startDeg)));
  const x2 = round3(a.cx + a.r * Math.cos(toRad(a.endDeg)));
  const y2 = round3(a.cy + a.r * Math.sin(toRad(a.endDeg)));
  const sweep = ((a.endDeg - a.startDeg) % 360 + 360) % 360;
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${a.r} ${a.r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function renderTableSvg(t) {
  const out = [];
  let y = t.y;
  if (t.title) {
    out.push(`<text x="${round3(t.x)}" y="${round3(y + 3.4)}" font-size="${round3(t.fontMm + 0.4)}" font-weight="600" fill="#111111">${escXml(t.title)}</text>`);
    y += 4.6;
  }
  // Header background.
  out.push(`<rect x="${round3(t.x)}" y="${round3(y)}" width="${round3(t.w)}" height="${round3(t.headerH)}" fill="#f1f5f9" stroke="#222222" stroke-width="0.22"/>`);
  // Outer body rectangle.
  const bodyH = round3(t.rows.length * t.rowH);
  out.push(`<rect x="${round3(t.x)}" y="${round3(y + t.headerH)}" width="${round3(t.w)}" height="${bodyH}" fill="#ffffff" stroke="#222222" stroke-width="0.22"/>`);

  // Column gridlines & headers.
  let cx = t.x;
  for (let c = 0; c < t.colWidths.length; c++) {
    const cw = t.colWidths[c];
    if (c > 0) {
      out.push(`<line x1="${round3(cx)}" y1="${round3(y)}" x2="${round3(cx)}" y2="${round3(y + t.headerH + bodyH)}" stroke="#222222" stroke-width="0.18"/>`);
    }
    const hText = String(t.headers[c] ?? '');
    out.push(`<text x="${round3(cx + 1.1)}" y="${round3(y + t.headerH - 1.5)}" font-size="${t.fontMm}" font-weight="600" fill="#111111">${escXml(hText)}</text>`);
    cx += cw;
  }

  // Row lines and cell values.
  for (let r = 0; r < t.rows.length; r++) {
    const ry = round3(y + t.headerH + r * t.rowH);
    if (r > 0) {
      out.push(`<line x1="${round3(t.x)}" y1="${ry}" x2="${round3(t.x + t.w)}" y2="${ry}" stroke="#94a3b8" stroke-width="0.15"/>`);
    }
    if (t.rows[r].length===1 && t.colWidths.length>1) {
      out.push(`<rect x="${t.x+0.2}" y="${ry+0.1}" width="${t.w-0.4}" height="${t.rowH-0.2}" fill="#e2edf2"/><text x="${t.x+1}" y="${ry+t.rowH-0.9}" font-size="${t.fontMm}" font-weight="600">${escXml(t.rows[r][0])}</text>`);
      continue;
    }
    let rx = t.x;
    for (let c = 0; c < t.colWidths.length; c++) {
      const cw = t.colWidths[c];
      const rawVal = String(t.rows[r]?.[c] ?? '');
      // Fit cell cleanly inside column width by clipping only excessively long strings.
      const maxChars = Math.max(3, Math.floor((cw - 1.8) / (t.fontMm * 0.54)));
      const cellText = rawVal.length > maxChars ? rawVal.slice(0, maxChars - 1) + '…' : rawVal;
      out.push(`<text x="${round3(rx + 1.0)}" y="${round3(ry + t.rowH - 1.2)}" font-size="${t.fontMm}" fill="#111111">${escXml(cellText)}</text>`);
      rx += cw;
    }
  }
  return out.join('\n');
}

export function renderDrawingSheetSvg(sheet) {
  const [W, H] = sheet.paperMm;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Arial, Liberation Sans, DejaVu Sans, sans-serif">`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`
  ];

  for (const r of sheet.primitives.rects) {
    parts.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fillForRect(r.fill)}" ${strokeAttrs(r.layer, r.style)}/>`);
  }
  for (const l of sheet.primitives.lines) {
    parts.push(`<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" ${strokeAttrs(l.layer, l.style)}/>`);
  }
  for (const c of sheet.primitives.circles) {
    const st = LAYER_STYLE[c.layer] ?? LAYER_STYLE.CONTOUR;
    const fill = c.fill ? st.stroke : 'none';
    parts.push(`<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" fill="${fill}" ${strokeAttrs(c.layer, c.style)}/>`);
  }
  for (const a of sheet.primitives.arcs) {
    parts.push(`<path d="${arcPathSvg(a)}" fill="none" ${strokeAttrs(a.layer, a.style)}/>`);
  }
  for (const t of sheet.tables) {
    parts.push(renderTableSvg(t));
  }
  for (const lbl of sheet.labels) {
    const st = LAYER_STYLE[lbl.layer] ?? LAYER_STYLE.TEXT;
    const tx = lbl.align === 'center' ? round3(lbl.x + lbl.w / 2) : lbl.align === 'right' ? round3(lbl.x + lbl.w) : lbl.x;
    const anchor = lbl.align === 'center' ? 'middle' : lbl.align === 'right' ? 'end' : 'start';
    const ty = round3(lbl.y + lbl.fontMm * 1.05);
    const weight = lbl.kind === 'title' || lbl.kind === 'view-title' || lbl.kind === 'section-tag' ? ' font-weight="600"' : '';
    parts.push(`<text x="${tx}" y="${ty}" font-size="${lbl.fontMm}" text-anchor="${anchor}" fill="${st.stroke}"${weight}>${escXml(lbl.text)}</text>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}

export function renderDrawingAlbumHtml(pack) {
  const [W, H] = pack.sheets[0]?.paperMm ?? [420, 297];
  const nav = pack.sheets
    .map(s => `<a href="#sheet-${s.sheetNumber}">${s.sheetNumber}. ${escXml(s.title)}</a>`)
    .join('\n');
  const pages = pack.sheets
    .map(s => `<section id="sheet-${s.sheetNumber}" class="sheet">\n${renderDrawingSheetSvg(s)}\n</section>`)
    .join('\n');

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>${escXml(pack.titleBlock.productName)} — Альбом чертежей (${pack.paperFormat})</title>
<style>
@page { size: ${W}mm ${H}mm; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; background: #1e293b; font-family: Arial, "Liberation Sans", sans-serif; color: #0f172a; }
.toolbar { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 10px 16px; background: #0f172a; color: #f8fafc; border-bottom: 1px solid #334155; }
.toolbar button { background: #2563eb; color: #fff; border: 0; border-radius: 6px; padding: 7px 14px; font-weight: 600; cursor: pointer; }
.toolbar a { color: #cbd5e1; text-decoration: none; font-size: 12px; padding: 4px 8px; border-radius: 4px; background: #1e293b; }
.toolbar a:hover { background: #334155; color: #fff; }
.sheet { width: ${W}mm; height: ${H}mm; margin: 14px auto; background: #fff; box-shadow: 0 8px 30px rgba(0,0,0,0.45); page-break-after: always; break-after: page; overflow: hidden; }
.sheet:last-child { page-break-after: auto; break-after: auto; }
.sheet svg { display: block; width: ${W}mm; height: ${H}mm; }
@media print {
  body { background: #fff; }
  .toolbar { display: none !important; }
  .sheet { margin: 0; box-shadow: none; }
}
</style>
</head>
<body>
<nav class="toolbar">
  <button type="button" onclick="window.print()">Печать / Сохранить PDF (${pack.paperFormat} 1:1)</button>
  ${nav}
</nav>
${pages}
</body>
</html>`;
}

// ASCII DXF R12 (AC1009) writer with Y-up coordinate flip (dxfY = paperH - svgY).
export function renderDrawingSheetDxf(sheet) {
  const [W, H] = sheet.paperMm;
  const flipY = y => round3(H - y);
  const out = [];
  const pair = (code, val) => { out.push(String(code), String(val)); };

  // HEADER
  pair(0, 'SECTION');
  pair(2, 'HEADER');
  pair(9, '$ACADVER'); pair(1, 'AC1009');
  pair(9, '$INSUNITS'); pair(70, 4);
  pair(9, '$EXTMIN'); pair(10, 0); pair(20, 0); pair(30, 0);
  pair(9, '$EXTMAX'); pair(10, W); pair(20, H); pair(30, 0);
  pair(0, 'ENDSEC');

  // TABLES (LTYPE + LAYER)
  pair(0, 'SECTION');
  pair(2, 'TABLES');

  pair(0, 'TABLE');
  pair(2, 'LTYPE');
  pair(70, 3);
  for (const [name, desc, pat] of [
    ['CONTINUOUS', 'Solid line', []],
    ['DASHED', 'Dashed __ __ __', [2.5, -1.5]],
    ['CENTER', 'Center ____ _ ____', [5.0, -1.5, 1.0, -1.5]]
  ]) {
    pair(0, 'LTYPE');
    pair(2, name);
    pair(70, 0);
    pair(3, desc);
    pair(72, 65);
    pair(73, pat.length);
    pair(40, pat.reduce((s, v) => s + Math.abs(v), 0));
    for (const seg of pat) pair(49, seg);
  }
  pair(0, 'ENDTAB');

  const layerEntries = Object.entries(LAYER_STYLE);
  pair(0, 'TABLE');
  pair(2, 'LAYER');
  pair(70, layerEntries.length);
  for (const [name, st] of layerEntries) {
    pair(0, 'LAYER');
    pair(2, name);
    pair(70, 0);
    pair(62, st.aci);
    pair(6, st.ltype);
  }
  pair(0, 'ENDTAB');
  pair(0, 'ENDSEC');

  // ENTITIES
  pair(0, 'SECTION');
  pair(2, 'ENTITIES');

  const addLine = (x1, y1, x2, y2, layer) => {
    pair(0, 'LINE');
    pair(8, layer);
    pair(10, round3(x1));
    pair(20, flipY(y1));
    pair(30, 0);
    pair(11, round3(x2));
    pair(21, flipY(y2));
    pair(31, 0);
  };

  const addText = (text, x, yBottomSvg, heightMm, layer) => {
    const clean = String(text ?? '').replace(/[\r\n]+/g, ' ');
    if (!clean) return;
    pair(0, 'TEXT');
    pair(8, layer);
    pair(10, round3(x));
    pair(20, flipY(yBottomSvg));
    pair(30, 0);
    pair(40, round3(heightMm));
    pair(1, clean);
  };

  for (const r of sheet.primitives.rects) {
    addLine(r.x, r.y, r.x + r.w, r.y, r.layer);
    addLine(r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.layer);
    addLine(r.x + r.w, r.y + r.h, r.x, r.y + r.h, r.layer);
    addLine(r.x, r.y + r.h, r.x, r.y, r.layer);
  }
  for (const l of sheet.primitives.lines) {
    addLine(l.x1, l.y1, l.x2, l.y2, l.layer);
  }
  for (const c of sheet.primitives.circles) {
    pair(0, 'CIRCLE');
    pair(8, c.layer);
    pair(10, round3(c.cx));
    pair(20, flipY(c.cy));
    pair(30, 0);
    pair(40, round3(c.r));
  }
  for (const a of sheet.primitives.arcs) {
    const dxfStart = ((360 - a.endDeg) % 360 + 360) % 360;
    const dxfEnd = ((360 - a.startDeg) % 360 + 360) % 360;
    pair(0, 'ARC');
    pair(8, a.layer);
    pair(10, round3(a.cx));
    pair(20, flipY(a.cy));
    pair(30, 0);
    pair(40, round3(a.r));
    pair(50, round3(dxfStart));
    pair(51, round3(dxfEnd));
  }
  for (const t of sheet.tables) {
    let y = t.y;
    if (t.title) {
      addText(t.title, t.x, y + 3.4, t.fontMm + 0.3, 'TABLE');
      y += 4.6;
    }
    const bodyH = round3(t.rows.length * t.rowH);
    const totalH = round3(t.headerH + bodyH);
    addLine(t.x, y, t.x + t.w, y, 'TABLE');
    addLine(t.x + t.w, y, t.x + t.w, y + totalH, 'TABLE');
    addLine(t.x + t.w, y + totalH, t.x, y + totalH, 'TABLE');
    addLine(t.x, y + totalH, t.x, y, 'TABLE');
    addLine(t.x, y + t.headerH, t.x + t.w, y + t.headerH, 'TABLE');
    let cx = t.x;
    for (let c = 0; c < t.colWidths.length; c++) {
      if (c > 0) {
        addLine(cx,y,cx,y+t.headerH,'TABLE');
        t.rows.forEach((row,i)=>{
          const top=y+t.headerH+i*t.rowH;
          if(row.length>1) addLine(cx,top,cx,top+t.rowH,'TABLE');
        });
      }
      addText(t.headers[c], cx + 1.0, y + t.headerH - 1.2, t.fontMm, 'TABLE');
      cx += t.colWidths[c];
    }
    for (let r = 0; r < t.rows.length; r++) {
      const ry = round3(y + t.headerH + r * t.rowH);
      if (r > 0) addLine(t.x, ry, t.x + t.w, ry, 'TABLE');
      let rx = t.x;
      for (let c = 0; c < t.colWidths.length; c++) {
        addText(t.rows[r]?.[c], rx + 1.0, ry + t.rowH - 1.0, t.fontMm, 'TABLE');
        rx += t.colWidths[c];
      }
    }
  }
  for (const lbl of sheet.labels) {
    addText(lbl.text, lbl.x, lbl.y + lbl.fontMm * 1.05, lbl.fontMm, lbl.layer);
  }

  pair(0, 'ENDSEC');
  pair(0, 'EOF');
  return out.join('\n') + '\n';
}
