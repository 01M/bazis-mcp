import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {property} from '../fixtures/property.mjs';
import {syntheticCatalogBytes} from '../fixtures/resident-acceptance.mjs';
import {tallMagneticExample} from '../fixtures/tall-magnetic.mjs';
import {donorAccess,donorJoinery} from '../fixtures/measured-donors.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
import {compileMeasuredInput,prepareMeasuredArgs} from '../scripts/Prepare-MeasuredDraft.mjs';
import {evaluateCraftEngineering} from '../scripts/craft-engineering.mjs';
import {validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';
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
      assert.deepEqual([type,overhangMm,gapMm,minGapMm],['magnet-adhesive',null,3,2.6]);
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

test('pinned frame, smooth supports and flush magnetic pair share one Russian A3 schedule',()=>{
  const check=(width,height,frontFacing)=>{
    const {measured:m,...opts}=tallMagneticExample({width,height,depth:220});
    const cabinet=m.runs[0].levels[0].cabinet;
    cabinet.finish.body='enamel';
    cabinet.doors.insetsMm={bottom:0.25,top:2};
    opts.shopProfile.shelfPolicy.sideGapMm=1;
    Object.assign(opts.shopProfile.stockPolicy,{bodyMaterial:'mdf',bodyFinish:'enamel',doorFinish:'enamel'});
    Object.assign(opts,{frontFacing,displayNames:'ru',displayNameByAssembly:{'one/cab':'Контрольный шкаф'},
      displayNameByPanel:{'one/cab/door-left':'Фасад левый','one/cab/door-right':'Фасад правый'},
      animateOpenings:true,comparePanelNames:false,frontEdgeBand:null});
    m.assemblyAccess=donorAccess('one/cab');
    m.joinery=donorJoinery('one/cab');
    m.hardwareBindings=m.hardwareBindings.slice(0,6);
    for (const b of [cabinet.doors,...m.hardwareBindings]) {
      if (b.article==='FLIPPER') {
        Object.assign(b,{diagnosticStud:'2574 50',catalogId:'smooth',sha256:'c'.repeat(64)});
      } else {
        delete b.gapMm;
        Object.assign(b,{modelGapMm:0,workingGapMm:3});
      }
    }
    const {recipe:r,kinematics,compliance}=compileMeasuredInput(m,opts);
    assert.ok(compliance.ok && kinematics.ok && validateMeasuredDraftRecipe(r,{native:true}));
    assert.deepEqual(r.carcass.unresolved,[]);
    assert.equal(r.carcass.contacts.length,4);
    assert.equal(r.totals.animatedBlocks,2);
    assert.equal(r.totals.calculatedHoles,80);
    assert.equal(r.fittings.length,32);
    assert.ok(r.frontDatums.every(d=>d.installedDepthMm===220 && d.modelGapMm===0 && d.workingGapMm===3));
    const options={layout:'compact-rd',paperFormat:'A3',shopProfile:opts.shopProfile,kinematics};
    const pack=buildMeasuredDrawingPack(r,options), result=verifyMeasuredDrawingPack(r,pack,options);
    assert.deepEqual(result.issues,[]);
    assert.deepEqual([result.panelCount,result.sheetCount,result.expectedBoresTotal,result.labelOverlaps,result.outOfBounds],
      [9,4,80,0,0]);
    assert.equal(pack.workshop.paintedEdges.length,36);
    assert.equal(pack.bom.hardware.reduce((n,f)=>n+f.qty,0),32);
    assert.doesNotMatch(JSON.stringify(pack),/TARGETJ10/);
    for(const p of r.assemblies[0].panels) assert.ok(JSON.stringify(pack.sheets).includes(p.displayName));
    assert.ok(draftOnly(pack) && draftOnly(r));
  };
  check(1090,1310,'+Z');
  property('pinned-magnetic-assembly',4,g=>check(g.int(1080,1100),g.int(1250,1360),g.pick(['+Z','-Z'])));
});

test('paired door datums close a measured niche including only an external back',()=>{
  const check=(frontFacing,mode,modelGapMm,height)=>{
    const {measured:m,...opts}=tallMagneticExample({height});
    const c=m.runs[0].levels[0].cabinet;
    opts.shopProfile.preset='workshop-v1';
    opts.frontFacing=frontFacing;
    c.niche={widthMm:m.width,depthMm:m.depth,widthDeductionMm:4};
    c.doors.insetsMm={bottom:0.25};
    if (mode==='inset') {
      c.back={mode,thicknessMm:8};
      c.depthMm+=8;
    }
    for (const row of [c.doors,...m.hardwareBindings.filter(b=>b.panelId.includes('door'))]) {
      delete row.gapMm;
      Object.assign(row,{modelGapMm,workingGapMm:3});
    }
    const {recipe:r}=compileMeasuredInput(m,opts);
    assert.ok(validateMeasuredDraftRecipe(r,{native:true}));
    assert.equal(r.frontDatums[0].installedDepthMm,m.depth);
    assert.equal(r.assemblies[0].spec.widthMm,m.width-4);
    for (const f of r.fittings.filter(f=>f.kind==='hinge')) {
      const side=r.assemblies[0].panels.find(p=>p.identity===f.panelIds[0]);
      assert.deepEqual(f.bores.slice(3).map(b=>frontFacing==='+Z'?
        side.worldMaxMm[2]-b.at[2]:b.at[2]-side.worldMinMm[2]),[37-modelGapMm,37-modelGapMm]);
    }
    c.depthMm++;
    assert.throws(()=>compileMeasuredInput(m,opts),/depth mismatch/);
  };
  for (const f of ['+Z','-Z']) for (const back of ['overlay','inset']) check(f,back,0,1200);
  property('measured-mounted-depth',8,r=>check(r.pick(['+Z','-Z']),r.pick(['overlay','inset']),r.pick([0,2,3]),r.int(1100,1450)));
});

test('a valid 3 mm air gap cannot hide a strike below the enamel front',()=>{
  const {measured,...options}=tallMagneticExample();
  for (const b of measured.hardwareBindings) if (b.article==='956A1002') b.calibration.mountFromInnerMm=8;
  const {recipe}=compileMeasuredInput(measured,options);
  const placement=recipe.fittings.filter(f=>f.kind==='ejector').map(f=>
    ({id:f.id,strikePlate:{centerMm:[f.bores[0].at[0],8,measured.depth-22],widthMm:18,heightMm:13}}));
  const observed=evaluateCraftEngineering(recipe,recipe.craft.engineering,placement);
  assert.deepEqual(observed.issues,['left','right'].map(hand=>({
    id:'one/cab/door-'+hand,code:'STRIKE_PLATE_OVERHANG',overhangMm:0.5
  })));
  assert.equal(observed.ok,false);
});

test('a joined recipe cannot substitute for a full plan with two additional partition contacts',()=>{
  const {measured,shopProfile}=tallMagneticExample();
  delete measured.shelfRoles;
  const joined=compileMeasuredInput(structuredClone(measured),{shopProfile});
  assert.equal(validateMeasuredDraftRecipe(joined.recipe,{native:true}),true);
  const c=measured.runs[0].levels[0].cabinet;
  delete c.shelfCount;
  delete c.doors;
  c.sections=['left','right'].map((hand,i)=>({id:i?'b':'a',openingWidthMm:523,shelfCount:0,
    doors:{thicknessMm:22,gapMm:3,mode:'overlay-single-'+hand}}));
  measured.hardwareBindings=measured.hardwareBindings.slice(-2);
  const partitioned=compileMeasuredInput(measured,{shopProfile});
  assert.equal(partitioned.recipe.carcass.unresolved.filter(k=>k.includes('/partition-1|')).length,2);
  assert.throws(()=>prepareMeasuredDraftDirectory({...joined,plan:partitioned.plan}),/different planned panel inventory/);
  const stale=structuredClone(joined.plan);
  stale.hardwareBindings.pop();
  assert.throws(()=>prepareMeasuredDraftDirectory({...joined,plan:stale}),/different planned hardware bindings/);
});

test('a complete order cannot lose four seams while retaining 48 valid hinge and shelf bores',()=>{
  const {measured:m,...options}=tallMagneticExample({width:1088,height:1202,depth:220});
  const c=m.runs[0].levels[0].cabinet;
  options.shopProfile.preset='workshop-v1';
  options.frontFacing='+Z';
  options.shopProfile.shelfPolicy.sideGapMm=1;
  m.hardwareBindings.splice(-2);
  for (const row of [c.doors,...m.hardwareBindings.filter(b=>b.panelId.includes('door'))]) {
    delete row.gapMm;
    Object.assign(row,{modelGapMm:0,workingGapMm:3});
  }
  for (const b of m.hardwareBindings.filter(b=>b.article==='FLIPPER'))
    Object.assign(b,{diagnosticStud:'2574 50',frontInsetMm:28,rearInsetMm:31,reserveLevels:[-32,32]});
  m.assemblyAccess.surfaces=['left','right'].map((hand,i)=>({panelId:'one/cab/side-'+hand,
    face:i?'-Z':'+Z',source:'niche',toleranceMm:1,toolAccess:true}));
  const partial=compileMeasuredInput(m,options);
  const {contacts,unresolved}=partial.recipe.carcass;
  assert.equal(contacts.length,4);
  assert.equal(unresolved.length,4);
  const joints=contacts.map(({receiverId,edgeId:identity,choice})=>({identity,receiverId,article:choice.option,
    offsetsMm:choice.offsetsMm,dowelOffsetsMm:choice.dowelOffsetsMm}));
  const r=compileMeasuredInput({...m,workshopHardware:{joints}},options);
  assert.equal(r.recipe.craft.machining.boreCount,80);
  assert.deepEqual(r.verdict.issues,[]);
  assert.ok(r.recipe.carcass.contacts.every(c=>c.blockers.includes('CALIBRATION_REQUIRED')));
  assert.throws(()=>validateMeasuredDraftRecipe(r.recipe,{native:true}),/calibrated binding/);
  const missing=e=>unresolved.every(k=>e.message.includes(k));
  assert.equal(partial.recipe.totals.calculatedHoles,48);
  assert.equal(partial.compliance.craftEngineering.machining.boreCount,48);
  assert.throws(()=>validateMeasuredDraftRecipe(partial.recipe,{native:true}),missing);
  assert.throws(()=>prepareMeasuredDraftDirectory({...partial,complianceOverride:true,allowPartial:true}),missing);
  assert.equal(validateMeasuredDraftRecipe(compileMeasuredInput({...m,orderScope:'calibration'},options).recipe,
    {native:true}),true);
  const pinned=tallMagneticExample();
  pinned.measured.hardwareBindings.splice(-4,2);
  delete pinned.measured.shelfRoles;
  assert.throws(()=>validateMeasuredDraftRecipe(compileMeasuredInput(pinned.measured,pinned).recipe,
    {native:true}),/unbound-supports/);
});
