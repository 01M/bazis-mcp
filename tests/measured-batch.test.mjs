import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileEvidence,hash,verifyAnchorBinding} from '../scripts/local-preparation.mjs';
import {prepareAuthorizedHost} from '../scripts/Prepare-ResidentHost.mjs';
import {operatorCommands} from '../scripts/resident-acceptance.mjs';
import {prepareMeasuredArgs} from '../scripts/Prepare-MeasuredDraft.mjs';
import {readMeasuredPackage,verifyMeasuredDraftArtifact} from '../scripts/measured-resident-artifact.mjs';
import {noApproval} from '../scripts/measured-package-evidence.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';
import {reviewMeasuredBatch,reviewMeasuredArgs} from '../scripts/Review-MeasuredBatch.mjs';
import {parseMeasuredBazisXml} from '../scripts/Verify-MeasuredXml.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {donorAccess,donorFrameInspection,donorJoinery,donorNumberingReceipt,donorReloadReceipt} from '../fixtures/measured-donors.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {orderRelease} from '../fixtures/order-release.mjs';
import {grooveReceipt} from '../fixtures/groove-snapshot.mjs';
import {siteSurvey} from '../fixtures/site-fit.mjs';
import {property} from '../fixtures/property.mjs';

const fixtureBytes=Buffer.from('synthetic pinned fixture'),fixture=fileEvidence(fixtureBytes);
const batchInput=()=>({orderScope:'diagnostic',source:'synthetic batch',width:650,height:810,depth:390,
  runs:[{id:'one',width:650,levels:[{id:'cab',height:810,
    cabinet:{depthMm:390,panelThicknessMm:16,shelfCount:1}}]}]});
function prepare(t,id,{plan=planMeasured(batchInput()),catalogManifest=[]}={}){
  const tmp=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'batch-review-')));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const dir=path.join(tmp,'case');
  // The passport below supplies an explicit empty profile. An absent profile
  // would bind a different list of outstanding checks to the recipe.
  const {recipe,compliance,kinematics}=compileMeasuredDraftRecipe(plan,{projectId:'measured-'+id.repeat(32),shopProfile:{}});
  const m=prepareMeasuredDraftDirectory({outDir:dir,plan,recipe,compliance,fixtureBytes,expectedFixture:fixture,catalogManifest,
    ...(plan.kinematics?{kinematics}:{})});
  const write=(name,value)=>fs.writeFileSync(path.join(dir,name),typeof value==='string'?value:JSON.stringify(value));
  const inspect=()=>reviewMeasuredBatch([dir],{fixture}).results[0];
  return {dir,write,inspect,m,recipe};
}

test('failed batch shows changed panel fields without disclosing snapshot values',t=>{
  const a=prepare(t,'a');
  const snapshot=x=>({assemblies:[{panels:[{}, {name:'private'+x,curveVertices:[[0,x,0]]}]}]});
  a.write('failure.json',{snapshotMismatch:{before:snapshot(0),after:snapshot(1)}});
  assert.deepEqual(a.inspect(),{index:1,state:'failed',panelChanges:[
    {assembly:1,panel:2,fields:['name','curveVertices']}]});
});

test('batch preflight checks source and identity and never retries a consumed attempt',t=>{
  const a=prepare(t,'a'),b=prepare(t,'b'),dirs=[a.dir,b.dir];
  assert.equal(reviewMeasuredBatch(dirs,{fixture}).preflightOnly,true);
  assert.equal(reviewMeasuredBatch([a.dir,a.dir],{fixture}).preflightOnly,false);
  assert.equal(reviewMeasuredBatch(dirs).results[0].stage,'fixture');
  const source=fs.readFileSync(b.m.scriptPath,'utf8');
  b.write('Build-MeasuredDraft.js','\uFEFF'+source.replace(/\n/g,'\r\n'));
  assert.equal(b.inspect().state,'prepared');
  b.write('Build-MeasuredDraft.js',source+'\nthrow Error();');
  assert.equal(b.inspect().stage,'source');
  a.write('draft-attempted','1');
  const result=reviewMeasuredBatch(dirs,{fixture});
  assert.equal(result.retryAllowed,false);
  assert.deepEqual(result.results.map(r=>r.state),['uncertain','blocked']);
  assert.equal(fs.readFileSync(path.join(a.dir,'draft-attempted'),'utf8'),'1');
  a.write('FAILURE.JSON',{});
  assert.equal(a.inspect().state,'failed');
  assert.ok(!JSON.stringify(result).includes('batch-review-'));
});

test('standalone grant extraction accepts multiline JSON only in the trusted declaration',t=>{
  const {write,m,inspect}=prepare(t,'a');
  const source=fs.readFileSync(m.scriptPath,'utf8');
  const marker='const measuredDraftGrant = ';
  const start=source.indexOf(marker)+marker.length;
  const end=source.indexOf('; // BAZIS_MEASURED_DRAFT_GRANT',start);
  const grant=JSON.parse(source.slice(start,end));
  const render=data=>source.slice(0,start)+data+source.slice(end);
  const formatted=render(JSON.stringify(grant,null,2));
  write('Build-MeasuredDraft.js',formatted);
  assert.equal(inspect().state,'prepared');
  property('formatted-standalone-grant',4,({pick,int})=>{
    const data=JSON.stringify(grant,null,int(1,7)).replaceAll('\n',pick(['\n','\r\n']));
    write('Build-MeasuredDraft.js',pick(['','\uFEFF'])+render(data));
    assert.equal(inspect().state,'prepared');
  });
  for(const edited of [
    render('('+JSON.stringify(grant)+')'),
    render('{"x":globalThis.notJson}'),
    render(JSON.stringify({...grant,resident:true})),
    formatted+'\nconst measuredDraftGrant = {};',
    formatted.replace('MAX_TTL_MS = 8 *','MAX_TTL_MS = 9 *')
  ]){
    write('Build-MeasuredDraft.js',edited);
    assert.equal(inspect().stage,'source');
  }
});

function published(t,id,{snapshot=exactSnapshotFromRecipe,...options}={}){
  const prepared=prepare(t,id,options);
  const {m,recipe,write}=prepared;
  const model='synthetic model';
  write('draft-attempted','1');
  write('candidate.b3d',model);
  fs.mkdirSync(path.dirname(m.outputPath));
  fs.writeFileSync(m.outputPath,model);
  const receipt={schemaVersion:1,status:'MeasuredDraftReopened',projectId:recipe.projectId,
    outputPath:m.outputPath,file:fileEvidence(Buffer.from(model)),totals:recipe.totals,
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published'].map(
      (phase,i)=>({phase,mode:i?'check':'allObjects',verified:true})),
    anchorRestored:true,inspection:snapshot(recipe),
    engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false};
  write('receipt.json',receipt);
  return {...prepared,receipt,model};
}

test('batch review counts verified donor refinements and blocks forged receipts before publication',t=>{
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'batch-donor-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const filename=path.join(root,'sample.b3d'),bytes=Buffer.from('BZ85 synthetic model');
  fs.writeFileSync(filename,bytes);
  const plan={source:'synthetic',width:600,height:800,depth:187,orderScope:'full-order',
    transfer:[makeAssemblyTransfer({id:'a/b',depthMm:187})],assemblyAccess:donorAccess(),
    joinery:donorJoinery('a/b',hash(bytes))};
  const {receipt,write,inspect}=published(t,'b',{plan,snapshot:donorFrameInspection,
    catalogManifest:[{filename,catalogId:'joint_sample'}]});
  const legacy=inspect();
  assert.equal(legacy.state,'reopened',JSON.stringify(legacy));
  assert.equal(Object.hasOwn(legacy,'donorNumberingChanges'),false);
  assert.equal(Object.hasOwn(legacy,'donorReloadChanges'),false);
  const afterT=16.000000000000096,beforeT=15.999999999999996;
  const {id,rawDefinitions,definitions}=receipt.inspection.fittings[0];
  rawDefinitions[0].t=definitions[0].t=receipt.inspection.bores[0].t=afterT;
  const row={id,index:0,beforeT,afterT,deltaMm:afterT-beforeT,beforeBoreT:afterT,afterBoreT:afterT};
  const review=value=>{
    write('receipt.json',donorNumberingReceipt(receipt,[value]));
    return inspect();
  };
  const valid=review(row);
  assert.equal(valid.state,'reopened',JSON.stringify(valid));
  assert.equal(valid.donorNumberingChanges,1);
  assert.equal(Object.hasOwn(valid,'donorReloadChanges'),false);
  function reload(t,oscillate){
    const checked=oscillate?afterT:t;
    const record=donorReloadReceipt(donorNumberingReceipt(receipt,[row]),id,[t,checked,t,checked]);
    write('receipt.json',record);
    const result=inspect();
    assert.equal(result.state,'reopened',JSON.stringify(result));
    assert.equal(result.donorNumberingChanges,1);
    assert.equal(result.donorReloadChanges,oscillate?4:1);
    return record;
  }
  for(const oscillate of [true,false]) reload(16.000000000000004,oscillate);
  property('review reload evidence',4,({pick,int})=>{
    const record=reload(16-int(1,500)*1e-12,pick([true,false]));
    pick(record.donorReloadTransitions).beforeSha256='0'.repeat(64);
    write('receipt.json',record);
    assert.equal(inspect().stage,'receipt');
  });
  for(const forged of [{...row,afterT:16},{...row,beforeT:16-1e-6,deltaMm:afterT-(16-1e-6)}]){
    const result=review(forged);
    assert.equal(result.state,'blocked');
    assert.equal(result.stage,'receipt');
  }
});

test('batch collection verifies independent readback, both digests and required XML',t=>{
  const {dir,m,write,inspect,receipt,model}=published(t,'a');
  assert.equal(inspect().state,'reopened');
  assert.equal(reviewMeasuredBatch([dir],{fixture,requireXml:true}).results[0].state,'missing-xml');
  write('candidate.b3d',model+'x');
  assert.equal(inspect().stage,'publication');
  write('candidate.b3d',model);
  fs.writeFileSync(m.outputPath,model+'x');
  assert.equal(inspect().stage,'publication');
  fs.writeFileSync(m.outputPath,model);
  const bad=structuredClone(receipt);
  bad.inspection.assemblies[0].panels[0].boundsMinMm[1]+=1;
  write('receipt.json',bad);
  assert.equal(inspect().stage,'readback');
  write('receipt.json',receipt);
  write('invalid.xml','<invalid>');
  assert.equal(inspect().stage,'xml');
});

const closedXml='<Проект><Изделие><СписокЭлементов>'+
  ['side-left','side-right','bottom','top','shelf-1'].map((name,i)=>{
    const [x,y,cutX,cutY,edge,slot]=i<2?[390,810,389,810,810,2]:[618,390,618,389,618,4];
    return '<Объект><ТипОбъекта>Панель</ТипОбъекта><Наименование>'+name+'</Наименование>'+
      '<Длина_детали_без_облицовки>'+cutX+'</Длина_детали_без_облицовки>'+
      '<Ширина_детали_без_облицовки>'+cutY+'</Ширина_детали_без_облицовки>'+
      '<Длина_готовой_детали>'+x+'</Длина_готовой_детали><Ширина_готовой_детали>'+y+'</Ширина_готовой_детали>'+
      '<ОбщаяТолщина>16</ОбщаяТолщина><Количество>1</Количество><Позиция>'+(i+1)+'</Позиция>'+
      '<Прямоугольная>Y</Прямоугольная><ОсновнойМатериал><Толщина>16</Толщина><Наименование>МДФ тестовый 16 мм</Наименование><Код>LAB-MDF16</Код></ОсновнойМатериал>'+
      '<СписокКромок'+slot+'><Кромка><Наименование>LAB PVC 1</Наименование><ДлинаБезСвеса>'+edge+'</ДлинаБезСвеса>'+
      '<Ширина>16</Ширина><Толщина>1</Толщина><Подрезать>Y</Подрезать></Кромка></СписокКромок'+slot+'></Объект>';
  }).join('')+'</СписокЭлементов></Изделие></Проект>';

test('one empty seed prepares standalone and resident orders through independent publication and closed XML',t=>{
  const home=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'seed-batch-')));
  const old=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=home;
  t.after(()=>{
    if(old===undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=old;
    fs.rmSync(home,{recursive:true,force:true});
  });
  const seed=path.join(home,'seed.b3d'),input=path.join(home,'input.json');
  const data=Buffer.from('BZ85 batch mock');
  fs.writeFileSync(seed,data);
  fs.writeFileSync(input,JSON.stringify(batchInput()));
  const revision='4'.repeat(40),readRevision=()=>revision;
  const args=['--input',input,'--empty-seed',seed,'--material','Sheet\rS16','--band','1','--band-material','Tape'];
  for(const extra of [['--fixture',seed],['--empty-seed',seed],['--front-plus-z','--front-minus-z'],
    ['--no-band'],['--material','other'],['--veneer-material','other']])
    assert.throws(()=>prepareMeasuredArgs([...args,...extra],readRevision));
  const lab=path.join(home,'BazisMcpLab');
  assert.equal(fs.existsSync(lab),false);
  const host=prepareAuthorizedHost(['--authorize','--empty-seed',seed],revision);
  assert.equal(host.AnchorMode,'empty-seed');
  const dirs=[];
  for(const resident of [false,true]){
    const m=prepareMeasuredArgs(resident?[...args,'--resident']:args,readRevision);
    const {runDirectory:dir,projectId,outputPath}=m;
    if(resident){
      verifyAnchorBinding(host,m);
      const {run,review}=operatorCommands(host.RunDirectory,[projectId]);
      const quote=s=>"'"+s.replaceAll("'","''")+"'";
      assert.equal(run,'node scripts/Run-ResidentBatch.mjs '+quote(host.RunDirectory)+' '+projectId);
      assert.equal(review,'node scripts/Review-MeasuredBatch.mjs '+quote(dir)+' --require-xml --strict-zero-width');
    }
    dirs.push(dir);
    const write=(name,obj)=>fs.writeFileSync(path.join(dir,name),typeof obj==='string'?obj:JSON.stringify(obj));
    const review=(read=readRevision)=>reviewMeasuredBatch([dir],{readRevision:read}).results[0];
    assert.equal(dir,path.join(lab,projectId));
    assert.equal(m.revision,revision);
    assert.deepEqual(m.emptySeed,fileEvidence(data));
    assert.equal(Object.hasOwn(m,'fixture'),false);
    assert.deepEqual(fs.readFileSync(m.startModelPath),data);
    const {grant}=readMeasuredPackage(dir,{readRevision});
    assert.deepEqual(grant.emptySeed,m.emptySeed);
    assert.equal(JSON.stringify(grant).includes(seed.replaceAll('\\','\\\\')),false);
    assert.equal(review().state,'prepared');
    assert.equal(review(()=>'3'.repeat(40)).state,'blocked');
    write('manifest.json',{...m,fixture:m.emptySeed});
    assert.equal(review().state,'blocked');
    write('manifest.json',{...m,grantSha256:'0'.repeat(64)});
    assert.equal(review().state,'blocked');
    write('manifest.json',m);
    property('empty-batch-copy',6,({int})=>{
      const changed=Buffer.from(data);
      changed[int(4,changed.length-1)]^=int(1,255);
      fs.writeFileSync(m.startModelPath,changed);
      assert.equal(review().stage,'empty-seed');
    });
    fs.writeFileSync(m.startModelPath,data);
    const {recipe}=grant,model=Buffer.from('BZ85 synthetic result'),file=fileEvidence(model);
    const grantSha256=hash(JSON.stringify(grant));
    const receipt={schemaVersion:1,status:'MeasuredDraftReopened',projectId,outputPath,file,
      emptySeed:m.emptySeed,revision,grantSha256,totals:recipe.totals,anchorRestored:true,
      inspection:exactSnapshotFromRecipe(recipe),...noApproval,
      numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published'].map(
        (phase,i)=>({phase,mode:i?'check':'allObjects',verified:true}))};
    write('draft-attempted','1');
    fs.mkdirSync(path.dirname(outputPath));
    fs.writeFileSync(outputPath,model);
    fs.writeFileSync(path.join(dir,'candidate.b3d'),model);
    for(const changed of [{emptySeed:undefined},{revision:'0'.repeat(40)},{grantSha256:'c'.repeat(64)},
      ...['reload-candidate','reload-published'].map(drop=>({numberingEvidence:receipt.numberingEvidence.filter(r=>r.phase!==drop)}))]){
      write('receipt.json',{...receipt,...changed});
      assert.equal(review().stage,'receipt');
    }
    write('receipt.json',receipt);
    if(resident){
      assert.equal(grantSha256,m.grantSha256);
      const identity={measuredId:projectId,revision,grantSha256,receiptSha256:hash(JSON.stringify(receipt))};
      const ack={...identity,candidateFile:file,outputFile:file,anchorRestored:true};
      write('host-claimed','1');
      write('host-native-complete.json',ack);
      const result=verifyMeasuredDraftArtifact(lab,dir,revision);
      assert.equal(result.independentReadbackVerified,true);
      assert.equal(review().residentState,'uncertain');
      write('host-measured-acceptance.json',{...identity,candidateSha256:file.sha256,outputSha256:file.sha256,
        independentReadbackVerified:true,...noApproval});
      write('host-complete.json',ack);
      write('resident-result.json',{status:'ResidentMeasuredDraftVerified',measuredId:projectId,
        independentReadbackVerified:true,anchorRestored:true,...noApproval});
    }
    assert.equal(review().state,'reopened');
    write('closed.xml',closedXml.replaceAll('МДФ тестовый 16 мм','Sheet').replaceAll('LAB-MDF16','S16').replaceAll('LAB PVC 1','Tape'));
    if(resident){
      const {dirs:single,options}=reviewMeasuredArgs([dir,'--require-xml','--strict-zero-width']);
      const strictReview=()=>reviewMeasuredBatch(single,{...options,readRevision});
      const checked=strictReview();
      assert.equal(checked.allReopened,true,JSON.stringify(checked));
      assert.equal(checked.results.length,1);
      assert.equal(checked.results[0].xmlChecked,true);
      assert.equal(checked.results[0].residentState,'verified');
      const complete=fs.readFileSync(path.join(dir,'host-complete.json'),'utf8');
      write('host-complete.json',{...JSON.parse(complete),anchorRestored:false});
      const incomplete=strictReview();
      assert.equal(incomplete.allReopened,false);
      assert.equal(incomplete.results[0].stage,'resident');
      write('host-complete.json',complete);
    }
  }
  const result=reviewMeasuredBatch(dirs,{readRevision,strict:true,requireXml:true,xmlReports:true});
  assert.equal(result.allReopened,true,JSON.stringify(result));
  assert.ok(result.results.every(r=>r.xmlChecked&&r.startMode==='empty-seed'&&r.revision===revision));
  assert.deepEqual(fs.readFileSync(seed),data);
});

test('required XML preserves the complete comparator report on success and mismatch outside the packages',t=>{
  const a=published(t,'a'),b=published(t,'b');
  const bad=closedXml.replace('<Позиция>2','<Позиция>99').replace('side-left','secret-name');
  a.write('order.xml',closedXml);
  b.write('order.xml',bad);
  const dirs=[a.dir,b.dir];
  const before=dirs.map(dir=>fs.readdirSync(dir));
  const run=(...args)=>{
    const parsed=reviewMeasuredArgs(args);
    return reviewMeasuredBatch(parsed.dirs,{...parsed.options,fixture});
  };
  const api=reviewMeasuredBatch(dirs,{fixture,requireXml:true});
  assert.equal(api.results[0].xmlReport,undefined);
  assert.deepEqual(fs.readdirSync(path.dirname(a.dir)),['case']);
  const batch=run('--strict-zero-width',...dirs,'--require-xml');
  assert.equal(batch.allReopened,false);
  assert.deepEqual(batch.results.map(r=>r.state),['reopened','blocked']);
  assert.doesNotMatch(JSON.stringify(batch),/secret-name|batch-review-|[a-f0-9]{64}|order\.xml/);
  for(const [i,item] of [a,b].entries()){
    const ref=batch.results[i].xmlReport;
    assert.equal(ref.besidePackage,i+1);
    const folder=path.join(path.dirname(item.dir),ref.directory);
    assert.deepEqual(fs.readdirSync(folder),[ref.file]);
    const data=JSON.parse(fs.readFileSync(path.join(folder,ref.file),'utf8'));
    const expected=verifyMeasuredXmlAgainstRecipe(item.recipe,parseMeasuredBazisXml(i?bad:closedXml),
      {receipt:item.receipt,failOnZeroWidthProfiles:true});
    assert.deepEqual(data,JSON.parse(JSON.stringify(expected)));
    assert.equal(data.ok,i===0);
    assert.equal(data.totals.xmlBands,5);
    assert.equal(data.edgeSideStatus,i===0?'verified':'mismatch');
  }
  assert.deepEqual(dirs.map(dir=>fs.readdirSync(dir)),before);
  const explicit=path.join(path.dirname(a.dir),'secret-name');
  const result=run(a.dir,'--xml-reports',explicit,'--require-xml');
  assert.equal(result.allReopened,true);
  assert.deepEqual(result.results[0].xmlReport,{explicit:true,file:'xml-01.json'});
  assert.equal(JSON.parse(fs.readFileSync(path.join(explicit,'xml-01.json'),'utf8')).ok,true);
  const again=run(a.dir,'--xml-reports',explicit);
  assert.equal(again.allReopened,false);
  assert.equal(again.results[0].stage,'xml-report');
  assert.doesNotMatch(JSON.stringify(again),/secret-name/);
  assert.throws(()=>reviewMeasuredArgs([a.dir,'--xml-reports','--require-xml']));
  assert.throws(()=>reviewMeasuredArgs([a.dir,'--xml-reports',explicit,'--xml-reports',explicit]));
});

test('XML publication requires one parseable export, intact candidate and unchanged package evidence',t=>{
  const a=published(t,'a');
  const target=path.join(path.dirname(a.dir),'reports');
  const blocked=stage=>{
    const r=reviewMeasuredBatch([a.dir],{fixture,requireXml:true,xmlReports:target});
    assert.equal(r.allReopened,false);
    assert.equal(r.results[0].stage??r.results[0].state,stage);
    assert.equal(r.results[0].xmlReport,undefined);
    assert.equal(fs.existsSync(target),false);
  };
  blocked('missing-xml');
  a.write('order.xml','<invalid>');
  blocked('xml');
  a.write('order.xml',closedXml);
  a.write('candidate.b3d',a.model+'x');
  blocked('publication');
  a.write('candidate.b3d',a.model);
  const read=fs.readFileSync;
  t.mock.method(fs,'readFileSync',(file,...opts)=>{
    const bytes=read(file,...opts);
    if(file===path.join(a.dir,'order.xml'))a.write('candidate.b3d',a.model+'x');
    return bytes;
  });
  blocked('xml');
});

test('order passport binds the reviewed package, recompiled intent, XML and generated album',async t=>{
  const {generateMeasuredDrawingsDirectory}=await import('../scripts/Generate-MeasuredDrawings.mjs');
  const {runOrderRevision}=await import('../scripts/OrderRevision.mjs');
  const a=published(t,'c');
  a.write('closed.xml',closedXml);
  const base=path.dirname(a.dir);
  const file=name=>path.join(base,name);
  const save=(name,data)=>fs.writeFileSync(file(name),JSON.stringify(data));
  const meta={orderId:'stage',revisionId:'v1',parentRevisionId:null,codeRevision:'d'.repeat(40),
    measurements:{height:810,width:650,depth:390},openQuestions:['Check actual wall'],
    catalogVersion:'1',shopProfileVersion:'2',intent:{measured:batchInput()}};
  save('order.json',meta);
  save('shop.json',{});
  save('catalog.json',{series:3});
  const album=file('drawings');
  const report=generateMeasuredDrawingsDirectory({recipe:a.recipe,receipt:a.receipt,shopProfile:{},outDir:album});
  const common=[file('order.json'),a.dir,file('catalog.json'),file('shop.json'),album];
  const run=(mode,...args)=>runOrderRevision([mode,...common,...args],{fixture});
  const out=file('release'),passport=path.join(out,'order-revision.json');
  const issue=()=>run('issue',out);
  const get=(...args)=>run('check',passport,...args);
  save('order.json',{...meta,intent:{...meta.intent,options:{materialName:'Foreign board'}}});
  await assert.rejects(issue(),/reproduce/);
  for (const key of ['shopProfile','materialCatalog']) {
    save('order.json',{...meta,intent:{...meta.intent,options:{[key]:{series:'other'}}}});
    await assert.rejects(issue(),/differs/);
  }
  save('order.json',meta);
  a.write('candidate.b3d',a.model+'x');
  await assert.rejects(issue(),/original measured/);
  assert.equal(fs.existsSync(out),false);
  a.write('candidate.b3d',a.model);
  const sheet=path.join(album,report.sheetFiles[0].svg);
  const original=fs.readFileSync(sheet);
  fs.appendFileSync(sheet,' ');
  await assert.rejects(issue(),/drawing bytes/);
  fs.writeFileSync(sheet,original);
  save('shop.json',{kerfMm:4});
  await assert.rejects(issue(),/Drawing inputs/);
  save('shop.json',{});
  assert.equal((await issue()).issued,true);
  const saved=fs.readFileSync(passport,'utf8');
  assert.doesNotMatch(saved,/order\.json|receipt\.json|batch-review-/);
  await assert.rejects(issue());
  assert.equal((await get()).ok,true);
  assert.equal((await get()).summary.openQuestions,1);
  assert.deepEqual(await run('observe'),JSON.parse(saved).issued);
  const copy=file('copy.b3d');
  fs.writeFileSync(copy,a.model.replace('s','t'));
  const edited=await get(copy,'--compact');
  assert.deepEqual(edited.summary.outOfDate,['receipt','b3d','xml','album']);
  assert.equal(edited.artifacts.b3d.status,'modified');
  assert.equal(a.inspect().state,'reopened');
  fs.appendFileSync(path.join(album,report.sheetFiles.at(-1).svg),' ');
  assert.deepEqual((await get()).summary.outOfDate,['album']);
  fs.unlinkSync(path.join(a.dir,'closed.xml'));
  assert.equal((await get()).artifacts.xml.status,'missing');
  save('shop.json',{changed:true});
  save('catalog.json',{series:4});
  assert.deepEqual((await get()).artifacts.b3d.reasons,['catalog.changed','shopProfile.changed']);
  assert.equal(fs.readFileSync(passport,'utf8'),saved);
});

test('strict passport requires closed XML, exact stock and the pinned model even on older packages',async t=>{
  const {generateMeasuredDrawingsDirectory}=await import('../scripts/Generate-MeasuredDrawings.mjs');
  const {runOrderRevision}=await import('../scripts/OrderRevision.mjs');
  const a=orderRelease(t,{withMaterialReport:false});
  const {order,dir,catalog,profile,fittings,file,recipe,receipt,xml,write}=a;
  const album=file('album'),target=file('issue'),xmlReports=file('reports');
  const args=['issue',order,dir,catalog,profile,album,target,'--fittings',fittings];
  const issue=opts=>runOrderRevision(args,{fixture:a.fixture,strictXml:true,xmlReports,...opts});
  generateMeasuredDrawingsDirectory({recipe,receipt,shopProfile:{},outDir:album,includePdf:false});
  await assert.rejects(issue({generateAlbum:()=>assert.fail()}),/existing album/);
  const missingEdge=structuredClone(a.meta);
  delete missingEdge.intent.options.frontEdgeBand;
  fs.writeFileSync(order,JSON.stringify(missingEdge));
  await assert.rejects(issue(),/edge thickness/);
  fs.writeFileSync(order,JSON.stringify(a.meta));
  fs.unlinkSync(path.join(dir,'closed.xml'));
  await assert.rejects(issue(),/closed XML/);
  write('closed.xml',xml);
  const materials=JSON.parse(fs.readFileSync(catalog));
  fs.writeFileSync(catalog,JSON.stringify({...materials,sourceMode:'fdb-text-scan'}));
  await assert.rejects(issue(),/Workshop catalog/);
  fs.writeFileSync(catalog,JSON.stringify(materials));
  const manifest=JSON.parse(fs.readFileSync(fittings));
  fs.copyFileSync(manifest[0].filename,file('renamed.f3d'));
  fs.writeFileSync(fittings,JSON.stringify([{...manifest[0],filename:file('renamed.f3d')}]));
  await assert.rejects(issue(),/catalog entry/);
  fs.writeFileSync(fittings,JSON.stringify(manifest));
  assert.equal(fs.existsSync(xmlReports),false);
  const profileRow='<Объект><ТипОбъекта>Профиль</ТипОбъекта><Количество>1</Количество><Ширина>0</Ширина></Объект>';
  write('closed.xml',xml.replace('</СписокЭлементов>',profileRow+'</СписокЭлементов>'));
  await assert.rejects(issue(),/original measured/);
  const bad=JSON.parse(fs.readFileSync(path.join(xmlReports,'xml-01.json')));
  assert.ok(bad.issues.some(i=>i.code==='ZERO_WIDTH_PROFILE'));
  assert.equal(fs.existsSync(target),false);
  write('closed.xml',xml);
  assert.equal((await issue({xmlReports:file('valid')})).issued,true);
});

test('passport binds the declared site survey to the exact drawing sources without inferring approval',async t=>{
  const {generateMeasuredDrawingsDirectory}=await import('../scripts/Generate-MeasuredDrawings.mjs');
  const {runOrderRevision}=await import('../scripts/OrderRevision.mjs');
  const measured={orderScope:'diagnostic',source:'synthetic',width:1000,height:1150,depth:225,
    kinematics:{nativeAnimation:true},runs:[{id:'one',width:1000,levels:[{id:'cab',height:1150,
      cabinet:{depthMm:200,panelThicknessMm:16,shelfCount:1,
        doors:{mode:'overlay-double',thicknessMm:22,gapMm:3,perimeterGapMm:2,centerGapMm:2}}}]}]};
  const {dir,recipe,receipt}=published(t,'d',{plan:planMeasured(measured),snapshot:r=>grooveReceipt(r).inspection});
  const file=name=>path.join(path.dirname(dir),name);
  const save=(name,data)=>{fs.writeFileSync(file(name),JSON.stringify(data));return file(name);};
  const survey=siteSurvey(),album=file('album');
  const order={orderId:'cab',revisionId:'test',parentRevisionId:null,codeRevision:'d'.repeat(40),
    measurements:{siteSurvey:survey},openQuestions:[],catalogVersion:'1',shopProfileVersion:'1',intent:{measured}};
  const args=['issue',file('order.json'),dir,save('catalog.json',{}),save('profile.json',{}),album,file('release')];
  const issue=()=>runOrderRevision(args,{fixture});
  generateMeasuredDrawingsDirectory({recipe,receipt,shopProfile:{},siteSurvey:survey,outDir:album,includePdf:false});
  save('order.json',{...order,measurements:{siteSurvey:{...survey,source:'another'}}});
  await assert.rejects(issue(),/survey evidence|Drawing inputs/);
  save('order.json',order);
  assert.deepEqual(await issue(),{issued:true,xml:false,album:true,...noApproval});
});
