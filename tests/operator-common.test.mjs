import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const helper=fileURLToPath(new URL('../scripts/operator-common.ps1',import.meta.url));
test('operator helper and dependent PowerShell commands parse; selection respects manifest, hash and invariant decimals',{skip:process.platform!=='win32'},()=>{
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
  '{}'|Set-Content (Join-Path $lab 'movento-worker-a/session.json')
  if((Get-LatestRun $lab 'movento-worker-') -ne (Join-Path $lab 'movento-worker-a')){throw 'manifest selection'}
  if($null -ne (Read-Report $lab 'missing.json')){throw 'missing report'}
  if((Read-Report (Join-Path $lab 'reference-a') 'reference.json').source.sha256 -ne 'a'){throw 'report'}
  [System.Threading.Thread]::CurrentThread.CurrentCulture=[cultureinfo]'ru-RU'
  if((ConvertTo-DimensionCsv @(760.5,340)) -cne '760.5,340'){throw 'decimal formatting'}
  Write-Output 'operator-helpers-ok'
}finally{Remove-Item -LiteralPath $lab -Recurse -Force}
`;
 const r=spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8',timeout:30000});
 assert.ifError(r.error);assert.equal(r.status,0,r.stdout+'\n'+r.stderr);assert.match(r.stdout,/operator-helpers-ok/);
});

test('dedicated native launcher uses only the verified script argument and refuses existing processes or modified code',{skip:process.platform!=='win32'},()=>{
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
 const r=spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8',timeout:30000});
 assert.ifError(r.error);assert.equal(r.status,0,r.stdout+'\n'+r.stderr);assert.match(r.stdout,/native-launch-gate-ok/);
});

test('Run without a ready host requires explicit experimental startup authorization',{skip:process.platform!=='win32'},()=>{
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
 const r=spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8',timeout:30000});
 assert.ifError(r.error);assert.equal(r.status,0,r.stdout+'\n'+r.stderr);assert.match(r.stdout,/explicit-startup-gate-ok/);
});

test('property: generated dimension vectors serialize identically under operator locales',{skip:process.platform!=='win32'},()=>{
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
 const result=spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8',timeout:30000});
 assert.ifError(result.error);assert.equal(result.status,0,result.stdout+'\n'+result.stderr);assert.match(result.stdout,/property-decimals-ok/);
});
