import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {property} from '../fixtures/property.mjs';
import {readOrderAlbum,drawingSources} from '../scripts/order-album.mjs';
import {addDrawingPage} from '../scripts/measured-drawings-pdf.mjs';

// Source-only control for the writer calls. The installed integration suite
// independently follows the PDF catalog, page tree and linked outline items.
test('PDF outline entries follow the physical page but retain the original sheet number and title',()=>{
  function exercise(first,second) {
    let page=0;
    const entries=[];
    const doc={addPage(){page++;},outline:{addItem(text,options){entries.push([options?.pageNumber??page-1,text]);}}};
    addDrawingPage(doc,{sheetNumber:first,title:'Общий вид (СБ)',paperMm:[420,297]});
    addDrawingPage(doc,{sheetNumber:second,title:'Присадка',paperMm:[297,210]});
    assert.deepEqual(entries,[[0,first+'. Общий вид (СБ)'],[1,second+'. Присадка']]);
  }
  exercise(4,12);
  property('PDF page destinations',8,({int})=>exercise(int(1,9),int(10,99)));
});

const projectId = 'measured-' + 'a'.repeat(32);
const flags = {engineeringApproved:false, productionApproved:false,
  manufacturingBlankSizesVerified:false, attachmentVerified:false};
const sha = data => createHash('sha256').update(data).digest('hex');
function album(t, includeDxf = true) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'order-album-')));
  t.after(() => {
    t.mock.restoreAll();
    fs.rmSync(root, {recursive:true, force:true});
  });
  const file = name => path.join(root, name);
  fs.mkdirSync(file('sheets'));
  if (includeDxf) fs.mkdirSync(file('dxf'));
  const files = {'album.html':'synthetic album'};
  const sheetFiles = ['01-title', '02-panel-1'].map((slug, index) => {
    const svg = 'sheets/' + slug + '.svg', dxf = 'dxf/' + slug + '.dxf';
    files[svg] = 'SVG ' + slug;
    if (includeDxf) files[dxf] = 'DXF ' + slug;
    return {sheetNumber:index+1, svg, ...(includeDxf ? {dxf} : {})};
  });
  const sources = {projectId,sourceSha256:sha('example')};
  const report = {schemaVersion:1, ...sources, ok:true, verdict:{ok:true}, ...flags,
    rendered:Object.fromEntries(Object.entries(files).map(([name,data])=>[name,sha(data)])),
    albumHtml:'album.html', includeDxf, sheetFiles,
    verification:{ok:true, issues:[], sheetCount:2, ...flags}};
  files['drawings-report.json'] = JSON.stringify(report);
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(file(name), value);
  return {root, files, file, report, issue:() => readOrderAlbum(root, sources), observe:() => readOrderAlbum(root)};
}

test('album pin binds sorted relative names and exact bytes of every issued file', t => {
  const {file, files, issue, observe} = album(t);
  const names = Object.keys(files).sort();
  const rows = names.map(name => [name, Buffer.byteLength(files[name]), sha(files[name])]);
  const expected = {bytes:rows.reduce((n,row) => n + row[1], 0), sha256:sha(JSON.stringify(rows))};
  assert.deepEqual(issue(), expected);
  const list = fs.readdirSync;
  t.mock.method(fs, 'readdirSync', (...args) => list(...args).reverse());
  assert.deepEqual(observe(), expected);
  function flip(name, index) {
    const data = Buffer.from(files[name]);
    data[index] ^= 1;
    fs.writeFileSync(file(name), data);
    assert.throws(issue);
    const changed = observe();
    assert.equal(changed.bytes, expected.bytes);
    assert.notEqual(changed.sha256, expected.sha256);
    fs.writeFileSync(file(name), files[name]);
  }
  for (const name of names) flip(name, 0);
  property('order-album-byte-change', 8, ({pick,int}) => {
    const name = pick(names);
    flip(name, int(0, files[name].length - 1));
  });
});

test('album issue requires verified project, no approvals and matching page declarations', t => {
  const {file, report, issue, observe} = album(t, false);
  const pin = issue();
  assert.deepEqual(observe(), pin);
  function refuse(change) {
    const bad = structuredClone(report);
    change(bad);
    fs.writeFileSync(file('drawings-report.json'), JSON.stringify(bad));
    assert.throws(issue);
  }
  for (const change of [
    r => r.projectId += 'b', r => r.sourceSha256=sha('stale'), r => r.ok = false, r => r.verdict.ok = false,
    r => r.verification.ok = false, r => r.verification.issues.push({code:'ERROR'}),
    r => r.verification.sheetCount++, r => r.sheetFiles[1].sheetNumber = 1,
    r => r.sheetFiles[1].svg = '../other.svg', r => r.sheetFiles[0].dxf = 'dxf/01-title.dxf',
    r => r.sheetFiles.reverse(), r => r.includeDxf = true, r => r.attachmentVerified = true,
    r => r.verification.productionApproved = true
  ]) refuse(change);
  refuse(r=>r.sheetFiles[1].svg='sheets/02-another.svg');
  property('order-album-approval', 6, ({pick}) => {
    refuse(r => pick([r, r.verification])[pick(Object.keys(flags))] = pick([true, 0, null]));
  });
});

test('drawing sources bind recipe, receipt and workshop profile for the same project',()=>{
  const inputs=[{projectId,depth:430},{artPos:'one'},{kerf:3}];
  const pin=drawingSources(...inputs);
  assert.deepEqual(pin,{projectId,sourceSha256:sha(JSON.stringify(inputs))});
  property('album inputs',14,r=>{
    const changed=structuredClone(inputs);
    changed[r.int(0,2)].change=r.int(1,12);
    assert.notEqual(drawingSources(...changed).sourceSha256,pin.sourceSha256);
  });
});

test('album issue rejects missing and extra pages while observation detects each inventory change', t => {
  const {file, files, report, issue, observe} = album(t);
  const pin = issue();
  const changed = () => {
    assert.throws(issue);
    assert.notEqual(observe().sha256, pin.sha256);
  };
  for (const [name, data] of Object.entries(files)) {
    fs.unlinkSync(file(name));
    changed();
    fs.writeFileSync(file(name), data);
  }
  const extra = file('sheets/03-extra.svg');
  fs.writeFileSync(extra, 'extra');
  report.rendered['sheets/03-extra.svg']=sha('extra');
  fs.writeFileSync(file('drawings-report.json'), JSON.stringify(report));
  changed();
  delete report.rendered['sheets/03-extra.svg'];
  fs.writeFileSync(file('drawings-report.json'), JSON.stringify(report));
  fs.unlinkSync(extra);
  fs.renameSync(file('sheets/01-title.svg'), extra);
  report.rendered['sheets/03-extra.svg']=report.rendered['sheets/01-title.svg'];
  fs.writeFileSync(file('drawings-report.json'), JSON.stringify(report));
  changed();
  fs.renameSync(extra, file('sheets/01-title.svg'));
  report.sheetFiles[1].dxf = 'dxf/01-title.dxf';
  fs.writeFileSync(file('drawings-report.json'), JSON.stringify(report));
  changed();
});

test('album refuses links and bounds inventory before reading file payloads', t => {
  const {file, observe} = album(t, false);
  fs.linkSync(file('album.html'), file('duplicate'));
  assert.throws(observe);
  fs.unlinkSync(file('duplicate'));
  fs.symlinkSync(file('sheets'), file('dxf'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(observe);
  t.mock.method(fs, 'readdirSync', () => Array.from({length:4097}, (_, i) =>
    ({name:String(i), isFile:() => true, isDirectory:() => false})));
  assert.throws(observe, /oversized drawing inventory/);
});

test('workshop table is bound to the same revision with an exact name and digest', t=>{
  const {file,report,issue}=album(t);
  const save=()=>fs.writeFileSync(file('drawings-report.json'),JSON.stringify(report));
  report.rendered['workshop.json']=sha('{}');
  save();
  assert.throws(issue,/Unexpected workshop digest/);
  report.workshopFile='../workshop.json';
  save();
  assert.throws(issue,/Invalid workshop file/);
  report.workshopFile='workshop.json';
  save();
  assert.throws(issue,/Missing or unexpected/);
  fs.writeFileSync(file('workshop.json'),'{}');
  issue();
  property('stock byte',5,({int})=>{
    fs.writeFileSync(file('workshop.json'),JSON.stringify({qty:int(1,99)}));
    assert.throws(issue,/Rendered drawing bytes/);
  });
});

test('album issue binds exactly one canonical PDF and every binary byte when declared', t => {
  const {file, report, issue, observe} = album(t);
  const legacy = issue();
  const pdf = Buffer.from('%PDF-1.7\n%\xff\x00\xfe\x80\n%%EOF\n', 'latin1');
  const save = () => fs.writeFileSync(file('drawings-report.json'), JSON.stringify(report));
  report.rendered['album.pdf'] = sha(pdf);
  save();
  assert.throws(issue, /Unexpected drawing PDF digest/);
  report.albumPdf = 'album.pdf';
  save();
  assert.throws(issue, /Missing or unexpected/);
  fs.writeFileSync(file('album.pdf'), pdf);
  const pin = issue();
  assert.notEqual(legacy.sha256, pin.sha256);
  property('drawing-pdf-byte', 6, ({int}) => {
    const changed = Buffer.from(pdf);
    changed[int(0, pdf.length - 1)] ^= 1 << int(0, 7);
    fs.writeFileSync(file('album.pdf'), changed);
    assert.throws(issue, /Rendered drawing bytes/);
    assert.notEqual(observe().sha256, pin.sha256);
  });
  fs.writeFileSync(file('album.pdf'), pdf);
  assert.deepEqual(issue(), pin);
  for (const wrong of ['../album.pdf', 'print.pdf', 'album.html', null]) {
    report.albumPdf = wrong;
    save();
    assert.throws(issue, /Invalid drawing PDF/);
  }
});
