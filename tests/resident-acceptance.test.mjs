import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {property} from '../fixtures/property.mjs';
import {acceptanceArgs,privateDirectory,calibrationRows,checkBatchEvidence,operatorCommands}
  from '../scripts/resident-acceptance.mjs';
import {readResidentAnchor} from '../scripts/Prepare-ResidentHost.mjs';
import {fileEvidence,write} from '../scripts/local-preparation.mjs';

const revision='b'.repeat(40);
const flags={engineeringApproved:false,productionApproved:false,attachmentVerified:false,
  manufacturingBlankSizesVerified:false};
const scenarios=['built-in','resize-sections','resize-350','corner-left','corner-right'];
function fixture() {
  const rows=scenarios.map((id,i)=>({id,manifest:{...flags,resident:true,revision,
    projectId:'measured-'+String(i).repeat(32),ok:true,materialCatalogVerified:true,
    complianceOverride:false,partialAccepted:false},
    calibration:[{side:['left','right','top','bottom','left'][i]}]}));
  const results=rows.map((_,i)=>({index:i+1,state:'prepared',artifactState:'prepared',
    residentState:'prepared',secondsRemaining:120}));
  return {rows,host:{Revision:revision,LaunchEmptyAuthorized:false},
    review:{...flags,allReopened:false,preflightOnly:true,retryAllowed:false,results}};
}
const admit=({host,rows,review})=>checkBatchEvidence(revision,host,rows,review);

test('acceptance refuses stale, consumed, partial or approved members and missing case coverage',()=>{
  assert.deepEqual(admit(fixture()),fixture().rows.map(r=>r.manifest.projectId));
  for (const edit of [
    f=>f.host.Revision='c'.repeat(40),f=>f.host.LaunchEmptyAuthorized=true,
    f=>f.review.retryAllowed=true,f=>f.review.results.pop(),f=>f.review.preflightOnly=false,
    f=>f.rows[2].id='other',f=>f.rows[3].id='other',f=>f.rows[3].calibration=[],
    f=>f.rows[1].manifest.projectId=f.rows[0].manifest.projectId,
    f=>f.rows[0].manifest.projectId='movento-worker-'+'a'.repeat(32)
  ]) {
    const f=fixture(); edit(f); assert.throws(()=>admit(f));
  }
  property('grouped-preflight',16,({int,pick})=>{
    const i=int(0,4);
    for (const changes of [{revision:'a'.repeat(40)},{ok:false},{complianceOverride:true},
      {partialAccepted:true},{materialCatalogVerified:false},{resident:false},
      ...Object.keys(flags).map(k=>({[k]:pick([true,null,undefined])}))]) {
      const f=fixture(); Object.assign(f.rows[i].manifest,changes); assert.throws(()=>admit(f));
    }
    for (const changes of [{state:'expired'},{artifactState:'failed'},{residentState:'uncertain'},
      {secondsRemaining:0},{index:i+2}]) {
      const f=fixture(); Object.assign(f.review.results[i],changes); assert.throws(()=>admit(f));
    }
  });
});

test('acceptance calibration uses the observed local axes and leaves XML slots unassigned',()=>{
  for (const index of [0,2]) for (const axis of ['localX','localY']) for (const sign of [-1,1]) {
    const panel={identity:'single',panelId:'bottom',localX:[0,0,0],localY:[0,0,0],bands:[{edge:'front'}]};
    panel[axis][index]=sign;
    for (const positive of [true,false]) {
      const facing=(positive?'+':'-')+(index?'Z':'X'),high=positive===(sign>0);
      const recipe={assemblies:[{frontFacing:facing,panels:[panel]}]};
      const side=axis==='localX'?(high?'right':'left'):(high?'top':'bottom');
      assert.deepEqual(calibrationRows(recipe),[{identity:'single',facing,side,slot:null}]);
      panel.bands.push({edge:'front'}); assert.throws(()=>calibrationRows(recipe)); panel.bands.pop();
    }
  }
});

test('grouped preparation demands explicit paths, separate dry run and quoted strict review',t=>{
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"group's lab ")));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const anchor=path.join(root,'movento-'+'a'.repeat(32));
  const args=['--authorize','--anchor',anchor,'--inputs',root];
  assert.deepEqual(acceptanceArgs(args),{dryRun:false,anchor,inputs:root});
  const seed=path.join(root,'empty.b3d'),emptyArgs=['--authorize','--empty-seed',seed,'--inputs',root];
  assert.deepEqual(acceptanceArgs(emptyArgs),{dryRun:false,emptySeed:seed,inputs:root});
  for(const mixed of [[...emptyArgs,'--anchor',anchor],[...emptyArgs,'--fixture',seed],emptyArgs.slice(1)])
    assert.throws(()=>acceptanceArgs(mixed));
  assert.deepEqual(acceptanceArgs(['--dry-run']),{dryRun:true});
  for (const bad of [[],args.slice(1),['--dry-run',...args],['--dry-run','--authorize'],
    ['--dry-run',...args.slice(1)],[...args,'--launch-empty'],args.with(2,'relative'),args.with(4,'relative')])
    assert.throws(()=>acceptanceArgs(bad));
  const host=path.join(root,'host-'+'d'.repeat(32)),ids=admit(fixture());
  const commands=operatorCommands(host,ids),quote=p=>"'"+p.replaceAll("'","''")+"'";
  assert.equal(commands.run,'node scripts/Run-ResidentBatch.mjs '+quote(host)+' '+ids.join(' '));
  assert.equal(commands.review,'node scripts/Review-MeasuredBatch.mjs '+
    ids.map(id=>quote(path.join(root,id))).join(' ')+' --require-xml --strict-zero-width');
  assert.equal(privateDirectory(root),root);
  fs.mkdirSync(path.join(root,'.git'));
  fs.mkdirSync(anchor);
  assert.throws(()=>privateDirectory(anchor),/outside Git/);
});

test('the selected anchor cannot fall through to an eligible neighbour',t=>{
  const lab=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),'group-anchor-')));
  t.after(()=>fs.rmSync(lab,{recursive:true,force:true}));
  const run=path.join(lab,'movento-'+'1'.repeat(32)),data=Buffer.from('BZ85 synthetic anchor');
  fs.mkdirSync(path.join(run,'export'),{recursive:true});
  const model=path.join(run,'export','result.b3d');
  fs.writeFileSync(model,data);
  const evidence={file:fileEvidence(data),inspection:{fixtureFree:true,positionsVerified:true,
    panels:2,joineryHoles:[{}],runnerHoles:[{}]}};
  write(path.join(run,'plan.json'),{carcassSizeMm:[600,800,480],walls:[{}],drawer:{panels:[{}]},
    expectedJoineryHoles:[{}],expectedRunnerHoles:[{}]});
  write(path.join(run,'build-result.json'),{...evidence,status:'saved-draft',buildMethod:'native-elastic-template'});
  write(path.join(run,'reopen-result.json'),{...evidence,status:'reopened-draft',method:'native-reload'});
  assert.deepEqual(readResidentAnchor(lab,run),data);
  assert.throws(()=>readResidentAnchor(lab,path.join(lab,'movento-'+'2'.repeat(32))));
  fs.appendFileSync(model,'changed');
  assert.throws(()=>readResidentAnchor(lab,run));
});
