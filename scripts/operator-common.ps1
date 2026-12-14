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
