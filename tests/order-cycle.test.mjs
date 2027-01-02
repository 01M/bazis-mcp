import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {orderRelease} from '../fixtures/order-release.mjs';
import {installationSurvey} from '../fixtures/installation.mjs';
import {runOrder} from '../scripts/Run-Order.mjs';
import {draftOnly} from '../scripts/measured-package-evidence.mjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const put=(file,data)=>fs.writeFileSync(file,JSON.stringify(data));
function example(t) {
  const item=orderRelease(t);
  const {order,profile,catalog,dir,fittings,file,fixture}=item;
  const args=(mode,out)=>[mode,order,profile,catalog,file(out),'--fittings',fittings,
    ...(mode==='finish'?['--package',dir]:[])];
  return {...item,args,run:(mode,out)=>runOrder(args(mode,out),{fixture})};
}

test('one order from preview through strict XML, drawings, passport and live file comparison',async t=>{
  const {file,run,order,dir}=example(t);
  const before=fs.readFileSync(order),inventory=fs.readdirSync(dir);
  const preview=await run('plan','early');
  assert.deepEqual(preview.blockers,[]);
  assert.equal(preview.ok,true);
  assert.equal(preview.nativeBuildReady,false);
  assert.equal(preview.summary.totals.calculatedHoles,32);
  assert.deepEqual(read(file('early/recipe.json')),{...read(file('package/recipe.json')),projectId:preview.projectId});
  assert.equal(preview.summary.verification.ok,true);
  assert.ok(fs.statSync(file('early/preview.html')).size>1000);
  assert.equal(fs.existsSync(file('early/workshop.json')),false);
  const result=await run('finish','done');
  assert.ok(result.ok&&result.strictXml&&result.issued);
  assert.deepEqual(result.freshness.changes,[]);
  assert.ok(Object.values(result.freshness.artifacts).every(a=>a.status==='current'));
  assert.ok(read(file('done/xml/xml-01.json')).ok);
  assert.ok(read(file('done/album/drawings-report.json')).verification.ok);
  assert.equal(fs.readFileSync(file('done/album/album.pdf')).subarray(0,5).toString(),'%PDF-');
  assert.equal(fs.readdirSync(file('done/album/dxf')).length,result.sheets);
  assert.ok(draftOnly(read(file('done/revision/order-revision.json'))));
  assert.deepEqual(read(file('done/result.json')),result);
  for (const phase of [preview,result]) {
    assert.ok(phase.elapsedMs>=0&&draftOnly(phase)&&phase.reviewRequired);
    assert.equal(phase.nativeLaunches,0);
    assert.equal(phase.siteStatus,'not-supplied');
    assert.equal(phase.siteFitVerified,false);
  }
  await assert.rejects(run('finish','done'),{code:'EEXIST'});
  assert.deepEqual(fs.readFileSync(order),before);
  assert.deepEqual(fs.readdirSync(dir),inventory);
});

test('one bad XML keeps the strict discrepancy report and stops before drawing or issue',async t=>{
  const {file,run,write,xml}=example(t);
  const changed=xml.replace('S16','S17');
  assert.notEqual(changed,xml);
  write('closed.xml',changed);
  await assert.rejects(run('finish','bad'),/Review the original/);
  assert.equal(read(file('bad/xml/xml-01.json')).ok,false);
  for(const name of ['revision','album','result.json']) assert.equal(fs.existsSync(file('bad/'+name)),false);
});

test('synthetic installation shows every unresolved contact before any native work',async t=>{
  const {meta,order,args,file}=example(t);
  meta.intent={measured:installationSurvey(),options:{materialName:'Sheet\rS16',frontEdgeBand:null}};
  meta.openQuestions=['Check wall anchors'];
  put(order,meta);
  const argv=args('plan','installation').slice(0,5);
  const proc=spawnSync(process.execPath,['scripts/Run-Order.mjs',...argv],{encoding:'utf8'});
  assert.equal(proc.status,2,proc.stderr);
  const result=JSON.parse(proc.stdout);
  assert.equal(result.verdict.ok,true);
  assert.equal(result.summary.verification.ok,true);
  assert.equal(result.summary.totals.panels,49);
  assert.equal(result.declaredQuestions,1);
  assert.equal(result.ok,false);
  assert.ok(result.blockers.includes('CONTACTS'));
  const all=read(file('installation/recipe.json')).carcass.unresolved;
  assert.ok(all.length>8);
  assert.equal(result.summary.carcass.unresolved,all.length);
  assert.deepEqual(read(file('installation/checks.json')).declaredQuestions,meta.openQuestions);
  assert.ok(!proc.stdout.includes(meta.openQuestions[0]));
});

test('order phases reject duplicate arguments, checkouts, package nesting and missing private inputs',async t=>{
  const {file,args,dir}=example(t);
  const plan=args('plan','not-created');
  for(const extra of [['--package',dir],['--fittings',file('missing')],['--layout','unknown'],['--authorize']])
    await assert.rejects(runOrder([...plan,...extra]));
  await assert.rejects(runOrder(['finish',...plan.slice(1)]));
  await assert.rejects(runOrder([...plan.slice(0,4),file('package/nested')]),/outside/);
  await assert.rejects(runOrder([...plan.slice(0,4),'./private-order-test']),/outside Git/);
  assert.ok(!fs.existsSync(file('not-created'))&&!fs.existsSync(file('package/nested')));
});

test('plan preserves both 16.5 face choices and reports unpinned workshop mounting',async t=>{
  const {meta,order,catalog,run,file}=example(t);
  const {measured,options}=meta.intent;
  delete options.joinery;
  delete measured.assemblyAccess;
  const body=measured.runs[0].levels[0].cabinet;
  body.panelThicknessMm=16.5;
  const stock=read(catalog);
  stock.materials.push({kind:'veneer',name:'Oak',article:'V05',thicknessMm:.5});
  put(catalog,stock);
  for (const front of [true,false]) {
    const dir=front?'front':'back';
    options.veneer={material:'Oak\rV05',faceVisibility:{front,back:!front}};
    put(order,meta);
    const result=await run('plan',dir);
    const recipe=read(file(dir+'/recipe.json'));
    assert.ok(result.blockers.includes('CONTACTS') && !result.blockers.includes('MATERIAL_CATALOG'));
    assert.equal(result.nativeLaunches,0);
    assert.ok(draftOnly(recipe) && recipe.unverified.includes('VENEER_BALANCE_UNVERIFIED'));
    assert.equal(recipe.totals.veneers,4);
    for (const p of recipe.assemblies[0].panels) {
      assert.deepEqual([p.coreThicknessMm,p.finishedThicknessMm,p.coreOffsetZMm,p.plastics[0].side],
        [16,16.5,front?0:.5,front?0:1]);
    }
  }
  delete options.veneer;
  body.panelThicknessMm=16;
  measured.preset='workshop-v1';
  body.mounting={kind:'floor',seat:'upright-end'};
  put(order,meta);
  const result=await run('plan','mount');
  for (const code of ['INTEGRATO_UPRIGHT_MIN_18','catalogCalibrationRequired','NATIVE_RECIPE'])
    assert.ok(result.blockers.includes(code),code);
});
