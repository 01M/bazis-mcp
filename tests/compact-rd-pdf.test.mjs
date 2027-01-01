// Installed integration. The independent stock/ink controls run source-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {craftExample} from '../fixtures/craft.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {renderDrawingAlbumPdf} from '../scripts/measured-drawings-pdf.mjs';

test('compact RD CLI issues four physical A3 pages, detailed replay retains the same purchase and finish stock',t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'rd-album-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {measured,shopProfile}=craftExample();
  const {recipe}=compileMeasuredDraftRecipe(planMeasured(measured,{shopProfile}),{shopProfile});
  const save=(file,data)=>{
    const target=join(dir,file);
    fs.writeFileSync(target,JSON.stringify(data));
    return target;
  };
  const entry=fileURLToPath(new URL('../scripts/Generate-MeasuredDrawings.mjs',import.meta.url));
  const profile=save('profile.json',shopProfile);
  function run(mode,args) {
    const out=join(dir,mode);
    execFileSync(process.execPath,[entry,...args,'--out',out,'--shop-profile',profile,'--no-dxf'],{windowsHide:true});
    const read=file=>fs.readFileSync(join(out,file),'utf8');
    const report=JSON.parse(read('drawings-report.json'));
    assert.ok(report.ok && report.verification.ok);
    const workshop=JSON.parse(read('workshop.json'));
    for(const result of [report,report.verification,workshop])
      for(const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
        assert.equal(result[key],false);
    return {out,report,workshop,read};
  }
  const compact=run('compact',['--layout','compact-rd','--input',save('input.json',measured),'--pdf']);
  assert.equal(compact.report.layout,'compact-rd');
  assert.ok(compact.report.appliedDefaults.some(entry=>entry.parameter==='centerGapMm' && entry.value===3));
  assert.equal(compact.report.includePanelSheets,false);
  assert.deepEqual(compact.report.sheetFiles.map(s=>s.kind),['title','spec','rd-assembly','rd-body']);
  const src=fs.readFileSync(join(compact.out,'album.pdf'),'latin1');
  const media=[...src.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
  assert.equal(media.length,4);
  for(const [,w,h] of media) {
    assert.ok(Math.abs(+w*25.4/72-420)<0.001 && Math.abs(+h*25.4/72-297)<0.001);
  }
  assert.match(src,/\/PrintScaling \/None/);
  const view=compact.read(compact.report.sheetFiles[2].svg);
  assert.match(view,/Ниша    Ш × В × Г    906 × 1186 × 303/);
  assert.match(view,/Отступ Л \/ П \/ В \/ Н    1 \/ 1 \/ 1 \/ 1/);
  assert.match(view,/Ось толкателя    Y = 12/);
  assert.equal(compact.workshop.paintedEdges.length,8);
  assert.equal(compact.workshop.hardware.find(h=>h.name==='Петля').qty,6);
  assert.equal(compact.workshop.hardware.find(h=>h.name==='Саморез петли').qty,24);
  const detailed=run('full',['--recipe',save('recipe.json',recipe),'--no-pdf']);
  assert.ok(detailed.report.includePanelSheets && detailed.report.verification.uniquePanelSheets>0);
  assert.deepEqual(detailed.workshop,compact.workshop);
  assert.ok(detailed.report.sheetFiles.some(s=>s.kind==='panel' && detailed.read(s.svg).includes('Все 4 торца, эмаль в цвет')));
  assert.ok(detailed.report.sheetFiles.some(s=>s.kind==='sections' && detailed.read(s.svg).includes('X = 411 мм')));
  const pack=buildMeasuredDrawingPack(recipe,{layout:'compact-rd',shopProfile});
  pack.sheets[2].paperMm=[420,298];
  assert.throws(()=>renderDrawingAlbumPdf(pack),/A3 landscape/);
});
