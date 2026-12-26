import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileEvidence} from '../scripts/local-preparation.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';
import {reviewMeasuredBatch} from '../scripts/Review-MeasuredBatch.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {property} from '../fixtures/property.mjs';

const fixtureBytes=Buffer.from('synthetic pinned fixture'),fixture=fileEvidence(fixtureBytes);
function prepare(t,id){
  const tmp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'batch-review-')));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const dir=path.join(tmp,'case');
  const plan=planMeasured({source:'synthetic batch',width:650,height:810,depth:390,
    runs:[{id:'one',width:650,levels:[{id:'cab',height:810,
      cabinet:{depthMm:390,panelThicknessMm:16,shelfCount:1}}]}]});
  const {recipe,compliance}=compileMeasuredDraftRecipe(plan,{projectId:'measured-'+id.repeat(32)});
  const m=prepareMeasuredDraftDirectory({outDir:dir,plan,recipe,compliance,fixtureBytes,expectedFixture:fixture});
  const write=(name,value)=>fs.writeFileSync(path.join(dir,name),typeof value==='string'?value:JSON.stringify(value));
  const inspect=()=>reviewMeasuredBatch([dir],{fixture}).results[0];
  return {dir,write,inspect,m,recipe};
}

test('failed batch shows changed panel fields without disclosing snapshot values',t=>{
  const a=prepare(t,'a');
  const snapshot=x=>({assemblies:[{panels:[{}, {name:'private'+x,curveVertices:[[0,x,0]]}]}]});
  a.write('failure.json',{snapshotMismatch:{before:snapshot(0),after:snapshot(1)}});
  assert.deepEqual(a.inspect(),{index:1,state:'failed',panelChanges:[
    {assembly:1,panel:2,fields:['name','curveVertices']}]});
});

test('batch preflight checks source and identity and never retries a consumed attempt',t=>{
  const a=prepare(t,'a'),b=prepare(t,'b'),dirs=[a.dir,b.dir];
  assert.equal(reviewMeasuredBatch(dirs,{fixture}).preflightOnly,true);
  assert.equal(reviewMeasuredBatch([a.dir,a.dir],{fixture}).preflightOnly,false);
  assert.equal(reviewMeasuredBatch(dirs).results[0].stage,'fixture');
  const source=fs.readFileSync(b.m.scriptPath,'utf8');
  b.write('Build-MeasuredDraft.js','\uFEFF'+source.replace(/\n/g,'\r\n'));
  assert.equal(b.inspect().state,'prepared');
  b.write('Build-MeasuredDraft.js',source+'\nthrow Error();');
  assert.equal(b.inspect().stage,'source');
  a.write('draft-attempted','1');
  const result=reviewMeasuredBatch(dirs,{fixture});
  assert.equal(result.retryAllowed,false);
  assert.deepEqual(result.results.map(r=>r.state),['uncertain','blocked']);
  assert.equal(fs.readFileSync(path.join(a.dir,'draft-attempted'),'utf8'),'1');
  a.write('FAILURE.JSON',{});
  assert.equal(a.inspect().state,'failed');
  assert.ok(!JSON.stringify(result).includes('batch-review-'));
});

test('standalone grant extraction accepts multiline JSON only in the trusted declaration',t=>{
  const {write,m,inspect}=prepare(t,'a');
  const source=fs.readFileSync(m.scriptPath,'utf8');
  const marker='const measuredDraftGrant = ';
  const start=source.indexOf(marker)+marker.length;
  const end=source.indexOf('; // BAZIS_MEASURED_DRAFT_GRANT',start);
  const grant=JSON.parse(source.slice(start,end));
  const render=data=>source.slice(0,start)+data+source.slice(end);
  const formatted=render(JSON.stringify(grant,null,2));
  write('Build-MeasuredDraft.js',formatted);
  assert.equal(inspect().state,'prepared');
  property('formatted-standalone-grant',4,({pick,int})=>{
    const data=JSON.stringify(grant,null,int(1,7)).replaceAll('\n',pick(['\n','\r\n']));
    write('Build-MeasuredDraft.js',pick(['','\uFEFF'])+render(data));
    assert.equal(inspect().state,'prepared');
  });
  for(const edited of [
    render('('+JSON.stringify(grant)+')'),
    render('{"x":globalThis.notJson}'),
    render(JSON.stringify({...grant,resident:true})),
    formatted+'\nconst measuredDraftGrant = {};',
    formatted.replace('MAX_TTL_MS = 8 *','MAX_TTL_MS = 9 *')
  ]){
    write('Build-MeasuredDraft.js',edited);
    assert.equal(inspect().stage,'source');
  }
});

test('batch collection verifies independent readback, both digests and required XML',t=>{
  const {dir,m,recipe,write,inspect}=prepare(t,'a');
  const model='synthetic model';
  write('draft-attempted','1');
  write('candidate.b3d',model);
  fs.mkdirSync(path.dirname(m.outputPath));
  fs.writeFileSync(m.outputPath,model);
  const receipt={schemaVersion:1,status:'MeasuredDraftReopened',projectId:recipe.projectId,
    outputPath:m.outputPath,file:fileEvidence(Buffer.from(model)),totals:recipe.totals,
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published'].map(
      (phase,i)=>({phase,mode:i?'check':'allObjects',verified:true})),
    anchorRestored:true,inspection:exactSnapshotFromRecipe(recipe),
    engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false};
  write('receipt.json',receipt);
  assert.equal(inspect().state,'reopened');
  assert.equal(reviewMeasuredBatch([dir],{fixture,requireXml:true}).results[0].state,'missing-xml');
  write('candidate.b3d',model+'x');
  assert.equal(inspect().stage,'publication');
  write('candidate.b3d',model);
  fs.writeFileSync(m.outputPath,model+'x');
  assert.equal(inspect().stage,'publication');
  fs.writeFileSync(m.outputPath,model);
  const bad=structuredClone(receipt);
  bad.inspection.assemblies[0].panels[0].boundsMinMm[1]+=1;
  write('receipt.json',bad);
  assert.equal(inspect().stage,'readback');
  write('receipt.json',receipt);
  write('invalid.xml','<invalid>');
  assert.equal(inspect().stage,'xml');
});
