# Shared local operator helpers. Dot-source from a command script; no top-level effects.
function Read-Json([string]$Path) {
    Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json
}
function Read-Report([string]$Directory,[string]$Name) {
    $file=Join-Path $Directory $Name
    if(Test-Path -LiteralPath $file -PathType Leaf){Read-Json $file}
}
function Copy-Path([string]$Path,[string]$MissingMessage="File missing: $Path") {
    if(!(Test-Path -LiteralPath $Path -PathType Leaf)){throw $MissingMessage}
    Set-Clipboard -Value $Path
    Write-Host "Clipboard: $Path"
}
function Get-LatestReference([string]$Lab,[string]$Sha256) {
    $filterHash=$PSBoundParameters.ContainsKey('Sha256')
    Get-ChildItem -LiteralPath $Lab -Directory -Filter 'reference-*' |
        ForEach-Object {$p=Join-Path $_.FullName 'reference.json';if(Test-Path -LiteralPath $p -PathType Leaf){Get-Item -LiteralPath $p}} |
        Where-Object {!$filterHash -or (Read-Json $_.FullName).source.sha256 -ceq $Sha256} |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
}
function Find-ReferenceInDownloads($Source) {
    Get-ChildItem -LiteralPath (Join-Path $HOME 'Downloads') -Filter '*.b3d' -File -Recurse -ErrorAction SilentlyContinue |
        Where-Object {$_.Length -eq $Source.bytes -and (Get-FileHash -LiteralPath $_.FullName).Hash -ieq $Source.sha256} |
        Select-Object -First 1 -ExpandProperty FullName
}
function Initialize-ProductWorker([string]$ScriptsDirectory) {
    & (Join-Path $ScriptsDirectory 'New-BridgeToken.ps1')
    Push-Location (Split-Path $ScriptsDirectory -Parent)
    try {npm run build;if($LASTEXITCODE -ne 0){throw 'MCP build failed.'}}finally{Pop-Location}
}
function Get-LatestRun([string]$Lab,[string]$Prefix,[string]$Manifest='session.json',[string]$NamePattern='.') {
    Get-ChildItem -LiteralPath $Lab -Directory -Filter ($Prefix+'*') |
        Where-Object {$_.Name -match $NamePattern -and (Test-Path -LiteralPath (Join-Path $_.FullName $Manifest) -PathType Leaf)} |
        Sort-Object CreationTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
function ConvertTo-DimensionCsv([double[]]$Values) {
    ($Values | ForEach-Object {$_.ToString([Globalization.CultureInfo]::InvariantCulture)}) -join ','
}


# The official BazisSoft debugger launch path passes the script as a normal
# program argument in noDebug mode. No inspector, UI keystrokes or remote launch.
function Start-PrivateBazisHost($Session,[string]$Executable) {
    if($Session.LaunchEmptyAuthorized -ne $true){throw 'Host was not prepared for empty-document startup.'}
    if(!$Executable){
        $Executable=Get-ItemPropertyValue -LiteralPath 'HKCU:\Software\BazisSoft\Bazis' -Name Path -ErrorAction Stop
    }
    if(![IO.Path]::IsPathFullyQualified($Executable)){throw 'BAZIS executable path is not absolute.'}
    $exe=(Resolve-Path -LiteralPath $Executable).Path
    if([IO.Path]::GetExtension($exe) -ine '.exe' -or !(Test-Path -LiteralPath $exe -PathType Leaf)){throw 'BAZIS executable not found.'}
    $script=$Session.ScriptPath
    if(!(Test-Path -LiteralPath $script -PathType Leaf) -or $script.Contains('"') -or
        (Get-FileHash -LiteralPath $script -Algorithm SHA256).Hash -ine $Session.ScriptSha256){throw 'Host script evidence differs.'}
    $name=[IO.Path]::GetFileNameWithoutExtension($exe)
    if(Get-Process -Name $name -ErrorAction SilentlyContinue){
        throw 'BAZIS is already running. Automatic launch requires a dedicated fresh process; existing documents are not touched.'
    }
    $ready=Join-Path $Session.RunDirectory 'host-ready.json'
    if(Test-Path -LiteralPath $ready){throw 'Host launch already attempted.'}
    $process=Start-Process -FilePath $exe -ArgumentList ('"'+$script+'"') -WorkingDirectory (Split-Path $exe -Parent) -PassThru
    $until=[datetime]::UtcNow.AddSeconds(60)
    do{
        $process.Refresh()
        if($process.HasExited){throw 'BAZIS exited before dedicated host startup was verified.'}
        if(Test-Path -LiteralPath $ready -PathType Leaf){
            try{$observed=Read-Json $ready}catch{$observed=$null}
            if($observed){
                if($observed.revision -cne $Session.Revision){throw 'Unexpected host revision.'}
                return
            }
        }
        Start-Sleep -Milliseconds 250
    }while([datetime]::UtcNow -lt $until)
    throw 'Automatic BAZIS startup not verified. Do not retry or terminate the process automatically.'
}
function Test-ResidentHostBlocked([string]$Directory) {
    foreach($marker in 'request.json','batch-stopped.json','host-stopped.json','stop.json'){
        if(Test-Path -LiteralPath (Join-Path $Directory $marker)){return $true}
    }
    # Legacy workers cannot consume a measured-only empty host.
    $ready=Read-Report $Directory 'host-ready.json'
    if($ready -and $ready.PSObject.Properties['anchorMode']){return $true}
    return $false
}
function Get-ReadyResidentHost([string]$Lab,[string]$Revision) {
    if(!(Test-Path -LiteralPath $Lab -PathType Container)){return}
    Get-ChildItem -LiteralPath $Lab -Directory -Filter 'host-*' |
        Where-Object {
            $ready=Join-Path $_.FullName 'host-ready.json'
            if($_.Name -match '^host-[a-f0-9]{32}$' -and (Test-Path -LiteralPath $ready -PathType Leaf) -and
                !(Test-ResidentHostBlocked $_.FullName)){
                (Read-Json $ready).revision -ceq $Revision
            }
        } | Sort-Object CreationTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}


# Read the selected definition before any native launch or preparation.
# Node remains the authoritative compiler; this gate binds the requested
# route and exact definition bytes to the returned worker manifest.
function Get-SectionDefinitionIntent([string]$Path) {
    if([string]::IsNullOrWhiteSpace($Path) -or !(Test-Path -LiteralPath $Path -PathType Leaf)){
        throw 'SectionDraftDefinition must name an existing definition file.'
    }
    $resolved=(Resolve-Path -LiteralPath $Path).Path
    $digest=(Get-FileHash -LiteralPath $resolved -Algorithm SHA256).Hash
    $def=Read-Json $resolved
    if($def.schemaVersion -notin @(1,2,3) -or @($def.specs).Count -ne 2){
        throw 'SectionDraftDefinition must contain schemaVersion 1, 2 or 3 and exactly two specs.'
    }
    if($def.schemaVersion -in @(2,3) -and $def.jointPolicy -cne 'calibrated-dowel8x30-v1'){
        throw 'SectionDraftDefinition has an unsupported joint policy.'
    }
    if((Get-FileHash -LiteralPath $resolved -Algorithm SHA256).Hash -ine $digest){
        throw 'SectionDraftDefinition changed during inspection.'
    }
    [pscustomobject]@{Path=$resolved;Sha256=$digest;PlanVersion=[int]$def.schemaVersion+2}
}
function Assert-PreparedSectionRoute($Session,$Intent) {
    $plans=@($Session.Layouts)
    if($Session.Mode -cne 'project' -or $Session.Construction -cne 'shared-carcass-open-sections' -or
       $Session.SectionDefinitionSha256 -ine $Intent.Sha256 -or $plans.Count -ne 2 -or
       @($Session.ProjectIds).Count -ne 2){
        throw 'Prepared worker route or definition digest differs from explicit section intent. No resident request authorized.'
    }
    for($i=0;$i -lt 2;$i++){
        $p=$plans[$i]
        if($p.schemaVersion -ne $Intent.PlanVersion -or $p.construction -cne 'shared-carcass-open-sections' -or
           [string]::IsNullOrWhiteSpace($p.projectId) -or $p.projectId -cne $Session.ProjectIds[$i] -or
           ($Intent.PlanVersion -in @(4,5) -and $p.jointPolicy -cne 'calibrated-dowel8x30-v1')){
            throw 'Prepared worker route differs from explicit section intent. No resident request authorized.'
        }
    }
}
