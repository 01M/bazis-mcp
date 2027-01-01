import { textWidthMm, albumFontCss } from './measured-drawings-fonts.mjs';
// Pure zero-dependency vector renderers for measured ESKD drawing packs:
// - Standalone physical-mm SVG per sheet
// - Self-contained offline multi-sheet printable A3/A4 HTML album (1:1 PDF via Print)
// - AutoCAD / BAZIS compatible ASCII DXF R12 (AC1009) with semantic CAD layers and Y-up frame.

function escXml(s) {
  return String(s ?? '').replace(/[\x00-\x1f\x7f]+/g,' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function round3(v) {
  const scaled = v * 1000;
  if (!Number.isFinite(v) || !Number.isFinite(scaled)) throw Error('Non-finite drawing coordinate.');
  return Math.round(scaled) / 1000;
}

// Diagnostic albums may be rendered for a blocked project. Reject invalid
// geometry even there, before arithmetic can coerce a string into a number.
function checkDrawingCoordinates(sheet) {
  function check(...values) {
    if (!values.every(Number.isFinite)) throw Error('Non-finite drawing coordinate.');
  }
  check(sheet.paperMm[0],sheet.paperMm[1]);
  const {rects,lines,polygons,circles,arcs}=sheet.primitives;
  for(const r of rects) {
    check(r.x,r.y,r.w,r.h,r.x+r.w,r.y+r.h);
    for(const [a,b,c,d] of r.segments??[]) check(a,b,c,d);
  }
  for(const l of lines) check(l.x1,l.y1,l.x2,l.y2);
  for(const p of polygons) for(const [x,y] of p.points) check(x,y);
  for(const c of [...circles,...arcs]) check(c.cx,c.cy,c.r,c.cx+c.r,c.cy+c.r,c.cx-c.r,c.cy-c.r);
  for(const a of arcs) check(a.startDeg,a.endDeg);
  for(const l of sheet.labels) check(l.x,l.y,l.w,l.h,l.fontMm);
  for(const t of sheet.tables) check(t.x,t.y,t.w,t.h,t.headerH,t.rowH,t.fontMm,...t.colWidths);
}

const LAYER_STYLE = Object.freeze({
  FRAME: { stroke: '#152e3b', width: 0.45, aci: 7, ltype: 'CONTINUOUS' },
  TITLEBLOCK: { stroke: '#152e3b', width: 0.25, aci: 7, ltype: 'CONTINUOUS' },
  TABLE: { stroke: '#274452', width: 0.2, aci: 7, ltype: 'CONTINUOUS' },
  CONTOUR: { stroke: '#152e3b', width: 0.52, aci: 7, ltype: 'CONTINUOUS' },
  HIDDEN: { stroke: '#536c79', width: 0.22, dash: '2.2,1.2', aci: 8, ltype: 'DASHED' },
  DIMENSION: { stroke: '#175674', width: 0.2, aci: 5, ltype: 'CONTINUOUS' },
  CUT_PART: { stroke: '#174d65', width: 0.22, aci: 4, ltype: 'CONTINUOUS' },
  GROOVE: { stroke: '#b45309', width: 0.3, aci: 30, ltype: 'DASHED' },
  BORE_FACE: { stroke: '#00665b', width: 0.28, aci: 3, ltype: 'CONTINUOUS' },
  BORE_THROUGH: { stroke: '#a63c18', width: 0.3, aci: 1, ltype: 'CONTINUOUS' },
  BORE_EDGE: { stroke: '#4f426c', width: 0.28, dash: '1.6,1.0', aci: 6, ltype: 'DASHED' },
  KINEMATICS: { stroke: '#136c75', width: 0.22, dash: '2.5,1.5', aci: 5, ltype: 'DASHED' },
  SECTION_LINE: { stroke: '#152e3b', width: 0.5, dash: '5,1.5,1,1.5', aci: 1, ltype: 'CENTER' },
  CALLOUT: { stroke: '#a63c18', width: 0.25, aci: 1, ltype: 'CONTINUOUS' },
  AXON: { stroke: '#173542', width: 0.28, aci: 7, ltype: 'CONTINUOUS' },
  HATCH: { stroke: '#445e67', width: 0.18, aci: 8, ltype: 'CONTINUOUS' },
  GRAIN: { stroke: '#226765', width: 0.28, aci: 4, ltype: 'CONTINUOUS' },
  BAND: { stroke: '#076662', width: 0.45, aci: 4, ltype: 'CONTINUOUS' },
  MACHINING: { stroke: '#9b481e', width: 0.25, aci: 30, ltype: 'CONTINUOUS' },
  REGISTER: { stroke: '#29576a', width: 0.2, aci: 7, ltype: 'CONTINUOUS' },
  ACCENT: { stroke: '#00665f', width: 0.55, aci: 4, ltype: 'CONTINUOUS' },
  TEXT: { stroke: '#152e3b', width: 0.2, aci: 7, ltype: 'CONTINUOUS' }
});

function strokeAttrs(layer, style, physicalWidth) {
  const st = LAYER_STYLE[layer] ?? LAYER_STYLE.CONTOUR;
  const width = style === 'thin' ? Math.max(0.16, round3(st.width * 0.7)) : style === 'tick' ? 0.35 : st.width;
  const dash = style === 'dashed' ? '2.0,1.2' : style === 'dashdot' ? '5,1.5,1,1.5' : style==='terminal'?null:st.dash;
  return `stroke="${st.stroke}" stroke-width="${physicalWidth??width}"${dash ? ` stroke-dasharray="${dash}"` : ''}`;
}

// SVG and its PDF derivative stroke a path down the middle. DXF paths
// always retain the actual part dimensions for CAD use.
export function printedOutline(r) {
  const width=r.innerStrokeMm;
  if(width===undefined) return r;
  if(!Number.isFinite(width) || width<=0 || width>=Math.min(r.w,r.h)) throw Error('Invalid inner stroke');
  const inset=width/2;
  return {...r,x:round3(r.x+inset),y:round3(r.y+inset),w:round3(r.w-width),h:round3(r.h-width)};
}

function fillForRect(fill) {
  if (fill === 'facade') return '#dcece8';
  if (fill === 'side') return '#b3c9cf';
  if (fill === 'top') return '#eff5f6';
  if (fill === 'window') return '#ffffff';
  if (fill === 'strip') return '#e7eff1';
  if (fill === 'blank') return '#f1f6f6';
  if (fill === 'turned') return '#e0eeeb';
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

// One baseline and cell layout for the two vector backends. Never abbreviate
// an article, a coordinate or a quantity. Bound ink to the available width.
function tableCells(t) {
  const cells = [];
  let y = t.y;
  if (t.title) {
    cells.push({text:t.title, x:t.x, y:y+3.35, size:Math.min(3.25,t.fontMm+0.55), bold:true, width:t.w});
    y += 4.6;
  }
  for (const [i,row] of [t.headers,...t.rows].entries()) {
    const height = i ? t.rowH : t.headerH;
    const span = row.length===1 && t.colWidths.length>1;
    let x = t.x;
    for (const [j,value] of row.entries()) {
      const width = span ? t.w : t.colWidths[j];
      const text = String(value ?? '');
      const numeric = !span && i && (t.id==='album-index' && j===1 ||  /^[-+]?\d+(?:[,.]\d+)?(?: мм| м²| м)?$/.test(text));
      const inset = Math.min(1.55, width*0.11);
      cells.push({text, x:numeric ? x+width-inset : x+inset,
        y:y+height/2+t.fontMm*0.35, size:t.fontMm, bold:!i || span || (j===0 && numeric),
        align:numeric ? 'right':'left', width:width-2*inset});
      x += width;
    }
    y += height;
  }
  return cells;
}

function svgText({text,x,y,size,bold,align,width,color='#152e3b'}) {
  const anchor = align==='center' ? 'middle' : align==='right' ? 'end' : 'start';
  const fit = textWidthMm(text,size,!!bold)>width
    ? ' textLength="'+round3(width)+'" lengthAdjust="spacingAndGlyphs"' : '';
  return '<text x="'+round3(x)+'" y="'+round3(y)+'" font-size="'+round3(size)+'" text-anchor="'+anchor+
    '" fill="'+color+'"'+(bold?' font-weight="700"':'')+fit+'>'+escXml(text)+'</text>';
}

function renderTableSvg(t) {
  const out = [];
  const top = t.y+(t.title?4.6:0);
  const bottom = top+t.headerH+t.rowH*t.rows.length;
  function rule(x1,y1,x2,y2,strong=false) {
    out.push('<line x1="'+round3(x1)+'" y1="'+round3(y1)+'" x2="'+round3(x2)+'" y2="'+round3(y2)+
      '" stroke="'+(strong?'#29576a':'#849aa4')+'" stroke-width="'+(strong?0.28:0.14)+'"/>');
  }
  let y = top;
  for (const [i,row] of [t.headers,...t.rows].entries()) {
    const span = row.length===1 && t.colWidths.length>1;
    const height = i ? t.rowH : t.headerH;
    const fill = !i ? '#d3e4e8' : span ? '#e0efea' : i%2 ? '#ffffff' : '#f3f7f8';
    out.push('<rect x="'+t.x+'" y="'+round3(y)+'" width="'+t.w+'" height="'+height+'" fill="'+fill+'"/>');
    rule(t.x,y,t.x+t.w,y,!i || i===1 || span);
    let x = t.x;
    if (!span) for (const w of t.colWidths.slice(0,-1)) {
      x += w;
      rule(x,y,x,y+height);
    }
    y += height;
  }
  rule(t.x,top,t.x,bottom,true);
  rule(t.x+t.w,top,t.x+t.w,bottom,true);
  rule(t.x,bottom,t.x+t.w,bottom,true);
  for (const c of tableCells(t)) out.push(svgText(c));
  return out.join('\n');
}

function labelText(lbl) {
  const x = lbl.x + (lbl.align==='center' ? lbl.w/2 : lbl.align==='right' ? lbl.w : 0);
  return {text:lbl.text, x, y:lbl.y+lbl.fontMm*1.05, size:lbl.fontMm, width:lbl.w,
    bold:['title','view-title','section-tag','header','folio','cut-part','callout','metric','status','position'].includes(lbl.kind),
    align:lbl.align,color:(LAYER_STYLE[lbl.layer] ?? LAYER_STYLE.TEXT).stroke};
}

export function renderDrawingSheetSvg(sheet) {
  checkDrawingCoordinates(sheet);
  const [W, H] = sheet.paperMm;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Roboto, Arial, Liberation Sans, sans-serif">`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`
  ];

  for (const stock of sheet.primitives.rects) {
    const r=printedOutline(stock);
    if (r.segments) {
      parts.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fillForRect(r.fill)}" stroke="none"/>`);
      for(const [x1,y1,x2,y2] of r.segments)
        parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${strokeAttrs(r.layer,r.style)}/>`);
    } else parts.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fillForRect(r.fill)}" ${strokeAttrs(r.layer, r.style,r.innerStrokeMm)}/>`);
  }
  for (const poly of sheet.primitives.polygons) {
    const points = poly.points.map(p=>p.join(',')).join(' ');
    parts.push('<polygon points="'+points+'" fill="'+fillForRect(poly.fill)+'" '+strokeAttrs(poly.layer,poly.style) + '/>');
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
  for (const lbl of sheet.labels) parts.push(svgText(labelText(lbl)));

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
${albumFontCss()}
@page { size: ${W}mm ${H}mm; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; background: #d4dfe2; font-family: Roboto, Arial, "Liberation Sans", sans-serif; color: #0f172a; }
.toolbar { position: sticky; top: 0; z-index: 10; display: flex; overflow-x: auto; white-space: nowrap; align-items: center; gap: 6px; padding: 10px 16px; background: #0f172a; color: #f8fafc; border-bottom: 1px solid #334155; }
.toolbar button { background: #136c75; color: #fff; border: 0; border-radius: 6px; padding: 7px 14px; font-weight: 600; cursor: pointer; }
.toolbar a { color: #cbd5e1; text-decoration: none; font-size: 12px; padding: 4px 8px; border-radius: 4px; background: #1e293b; }
.toolbar a:hover { background: #334155; color: #fff; }
.sheet { width: ${W}mm; height: ${H}mm; margin: 14px auto; background: #fff; box-shadow: 0 8px 30px rgba(0,0,0,0.45); page-break-after: always; break-after: page; overflow: hidden; }
.sheet:last-child { page-break-after: auto; break-after: auto; }
.sheet svg { display: block; width: ${W}mm; height: ${H}mm; }
@media print {
  body { background: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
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
export function renderDrawingSheetDxf(sheet, {ascii=false}={}) {
  checkDrawingCoordinates(sheet);
  const [W, H] = sheet.paperMm;
  const flipY = y => round3(H - y);
  const out = [];
  const pair = (code, val) => { out.push(String(code), String(val)); };

  // HEADER
  pair(0, 'SECTION');
  pair(2, 'HEADER');
  pair(9, '$ACADVER'); pair(1, 'AC1009');
  // AC1009 readers use unitless model space. One DXF unit = one paper mm.
  pair(9, '$LUNITS'); pair(70, 2);
  pair(9, '$LUPREC'); pair(70, 3);
  pair(9, '$LTSCALE'); pair(40, 1);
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

  pair(0, 'TABLE'); pair(2, 'STYLE'); pair(70, 1);
  pair(0, 'STYLE'); pair(2, 'STANDARD'); pair(70, 0); pair(40, 0); pair(41, 1);
  pair(50, 0); pair(71, 0); pair(42, 2.5); pair(3, 'arial.ttf'); pair(4, '');
  pair(0, 'ENDTAB');
  const layerEntries = [['0', LAYER_STYLE.TEXT], ...Object.entries(LAYER_STYLE)];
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

  const addLine = (x1, y1, x2, y2, layer, style) => {
    if (round3(x1)===round3(x2) && flipY(y1)===flipY(y2)) return;
    pair(0, 'LINE');
    pair(8, layer);
    if (style==='dashed' || style==='dashdot') pair(6, style==='dashed'?'DASHED':'CENTER');
    pair(10, round3(x1));
    pair(20, flipY(y1));
    pair(30, 0);
    pair(11, round3(x2));
    pair(21, flipY(y2));
    pair(31, 0);
  };

  // Keep entities ASCII and split only between characters. Some legacy
  // readers cap TEXT group 1 at 255 bytes and ignore UTF-8 entirely.
  const addText = ({text,x,y,size,width,align,bold},layer) => {
    const clean = String(text ?? '').replace(/[\x00-\x1f\x7f]+/g,' ');
    if (!clean.trim()) return;
    const advance = textWidthMm(clean,size,bold);
    const factor = Math.min(1, width/advance);
    let left = x - advance*factor*(align==='center' ? 0.5 : align==='right' ? 1 : 0);
    let encoded = '', raw = '';
    function emit() {
      if (!raw) return;
      const length = textWidthMm(raw,size,bold)*factor;
      pair(0, 'TEXT'); pair(8, layer); pair(7, 'STANDARD');
      pair(10, round3(left)); pair(20, flipY(y)); pair(30, 0);
      pair(40, round3(size*0.71)); pair(1, encoded);
      // FIT alignment fixes both endpoints even with substituted CAD fonts.
      pair(72, 5); pair(11, round3(left+length)); pair(21, flipY(y)); pair(31, 0);
      left += length;
      raw = encoded = '';
    }
    for (const ch of clean) {
      const token = !ascii ? ch : ch.replace(/[^\x20-\x7e]|[\\%]/g, unit =>
        '\\U+'+unit.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0'));
      if (encoded.length+token.length>248) emit();
      encoded += token;
      raw += ch;
    }
    emit();
  };

  for (const r of sheet.primitives.rects) {
    if(r.segments) {
      for(const segment of r.segments) addLine(...segment,r.layer,r.style);
      continue;
    }
    addLine(r.x, r.y, r.x + r.w, r.y, r.layer, r.style);
    addLine(r.x + r.w, r.y, r.x + r.w, r.y + r.h, r.layer, r.style);
    addLine(r.x + r.w, r.y + r.h, r.x, r.y + r.h, r.layer, r.style);
    addLine(r.x, r.y + r.h, r.x, r.y, r.layer, r.style);
  }
  for (const poly of sheet.primitives.polygons) {
    poly.points.forEach(([x,y],i) => addLine(x,y,...poly.points[(i+1)%poly.points.length],poly.layer,poly.style));
  }
  for (const l of sheet.primitives.lines) {
    addLine(l.x1, l.y1, l.x2, l.y2, l.layer, l.style);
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
      // The title occupies its own strip above the grid.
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

      cx += t.colWidths[c];
    }
    for (let r = 0; r < t.rows.length; r++) {
      const ry = round3(y + t.headerH + r * t.rowH);
      if (r > 0) addLine(t.x, ry, t.x + t.w, ry, 'TABLE');
    }
    for (const cell of tableCells(t)) addText(cell,'TABLE');
  }
  for (const lbl of sheet.labels) addText(labelText(lbl),lbl.layer);

  pair(0, 'ENDSEC');
  pair(0, 'EOF');
  return out.join('\n') + '\n';
}
