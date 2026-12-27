import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {property} from '../fixtures/property.mjs';
import {syntheticCatalogBytes} from '../fixtures/resident-acceptance.mjs';
import {tallMagneticExample} from '../fixtures/tall-magnetic.mjs';
import {compileMeasuredInput,prepareMeasuredArgs} from '../scripts/Prepare-MeasuredDraft.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {draftOnly} from '../scripts/measured-package-evidence.mjs';
import {verifyPreparedMeasuredDraft} from '../scripts/measured-resident-artifact.mjs';
import {generateMeasuredDrawingsDirectory} from '../scripts/Generate-MeasuredDrawings.mjs';

function replay(t,size,frontFacing) {
  const {measured,shopProfile,materialByPanel}=tallMagneticExample(size);
  const root=fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(),'tall-magnetic-')));
  const saved=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=root;
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  try {
    const write=(name,data)=>{
      const file=join(root,name);
      fs.writeFileSync(file,Buffer.isBuffer(data)?data:JSON.stringify(data));
      return file;
    };
    const seed=write('seed.b3d',Buffer.from('BZ85 synthetic seed'));
    const catalogs=[...new Set(measured.hardwareBindings.map(b=>b.catalogId))].map(catalogId=>({
      catalogId,filename:write(catalogId+'.f3d',syntheticCatalogBytes(catalogId))
    }));
    const revision='6'.repeat(40);
    const manifest=prepareMeasuredArgs(['--resident','--empty-seed',seed,'--input',write('order.json',measured),
      '--shop-profile',write('shop.json',shopProfile),'--panel-materials',write('materials.json',materialByPanel),
      '--band','1','--band-material','Synthetic tape','--catalog-manifest',write('catalog.json',catalogs),
      frontFacing==='+Z'?'--front-plus-z':'--front-minus-z'],()=>revision);
    assert.ok(manifest.ok && manifest.resident && manifest.emptySeed && !manifest.complianceOverride);
    const {grant:{recipe,catalog}}=verifyPreparedMeasuredDraft(join(root,'BazisMcpLab'),manifest.runDirectory,
      revision,{unconsumed:true});
    assert.equal(catalog.length,5);
    assert.equal(validateMeasuredDraftRecipe(recipe,{native:true}),true);
    assert.equal(recipe.frontFacing,frontFacing);
    assert.equal(recipe.totals.fittings,24);
    assert.equal(recipe.totals.calculatedHoles,68);
    const report=evaluateCraftEngineering(recipe,recipe.craft.engineering);
    assert.deepEqual(report.issues,[]);
    assert.equal(report.unverified.filter(i=>i.code==='STRIKE_PLATE_DATUM_UNVERIFIED').length,2);
    assert.equal(report.doors.length,2);
    for (const door of report.doors) {
      assert.equal(door.coreThicknessMm,22);
      assert.equal(door.heightMm,measured.height-4);
      assert.equal(door.hingeCount,3);
      assert.equal(door.load.recommendedCount,3);
      assert.equal(door.overlays.length,3);
      for (const {faMm,tbMm,mdMm,deltaMm} of door.overlays)
        assert.deepEqual([faMm,tbMm,mdMm,deltaMm],[14,3,0,0]);
      assert.equal(door.ejectors.length,1);
      const [{type,overhangMm,gapMm,minGapMm}]=door.ejectors;
      assert.deepEqual([type,overhangMm,gapMm,minGapMm],['magnet-adhesive',0,3,2.6]);
    }
    const outDir=join(root,'album');
    const album=generateMeasuredDrawingsDirectory({recipe,shopProfile,outDir,
      layout:'compact-rd',paperFormat:'A3',includePdf:true,includeDxf:false});
    assert.deepEqual(album.verification.issues,[]);
    assert.ok(album.ok && album.verification.ok);
    assert.deepEqual(album.sheetFiles.map(s=>s.kind),['title','spec','rd-assembly','rd-body']);
    assert.equal(album.bomTotals.bores,68);
    const sheet=fs.readFileSync(join(outDir,album.sheetFiles[2].svg),'utf8');
    assert.match(sheet,/Ось толкателя    Y = 7/);
    assert.match(sheet,/Воздух за фасадом по Z    3/);
    const pdf=fs.readFileSync(join(outDir,album.albumPdf),'latin1');
    assert.equal(pdf.match(/\/MediaBox /g).length,4);
    const workshop=JSON.parse(fs.readFileSync(join(outDir,album.workshopFile),'utf8'));
    assert.equal(workshop.paintedEdges.length,8);
    assert.deepEqual(Object.fromEntries(workshop.hardware.map(h=>[h.article,h.qty])),{
      '70T3550 + 173L6100':6,'956A1002 + 955.1008':2,'2574 20 + 2574 36':8,
      '2 16230 10 BL':4,'TARGETJ10/P16/M6':4
    });
    for (const item of [manifest,recipe,album,album.verification,workshop]) assert.ok(draftOnly(item));
  } finally {
    if (saved===undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=saved;
  }
}

test('tall magnetic pair passes engineering, empty-seed resident preparation and four A3 sheets',t=>{
  for (const facing of ['+Z','-Z']) replay(t,{},facing);
  property('tall-magnetic-draft',3,({int,pick})=>replay(t,{
    width:int(1084,1108),height:int(1456,1486),depth:int(320,380),doorInsetMm:int(36,64)
  },pick(['+Z','-Z'])));
});

test('a valid 3 mm air gap cannot hide a strike below the enamel front',()=>{
  const {measured,...options}=tallMagneticExample();
  for (const b of measured.hardwareBindings) if (b.article==='956A1002') b.calibration.mountFromInnerMm=8;
  const {recipe}=compileMeasuredInput(measured,options);
  assert.deepEqual(recipe.verdict.issues,['left','right'].map(hand=>({
    id:'one/cab/door-'+hand,code:'STRIKE_PLATE_OVERHANG',overhangMm:0.5
  })));
  assert.throws(()=>validateMeasuredDraftRecipe(recipe,{native:true}),/Blocked/);
});
