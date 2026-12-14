[CmdletBinding()]
param(
    [ValidateSet('Prepare','Script','Summary','Test')][string]$Action='Prepare',
    [switch]$Worker,
    [double[]]$WidthsMm=@(850,800),
    [string]$TemplateDirectory,
    [string]$ReferencePath,
    [string]$RunDirectory,
    [ValidateRange(0,100)][int]$UnitIndex=0
)
$ErrorActionPreference='Stop'
$lab=Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
function Read-Json([string]$p) { Get-Content -LiteralPath $p -Raw | ConvertFrom-Json }
function Copy-Path([string]$p) {
    if (!(Test-Path -LiteralPath $p -PathType Leaf)) { throw "Missing file: $p" }
    Set-Clipboard -Value $p
    Write-Host "Clipboard: $p"
}
if ($Action -eq 'Prepare') {
    if (!$TemplateDirectory) {
        $TemplateDirectory=Get-ChildItem -LiteralPath $lab -Directory -Filter 'movento-*' |
            Where-Object { $_.Name -match '^movento-[a-f0-9]{32}$' } |
            Sort-Object CreationTime -Descending |
            Where-Object {
                $b=Join-Path $_.FullName 'build-result.json'
                $r=Join-Path $_.FullName 'reopen-result.json'
                if ((Test-Path -LiteralPath $b -PathType Leaf) -and (Test-Path -LiteralPath $r -PathType Leaf)) {
                    $build=Read-Json $b; $reopen=Read-Json $r
                    $build.buildMethod -in @('native-elastic','native-elastic-template') -and
                        $reopen.status -eq 'reopened-draft' -and $reopen.method -eq 'native-reload' -and
                        (Read-Json (Join-Path $_.FullName 'plan.json')).carcassSizeMm[0] -gt ($WidthsMm | Measure-Object -Maximum).Maximum
                } else { $false }
            } | Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$TemplateDirectory) { throw 'No accepted elastic template wider than requested widths.' }
    $TemplateDirectory=(Resolve-Path -LiteralPath $TemplateDirectory).Path
    $seed=Read-Json (Join-Path $TemplateDirectory 'plan.json')
    if (!$ReferencePath) {
        $ReferencePath=Get-ChildItem -LiteralPath $lab -Directory -Filter 'reference-*' |
            ForEach-Object { $p=Join-Path $_.FullName 'reference.json'; if(Test-Path -LiteralPath $p -PathType Leaf){Get-Item -LiteralPath $p} } |
            Sort-Object LastWriteTime -Descending |
            Where-Object { (Read-Json $_.FullName).source.sha256 -ceq $seed.source.sha256 } |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$ReferencePath) { throw 'No matching reference report.' }
    $catalog=Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bazis\Фурнитура\Antarion'
    $widthCsv=($WidthsMm | ForEach-Object { $_.ToString([Globalization.CultureInfo]::InvariantCulture) }) -join ','
    if($Worker){
        & (Join-Path $PSScriptRoot 'New-BridgeToken.ps1')
        Push-Location (Split-Path $PSScriptRoot -Parent)
        try { npm run build; if($LASTEXITCODE -ne 0){throw 'MCP build failed.'} } finally { Pop-Location }
        $widthCsv='worker:'+$widthCsv
    }
    $out=node (Join-Path $PSScriptRoot 'Prepare-MoventoBatch.mjs') $ReferencePath $TemplateDirectory $catalog --authorize --authorize-save $widthCsv $UnitIndex
    if($LASTEXITCODE -ne 0){throw 'Batch preparation failed.'}
    $session=$out | ConvertFrom-Json
    $session | Select-Object RunDirectory,ModelPath,ScriptPath,TemplateWidthMm,WidthsMm,ExpiresInMinutes | Format-List | Out-Host
    Copy-Path $session.ModelPath
    return
}
if($Worker -and $Action -eq 'Test'){
    & node (Join-Path $PSScriptRoot 'Run-ProductWorkerAcceptance.mjs')
    if($LASTEXITCODE -ne 0){throw 'MCP worker acceptance failed.'}
    return
}
if($Action -eq 'Test'){throw 'Test requires -Worker.'}
$prefix=if($Worker){'movento-worker-'}else{'movento-batch-'}
if(!$RunDirectory){
    $RunDirectory=Get-ChildItem -LiteralPath $lab -Directory -Filter ($prefix+'*') |
        Where-Object {Test-Path -LiteralPath (Join-Path $_.FullName 'session.json') -PathType Leaf} |
        Sort-Object CreationTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if(!$RunDirectory){throw 'No batch session.'}
$dir=(Resolve-Path -LiteralPath $RunDirectory).Path
if((Split-Path $dir -Parent) -ine $lab -or (Split-Path $dir -Leaf) -notmatch ('^'+$prefix+'[a-f0-9]{32}$')){throw 'Wrong batch directory.'}
$session=Read-Json (Join-Path $dir 'session.json')
$scriptName=if($Worker){'worker.js'}else{'build-batch.js'}
if($session.RunDirectory -ine $dir -or $session.ScriptPath -ine (Join-Path $dir $scriptName)){throw 'Wrong batch paths.'}
if($Action -eq 'Script'){Copy-Path $session.ScriptPath;return}
if($Worker){
    Get-ChildItem -LiteralPath (Join-Path $dir 'jobs') -File |
        Where-Object {$_.Name -match '\.(queued|running|verified|failed)\.json$'} |
        ForEach-Object {Read-Json $_.FullName} | Format-Table jobId,widthMm,state,outputRelativePath -AutoSize
    return
}
$results=@(foreach($j in $session.Jobs){
    $jobDir=$j.RunDirectory
    if((Split-Path $jobDir -Parent) -ine $lab -or (Split-Path $jobDir -Leaf) -notmatch '^movento-[a-f0-9]{32}$'){throw 'Wrong job directory.'}
    try {
        $result=& (Join-Path $PSScriptRoot 'MoventoAcceptance.ps1') -Action Summary -RunDirectory $jobDir
        $result | Select-Object Status,CarcassWidthMm,TemplateWidthMm,BuildMethod,ReopenMethod,Panels,Bands,Veneers,NativeJoinery,TotalHoles,SavedFileVerified,ReopenedVerified,SourceUnchanged,RunDirectory
    } catch {
        [pscustomobject]@{Status='IncompleteOrFailed';CarcassWidthMm=$j.CarcassWidthMm;RunDirectory=$jobDir;Diagnostic=$_.Exception.Message}
    }
})
$resultPath=Join-Path $dir 'batch-result.json'
$batch=if(Test-Path -LiteralPath $resultPath -PathType Leaf){Read-Json $resultPath}else{$null}
$results | Format-List | Out-Host
$verified=@($results | Where-Object {$_.Status -eq 'ReopenedReferenceDraft' -and $_.BuildMethod -eq 'native-elastic-template' -and $_.ReopenMethod -eq 'native-reload'}).Count
$complete=$batch.status -eq 'reopened-batch' -and $batch.completed.Count -eq $session.Jobs.Count -and $verified -eq $session.Jobs.Count
[pscustomobject]@{Status=if($complete){'ReopenedBatch'}else{'BatchIncompleteOrStopped'};VerifiedJobs=$verified;RequestedJobs=$session.Jobs.Count;WorkerStatus=$batch.status;Diagnostic=$batch.message;EngineeringApproved=$false;ManufacturingBlankSizesVerified=$false;RunDirectory=$dir}
