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
