import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {canonical,read,newRun,prepareSession,fileEvidence} from '../scripts/local-preparation.mjs';
function temp(){
  const lab=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'bazis-prep-')));
  return {lab,close:()=>fs.rmSync(lab,{recursive:true,force:true})};
}
test('local preparation rejects invalid paths, wrong sizes and linked fixture when required',()=>{
  const f=temp();try{
    const p=path.join(f.lab,'file.b3d'),data=Buffer.from('test fixture');fs.writeFileSync(p,data);
    assert.deepEqual(read(p,data.length),data);
    assert.throws(()=>read(p,data.length-1));assert.throws(()=>canonical('relative'));
    const link=path.join(f.lab,'copy.b3d');fs.linkSync(p,link);
    assert.throws(()=>read(p,100,{singleLink:true}));
    const target=path.join(f.lab,'target');fs.mkdirSync(target);
    const junction=path.join(f.lab,'junction');fs.symlinkSync(target,junction,process.platform==='win32'?'junction':'dir');
    assert.throws(()=>canonical(junction));
  }finally{f.close();}
});
test('all prepared worker modes preserve immutable model, grant and adapter selection',()=>{
  const f=temp();try{
    const data=Buffer.from('synthetic fixture'),revision='a'.repeat(40);
    for(const [grant,adapter] of [[{},null],[{family:'hinged'},'function runHingedProduct'],[{mode:'project'},'function runNativeComposition']]){
      const dir=newRun(f.lab,'movento-worker-'),session=prepareSession(dir,data,grant,{ExpiresInMinutes:60,MaxJobs:2},{'extra.json':{ok:true}},revision);
      assert.equal(session.Revision,revision);assert.equal(session.RunDirectory,dir);assert.equal(session.MaxJobs,2);
      assert.deepEqual(fileEvidence(fs.readFileSync(session.ModelPath)),fileEvidence(data));
      const script=fs.readFileSync(session.ScriptPath,'utf8');
      assert.equal(createHash('sha256').update(script).digest('hex'),session.ScriptSha256);
      assert.equal(script.includes('function runHingedProduct'),adapter==='function runHingedProduct');
      assert.equal(script.includes('function runNativeComposition'),adapter==='function runNativeComposition');
      assert.ok(script.includes(JSON.stringify(session.ModelPath)));
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'session.json'),'utf8')),session);
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'extra.json'),'utf8')),{ok:true});
      assert.deepEqual(fs.readdirSync(path.join(dir,'jobs')),[]);
      assert.throws(()=>prepareSession(dir,data,grant,{}, {},revision));
    }
  }finally{f.close();}
});

test('resident host and prepared data are revision-bound and include only trusted bundled code',async()=>{
 const {prepareResidentHost,workerSources}=await import('../scripts/local-preparation.mjs');
 const f=temp();try{
   const revision='a'.repeat(40),data=Buffer.from('synthetic fixture');
   const h=prepareResidentHost(newRun(f.lab,'host-'),data,revision);
   const script=fs.readFileSync(h.ScriptPath,'utf8');
   assert.equal(createHash('sha256').update(script).digest('hex'),h.ScriptSha256);
   assert.equal(h.EditorScriptSha256.length,4);
   for(const text of [script,script.replace(/\n/g,'\r\n'),'\uFEFF'+script,'\uFEFF'+script.replace(/\n/g,'\r\n')])
     assert.ok(h.EditorScriptSha256.includes(createHash('sha256').update(text).digest('hex')));
   assert.ok(!h.EditorScriptSha256.includes(createHash('sha256').update(script+' ').digest('hex')));
   assert.deepEqual(fs.readFileSync(h.ModelPath),data);
   for(const grant of [{},{family:'hinged'},{mode:'project'}]){
     const dir=newRun(f.lab,'movento-worker-'),session=prepareSession(dir,data,grant,{}, {},revision);
     const bytes=fs.readFileSync(path.join(dir,'grant.json')),g=JSON.parse(bytes);
     assert.equal(createHash('sha256').update(bytes).digest('hex'),session.GrantSha256);
     assert.equal(g.provenance.implementationSha256,session.ImplementationSha256);
     assert.ok(script.includes(session.ImplementationSha256));
   }
   const {loadMeasuredDraftSources,bundleMeasuredDraftLibrary}=await import('../scripts/measured-draft-bundle.mjs');
   const measuredLib=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
   assert.ok(script.includes(measuredLib.implementationSha256));
   assert.ok(script.includes('function runMeasuredDraftBuild('));
   assert.ok(!script.includes('const measuredDraftGrant = null; // BAZIS_MEASURED_DRAFT_GRANT'));
 }finally{f.close();}
});

test('property: local evidence reads bind arbitrary bytes, limits and single-link input ownership',()=>{
  property('local-bytes',32,r=>{
    const f=temp();try{
      const data=Buffer.from(Array.from({length:r.int(8,512)},()=>r.int(0,255))),filename=path.join(f.lab,'file.b3d');
      fs.writeFileSync(filename,data,{flag:'wx'});
      assert.deepEqual(read(filename,data.length,{singleLink:true}),data);
      assert.deepEqual(fileEvidence(data),{bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
      assert.throws(()=>read(filename,data.length-r.int(1,data.length-1)));
      fs.linkSync(filename,path.join(f.lab,'copy.b3d'));
      assert.throws(()=>read(filename,data.length,{singleLink:true}));
      assert.deepEqual(fs.readFileSync(filename),data);
    }finally{f.close();}
  });
});
