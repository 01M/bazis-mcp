import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {property} from '../fixtures/property.mjs';

// Only the CLI and its actual batch policy run. Replace BAZIS, checkout
// discovery and artifact admission at the process boundary in a private lab.
test('batch CLI revokes only after dispatch and requires both completion records and request cleanup',t=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'resident-cli-')));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const put=(name,data)=>fs.writeFileSync(path.join(root,name),data,{flag:'wx'});
 for(const f of ['Run-ResidentBatch.mjs','resident-batch.mjs']){
   fs.copyFileSync(new URL('../scripts/'+f,import.meta.url),path.join(root,f));
 }
 for(const f of ['reference-plan','local-files','local-preparation','measured-package-evidence']){
   put(f+'.mjs',"export * from "+JSON.stringify(new URL('../scripts/'+f+'.mjs',import.meta.url).href)+";");
 }
 put('product-worker-bundle.mjs',"export const currentCleanRevision=o=>o?.includeUntracked&&process.env.FAULT==='checkout'?'stale':'revision',prepareWorkerBundle=()=>{throw Error()};");
 put('resident-source-evidence.mjs',"export const verifyResidentSource=()=>process.env.FAULT==='source'?'different':'match';");
 put('measured-resident-artifact.mjs',String.raw`
   export function verifyPreparedMeasuredDraft(lab,dir){
     const wrong=process.env.FAULT==='mixed-seed'&&dir.endsWith('c');
     return {manifest:{emptySeed:{bytes:16,sha256:(wrong?'b':'a').repeat(64)}}};
   }
 `);
 put('Run-ResidentSession.mjs',`
   import fs from 'node:fs';
   import path from 'node:path';
   const [, ,host,dir]=process.argv,id=path.basename(dir),fault=process.env.FAULT;
   const write=(d,n,v)=>fs.writeFileSync(path.join(d,n),JSON.stringify(v),{flag:'wx'});
   if(fault==='exit')process.exit(2);
   if(fault==='request')write(host,'request.json',{});
   if(fault.endsWith('.json')||fault.endsWith('.pending'))write(dir,fault,{});
   write(dir,'host-claimed',1);
   if(fault!=='lost')write(dir,'host-measured-acceptance.json',{});
   const native={measuredId:id,revision:fault==='revision'?'stale':'revision',anchorRestored:fault!=='anchor',receiptSha256:'synthetic'};
   write(dir,'host-native-complete.json',native);
   write(dir,'host-complete.json',fault==='digest'?{...native,receiptSha256:'wrong'}:native);
   write(dir,'resident-result.json',{status:'ResidentMeasuredDraftVerified',measuredId:id,anchorRestored:true,
     independentReadbackVerified:fault!=='readback',engineeringApproved:false,productionApproved:false,
     manufacturingBlankSizesVerified:false,attachmentVerified:false});
 `);
 // A valid terminal receipt can coexist with a late, contradictory marker.
 const faults=['source','mixed-seed','checkout','mode','exit','request','revision','anchor','readback','digest','success',
   'failure.json','host-measured-rejected.json','host-failure.json','host-measured-acceptance.pending','lost'];
 property('late-resident-marker',3,({int,pick})=>{
   faults.push(pick(['host-','HOST-'])+'unknown-'+faults.length+'-'+int(0,9999)+'.json');
 });
 for(const scenario of [...faults,'single-success','single-lost','single-stop']){
   const single=scenario.startsWith('single-'),fault=single?scenario.slice(7):scenario;
   const home=path.join(root,scenario),lab=path.join(home,'BazisMcpLab'),host=path.join(lab,'host-'+'a'.repeat(32));
   const ids=(single?['b']:['b','c']).map(k=>'measured-'+k.repeat(32));
   fs.mkdirSync(host,{recursive:true});
   if(fault==='stop')fs.writeFileSync(path.join(host,'stop.json'),'{}');
   for(const id of ids)fs.mkdirSync(path.join(lab,id));
   fs.writeFileSync(path.join(host,'host.json'),JSON.stringify({AnchorMode:'empty-seed',AnchorFile:{bytes:16,sha256:'a'.repeat(64)}}));
   fs.writeFileSync(path.join(host,'host-ready.json'),JSON.stringify({revision:'revision',scriptSha256:'match',sourceVerificationRequired:true,
     anchorMode:fault==='mode'?undefined:'empty-seed'}));
   const result=spawnSync(process.execPath,['--no-warnings','Run-ResidentBatch.mjs',host,...ids],{
     cwd:root,env:{...process.env,LOCALAPPDATA:home,FAULT:fault},encoding:'utf8',timeout:15000});
   const stopped=path.join(host,'batch-stopped.json');
   if(fault==='success'){
     assert.equal(result.status,0,result.stderr);
     const report=JSON.parse(result.stdout);
     assert.equal(report.verifiedMeasuredDrafts,ids.length);
     assert.deepEqual(report.measuredDrafts,ids);
     assert.equal(report.anchorRestored,true);
     assert.equal(fs.existsSync(stopped),false);
     continue;
   }
   assert.equal(result.status,1,fault);
   const report=JSON.parse(result.stderr);
   assert.equal(report.retryAllowed,false);
   assert.deepEqual(report.completed,[]);
   const preflight=['source','mixed-seed','checkout','mode','stop'].includes(fault);
   assert.equal(report.active,preflight?null:ids[0]);
   assert.equal(fs.existsSync(stopped),!preflight);
   if(preflight)assert.deepEqual(fs.readdirSync(path.join(lab,ids[0])),[]);
   if(!single)assert.deepEqual(fs.readdirSync(path.join(lab,ids[1])),[]);
 }
});
