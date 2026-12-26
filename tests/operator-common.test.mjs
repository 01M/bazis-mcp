import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runPowerShell} from '../fixtures/powershell-batch.mjs';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const helper=fileURLToPath(new URL('../scripts/operator-common.ps1',import.meta.url));
test('operator helper and dependent PowerShell commands parse; selection respects manifest, hash and invariant decimals',{skip:process.platform!=='win32'},async()=>{
 const quote=s=>"'"+s.replaceAll("'","''")+"'";
 const files=['MoventoAcceptance.ps1','MoventoBatch.ps1','FurnitureAcceptance.ps1','OrderReference.ps1','Get-CabinetAcceptance.ps1'].map(n=>fileURLToPath(new URL('../scripts/'+n,import.meta.url)));
 const ps=String.raw`
$ErrorActionPreference='Stop'
foreach($f in @(`+files.map(quote).join(',')+String.raw`)){
  $tokens=$null;$errors=$null
  [void][System.Management.Automation.Language.Parser]::ParseFile($f,[ref]$tokens,[ref]$errors)
  if($errors.Count){throw ($errors|Out-String)}
}
. `+quote(helper)+String.raw`
$lab=Join-Path ([IO.Path]::GetTempPath()) ('bazis-operator-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $lab)
try{
  foreach($n in 'reference-a','reference-b','reference-c','movento-worker-a','movento-worker-b'){
    [void](New-Item -ItemType Directory (Join-Path $lab $n))
  }
  $a=Join-Path $lab 'reference-a/reference.json'
  $b=Join-Path $lab 'reference-b/reference.json'
  '{"source":{"sha256":"a"}}' | Set-Content -LiteralPath $a
  '{"source":{"sha256":"b"}}' | Set-Content -LiteralPath $b
  (Get-Item $a).LastWriteTime=[datetime]::Now.AddMinutes(-1)
  if((Get-LatestReference $lab).FullName -ne $b){throw 'latest reference'}
  if((Get-LatestReference $lab 'a').FullName -ne $a){throw 'hash selection'}
  if(@(Get-LatestReference $lab 'missing-hash').Count -ne 0){throw 'missing hash must return no reference'}
  '{}'|Set-Content (Join-Path $lab 'movento-worker-a/session.json')
  if((Get-LatestRun $lab 'movento-worker-') -ne (Join-Path $lab 'movento-worker-a')){throw 'manifest selection'}
  if($null -ne (Read-Report $lab 'missing.json')){throw 'missing report'}
  if((Read-Report (Join-Path $lab 'reference-a') 'reference.json').source.sha256 -ne 'a'){throw 'report'}
  [System.Threading.Thread]::CurrentThread.CurrentCulture=[cultureinfo]'ru-RU'
  if((ConvertTo-DimensionCsv @(760.5,340)) -cne '760.5,340'){throw 'decimal formatting'}
  Write-Output 'operator-helpers-ok'
}finally{Remove-Item -LiteralPath $lab -Recurse -Force}
`;
 const r=await runPowerShell(ps);
 assert.match(r.stdout,/operator-helpers-ok/);
});

test('dedicated native launcher uses only the verified script argument and refuses existing processes or modified code',{skip:process.platform!=='win32'},async()=>{
 const quote=s=>"'"+s.replaceAll("'","''")+"'";
 const ps=String.raw`
$ErrorActionPreference='Stop'
. `+quote(helper)+String.raw`
$lab=Join-Path ([IO.Path]::GetTempPath()) ('bazis-launch-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $lab)
try{
 $exe=Join-Path $lab 'SyntheticBazis.exe';$script=Join-Path $lab 'host.js'
 'not executable'|Set-Content -LiteralPath $exe
 'trusted host'|Set-Content -LiteralPath $script
 $session=[pscustomobject]@{LaunchEmptyAuthorized=$true;ScriptPath=$script;ScriptSha256=(Get-FileHash $script).Hash;RunDirectory=$lab;Revision='a'}
 $script:launches=0;$script:running=$true
 function Get-Process {param($Name,$ErrorAction) if($script:running){[pscustomobject]@{Id=1}}}
 function Start-Process {param($FilePath,$ArgumentList,$WorkingDirectory,[switch]$PassThru)
   if($FilePath -ne $exe -or $ArgumentList -cne ('"'+$session.ScriptPath+'"') -or !$PassThru){throw 'unexpected launch arguments'}
   $script:launches++
   '{"revision":"a"}'|Set-Content (Join-Path $lab 'host-ready.json')
   $obj=[pscustomobject]@{HasExited=$false}
   $obj|Add-Member -MemberType ScriptMethod -Name Refresh -Value {}
   return $obj
 }
 try{Start-PrivateBazisHost $session $exe;throw 'running accepted'}catch{if($_.Exception.Message -notmatch 'already running'){throw}}
 if($script:launches){throw 'launched over existing process'}
 $script:running=$false
 Start-PrivateBazisHost $session $exe
 if($script:launches -ne 1){throw 'not launched exactly once'}
 Remove-Item (Join-Path $lab 'host-ready.json')
 'changed'|Set-Content -LiteralPath $session.ScriptPath
 try{Start-PrivateBazisHost $session $exe;throw 'changed accepted'}catch{if($_.Exception.Message -notmatch 'evidence differs'){throw}}
 if($script:launches -ne 1){throw 'changed code launched'}
 'native-launch-gate-ok'
}finally{Remove-Item -LiteralPath $lab -Recurse -Force}
`;
 const r=await runPowerShell(ps);
 assert.match(r.stdout,/native-launch-gate-ok/);
});

test('Run without a ready host requires explicit experimental startup authorization',{skip:process.platform!=='win32'},async()=>{
 const script=fileURLToPath(new URL('../scripts/MoventoBatch.ps1',import.meta.url));
 const ps=String.raw`
$ErrorActionPreference='Stop'
$root=Join-Path ([IO.Path]::GetTempPath()) ('bazis-nohost-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $root)
$env:LOCALAPPDATA=$root
try {
    try { & '`+script.replaceAll("'","''")+String.raw`' -Action Run -Worker -Family hinged; throw 'Unexpected success' }
    catch { if($_.Exception.Message -notmatch 'No ready same-revision resident host'){throw} }
    if(Test-Path (Join-Path $root 'BazisMcpLab')){throw 'Unexpected preparation effects'}
    'explicit-startup-gate-ok'
} finally { Remove-Item -LiteralPath $root -Recurse -Force }
`;
 const r=await runPowerShell(ps);
 assert.match(r.stdout,/explicit-startup-gate-ok/);
});

test('property: generated dimension vectors serialize identically under operator locales',{skip:process.platform!=='win32'},async()=>{
 const cases=[];
 property('operator-invariant-decimals',48,r=>{
   const values=Array.from({length:r.int(1,6)},()=>r.int(1,30000)/10);
   cases.push({values,expected:values.join(','),culture:r.pick(['ru-RU','en-US','de-DE','fr-FR'])});
 });
 const data=Buffer.from(JSON.stringify(cases),'utf8').toString('base64'),quote=s=>"'"+s.replaceAll("'","''")+"'";
 const ps="$ErrorActionPreference='Stop'\n. "+quote(helper)+"\n"+
   "$cases=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('"+data+"'))|ConvertFrom-Json\n"+
   "foreach($c in $cases){[System.Threading.Thread]::CurrentThread.CurrentCulture=[cultureinfo]$c.culture;if((ConvertTo-DimensionCsv $c.values) -cne $c.expected){throw 'Generated invariant decimal mismatch'}}\n"+
   "'property-decimals-ok'";
 const result=await runPowerShell(ps);
 assert.match(result.stdout,/property-decimals-ok/);
});

test('property: report and ready-host selection respect exact revision, evidence and recency',{skip:process.platform!=='win32'},async()=>{
 const cases=[];
 property('operator-selection',12,r=>{
   const rows=Array.from({length:6},(_,i)=>({id:String(i+1).repeat(32),rank:i,hash:r.pick(['a','b','c']),
     revision:r.pick(['r1','r2']),report:r.pick([true,false]),ready:r.pick([true,false]),stopped:r.pick([true,false]),empty:r.pick([true,false])}));
   const eligible=rows.filter(x=>x.report),hosts=rows.filter(x=>x.ready&&!x.stopped&&!x.empty&&x.revision==='r1');
   cases.push({rows,latest:eligible.at(-1)?.id??'',hashed:eligible.filter(x=>x.hash==='b').at(-1)?.id??'',host:hosts.at(-1)?.id??''});
 });
 const data=Buffer.from(JSON.stringify(cases)).toString('base64'),quote=s=>"'"+s.replaceAll("'","''")+"'";
 const ps=String.raw`
$ErrorActionPreference='Stop'
. `+quote(helper)+String.raw`
$cases=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('`+data+String.raw`'))|ConvertFrom-Json
$lab=Join-Path ([IO.Path]::GetTempPath()) ('bazis-property-selection-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $lab)
# Use the filesystem spelling of the sandbox root for the exact path comparisons below.
$lab=(Get-Item -LiteralPath $lab).FullName
try{
 $i=0
 foreach($c in $cases){
   $root=Join-Path $lab ([string]$i);$i++
   [void](New-Item -ItemType Directory $root)
   foreach($row in $c.rows){
     $ref=Join-Path $root ('reference-'+$row.id)
     $hostDir=Join-Path $root ('host-'+$row.id)
     [void](New-Item -ItemType Directory $ref)
     [void](New-Item -ItemType Directory $hostDir)
     $stamp=[datetime]::UtcNow.AddDays(-1).AddMinutes($row.rank)
     if($row.report){
       $p=Join-Path $ref 'reference.json'
       @{source=@{sha256=$row.hash}}|ConvertTo-Json -Compress|Set-Content -LiteralPath $p
       (Get-Item -LiteralPath $p).LastWriteTimeUtc=$stamp
     }
     if($row.ready){
       $ready=@{revision=$row.revision}
       if($row.empty){$ready.anchorMode='empty-seed'}
       $ready|ConvertTo-Json -Compress|Set-Content -LiteralPath (Join-Path $hostDir 'host-ready.json')
     }
     if($row.stopped){'{}'|Set-Content -LiteralPath (Join-Path $hostDir 'host-stopped.json')}
     (Get-Item -LiteralPath $hostDir).CreationTimeUtc=$stamp
   }
   # Compare result cardinality before accessing any FileInfo properties.
   # Empty pipeline results must not be coerced into a path string.
   $actual=@(Get-LatestReference $root)
   $hashed=@(Get-LatestReference $root 'b')
   $hostPath=@(Get-ReadyResidentHost $root 'r1')
   $expected=@(if($c.latest){Join-Path (Join-Path $root ('reference-'+$c.latest)) 'reference.json'})
   $expectedHash=@(if($c.hashed){Join-Path (Join-Path $root ('reference-'+$c.hashed)) 'reference.json'})
   $expectedHost=@(if($c.host){Join-Path $root ('host-'+$c.host)})
   $observed=@(
     @{name='latest-reference';actual=@($actual | ForEach-Object {$_.FullName});expected=$expected},
     @{name='hash-reference';actual=@($hashed | ForEach-Object {$_.FullName});expected=$expectedHash},
     @{name='ready-host';actual=$hostPath;expected=$expectedHost}
   )
   foreach($selection in $observed){
     if($selection.actual.Count -ne $selection.expected.Count -or
       ($selection.expected.Count -eq 1 -and $selection.actual[0] -cne $selection.expected[0])){
       $detail=@{case=($i-1);selection=$selection.name;actual=$selection.actual;expected=$selection.expected;fixture=$c}|ConvertTo-Json -Depth 8 -Compress
       throw "Selection property failed: $detail"
     }
   }
 }
 'property-selection-ok'
}finally{Remove-Item -LiteralPath $lab -Recurse -Force}
`;
 const result=await runPowerShell(ps);
 assert.match(result.stdout,/property-selection-ok/);
});

test('property: dedicated launcher requires all local startup preconditions before its single simulated launch',{skip:process.platform!=='win32'},async()=>{
 const cases=[];
 property('operator-launch-preconditions',24,r=>{
   const authorized=r.pick([true,false]),changed=r.pick([true,false]),running=r.pick([true,false]),alreadyReady=r.pick([true,false]);
   cases.push({authorized,changed,running,alreadyReady,expected:authorized&&!changed&&!running&&!alreadyReady});
 });
 // Include the positive path regardless of the generated sample.
 cases.push({authorized:true,changed:false,running:false,alreadyReady:false,expected:true});
 const data=Buffer.from(JSON.stringify(cases)).toString('base64'),quote=s=>"'"+s.replaceAll("'","''")+"'";
 const ps=String.raw`
$ErrorActionPreference='Stop'
. `+quote(helper)+String.raw`
$cases=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('`+data+String.raw`'))|ConvertFrom-Json
$lab=Join-Path ([IO.Path]::GetTempPath()) ('bazis-property-launch-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $lab)
function Get-Process {param($Name,$ErrorAction) if($script:running){[pscustomobject]@{Id=1}}}
function Start-Process {param($FilePath,$ArgumentList,$WorkingDirectory,[switch]$PassThru)
  if($FilePath -ne $script:exe -or $ArgumentList -cne ('"'+$script:session.ScriptPath+'"') -or !$PassThru){throw 'unexpected simulated launch arguments'}
  $script:launches++
  @{revision=$script:session.Revision}|ConvertTo-Json -Compress|Set-Content -LiteralPath (Join-Path $script:session.RunDirectory 'host-ready.json')
  $obj=[pscustomobject]@{HasExited=$false}
  $obj|Add-Member -MemberType ScriptMethod -Name Refresh -Value {}
  return $obj
}
try{
 $i=0
 foreach($c in $cases){
   $root=Join-Path $lab ([string]$i);$i++
   [void](New-Item -ItemType Directory $root)
   $script:exe=Join-Path $root 'SyntheticBazis.exe';$file=Join-Path $root 'host.js'
   'not executable'|Set-Content -LiteralPath $script:exe
   'trusted host'|Set-Content -LiteralPath $file
   $script:session=[pscustomobject]@{LaunchEmptyAuthorized=$c.authorized;ScriptPath=$file;ScriptSha256=(Get-FileHash $file).Hash;RunDirectory=$root;Revision='synthetic'}
   if($c.changed){'changed'|Set-Content -LiteralPath $file}
   if($c.alreadyReady){'{}'|Set-Content -LiteralPath (Join-Path $root 'host-ready.json')}
   $script:running=$c.running;$script:launches=0;$accepted=$false;$failure=''
   try{Start-PrivateBazisHost $script:session $script:exe;$accepted=$true}catch{$failure=$_.Exception.Message}
   $reason=if(!$c.authorized){'not prepared'}elseif($c.changed){'evidence differs'}elseif($c.running){'already running'}elseif($c.alreadyReady){'already attempted'}else{''}
   if($accepted -ne $c.expected -or $script:launches -ne [int]$c.expected -or (!$c.expected -and $failure -notmatch $reason)){throw "Launch property failed at case $($i-1): $failure"}
 }
 'property-launch-ok'
}finally{Remove-Item -LiteralPath $lab -Recurse -Force}
`;
 const result=await runPowerShell(ps);
 assert.match(result.stdout,/property-launch-ok/);
});

test('explicit section intent cannot silently fall back to mixed composition, including through recursive Run preparation',{skip:process.platform!=='win32'},async()=>{
 const quote=s=>"'"+s.replaceAll("'","''")+"'";
 const batch=fileURLToPath(new URL('../scripts/MoventoBatch.ps1',import.meta.url));
 const ps=String.raw`
$ErrorActionPreference='Stop'
$root=Join-Path ([IO.Path]::GetTempPath()) ('bazis-route-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory $root)
$env:LOCALAPPDATA=$root
Copy-Item -LiteralPath `+quote(batch)+String.raw` -Destination $root
Copy-Item -LiteralPath `+quote(helper)+String.raw` -Destination $root
# Use the actual command and helper, but stub the build and Node actions.
Add-Content -LiteralPath (Join-Path $root 'operator-common.ps1') 'function Initialize-ProductWorker([string]$ScriptsDirectory) {}'
$batch=Join-Path $root 'MoventoBatch.ps1'
$definition=Join-Path $root 'definition.json'
$global:routeTest=@{Calls=[System.Collections.Generic.List[string]]::new();Kind='correct';Version=4;Definition=$definition}
function node {
    $name=Split-Path -Leaf $args[0]
    $global:routeTest.Calls.Add($name)
    $global:LASTEXITCODE=0
    if($name -eq 'Run-ResidentSession.mjs'){return}
    if($name -ne 'Prepare-SectionDraftWorker.mjs'){throw 'Unexpected default composition preparation'}
    if($args[1] -cne '--authorize' -or $args[2] -cne '--authorize-save' -or $args[3] -cne $global:routeTest.Definition){
        throw 'Definition route arguments differ'
    }
    $ids=@('layout-a','layout-b')
    $version=$global:routeTest.Version
    if($global:routeTest.Kind -eq 'wrongVersion'){$version=1}
    $plans=@(foreach($id in $ids){@{projectId=$id;schemaVersion=$version;construction='shared-carcass-open-sections';jointPolicy='calibrated-dowel8x30-v1'}})
    $digest=(Get-FileHash -LiteralPath $global:routeTest.Definition).Hash
    if($global:routeTest.Kind -eq 'wrongHash'){$digest='wrong'}
    $construction=if($global:routeTest.Kind -eq 'wrongRoute'){'composition'}else{'shared-carcass-open-sections'}
    @{Mode='project';Construction=$construction;SectionDefinitionSha256=$digest;Layouts=$plans;ProjectIds=$ids;RunDirectory=$root}|ConvertTo-Json -Depth 10 -Compress
}
function Invoke-ExpectedFailure([scriptblock]$Command,[string]$Reason){
    $failed=$false
    try{& $Command}catch{if($_.Exception.Message -notmatch $Reason){throw};$failed=$true}
    if(!$failed){throw "Missing rejection: $Reason"}
}
try{
    $hostPath=Join-Path $root 'synthetic-host'
    foreach($bad in @($null,'','   ')){
        foreach($action in @('Run','Prepare')){
            Invoke-ExpectedFailure {& $batch -Action $action -Worker -Family project -SectionDraftDefinition $bad -HostDirectory $hostPath} 'explicitly supplied but is empty'
        }
        Invoke-ExpectedFailure {& $batch -Action Run -Worker -Family project -ProjectDefinition $bad -HostDirectory $hostPath} 'explicitly supplied but is empty'
    }
    Invoke-ExpectedFailure {& $batch -Action Run -Worker -Family project -SectionDraftDefinition $definition -HostDirectory $hostPath} 'existing definition file'
    if($global:routeTest.Calls.Count -ne 0){throw 'Preparation or controller ran for missing input'}
    foreach($version in @(1,2,3)){
        @{schemaVersion=$version;specs=@(@{widthMm=1000},@{widthMm=1400});jointPolicy='calibrated-dowel8x30-v1'}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $definition
        $global:routeTest.Version=$version+2
        foreach($kind in @('wrongRoute','wrongHash','wrongVersion','correct')){
            $global:routeTest.Calls.Clear();$global:routeTest.Kind=$kind
            if($kind -eq 'correct'){
                & $batch -Action Run -Worker -Family project -SectionDraftDefinition $definition -HostDirectory $hostPath
                if(($global:routeTest.Calls -join ',') -cne 'Prepare-SectionDraftWorker.mjs,Run-ResidentSession.mjs'){throw 'Valid section route did not reach controller exactly once'}
            }else{
                Invoke-ExpectedFailure {& $batch -Action Run -Worker -Family project -SectionDraftDefinition $definition -HostDirectory $hostPath} 'Prepared worker route'
                if(($global:routeTest.Calls -join ',') -cne 'Prepare-SectionDraftWorker.mjs'){throw 'Wrong route reached controller'}
            }
        }
    }
    'explicit-section-route-ok'
}finally{Remove-Item -LiteralPath $root -Recurse -Force}
`;
 const result=await runPowerShell(ps);
 assert.match(result.stdout,/explicit-section-route-ok/);
});

test('one PowerShell process isolates environment, temp files, globals, locale and exit status',{skip:process.platform!=='win32'},async()=>{
 const probe=async()=>JSON.parse((await runPowerShell(String.raw`
  @{pid=$PID;temp=$env:TEMP;cwd=$PWD.Path;locale=[cultureinfo]::CurrentCulture.Name;code=$LASTEXITCODE;
    custom=$env:BAZIS_TEST_LEAK;variable=$global:batchProbe;stub=(Test-Path Function:\Test-BatchProbe)} |
    ConvertTo-Json -Compress
 `)).stdout);
 const first=await probe();
 await assert.rejects(runPowerShell(String.raw`
  $global:batchProbe=42
  function global:Test-BatchProbe {throw 'unexpected'}
  $env:BAZIS_TEST_LEAK='leak'
  [Threading.Thread]::CurrentThread.CurrentCulture=[cultureinfo]'fr-FR'
  Set-Location -LiteralPath $env:TEMP
  $global:LASTEXITCODE=33
  throw 'deliberate test failure'
 `),/deliberate test failure/);
 await assert.rejects(runPowerShell('exit 7'),/exited early/);
 await assert.rejects(runPowerShell("& $env:BAZIS_TEST_NODE -e 'process.exit(17)'",
   {env:{BAZIS_TEST_NODE:process.execPath}}),/LASTEXITCODE=17/);
 const next=await probe();
 assert.notEqual(next.temp,first.temp);
 assert.equal(existsSync(first.temp),false);
 assert.deepEqual(next,{...first,temp:next.temp,code:0});
});
