import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {property} from '../fixtures/property.mjs';
import {readEmptySeed,emptySeedPin} from '../scripts/empty-seed.mjs';
import {parseMeasuredGrant} from '../scripts/measured-package-evidence.mjs';
import {MEASURED_IDENTITY_KEY} from '../scripts/measured-draft-plan.mjs';
import {requireMeasuredMaterials} from '../scripts/measured-draft-bundle.mjs';

test('seed intake excludes metadata, checkout files, aliases, linked inputs and invalid formats', t=>{
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),'seed-intake-')));
  const saved=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=root;
  t.after(()=>{
    if(saved===undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=saved;
    fs.rmSync(root,{recursive:true,force:true});
  });
  const data=Buffer.from('BZ85 synthetic intake');
  const put=(dir,name,bytes=data)=>{
    const parent=path.join(root,dir);
    fs.mkdirSync(parent,{recursive:true});
    const file=path.join(parent,name);
    fs.writeFileSync(file,bytes,{flag:'wx'});
    return file;
  };
  const seed=put('private','one.b3d');
  assert.deepEqual(readEmptySeed(seed),data);
  const linked=put('private','linked.b3d');
  fs.linkSync(linked,path.join(root,'extra.b3d'));
  const alias=path.join(root,'redirect');
  fs.symlinkSync(path.dirname(seed),alias,process.platform==='win32'?'junction':'dir');
  for(const file of ['relative.b3d', '//server/share/file.b3d',seed+':stream',linked,path.join(alias,'one.b3d'),
    put('work/.git','model.b3d'),put('work/sub','one.b3d'),put('private','model.txt'),
    put('private','foreign.b3d',Buffer.from('not BZ85')),put('private','short.b3d',Buffer.from('BZ85'))])
    assert.throws(()=>readEmptySeed(file));
  const symbolic=path.join(root,'symlink.b3d');
  try { fs.symlinkSync(seed,symbolic,'file'); }
  catch (error) {
    if(error.code!=='EPERM'||process.platform!=='win32'||process.env.GITHUB_ACTIONS==='true') throw error;
    t.diagnostic('File symlink privilege unavailable. Directory junction and file hardlink tested.');
    return;
  }
  assert.throws(()=>readEmptySeed(symbolic));
});

test('seed pin requires exact binary magic and a bounded payload',()=>{
  assert.throws(()=>emptySeedPin(Buffer.from('BZ85')));
  const oversized=Buffer.alloc(64*1024*1024+1);
  oversized.write('BZ85');
  assert.throws(()=>emptySeedPin(oversized));
  property('binary-seed-pin',24,({int})=>{
    const data=Buffer.alloc(int(5,65536),int(0,255));
    data.write('BZ85');
    assert.deepEqual(emptySeedPin(data),{bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
    data[int(0,3)]^=128;
    assert.throws(()=>emptySeedPin(data));
  });
});

test('empty grant must bind one mode, revision and pin even if both declarations change',()=>{
  const recipe={projectId:'measured-'+'c'.repeat(32)};
  const manifest={runDirectory:'run',startModelPath:'start',outputPath:'output',expiresAt:200,
    revision:'a'.repeat(40),emptySeed:emptySeedPin(Buffer.from('BZ85 binary mock'))};
  const grant={schemaVersion:1,mode:'measured-carcass-draft',identityKey:MEASURED_IDENTITY_KEY,...manifest,recipe};
  const parse=(g,m=manifest)=>parseMeasuredGrant(JSON.stringify(g),m,recipe);
  assert.deepEqual(parse(grant),grant);
  assert.throws(()=>parse(grant,{...manifest,fixture:manifest.emptySeed}));
  assert.throws(()=>parse({...grant,fixture:manifest.emptySeed}));
  property('empty-seed-grant',20,({int,pick})=>{
    const changed=structuredClone(grant);
    if(pick([true,false])) changed.revision='b'.repeat(40);
    else changed.emptySeed.bytes+=int(1,1000);
    assert.throws(()=>parse(changed));
  });
});

test('order preparation never silently selects lab sheets, edge bands or veneers',()=>{
  const sheet={materialName:'Sheet',frontEdgeBand:null};
  requireMeasuredMaterials(sheet);
  requireMeasuredMaterials({materialByPanel:{},frontEdgeBand:{material:'Edge',thicknessMm:1}});
  for(const bad of [{frontEdgeBand:null},{materialName:'Board'},{...sheet,frontEdgeBand:{thicknessMm:1}},
    {...sheet,frontEdgeBand:{material:'Edge'}},{...sheet,veneer:{frontMm:0.5}}])
    assert.throws(()=>requireMeasuredMaterials(bad));
});
