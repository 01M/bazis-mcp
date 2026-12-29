import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {propertyAsync} from '../fixtures/property.mjs';
import {MeasuredDraftStore,planMeasuredProject as plan,editMeasuredProject as edit,
  prepareMeasuredDraft as prepare,generateMeasuredDrawings as drawings,verifyMeasuredXml as verify}
  from '../dist/measured-tools.js';

const survey = (width=600) => ({width,depth:400,height:800,source:'synthetic',
  runs:[{id:'one',width,levels:[{id:'body',height:800,cabinet:{depthMm:400,panelThicknessMm:16,shelfCount:0}}]}]});
const digest = data => createHash('sha256').update(data).digest('hex');
const key = ({draftHandle,revision,measuredSha256})=>({draftHandle,revision,measuredSha256});
const resize = width => [{op:'resize',moduleId:'one/body',width}];

test('compact draft handles preserve compiler inputs and freeze each edit', async () => {
  const store=new MeasuredDraftStore();
  const measured=survey();
  const first=await plan({measured,frontFacing:'-Z',materialName:'synthetic board',frontEdgeBand:null,compact:true},store);
  assert.equal(first.revision,1);
  assert.equal(first.measuredSha256,digest(JSON.stringify(measured)));
  assert.ok(!('recipe' in first));
  measured.runs[0].width=0;
  const second=await edit({draftHandle:first.draftHandle,operations:resize(650),compact:true},store);
  assert.notEqual(second.draftHandle,first.draftHandle);
  assert.equal(second.revision,2);
  assert.notEqual(second.measuredSha256,first.measuredSha256);
  const full=await edit({...key(second),operations:resize(700)},store);
  assert.equal(full.revision,3);
  assert.equal(full.recipe.projectId,first.projectId);
  assert.equal(full.recipe.frontFacing,'-Z');
  assert.equal(full.measuredSha256,digest(JSON.stringify(full.measured)));
  assert.equal(full.options.materialName,'synthetic board');
  assert.equal(full.options.frontEdgeBand,null);
  full.measured.width=1;
  full.options.materialName='changed';
  assert.equal(store.read(full).input.measured.width,700);
  assert.equal(store.read(full).input.materialName,'synthetic board');
  assert.equal(store.read(first).input.measured.width,600);
  const original=await drawings({...key(first),compact:true},store);
  assert.equal(original.projectId,first.projectId);
  assert.equal(original.summary.verification.panelCount,4);
  await propertyAsync('revisions and digests bind immutable inputs',8,async r=>{
    const ref=key(r.pick([first,second,full]));
    if (r.pick([true,false])) ref.revision+=r.int(1,9);
    else ref.measuredSha256='f'.repeat(64);
    await assert.rejects(edit({...ref,operations:resize(750)},store),{code:'DRAFT_MISMATCH'});
  });
  for (const extra of [{measured:survey()},{frontFacing:'+Z'},{shopProfile:{}},{materialName:'replaced'}])
    await assert.rejects(edit({...key(first),...extra,operations:resize(800)},store));
  await assert.rejects(verify({...key(first),recipe:{},xmlText:'<xml/>'},store));
  await assert.rejects(drawings({...key(first),recipe:{}},store));
  await assert.rejects(prepare(key(first),undefined,store));
  await assert.rejects(edit({measured:survey(),revision:1,operations:resize(800)},store));
  await assert.rejects(edit({...key(first),operations:resize(700)},new MeasuredDraftStore()),{code:'UNKNOWN_DRAFT'});
});

test('draft LRU bounds count and serialized bytes and ignores failed edits', async () => {
  const store=new MeasuredDraftStore(2);
  const add=width=>plan({measured:survey(width),compact:true},store);
  const first=await add(600), next=await add(620);
  await assert.rejects(edit({...key(first),operations:[{op:'invalid'}]},store),{code:'INVALID_MEASURED_EDIT'});
  assert.equal(store.read(first).input.measured.width,600);
  const last=await add(650);
  assert.throws(()=>store.read(next),{code:'UNKNOWN_DRAFT'});
  assert.equal(store.read(first).revision,1);
  assert.equal(store.read(last).revision,1);
  const sample={measured:survey(),materialName:'ЛДСП'};
  const size=Buffer.byteLength(JSON.stringify(sample));
  const limited=new MeasuredDraftStore(10,size);
  const ref=limited.save(sample,1);
  assert.throws(()=>limited.save({...sample,materialName:'ЛДСП!'},1),{code:'DRAFT_TOO_LARGE'});
  assert.deepEqual(limited.read(ref).input,sample);
  limited.save({...sample,measured:survey(660)},1);
  assert.throws(()=>limited.read(ref),{code:'UNKNOWN_DRAFT'});
});

test('authorized handle preparation recompiles the same project in a fresh lab',async t=>{
  const temp=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'draft-session-')));
  const old=process.env.LOCALAPPDATA;
  t.after(()=>{
    if (old===undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=old;
    fs.rmSync(temp,{recursive:true,force:true});
  });
  process.env.LOCALAPPDATA=temp;
  const data=Buffer.from('BZ85 synthetic');
  const pin={expectedFixture:{bytes:data.length,sha256:digest(data)}};
  const draft=await plan({measured:{...survey(),orderScope:'diagnostic'},compact:true});
  const options={...key(draft),fixtureBase64:data.toString('base64')};
  await assert.rejects(prepare(options,pin));
  await assert.rejects(prepare({...options,authorizeLocalLabWrite:true,revision:2},pin),{code:'DRAFT_MISMATCH'});
  assert.deepEqual(fs.readdirSync(temp),[]);
  const m=await prepare({...options,authorizeLocalLabWrite:true},pin);
  assert.equal(m.runDirectory,path.join(temp,'BazisMcpLab',draft.projectId));
  assert.equal(m.productionApproved,false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(m.runDirectory,'recipe.json'))).projectId,draft.projectId);
  await assert.rejects(prepare({...options,authorizeLocalLabWrite:true},pin),/EEXIST/);
});
