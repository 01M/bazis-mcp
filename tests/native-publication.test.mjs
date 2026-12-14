import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
const source=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
const sandbox={require:n=>n==='fs'?fs:n==='path'?{win32:path}:null};
vm.runInNewContext(source.slice(0,source.lastIndexOf('(() => {')),sandbox);
function fixture(fault){
 const dir=fs.mkdtempSync(path.join(tmpdir(),'bazis-publication-')),candidate=path.join(dir,'candidate.b3d'),output=path.join(dir,'export','result.b3d'),
   data=Buffer.from('synthetic native geometry'),file={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')},events=[];
 fs.writeFileSync(candidate,data);
 const io={canonical:()=>{},bytes(f,e){
   const b=fs.readFileSync(f);assert.equal(fs.statSync(f).nlink,1);assert.equal(b.length,e.bytes);
   assert.equal(createHash('sha256').update(b).digest('hex'),e.sha256);return b;
 },reopen(f){events.push('reopen:'+path.basename(f));if(f===candidate)assert.equal(fs.existsSync(output),false);
   if(fault===path.basename(f))throw Error('native reload failed');return {panels:2};},
 complete(actual){if(fault==='report')throw Error('report write failed');return actual;},
 recover(){events.push('recover');return {status:'verified'};}};
 return {candidate,output,file,events,run:()=>sandbox.nativeCandidatePublication(candidate,output,file,io),
   close:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
test('candidate publication opens and validates both documents in order without changing candidate bytes',()=>{
 const f=fixture();try{
   assert.equal(f.run().panels,2);assert.deepEqual(f.events,['reopen:candidate.b3d','reopen:result.b3d']);
   assert.deepEqual(fs.readFileSync(f.output),fs.readFileSync(f.candidate));
 }finally{f.close();}
});
test('candidate and published reload failures recover, retain candidate and leave no accepted file',()=>{
 for(const fault of ['candidate.b3d','result.b3d','report']){
   const f=fixture(fault);try{
     assert.throws(f.run,e=>e.recovery.status==='verified'&&e.publication===(fault==='candidate.b3d'?'not-published':'unverified-output-removed'));
     assert.equal(fs.existsSync(f.output),false);assert.equal(fs.existsSync(f.candidate),true);
     assert.equal(f.events.at(-1),'recover');
   }finally{f.close();}
 }
});
test('exclusive publication never replaces a pre-existing output',()=>{
 const f=fixture();try{
   fs.mkdirSync(path.dirname(f.output));fs.writeFileSync(f.output,'existing output');
   assert.throws(f.run);assert.equal(fs.readFileSync(f.output,'utf8'),'existing output');
 }finally{f.close();}
});

test('property: arbitrary pre-existing output bytes survive a rejected publication unchanged',()=>{
  property('publication-exclusive',24,r=>{
    const f=fixture();try{
      const data=Buffer.from(Array.from({length:r.int(5,128)},()=>r.int(0,255)));
      fs.mkdirSync(path.dirname(f.output));fs.writeFileSync(f.output,data);
      assert.throws(f.run);assert.deepEqual(fs.readFileSync(f.output),data);
      assert.equal(fs.existsSync(f.candidate),true);
    }finally{f.close();}
  });
});
