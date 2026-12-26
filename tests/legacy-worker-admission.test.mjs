import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {runPowerShell} from '../fixtures/powershell-batch.mjs';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {property} from '../fixtures/property.mjs';
import {localProjectLibrary} from '../scripts/local-project-definition.mjs';
import {fileEvidence} from '../scripts/local-preparation.mjs';

const scripts=fileURLToPath(new URL('../scripts/',import.meta.url));
const write=(filename,data)=>fs.writeFileSync(filename,JSON.stringify(data));
const windows={skip:process.platform!=='win32'};

function labFixture(t){
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),'bazis-admission-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const lab=path.join(root,'BazisMcpLab');
  fs.mkdirSync(lab);
  return {root,lab,env:{...process.env,LOCALAPPDATA:root}};
}

function seed(lab,family,index){
  const dir=path.join(lab,family+'-'+index.toString(16).padStart(32,'0'));
  fs.mkdirSync(path.join(dir,'export'),{recursive:true});
  const output=path.join(dir,'export','result.b3d'),bytes=Buffer.from('synthetic '+family+index);
  const file=fileEvidence(bytes),carcassSizeMm=[800,760,500];
  const inspection={fixtureFree:true,positionsVerified:true,carcassSizeMm,elastic:[true,true],
    runnerHolesMatched:true,joineryHolesMatched:true};
  fs.writeFileSync(output,bytes);
  write(path.join(dir,'session.json'),{RunDirectory:dir,OutputPath:output});
  write(path.join(dir,'plan.json'),{carcassSizeMm});
  write(path.join(dir,'build-result.json'),{status:'saved-draft',file,inspection,
    buildMethod:family==='hinged'?'native-elastic-hinged':'native-elastic-template'});
  write(path.join(dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file,inspection});
  const jobs=path.join(lab,'movento-worker-'+'a'.repeat(32),'jobs'),jobId='job-'+index;
  fs.mkdirSync(jobs,{recursive:true});
  const record=(suffix,data,id=jobId)=>write(path.join(jobs,id+'.'+suffix+'.json'),data);
  const verified={jobId,state:'verified',...file,diagnostic:null,fixtureFree:true,positionsVerified:true,
    outputRelativePath:path.basename(dir)+'/export/result.b3d'};
  return {dir,file,record,verified};
}

test('hinged and MOVENTO preparers quarantine failed jobs even after native reopen',windows,t=>{
  const {root,lab,env}=labFixture(t),report=path.join(root,'reference.json');
  // This invalid reference is the next gate, so no successful path can create a worker.
  write(report,{});
  for(const [index,family] of ['hinged','movento'].entries()){
    const {dir,record,verified}=seed(lab,family,index);
    const args=family==='hinged'?['Prepare-HingedSeed.mjs',report,dir]:['Prepare-MoventoBatch.mjs',report,dir,root];
    const checkGate=reason=>{
      const result=spawnSync(process.execPath,[path.join(scripts,args[0]),...args.slice(1),'--authorize','--authorize-save','450,420'],
        {env,encoding:'utf8',timeout:10000});
      assert.ifError(result.error);
      assert.equal(result.status,1);
      assert.match(result.stderr,reason);
    };
    checkGate(/Expected complete native reference/);
    record('location',{directory:dir});
    checkGate(/\.verified\.json/);
    record('verified',verified);
    checkGate(/Expected complete native reference/);
    record('failed',{state:'failed'});
    checkGate(/Component worker job failed/);
  }
});

test('seed reuse requires unambiguous and matching durable worker evidence',t=>{
  const {lab}=labFixture(t);
  let index=0;
  function exercise(family,change){
    const {dir,file,record,verified}=seed(lab,family,++index);
    if(change!=='standalone')record('location',{directory:dir});
    if(change==='failed')record('failed',{state:'failed'});
    if(change==='ambiguous')record('location',{directory:dir},'second-'+index);
    if(change==='local')write(path.join(dir,'hinged-failure.json'),{});
    if(change!=='standalone'&&change!=='missing'){
      const bad={state:'running',jobId:'wrong',bytes:file.bytes+1,sha256:'0'.repeat(64),diagnostic:'incomplete',
        outputRelativePath:'another/export/result.b3d',fixtureFree:false,positionsVerified:false};
      record('verified',Object.hasOwn(bad,change)?{...verified,[change]:bad[change]}:verified);
    }
    const read=()=>localProjectLibrary(lab).verifySeedEvidence(dir,file);
    if(change==='standalone')assert.equal(read(),'historical-native-reload');
    else if(change==='valid')assert.equal(read(),'worker-verified-record');
    else assert.throws(read);
  }
  for(const change of ['failed','missing','ambiguous','bytes','sha256','local','valid','standalone'])exercise('hinged',change);
  property('worker-seed-trust',24,r=>exercise(r.pick(['hinged','movento']),r.pick([
    'standalone','valid','failed','missing','ambiguous','state','jobId','bytes','sha256','diagnostic','outputRelativePath',
    'fixtureFree','positionsVerified','local'
  ])));
});

async function runOperator(t,cases,body){
  const {root}=labFixture(t);
  for(const name of ['MoventoAcceptance.ps1','MoventoBatch.ps1','operator-common.ps1'])
    fs.copyFileSync(path.join(scripts,name),path.join(root,name));
  // No build, token, launch, clipboard or resident session is available to these scripts.
  fs.appendFileSync(path.join(root,'operator-common.ps1'),"\nfunction Initialize-ProductWorker {throw 'Unexpected preparation'}\n");
  write(path.join(root,'cases.json'),cases);
  const setup=`
    $ErrorActionPreference='Stop'
    $lab=Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
    $batch=Join-Path $env:LOCALAPPDATA 'MoventoBatch.ps1'
    . (Join-Path $env:LOCALAPPDATA 'operator-common.ps1')
    $cases=Read-Json (Join-Path $env:LOCALAPPDATA 'cases.json')
    function Start-Process {throw 'Unexpected launch'}
    function node {throw 'Unexpected dispatch'}
    function Set-Clipboard {throw 'Unexpected clipboard'}
    function Expect-Rejection([scriptblock]$command,[string]$reason){
      try{& $command}catch{if($_.Exception.Message -notmatch $reason){throw};return}
      throw "Expected rejection $reason"
    }
  `;
  await runPowerShell(setup+body,{env:{LOCALAPPDATA:root},cwd:root,timeout:15000});
}

test('explicit project inputs cannot fall through to a different worker route',windows,async t=>{
  const cases=[{action:'Run',arg:'ProjectDefinition',worker:true}];
  property('project-route-intent',24,r=>cases.push({action:r.pick(['Prepare','Run','Host','Script']),
    arg:r.pick(['ProjectDefinition','HingedDirectory','MoventoDirectory']),
    family:r.pick(['movento','hinged']),worker:r.pick([false,true])}));
  await runOperator(t,cases,`
    foreach($c in $cases){
      $params=@{Action=$c.action;Worker=$c.worker;HostDirectory=$lab;Launch=$true}
      if($c.family){$params.Family=$c.family}
      $params[$c.arg]='selected'
      Expect-Rejection {& $batch @params} 'Project inputs require'
    }
    Expect-Rejection {& $batch -Action Run -Worker -Family project -ProjectDefinition 'missing'} 'existing definition file'
    Expect-Rejection {& $batch -Action Prepare -Worker -Family project -ProjectDefinition 'a' -MoventoDirectory 'b'} 'either ProjectDefinition'
  `);
});

test('resident host selection ignores busy and revoked hosts before preparing workers',windows,async t=>{
  const cases=['request.json','batch-stopped.json','host-stopped.json','stop.json'].map(marker=>[marker]);
  property('resident-owner-selection',16,r=>cases.push(r.shuffle(['request.json','batch-stopped.json','stop.json','host-stopped.json']).slice(0,r.int(1,4))));
  await runOperator(t,cases,`
    $ready=Join-Path $lab ('host-'+('a'*32))
    $blocked=Join-Path $lab ('host-'+('b'*32))
    foreach($dir in $ready,$blocked){
      [void](New-Item -ItemType Directory -Path $dir)
      '{"revision":"same"}' | Set-Content -LiteralPath (Join-Path $dir 'host-ready.json')
    }
    (Get-Item -LiteralPath $ready).CreationTime=[datetime]::Now.AddMinutes(-5)
    foreach($markers in $cases){
      foreach($name in $markers){'{}'|Set-Content -LiteralPath (Join-Path $blocked $name)}
      if((Get-ReadyResidentHost $lab 'same') -ne $ready){throw 'Wrong host selected'}
      Expect-Rejection {& $batch -Action Run -Worker -Family project -HostDirectory $blocked} 'busy or stopped'
      foreach($name in $markers){Remove-Item -LiteralPath (Join-Path $blocked $name)}
    }
    if((Get-ReadyResidentHost $lab 'same') -ne $blocked){throw 'Idle host not selected'}
    '{"revision":"same","anchorMode":"empty-seed"}' | Set-Content -LiteralPath (Join-Path $blocked 'host-ready.json')
    if((Get-ReadyResidentHost $lab 'same') -ne $ready){throw 'Selected a measured-only host'}
    Expect-Rejection {& $batch -Action Run -Worker -Family project -HostDirectory $blocked} 'busy or stopped'
  `);
});

test('MOVENTO module discovery excludes newer batches and workers and reports absent standalone commands',windows,async t=>{
  const cases=['worker-'+'a'.repeat(32),'batch-'+'b'.repeat(32)];
  property('movento-module-selection',12,r=>cases.push(r.pick(['batch-','worker-','other-'])+String(r.int(1,9)).repeat(32)));
  await runOperator(t,cases,`
    $dir=Join-Path $lab ('movento-'+('c'*32))
    [void](New-Item -ItemType Directory -Path $dir)
    $session=@{RunDirectory=$dir;ModelPath=(Join-Path $dir 'model.b3d');ScriptPath=(Join-Path $dir 'build-movento.js');
      OutputPath=(Join-Path $dir 'export/result.b3d');VerifierPath=(Join-Path $dir 'verify-movento.js')}
    $session | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $dir 'session.json')
    (Get-Item -LiteralPath $dir).CreationTime=[datetime]::Now.AddMinutes(-5)
    foreach($name in $cases){
      $decoy=Join-Path $lab ('movento-'+$name)
      [void](New-Item -ItemType Directory -Path $decoy -Force)
      '{}'|Set-Content -LiteralPath (Join-Path $decoy 'session.json')
    }
    $accept=Join-Path $env:LOCALAPPDATA 'MoventoAcceptance.ps1'
    Expect-Rejection {& $accept -Action Script} 'No standalone build script'
    Expect-Rejection {& $accept -Action Script -RunDirectory $decoy} 'Wrong module directory'
  `);
});
