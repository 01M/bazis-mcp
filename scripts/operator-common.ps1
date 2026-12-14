# Shared local operator helpers. Dot-source from a command script; no top-level effects.
function Read-Json([string]$Path) {
    Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json
}
function Read-Report([string]$Directory,[string]$Name) {
    $file=Join-Path $Directory $Name
    if(Test-Path -LiteralPath $file -PathType Leaf){Read-Json $file}
}
function Copy-Path([string]$Path) {
    if(!(Test-Path -LiteralPath $Path -PathType Leaf)){throw "File missing: $Path"}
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
function Get-LatestRun([string]$Lab,[string]$Prefix,[string]$Manifest='session.json') {
    Get-ChildItem -LiteralPath $Lab -Directory -Filter ($Prefix+'*') |
        Where-Object {Test-Path -LiteralPath (Join-Path $_.FullName $Manifest) -PathType Leaf} |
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
function Get-ReadyResidentHost([string]$Lab,[string]$Revision) {
    if(!(Test-Path -LiteralPath $Lab -PathType Container)){return}
    Get-ChildItem -LiteralPath $Lab -Directory -Filter 'host-*' |
        Where-Object {
            $ready=Join-Path $_.FullName 'host-ready.json'
            if($_.Name -match '^host-[a-f0-9]{32}$' -and (Test-Path -LiteralPath $ready -PathType Leaf) -and
                !(Test-Path -LiteralPath (Join-Path $_.FullName 'host-stopped.json')) -and
                !(Test-Path -LiteralPath (Join-Path $_.FullName 'stop.json'))){
                (Read-Json $ready).revision -ceq $Revision
            }
        } | Sort-Object CreationTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
