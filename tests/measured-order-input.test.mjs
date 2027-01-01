import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {orderRelease} from '../fixtures/order-release.mjs';
import {installationSurvey} from '../fixtures/installation.mjs';
import {compileOrderInput, prepareMeasuredArgs, readOrderJson} from '../scripts/Prepare-MeasuredDraft.mjs';
import {verifyPreparedMeasuredDraft} from '../scripts/measured-resident-artifact.mjs';

test('one order reproduces the preview in a fresh pinned resident package', t => {
  const {order,profile,catalog,fittings,meta,file}=orderRelease(t);
  const saved=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=file('');
  t.after(() => {
    if (saved===undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=saved;
  });
  const seed=file('empty.b3d');
  fs.writeFileSync(seed,'BZ85 synthetic seed');
  const cli=['--resident','--empty-seed',seed,'--order',order,'--shop-profile',profile,'--catalog-manifest',fittings];
  fs.mkdirSync(file('checkout'));
  fs.mkdirSync(file('checkout/.git'));
  fs.copyFileSync(order,file('checkout/order.json'));
  assert.throws(() => readOrderJson(file('checkout/order.json')), /outside Git/);
  const revision=({includeUntracked})=>{
    assert.equal(includeUntracked,true);
    return meta.codeRevision;
  };
  const {options}=meta.intent;
  options.projectId='measured-'+'e'.repeat(32);
  options.displayNames='ru';
  fs.writeFileSync(order,JSON.stringify(meta));
  const prepare=()=>prepareMeasuredArgs([...cli,'--material-catalog',catalog],revision);
  assert.throws(() => prepareMeasuredArgs(cli,()=> '0'.repeat(40)), /code revision differs/);
  assert.throws(() => prepareMeasuredArgs(cli,revision), /exact workshop material/);
  const materials=readOrderJson(catalog);
  const provisional=structuredClone(materials);
  delete provisional.materials[0].article;
  fs.writeFileSync(catalog,JSON.stringify(provisional));
  assert.throws(prepare, /exact workshop material/);
  fs.writeFileSync(catalog,JSON.stringify(materials));
  const manifest=prepare();
  assert.equal(manifest.materialCatalogVerified,true);
  const lab=file('BazisMcpLab');
  assert.deepEqual(fs.readdirSync(lab),[manifest.projectId]);
  const {grant:{recipe}}=verifyPreparedMeasuredDraft(lab,manifest.runDirectory,meta.codeRevision,{unconsumed:true});
  assert.notEqual(recipe.projectId, options.projectId);
  const preview=compileOrderInput(meta,{},recipe.projectId,{materialCatalog:materials});
  assert.deepEqual(recipe,JSON.parse(JSON.stringify(preview.recipe)));
  assert.deepEqual(readOrderJson(join(manifest.runDirectory,'material-catalog-report.json')),preview.materialCatalogReport);
  assert.equal(recipe.carcass.unresolved.length,0);
  assert.equal(recipe.assemblies[0].panels.find(p=>p.panelId==='top').displayName,'Крыша');
  options.materialCatalog=materials;
  const embedded=compileOrderInput(meta,{},recipe.projectId);
  assert.deepEqual(embedded.materialCatalogReport,preview.materialCatalogReport);
  assert.throws(() => compileOrderInput(meta,{},undefined,{materialCatalog:provisional}), /catalog differs/);
});

test('order preview retains unresolved physical contacts alongside a complete design', () => {
  const measured=installationSurvey();
  const order={orderId:'kitchen',revisionId:'R1',parentRevisionId:null,codeRevision:'a'.repeat(40),
    catalogVersion:'1',shopProfileVersion:'1',measurements:{height:measured.height},openQuestions:[],
    intent:{measured,options:{frontFacing:'-Z'}}};
  const original=structuredClone(order);
  const {recipe,verdict,materialCatalogReport}=compileOrderInput(order,{});
  assert.equal(recipe.frontFacing,'-Z');
  assert.equal(recipe.projectId,'measured-'+'0'.repeat(32));
  assert.equal(verdict.status,'complete');
  assert.equal(recipe.orderScope,'full-order');
  assert.ok(recipe.carcass.unresolved.length>0);
  assert.equal(materialCatalogReport,null);
  assert.deepEqual(order,original);
});
