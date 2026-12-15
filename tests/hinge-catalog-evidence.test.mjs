import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {readHingeCatalog,verifyHingeCalibrationReport} from '../scripts/hinge-catalog-evidence.mjs';
import {fileEvidence} from '../scripts/local-preparation.mjs';
const report=filename=>({status:'committed-in-memory',sourceUnchanged:true,newCalculatedHoles:20,oldCalculatedHoles:16,
 selected:{filename,datumMode:2},mounts:Array.from({length:4},()=>({transferGeometryPreserved:true,transferHolesPreserved:true,
  newObjects:[{name:'Blum 71B3550'},{name:'Blum 173L6100'}]}))});
test('explicit calibrated hinge report rejects missing native transfer or article evidence',()=>{
 const r=report('C:\\Private\\Calibrated.fr3d');
 assert.equal(verifyHingeCalibrationReport(r),r.selected.filename);
 for(const change of [
  r=>{r.status='failed';},r=>{r.sourceUnchanged=false;},r=>{r.selected.datumMode=3;},
  r=>{r.mounts[0].transferGeometryPreserved=false;},r=>{r.mounts[2].transferHolesPreserved=false;},
  r=>{r.mounts[1].newObjects[0].name='Different hinge';},r=>{r.mounts.pop();},r=>{r.selected.filename='';}
 ]){
  const x=structuredClone(r);change(x);assert.throws(()=>verifyHingeCalibrationReport(x));
 }
});
test('local hinge catalog admission pins exact explicit report and current file bytes',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bazis-hinge-pin-'));
 try{
  const lab=path.join(tmp,'BazisMcpLab'),dir=path.join(lab,'hardware-'+'a'.repeat(32)),f=path.join(dir,'hardware-result.json'),
   catalog=path.join(tmp,'Calibrated.fr3d'),bytes=Buffer.from('synthetic calibrated catalog');
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(catalog,bytes);
  const r=report(catalog);fs.writeFileSync(f,JSON.stringify(r));
  const result=readHingeCatalog(lab,f);
  assert.deepEqual(result.file,fileEvidence(bytes));
  assert.deepEqual(result.reportFile,fileEvidence(Buffer.from(JSON.stringify(r,null,2))));
  assert.equal(result.datumMode,2);assert.equal(result.filename,catalog);
  assert.throws(()=>readHingeCatalog(lab,path.join(tmp,'hardware-result.json')));
  fs.unlinkSync(catalog);assert.throws(()=>readHingeCatalog(lab,f));
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
