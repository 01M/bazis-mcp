import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {propertyAsync} from '../fixtures/property.mjs';
import {revisionFixture} from '../fixtures/order-revision.mjs';
import {runOrderRevision} from '../scripts/OrderRevision.mjs';
import {issueOrderRevision} from '../scripts/order-revision.mjs';
import {fileEvidence} from '../scripts/local-preparation.mjs';

function setup(t) {
  const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'revision-source-')));
  t.after(()=>{t.mock.restoreAll();fs.rmSync(dir,{recursive:true,force:true});});
  const file=f=>path.join(dir,f);
  const put=(f,value=f)=>{fs.writeFileSync(file(f),value);return file(f);};
  const {orderId,revisionId,parentRevisionId,codeRevision,measurements,openQuestions,intent}=revisionFixture().current;
  const meta={orderId,revisionId,parentRevisionId,codeRevision,measurements,openQuestions,intent,
    catalogVersion:'1',shopProfileVersion:'profile'};
  const args=[put('order.json',JSON.stringify(meta)),dir,put('catalog'),put('shop.json','{}'),'-'];
  fs.mkdirSync(file('export'));
  put('recipe.json'); put('receipt.json'); put('export/item.b3d'); put('closed.xml');
  const entries=[{catalogId:'kit',filename:put('part.fr3d')},{catalogId:'other',filename:put('other.f3d')}];
  const manifest=put('manifest.json',JSON.stringify(entries));
  const observe=()=>runOrderRevision(['observe',...args,'--fittings',manifest]);
  return {file,put,args,entries,observe};
}

test('observation follows actual fitting pins without trusting catalog versions or filenames',async t=>{
  const {observe,put,entries,file,args}=setup(t);
  const state=await observe();
  assert.deepEqual(state.catalog.fittings,{kit:fileEvidence(Buffer.from('part.fr3d')).sha256,
    other:fileEvidence(Buffer.from('other.f3d')).sha256});
  assert.doesNotMatch(JSON.stringify(state),/\.fr3d|revision-source-/);
  const passport=issueOrderRevision(state,'measured-'+'1'.repeat(32));
  const target=put('passport.json',JSON.stringify(passport));
  const check=()=>runOrderRevision(['check',...args,target,'--fittings',file('manifest.json')]);
  await propertyAsync('catalog bytes under the same version',7,async r=>{
    const f=r.pick(['part.fr3d','other.f3d']);
    const buf=Buffer.from(f);
    buf[r.int(0,buf.length-1)]^=1;
    put(f,buf);
    assert.deepEqual((await check()).artifacts.b3d.reasons,['catalog.changed']);
    put(f);
  });
  fs.unlinkSync(file('part.fr3d'));
  assert.deepEqual((await check()).artifacts.b3d.reasons,['catalog.missing']);
  put('part.fr3d');
  put('manifest.json',JSON.stringify([entries[0],entries[0]]));
  await assert.rejects(observe,/entry/);
  put('manifest.json',JSON.stringify([{catalogId:'kit',filename:file('order.json')}]));
  await assert.rejects(observe,/entry/);
});

test('local observations recheck exact bytes and reject ambiguous inventories',async t=>{
  const {put,observe,args}=setup(t);
  const current=await observe();
  for(const [k,name] of Object.entries({b3d:'export/item.b3d',recipe:'recipe.json',receipt:'receipt.json',xml:'closed.xml'}))
    assert.deepEqual(current[k],fileEvidence(Buffer.from(name)));
  const edited=await runOrderRevision(['observe',...args,put('copy.b3d')]);
  assert.deepEqual(edited.b3d,fileEvidence(Buffer.from('copy.b3d')));
  const extra=put('another.XML');
  await assert.rejects(observe,/Ambiguous XML/);
  fs.unlinkSync(extra);
  const second=put('export/extra.b3d');
  await assert.rejects(observe,/Ambiguous B3D/);
  fs.unlinkSync(second);
  const read=fs.readdirSync;
  let passes=0;
  t.mock.method(fs,'readdirSync',(dir,...opts)=>{
    if (dir===args[1]&&++passes===2) put('receipt.json','changed');
    return read(dir,...opts);
  });
  await assert.rejects(observe,/sources changed/);
});
