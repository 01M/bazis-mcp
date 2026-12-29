// Installed integration only. Source-only tests exercise the report contract
// separately in order-album.test.mjs with synthetic binary observations.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import PDFDocument from 'pdfkit';
import { makeAssemblyTransfer } from '../fixtures/measured-transfer.mjs';
import { installationSurvey } from '../fixtures/installation.mjs';
import { compactRdExample } from '../fixtures/compact-rd.mjs';
import { compactAuditCases } from '../fixtures/compact-audit.mjs';
import { partitionRack } from '../fixtures/partition-rack.mjs';
import { assertInstallationCells } from '../fixtures/installation-cells.mjs';
import { property } from '../fixtures/property.mjs';
import { planMeasured } from '../scripts/measured-design.mjs';
import { compileMeasuredDraftRecipe } from '../scripts/measured-draft-plan.mjs';
import { generateMeasuredDrawingsDirectory } from '../scripts/Generate-MeasuredDrawings.mjs';
import { buildMeasuredDrawingPack } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from '../scripts/measured-drawings-verify.mjs';
import { renderDrawingAlbumPdf } from '../scripts/measured-drawings-pdf.mjs';
import { robotoFile, textWidthMm } from '../scripts/measured-drawings-fonts.mjs';
import { drawingSources, readOrderAlbum } from '../scripts/order-album.mjs';

const recipe = compileMeasuredDraftRecipe({
  source:'Шкаф Ø32 × 400', width:600, height:800, depth:360,
  transfer:[makeAssemblyTransfer({id:'m1/cab', clearHeights:[280,472]})],
  constraints:[], unresolved:[]
}).recipe;

function pdfObjects(pdf) {
  return new Map([...pdf.toString('latin1').matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj/gm)]
    .map(([,id,body])=>[id,body]));
}

function inspectOutline(pdf,sheets) {
  const objects=pdfObjects(pdf);
  const catalog=[...objects.values()].find(b=>b.includes('/Type /Catalog'));
  const pages=objects.get(catalog.match(/\/Pages (\d+) 0 R/)[1]);
  const kids=[...pages.match(/\/Kids \[([^\]]+)\]/)[1].matchAll(/(\d+) 0 R/g)].map(m=>m[1]);
  assert.equal(kids.length,sheets.length);
  const root=catalog.match(/\/Outlines (\d+) 0 R/)[1],outline=objects.get(root);
  const escapes={n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'};
  let id=outline.match(/\/First (\d+) 0 R/)[1],prev;
  for(const [i,sheet] of sheets.entries()) {
    const item=objects.get(id);
    assert.equal(item.match(/\/Parent (\d+) 0 R/)[1],root);
    assert.equal(item.match(/\/Prev (\d+) 0 R/)?.[1],prev);
    assert.equal(item.match(/\/Dest \[(\d+) 0 R \/Fit\]/)[1],kids[i]);
    // PDFKit writes Unicode titles as escaped UTF-16BE literal strings.
    const literal=item.match(/\/Title \(((?:\\.|[^\\)])*)\)/)[1];
    const bytes=Buffer.from(literal.replace(/\\(.)/g,(_,ch)=>escapes[ch]??ch),'latin1');
    const title=bytes.readUInt16BE()===0xfeff?bytes.subarray(2).swap16().toString('utf16le'):bytes.toString('latin1');
    assert.equal(title,sheet.sheetNumber+'. '+sheet.title);
    prev=id;
    id=item.match(/\/Next (\d+) 0 R/)?.[1];
  }
  assert.equal(id,undefined);
  assert.equal(prev,outline.match(/\/Last (\d+) 0 R/)[1]);
}

function inspectPdf(pdf, count, w, h) {
  const src = pdf.toString('latin1');
  assert.ok(src.startsWith('%PDF-1.7') && src.endsWith('%%EOF\n'));
  assert.doesNotMatch(src, /\/Subtype \/Image|\/JavaScript|\/URI\b/);
  assert.match(src, /\/PrintScaling \/None/);
  assert.match(src, /\/FontName \/[A-Z]+\+Roboto-Regular/);
  assert.match(src, /\/FontName \/[A-Z]+\+Roboto-Bold/);
  const boxes = [...src.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
  assert.equal(boxes.length, count);
  const streams = [...src.matchAll(/\/Length (\d+)\s+\/Filter \/FlateDecode\s+>>\nstream\n/g)].map(m => {
    const start = m.index + m[0].length;
    return inflateSync(pdf.subarray(start, start + Number(m[1]))).toString('latin1');
  });
  assert.ok(streams.some(s => s.includes('begincmap') && s.includes('<0428>')), 'Unicode map for Ш');
  const pages = streams.filter(s => s.startsWith('1 0 0 -1 0 '));
  assert.equal(pages.length, count);
  const toMm = points => points * 25.4 / 72;
  for (const [i, content] of pages.entries()) {
    assert.ok(Math.abs(toMm(boxes[i][1]) - w) < 0.00001);
    assert.ok(Math.abs(toMm(boxes[i][2]) - h) < 0.00001);
    const [, height, sx, sy] = content.match(/^1 0 0 -1 0 ([\d.]+) cm[\s\S]*?\n([\d.]+) 0 0 ([\d.]+) 0 0 cm\n/);
    assert.equal(height, boxes[i][2]);
    assert.ok(Math.abs(toMm(sx) - 1) < 0.000001 && Math.abs(toMm(sy) - 1) < 0.000001);
    assert.ok(content.includes(`20 5 m\n${w-5} 5 l\n${w-5} ${h-5} l\n20 ${h-5} l\nh\n`));
    assert.match(content, /<\w{4}> Tj/);
    assert.doesNotMatch(content, /<0000> Tj/); // .notdef
  }
  return pages;
}

test('issued PDF retains physical frames on every A3 and A4 page, vector text and revision bytes', t => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'drawing-print-')));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  for (const [paperFormat, w, h] of [['A3',420,297], ['A4',297,210]]) {
    const outDir = path.join(root, paperFormat);
    const options = {paperFormat, titleBlock:{date:'2026-03-01'}};
    const report = generateMeasuredDrawingsDirectory({recipe, outDir, ...options});
    assert.equal(report.ok, true, JSON.stringify(report.verification.issues));
    assert.equal(report.albumPdf, 'album.pdf');
    const pdf = fs.readFileSync(path.join(outDir, report.albumPdf));
    const digest = createHash('sha256').update(pdf).digest('hex');
    assert.equal(report.rendered['album.pdf'], digest);
    const again = renderDrawingAlbumPdf(buildMeasuredDrawingPack(recipe, options));
    assert.equal(createHash('sha256').update(again).digest('hex'), digest);
    inspectPdf(pdf, report.sheetFiles.length, w, h);
    inspectOutline(pdf,report.sheetFiles);
    const html = fs.readFileSync(path.join(outDir, report.albumHtml), 'utf8');
    assert.equal(html.match(/data:font\/ttf;base64,/g)?.length, 2);
    assert.doesNotMatch(html, /(?:href|src)\s*=\s*["']https?:|url\s*\(\s*["']?https?:/i);
    const pin = readOrderAlbum(outDir, drawingSources(recipe, null, null));
    assert.deepEqual(readOrderAlbum(outDir), pin);
  }
});

// Decode the pinned PDFKit writer's own page references, font subsets and
// positioned glyphs. Searchable titles or outline strings cannot prove a cell.
function pdfCells(pdf) {
  const objects=pdfObjects(pdf);
  function stream(id) {
    const body=objects.get(id);
    const [,length]=body.match(/\/Length (\d+)\s+\/Filter \/FlateDecode/);
    const start=body.indexOf('\nstream\n')+8;
    return inflateSync(Buffer.from(body.slice(start,start+Number(length)),'latin1')).toString('latin1');
  }
  const tree=[...objects.values()].find(b=>b.includes('/Type /Pages'));
  const [,kids]=tree.match(/\/Kids \[([^\]]+)\]/);
  return [...kids.matchAll(/(\d+) 0 R/g)].map(([,id])=>{
    const page=objects.get(id),fonts=new Map(),ink=[];
    const resources=objects.get(page.match(/\/Resources (\d+) 0 R/)[1]);
    for(const [,face,font] of resources.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      const map=stream(objects.get(font).match(/\/ToUnicode (\d+) 0 R/)[1]);
      const glyphs=new Map();
      for(const [,from,to,points] of map.matchAll(/<(\w+)> <(\w+)> \[([^\]]+)\]/g)) {
        let index=parseInt(from,16);
        for(const [,point] of points.matchAll(/<(\w{4})>/g)) glyphs.set(index++,String.fromCharCode(parseInt(point,16)));
        assert.equal(index,parseInt(to,16)+1);
      }
      fonts.set(face,glyphs);
    }
    const data=stream(page.match(/\/Contents (\d+) 0 R/)[1]);
    for(const [,face,run] of data.matchAll(/BT\n\/(F\d+) [\d.]+ Tf\n([\s\S]*?)\nET/g)) {
      for(const [,x,y,glyph] of run.matchAll(/^[\d.]+ 0 0 -1 ([\d.]+) ([\d.]+) Tm\n<(\w{4})> Tj/gm)) {
        const text=fonts.get(face).get(parseInt(glyph,16));
        assert.ok(text);
        ink.push({x:Number(x),y:Number(y),text});
      }
    }
    assert.equal(ink.length,data.match(/> Tj/g).length);
    return ink;
  });
}

test('installation PDF glyphs match the verified cells at their printed coordinates',()=>{
  const {recipe}=compileMeasuredDraftRecipe(planMeasured(installationSurvey()));
  for(const paperFormat of ['A3','A4']) {
    const pack=buildMeasuredDrawingPack(recipe,{paperFormat});
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    const sheets=pack.sheets.filter(s=>s.kind==='installation');
    assert.ok(sheets.length>=2);
    const print={...pack,sheets};
    const pdf=renderDrawingAlbumPdf(print);
    inspectOutline(pdf,sheets);
    const ink=pdfCells(pdf);
    assert.equal(ink.length,sheets.length);
    for(const [i,s] of sheets.entries()) assertInstallationCells(s,ink[i],'PDF');
    for(const key of ['headerH','rowH']) {
      const copy=structuredClone(print),table=copy.sheets[0].tables[0];
      table[key]=String(table[key]);
      assert.throws(()=>renderDrawingAlbumPdf(copy),/Non-finite drawing coordinate/);
    }
  }
});

test('compact PDF preserves shelf rows, physical axes and the niche clearance in the printed ink',()=>{
  function check(pitchMm,below,above) {
    const {measured,shopProfile}=compactRdExample();
    measured.workshopHardware.shelves[0].reserve={pitchMm,below,above};
    const opts={layout:'compact-rd',shopProfile};
    const {recipe,ok,verdict}=compileMeasuredDraftRecipe(planMeasured(measured,opts),opts);
    assert.ok(ok,JSON.stringify(verdict.issues));
    const pack=buildMeasuredDrawingPack(recipe,opts);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack,opts).issues,[]);
    const pdf=renderDrawingAlbumPdf(pack);
    const pages=inspectPdf(pdf,4,420,297);
    const ink=pdfCells(pdf);
    const [,,site,body]=pack.sheets;
    assertInstallationCells(body,ink[3].filter(p=>p.x>=224),'PDF');
    for(const [i,s] of pack.sheets.entries()) {
      for(const l of s.labels.filter(l=>['clearance','reserve','planned-bores'].includes(l.kind))) {
        const printed=ink[i].filter(p=>p.x>=l.x && p.x<=l.x+l.w && p.y>l.y && p.y<l.y+l.h);
        assert.equal(printed.map(p=>p.text).join(''),l.text.replace(/ +/g,' '));
      }
    }
    assert.ok(site.labels.some(l=>l.text==='299 / 305 / 330 / 275'));
    assert.ok(site.labels.some(l=>l.text==='Поз. 8    3 / 0,8 / 2,2'));
    assert.equal(body.scale,'1:10');
    const axes=body.primitives.lines.filter(l=>l.view==='shelf-level');
    assert.equal(axes.length,2*(below+above+1+5));
    for(const l of axes) {
      const endpoints=[l.x1,l.y1,l.x2,l.y2].map(n=>Math.round(n*1e6)/1e6);
      const [x,y,u,v]=endpoints;
      const pattern=l.style==='tick'?'[]':'[2 1.2]';
      assert.ok(pages[3].includes(pattern+' 0 d\n'+x+' '+y+' m\n'+u+' '+v+' l\n'));
    }
  }
  check(32,1,1);
  property('compact printed shelf datums',3,({int,pick})=>check(pick([30,32]),int(1,2),int(1,2)));
});

test('compact A3 audit preserves blocked drilling, actual cutout edges and the selected tier in PDF',()=>{
  const examples=compactAuditCases();
  const cases={};
  for(const [name,opts] of Object.entries(examples)) {
    const pack=buildMeasuredDrawingPack(opts.recipe,opts);
    assert.equal(opts.recipe.verdict.ok,name!=='blocked');
    assert.deepEqual(verifyMeasuredDrawingPack(opts.recipe,pack,opts).issues,[]);
    const pdf=renderDrawingAlbumPdf(pack);
    const pages=inspectPdf(pdf,4,420,297);
    cases[name]={pdf,pages,sheets:pack.sheets};
  }
  const {control,blocked,tiers}=cases;
  assert.ok(!control.pdf.equals(blocked.pdf));
  const crosses=blocked.sheets[3].primitives.lines.filter(l=>l.view==='conflict');
  assert.equal(crosses.length,4);
  const line=values=>values.map(v=>Math.round(v*1e6)/1e6);
  function printed(page,segment) {
    const [x,y,a,b]=line(segment);
    assert.ok(page.includes(x+' '+y+' m\n'+a+' '+b+' l\n'));
  }
  for(const l of crosses) printed(blocked.pages[3],[l.x1,l.y1,l.x2,l.y2]);
  const ink=pdfCells(blocked.pdf);
  assertInstallationCells(blocked.sheets[3],ink[3].filter(p=>p.x>=224),'PDF');
  assert.ok(ink[0].map(p=>p.text).join('').includes('ЗАБЛОКИРОВАНО'));
  for(const sample of [cases.sink,cases.reverse]) {
    const section=sample.sheets[2].primitives.rects.filter(r=>r.view==='horizontal');
    assert.deepEqual(section.map(r=>r.segments.length),[4,2,2,4]);
    for(const cell of section) for(const edge of cell.segments) printed(sample.pages[2],edge);
  }
  const labels=pdfCells(tiers.pdf)[2].map(p=>p.text).join('');
  for(const text of ['Воздух за фасадом по Z 4','Поз. 13 (Л) 20 / 0,8 / 19,2','Поз. 13 (П) 21 / 0,8 / 20,2'])
    assert.ok(labels.includes(text),text);
});

test('compact partition PDF separates opposed drilling by Z and retains all blocked levels on continuation',()=>{
  function check(staggerMm,thickness,pitchMm) {
    const {measured,shopProfile}=partitionRack({staggerMm,thickness,pitchMm});
    const opts={layout:'compact-rd',shopProfile};
    const {recipe,ok}=compileMeasuredDraftRecipe(planMeasured(measured,opts),opts);
    // The stagger can resolve opposing bores but cannot restore the wall
    // lost to a 13 mm pin bore and the 0.5 mm drill point.
    const thin=thickness===16;
    assert.equal(ok,!thin && staggerMm>0);
    const pack=buildMeasuredDrawingPack(recipe,opts);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack,opts).issues,[]);
    assert.equal(pack.sheets.length,thin?6:staggerMm?4:5);
    const body=pack.sheets[3],rows=body.tables.find(t=>t.id==='rd-reserve-1').rows;
    const pair=(45+staggerMm)+' / '+(291-staggerMm);
    assert.deepEqual(rows.map(r=>r[5]),['45 / 291','45 / 291',pair,pair]);
    assert.deepEqual(rows.map(r=>r[1]),['1 / 5','1 / 5','5 / 2','5 / 2']);
    const issues=pack.sheets.flatMap(s=>s.tables.filter(t=>t.id.startsWith('rd-conflicts-')).flatMap(t=>t.rows));
    const walls=issues.filter(r=>r[1]==='Тонкая стенка · 2574 50');
    const opposed=issues.filter(r=>r[1]==='Пересечение');
    assert.equal(walls.length,thin?48:0);
    assert.ok(walls.every(r=>r[3]==='2,5 / 3'));
    assert.equal(opposed.length,staggerMm?0:12);
    assert.ok(opposed.every(r=>r[0]==='5' && r[3]==='0 / 4'));
    assert.equal(issues.length,walls.length+opposed.length);
    const sheets=pack.sheets.slice(3);
    const ink=pdfCells(renderDrawingAlbumPdf({...pack,sheets}));
    for(const [i,s] of sheets.entries()) assertInstallationCells(s,ink[i].filter(p=>p.x>=224),'PDF');
  }
  check(16,18,32);
  check(0,18,32);
  check(16,16,32);
  check(0,16,32);
  property('compact opposite Z pairs',3,({int,pick})=>check(int(12,48),pick([16,18]),pick([30,32])));
});

test('Roboto layout advances match the installed PDF font for engineering text and seeded sizes', () => {
  const doc = new PDFDocument({autoFirstPage:false});
  const chars = 'Шкаф №1 · ЕЩЁ Йъ фю МДФ Ø16×3 ±0,25 мм² 45° — 100%';
  function check(text, size, bold) {
    doc.font(robotoFile(bold)).fontSize(size);
    const width = [...text].reduce((sum,c) => sum + doc.widthOfString(c), 0);
    assert.ok(Math.abs(textWidthMm(text, size, bold) - width) < 1e-6);
  }
  for (const bold of [true,false]) check(chars, 3.5, bold);
  property('drawing-font-advance', 32, ({pick, int}) => {
    check(Array.from({length:int(1,40)}, () => pick(chars)).join(''), int(15,85) / 10, pick([true,false]));
  });
  assert.equal(textWidthMm('МДФ\r16', 3), textWidthMm('МДФ 16', 3));
  assert.equal(textWidthMm('МДФ\r\n16', 3), textWidthMm('МДФ 16', 3));
  doc.end();
});

test('unknown glyphs abort PDF staging without publishing a partial revision', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'drawing-glyph-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const input = {recipe, outDir:path.join(root, 'album'), titleBlock:{productName:'Шкаф ⌀32'}};
  assert.throws(() => generateMeasuredDrawingsDirectory(input), /Unsupported PDF glyph U\+2300 on sheet/);
  assert.deepEqual(fs.readdirSync(root), []);
  const htmlOnly = generateMeasuredDrawingsDirectory({...input, includePdf:false});
  assert.equal(Object.hasOwn(htmlOnly, 'albumPdf'), false);
  assert.equal(fs.existsSync(path.join(input.outDir, 'album.pdf')), false);
});
