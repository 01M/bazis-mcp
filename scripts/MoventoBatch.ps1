[CmdletBinding()]
param(
    [ValidateSet('Prepare','Script','Summary','Test','Library','Host','Run')][string]$Action='Prepare',
    [switch]$Worker,
    [ValidateSet('movento','hinged','project')][string]$Family='movento',
    [string]$HingedDirectory,
    [string]$MoventoDirectory,
    [string]$ProjectDefinition,
    [string]$SectionDraftDefinition,
    [switch]$CalibratedFine,
    [string]$ReferenceModel,
    [double[]]$WidthsMm=@(850,800),
    [double[]]$DepthsMm,
    [string]$TemplateDirectory,
    [string]$ReferencePath,
    [string]$RunDirectory,
    [string]$HostDirectory,
    [string]$BazisExecutable,
    [switch]$Launch,
    [switch]$ReturnSession,
    [ValidateRange(0,100)][int]$UnitIndex=0
)
$ErrorActionPreference='Stop'
$lab=Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
# An explicitly bound empty definition is an error, never a request for the default composition.
foreach($name in @('SectionDraftDefinition','ProjectDefinition','HingedDirectory','MoventoDirectory')){
    if($PSBoundParameters.ContainsKey($name) -and [string]::IsNullOrWhiteSpace([string]$PSBoundParameters[$name])){
        throw "$name was explicitly supplied but is empty. No worker was prepared."
    }
}
if(($ProjectDefinition -or $HingedDirectory -or $MoventoDirectory) -and
   (!$Worker -or $Family -ne 'project' -or $Action -notin @('Prepare','Run'))){
    throw 'Project inputs require -Worker -Family project with Prepare or Run.'
}
if($ProjectDefinition){
    if($HingedDirectory -or $MoventoDirectory){throw 'Use either ProjectDefinition or individual component directories.'}
    if(!(Test-Path -LiteralPath $ProjectDefinition -PathType Leaf)){throw 'ProjectDefinition must name an existing definition file.'}
}
if($CalibratedFine -and ($Family -ne 'project' -or $Action -notin @('Prepare','Run'))){throw 'CalibratedFine requires explicit project Prepare or Run.'}
if($SectionDraftDefinition -and (!$Worker -or $Family -ne 'project' -or $Action -notin @('Prepare','Run') -or
    $CalibratedFine -or $ProjectDefinition -or $HingedDirectory -or $MoventoDirectory)){throw 'SectionDraftDefinition requires a separate locally prepared section project scope.'}
. (Join-Path $PSScriptRoot 'operator-common.ps1')
$sectionIntent=$null
if($PSBoundParameters.ContainsKey('SectionDraftDefinition')){
    $sectionIntent=Get-SectionDefinitionIntent $SectionDraftDefinition
    $SectionDraftDefinition=$sectionIntent.Path
}
function Complete-Preparation($session) {
    if($ReturnSession){return $session}
    $session | Format-List | Out-Host
    Copy-Path $session.ModelPath
}
if($Action -eq 'Host'){
    Initialize-ProductWorker $PSScriptRoot | Out-Host
    $hostArgs=@('--authorize')
    if($Launch){$hostArgs+='--launch-empty'}
    $out=node (Join-Path $PSScriptRoot 'Prepare-ResidentHost.mjs') @hostArgs
    if($LASTEXITCODE -ne 0){throw 'Resident host preparation failed.'}
    $session=$out | ConvertFrom-Json
    if($Launch){
        Start-PrivateBazisHost $session $BazisExecutable
        if($ReturnSession){return $session}
        $session | Format-List | Out-Host
    }else{Complete-Preparation $session}
    return
}
if($Action -eq 'Run'){
    if(!$Worker){throw 'Run requires -Worker.'}
    if($RunDirectory){throw 'Run prepares a new session; do not reuse an old worker.'}
    if($HostDirectory -and (Test-ResidentHostBlocked $HostDirectory)){throw 'Resident host is busy or stopped. Inspect the existing request and reports.'}
    if(!$HostDirectory){
        $revision=git -C (Split-Path $PSScriptRoot -Parent) rev-parse HEAD
        if($LASTEXITCODE -ne 0){throw 'Cannot determine current revision.'}
        $HostDirectory=Get-ReadyResidentHost $lab $revision
        if(!$HostDirectory){
            # Native 2026.12.3 observation: direct JS argument opened the
            # editor and startup model picker, but never became ready.
            # Do not silently repeat this experimental launch.
            if(!$Launch){throw 'No ready same-revision resident host. Prepare Host, open its private anchor and run host.js once. Direct startup is experimental and requires explicit -Launch.'}
            $hostSession=& $PSCommandPath -Action Host -Launch -ReturnSession -BazisExecutable $BazisExecutable
            $HostDirectory=$hostSession.RunDirectory
        }
    }
    $prepareParams=@{}
    foreach($key in $PSBoundParameters.Keys){
        if($key -notin @('Action','HostDirectory','ReturnSession','RunDirectory','BazisExecutable','Launch')){$prepareParams[$key]=$PSBoundParameters[$key]}
    }
    $prepareParams.Action='Prepare';$prepareParams.ReturnSession=$true
    $session=& $PSCommandPath @prepareParams
    if($null -ne $sectionIntent){Assert-PreparedSectionRoute $session $sectionIntent}
    & node (Join-Path $PSScriptRoot 'Run-ResidentSession.mjs') $HostDirectory $session.RunDirectory
    if($LASTEXITCODE -ne 0){throw 'Resident acceptance failed or uncertain; inspect private reports. Do not retry.'}
    return
}
if($Action -eq 'Library'){
    node (Join-Path $PSScriptRoot 'Prepare-ProjectWorker.mjs') --list
    if($LASTEXITCODE -ne 0){throw 'Project library inspection failed.'}
    return
}
if ($Action -eq 'Prepare') {
    if($Family -eq 'project'){
        if(!$Worker){throw 'Project composition requires -Worker.'}
        Initialize-ProductWorker $PSScriptRoot | Out-Host
        if($null -ne $sectionIntent){
            $out=node (Join-Path $PSScriptRoot 'Prepare-SectionDraftWorker.mjs') --authorize --authorize-save $sectionIntent.Path
            if($LASTEXITCODE -ne 0){throw 'Section draft preparation failed.'}
            $session=$out | ConvertFrom-Json
            Assert-PreparedSectionRoute $session $sectionIntent
            Complete-Preparation $session
            return
        }
        $prepArgs=@('--authorize','--authorize-save')
        if($CalibratedFine){$prepArgs+='--calibrated-fine'}
        if($ProjectDefinition){
            $prepArgs+=@('--definition',(Resolve-Path -LiteralPath $ProjectDefinition).Path)
        }elseif($HingedDirectory -or $MoventoDirectory){
            $prepArgs+=@($HingedDirectory,$MoventoDirectory)
        }
        $out=node (Join-Path $PSScriptRoot 'Prepare-ProjectWorker.mjs') @prepArgs
        if($LASTEXITCODE -ne 0){throw 'Project preparation failed.'}
        $session=$out | ConvertFrom-Json
        Complete-Preparation $session
        return
    }
    if($Family -eq 'hinged'){
        if(!$Worker){throw 'Hinged family requires -Worker.'}

        if($DepthsMm){
            if(!$TemplateDirectory){
                $TemplateDirectory=Get-ChildItem -LiteralPath $lab -Directory -Filter 'hinged-*' |
                    Where-Object { $_.Name -match '^hinged-[a-f0-9]{32}$' -and
                        (Test-Path -LiteralPath (Join-Path $_.FullName 'build-result.json') -PathType Leaf) -and
                        (Test-Path -LiteralPath (Join-Path $_.FullName 'reopen-result.json') -PathType Leaf) -and
                        (Read-Json (Join-Path $_.FullName 'build-result.json')).buildMethod -eq 'native-elastic-hinged' } |
                    Sort-Object CreationTime -Descending | Select-Object -First 1 -ExpandProperty FullName
            }
            if(!$TemplateDirectory){throw 'No accepted numbered hinged seed.'}
            $TemplateDirectory=(Resolve-Path -LiteralPath $TemplateDirectory).Path
            $seed=Read-Json (Join-Path $TemplateDirectory 'plan.json')
            if(!$ReferencePath){
                $ReferencePath=(Get-LatestReference $lab $seed.source.sha256).FullName
            }
            if(!$ReferencePath){throw 'No matching local reference report.'}
            Initialize-ProductWorker $PSScriptRoot | Out-Host
            $depthCsv=(ConvertTo-DimensionCsv $DepthsMm)
            $prepArgs=@((Resolve-Path -LiteralPath $ReferencePath).Path,$TemplateDirectory,'--authorize','--authorize-save',$depthCsv,$UnitIndex)
            if($PSBoundParameters.ContainsKey('WidthsMm')){
                $prepArgs+=((ConvertTo-DimensionCsv $WidthsMm))
            }
            $out=node (Join-Path $PSScriptRoot 'Prepare-HingedSeed.mjs') @prepArgs
            if($LASTEXITCODE -ne 0){throw 'Hinged seed preparation failed.'}
            $session=$out | ConvertFrom-Json
            Complete-Preparation $session
            return
        }
        if(!$ReferencePath){
            $ReferencePath=(Get-LatestReference $lab).FullName
        }
        if(!$ReferencePath){throw 'No local reference report.'}
        $ReferencePath=(Resolve-Path -LiteralPath $ReferencePath).Path
        $ref=Read-Json $ReferencePath
        if(!$ReferenceModel){
            $ReferenceModel=Get-ChildItem -LiteralPath $lab -Directory -Filter 'movento-*' |
                ForEach-Object {$p=Join-Path $_.FullName 'reference-source.b3d';if(Test-Path -LiteralPath $p -PathType Leaf){Get-Item -LiteralPath $p}} |
                Where-Object {$_.Length -eq $ref.source.bytes -and (Get-FileHash -LiteralPath $_.FullName).Hash -ieq $ref.source.sha256} |
                Select-Object -First 1 -ExpandProperty FullName
        }
        if(!$ReferenceModel){
            $ReferenceModel=Find-ReferenceInDownloads $ref.source
        }
        if(!$ReferenceModel){throw 'No hash-matching source B3D; use -ReferenceModel.'}
        Initialize-ProductWorker $PSScriptRoot | Out-Host
        $widthCsv=(ConvertTo-DimensionCsv $WidthsMm)
        $out=node (Join-Path $PSScriptRoot 'Prepare-HingedWorker.mjs') $ReferencePath (Resolve-Path -LiteralPath $ReferenceModel).Path --authorize --authorize-save $widthCsv $UnitIndex
        if($LASTEXITCODE -ne 0){throw 'Hinged preparation failed.'}
        $session=$out | ConvertFrom-Json
        Complete-Preparation $session
        return
    }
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
        $ReferencePath=(Get-LatestReference $lab $seed.source.sha256).FullName
    }
    if (!$ReferencePath) { throw 'No matching reference report.' }
    $catalog=Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bazis\Фурнитура\Antarion'
    $widthCsv=(ConvertTo-DimensionCsv $WidthsMm)
    if($Worker){
        Initialize-ProductWorker $PSScriptRoot | Out-Host
        $widthCsv='worker:'+$widthCsv
    }
    $out=node (Join-Path $PSScriptRoot 'Prepare-MoventoBatch.mjs') $ReferencePath $TemplateDirectory $catalog --authorize --authorize-save $widthCsv $UnitIndex
    if($LASTEXITCODE -ne 0){throw 'Batch preparation failed.'}
    $session=$out | ConvertFrom-Json
    Complete-Preparation $session
    return
}
if($Worker -and $Action -eq 'Test'){
    if(!$RunDirectory){
        $RunDirectory=Get-LatestRun $lab 'movento-worker-'
    }
    if(!$RunDirectory){throw 'No prepared worker session.'}
    $dir=(Resolve-Path -LiteralPath $RunDirectory).Path
    if((Split-Path $dir -Parent) -ine $lab -or (Split-Path $dir -Leaf) -notmatch '^movento-worker-[a-f0-9]{32}$'){throw 'Wrong worker directory.'}
    & node (Join-Path $PSScriptRoot 'Run-ProductWorkerAcceptance.mjs') (Split-Path $dir -Leaf)
    if($LASTEXITCODE -ne 0){
        $failed=Get-ChildItem -LiteralPath (Join-Path $dir 'jobs') -File -Filter '*.failed.json' -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if($failed){
            $location=Join-Path $failed.DirectoryName ($failed.Name -replace '\.failed\.json$','.location.json')
            if(Test-Path -LiteralPath $location -PathType Leaf){
                $jobDir=(Read-Json $location).directory
                if((Split-Path $jobDir -Parent) -ieq $lab -and (Split-Path $jobDir -Leaf) -match '^project-[a-f0-9]{32}$'){
                    $failure=Join-Path $jobDir 'composition-failure.json'
                    if(Test-Path -LiteralPath $failure -PathType Leaf){
                        Write-Host 'Native composition failure:'
                        Get-Content -LiteralPath $failure -Raw | Out-Host
                    }
                }
            }
        }
        throw 'MCP worker acceptance failed.'
    }
    return
}
if($Action -eq 'Test'){throw 'Test requires -Worker.'}
$prefix=if($Worker){'movento-worker-'}else{'movento-batch-'}
if(!$RunDirectory){
    $RunDirectory=Get-LatestRun $lab $prefix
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
