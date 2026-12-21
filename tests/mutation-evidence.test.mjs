import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {applyMutationEdits,mutationTestEnvironment,assertMutationBaseline,assertMutationKilled,exactTestPattern,mutationSandboxDirectories} from '../scripts/mutation-evidence.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('property: mutation filters are literal and require a unique passing baseline',()=>{
 property('mutation-filter',64,r=>{
   const name='regression '+r.int(0,10000)+r.pick([' (+Z)',' [a-z]+',' {1,4}',' .*$',' ^x|y',' a\\b?']);
   const pattern=new RegExp(exactTestPattern(name));
   assert.ok(pattern.test(name));
   assert.ok(!pattern.test('prefix '+name)&&!pattern.test(name+' suffix'));
   const line='ok 1 - '+name;
   assert.doesNotThrow(()=>assertMutationBaseline({status:0,log:line},'suite',[name]));
   for(const log of ['',line+' # SKIP',line+' # TODO',line+'\r\n'+line,'not '+line])
     assert.throws(()=>assertMutationBaseline({status:0,log},'suite',[name]),/baseline/);
   assert.throws(()=>assertMutationKilled({status:1,log:'not '+line+'\nnot '+line},name,'case'),/wrong reason/);
 });
});
test('property: mutation edits require one exact target, preserve unrelated source and do not silently survive',()=>{
 property('mutation-target',96,r=>{
   const target='unique-'+r.int(1,100000),replacement='changed-'+r.int(1,100000),nl=r.pick(['\n','\r\n']);
   const source=['prefix',target,'suffix'].join(nl);
   assert.equal(applyMutationEdits(source,[[target,replacement]],'case'),['prefix',replacement,'suffix'].join('\n'));
   assert.throws(()=>applyMutationEdits(source,[[target,target]],'case'),/target/);
   assert.throws(()=>applyMutationEdits(source,[[target+'x',replacement]],'case'),/target/);
   assert.throws(()=>applyMutationEdits(source+nl+target,[[target,replacement]],'case'),/target/);
 });
});
test('property: mutation gate rejects unrelated TAP failures and preserves parent test environment',()=>{
 property('mutation-verdict',96,r=>{
   const name='regression '+r.int(1,100000),index=r.int(1,200),nl=r.pick(['\n','\r\n']);
   const valid='TAP version 13'+nl+'not ok '+index+' - '+name+nl;
   assert.doesNotThrow(()=>assertMutationKilled({status:1,log:valid},name,'case'));
   for(const result of [{status:0,log:valid},{status:2,log:valid},{status:1,log:valid.replace(name,name+' unrelated')},
     {status:1,log:valid.replace('not ok','ok')},{status:1,log:'SyntaxError: '+name}])
     assert.throws(()=>assertMutationKilled(result,name,'case'),/wrong reason/);
   const env={NODE_TEST_CONTEXT:'child-'+index,BAZIS_PROPERTY_SEED:String(index),OTHER:name,NO_COLOR:'0'},before={...env};
   assert.deepEqual(mutationTestEnvironment(env),{BAZIS_PROPERTY_SEED:String(index),OTHER:name,NO_COLOR:'1'});
   assert.deepEqual(env,before);
 });
});
test('native acceptance and mutation executables remain outside default Node test discovery',()=>{
 const root=fs.mkdtempSync(path.join(tmpdir(),'bazis-discovery-'));
 try{
   fs.mkdirSync(path.join(root,'scripts'));fs.mkdirSync(path.join(root,'tests'));
   for(const name of ['MutationIntegrity.mjs','Run-ProductWorkerAcceptance.mjs','Run-ResidentSession.mjs'])
     fs.writeFileSync(path.join(root,'scripts',name),'throw Error("must not be discovered");');
   fs.writeFileSync(path.join(root,'tests','example.test.mjs'),"import test from 'node:test';test('expected discovery',()=>{});");
   const result=spawnSync(process.execPath,['--test','--test-reporter=tap'],{cwd:root,env:mutationTestEnvironment(process.env),encoding:'utf8',timeout:15000});
   assert.ifError(result.error);assert.equal(result.status,0,result.stdout+'\n'+result.stderr);assert.match(result.stdout,/ok 1 - expected discovery/);
   for(const name of ['MutationIntegrity.mjs','Run-ProductWorkerAcceptance.mjs','Run-ResidentSession.mjs'])
     assert.ok(fs.existsSync(new URL('../scripts/'+name,import.meta.url)));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('dowel mutation target executes in the actual source-only sandbox without dist or node_modules',()=>{
 const source=fileURLToPath(new URL('../',import.meta.url)),sandbox=fs.mkdtempSync(path.join(tmpdir(),'bazis-mutation-regression-'));
 try{
   for(const d of mutationSandboxDirectories)fs.cpSync(path.join(source,d),path.join(sandbox,d),{recursive:true});
   assert.equal(fs.existsSync(path.join(sandbox,'dist')),false);
   assert.equal(fs.existsSync(path.join(sandbox,'node_modules')),false);
   const target='tests/dowel-calibration-transfer.test.mjs';
   const runner=fs.readFileSync(path.join(sandbox,'scripts','MutationIntegrity.mjs'),'utf8');
   assert.ok(runner.includes("'"+target+"','observed dowel calibration keeps strict transfer intact and permits only measured unveneered 16 mm hypothesis'"));
   const result=spawnSync(process.execPath,['--test','--test-reporter=tap',target],{
     cwd:sandbox,env:mutationTestEnvironment(process.env),encoding:'utf8',timeout:30000});
   assert.ifError(result.error);
   assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
   assert.match(result.stdout,/# pass 2\b/);
   assert.match(result.stdout,/ok \d+ - observed dowel calibration keeps strict transfer intact and permits only measured unveneered 16 mm hypothesis/);
 }finally{fs.rmSync(sandbox,{recursive:true,force:true});}
});
