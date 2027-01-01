import test from 'node:test';
import assert from 'node:assert/strict';
import {property,propertyAsync} from '../fixtures/property.mjs';
import {applyMutationEdits,mutationTestEnvironment,checkMutationTargets,checkMutationBaselines,assertMutationBaseline,assertMutationKilled,exactTestPattern,mutationSandboxDirectories} from '../scripts/mutation-evidence.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('catalog preflight reports both stale targets from the section refactor',()=>{
 // Reduced 6c2f6cc sources. Both old anchors were stale at once.
 const sources={drawer:'let panelFront = doorsFront ?? drawerFront;',hinge:'validateHingePair(f,panels,assemblies);'};
 const catalog=[
   ['drawer-ignore-overlay-offset','drawer','suite','case',[['const panelFront = doorsFront ?? drawerFront;','const panelFront = doorsFront;']]],
   ['hinge-waive-pair-validation','hinge','suite','case',[['validateHingePair(f,panels);','']]]
 ];
 const check=rows=>checkMutationTargets(rows,file=>sources[file]);
 assert.throws(()=>check(catalog),/drawer-ignore-overlay-offset[\s\S]+hinge-waive-pair-validation/);
 property('mutation-catalog',32,({shuffle,int})=>{
   const valid=shuffle(catalog.map(([id,file,target,name])=>[id,file,target,name,[[sources[file],'replacement']]]));
   assert.deepEqual(check(valid),new Map([['suite',new Set(['case'])]]));
   assert.throws(()=>check([...valid,valid[0]]),/duplicate/);
   const [id,file,target,name]=valid[int(0,1)];
   const noOp=[[sources[file],'temporary'],['temporary',sources[file]]];
   assert.throws(()=>check([[id,file,target,name,noOp]]),/No net change/);
   assert.throws(()=>check(shuffle(catalog)),error=>catalog.every(([key])=>error.message.includes(key)));
 });
});

test('a test that depends on a filtered sibling cannot kill a mutation',async()=>{
 const suite=`import test from 'node:test';
   import assert from 'node:assert/strict';
   let prepared=false;
   test('prepare',()=>{prepared=true;});
   test('regression',()=>assert.ok(prepared));`;
 const run=(_file,name)=>{
   const filter=name?['--test-name-pattern='+exactTestPattern(name)]:[];
   const child=spawnSync(process.execPath,['--input-type=module','--test-reporter=tap',...filter,'-'],
     {input:suite,env:mutationTestEnvironment(process.env),encoding:'utf8',timeout:15000});
   assert.ifError(child.error);
   return {status:child.status,log:child.stdout+'\n'+child.stderr};
 };
 const full=run('suite'),isolated=run('suite','regression');
 assert.equal(full.status,0,full.log);
 assert.equal(isolated.status,1,isolated.log);
 assert.match(isolated.log,/not ok \d+ - regression/);
 const targets=new Map([['suite',new Set(['regression'])]]);
 await assert.rejects(checkMutationBaselines(targets,(_,name)=>name?isolated:full,[0,1]),/baseline failed suite \/ regression/);
 await propertyAsync('mutation-filter-control',24,async({pick,int})=>{
   const name='regression ('+int(1,99)+')',pass={status:0,log:'ok 1 - '+name};
   const failed={status:1,log:'not '+pass.log};
   const bad=pick([name,undefined]),target=new Map([['suite',new Set([name])]]);
   await assert.rejects(checkMutationBaselines(target,(_,key)=>key===bad?failed:pass,[0,1]),/baseline failed/);
   await checkMutationBaselines(target,()=>pass,[0,1]);
 });
});
test('whole mutation suites follow isolated controls with the largest group last',async()=>{
 const check=async(sizes,workers)=>{
   const targets=new Map(sizes.map((n,i)=>['suite'+i,new Set(Array.from({length:n},(_,k)=>'case'+k))]));
   const calls=[];
   await checkMutationBaselines(targets,async(file,name)=>{
     calls.push([file,name]);
     const names=name===undefined?[...targets.get(file)]:[name];
     return {status:0,log:names.map((n,i)=>'ok '+(i+1)+' - '+n).join('\n')};
   },[0,1].slice(0,workers));
   const isolated=[...targets].flatMap(([file,names])=>[...names].map(n=>[file,n]));
   assert.deepEqual(calls.slice(0,isolated.length),isolated);
   const whole=calls.slice(isolated.length);
   assert.deepEqual(whole.map(([file])=>file).sort(),[...targets.keys()].sort());
   assert.ok(whole.every(([,name])=>name===undefined));
   assert.deepEqual(whole.map(([file])=>targets.get(file).size),[...sizes].sort((a,b)=>a-b));
 };
 await check([12,2,1],2);
 await propertyAsync('baseline scheduling',16,({int})=>check(Array.from({length:int(2,8)},()=>int(1,10)),int(1,2)));
});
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
     {status:1,log:valid.replace('not ok','ok')},{status:1,log:'SyntaxError: '+name},
     {status:1,log:valid+'not ok '+(index+1)+' - unrelated'+nl}])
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
