param([Parameter(Mandatory)][string]$RunDirectory)
$ErrorActionPreference = 'Stop'
$root = Get-Item -LiteralPath $RunDirectory
if (!$root.PSIsContainer -or $root.Name -notmatch '^cabinet-[0-9a-f]{32}$' -or
    $root.Parent.FullName -ine (Join-Path $env:LOCALAPPDATA 'BazisMcpLab')) {
    throw 'Expected a private cabinet laboratory run directory.'
}
function Read-Report([string]$Name) {
    $file = Join-Path $root.FullName $Name
    if (Test-Path -LiteralPath $file -PathType Leaf) {
        Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
    }
}
foreach ($name in @('probe-failure.json','reopen-failure.json')) {
    $failure = Read-Report $name
    if ($failure) { $failure | ConvertTo-Json -Depth 30; throw 'Acceptance failed or uncertain. Do not retry.' }
}
$build = Read-Report 'probe-result.json'
$save = Read-Report 'save-result.json'
$reopen = Read-Report 'reopen-result.json'
$source = Join-Path $root.FullName 'model.b3d'
$sourceOk = (Get-FileHash -LiteralPath $source).Hash -ieq 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'
if (!$sourceOk) { throw 'Source hash changed.' }
if (!$build -or $build.status -ne 'committed-in-memory' -or !$build.drilling.matched) {
    throw 'No verified build report. Do not rerun consumed or uncertain probes.'
}
$published = $false
if ($save) {
    if ($save.status -ne 'saved-reopen-required' -or !$save.saved -or $save.relativePath -cne 'export/result.b3d') {
        throw 'Invalid save report.'
    }
    $output = Join-Path $root.FullName 'export\result.b3d'
    $published = (Get-Item -LiteralPath $output).Length -eq $save.bytes -and
        (Get-FileHash -LiteralPath $output).Hash -ieq $save.sha256
    if (!$published) { throw 'Published file hash/size mismatch.' }
}
if ($reopen -and (!$published -or $reopen.status -ne 'reopened-verified' -or
    $reopen.sha256 -cne $save.sha256 -or $reopen.bytes -ne $save.bytes -or !$reopen.drilling.matched -or
    $reopen.objects -ne $build.objects -or $reopen.panelCount -ne $build.panelCount -or
    $reopen.bandsApplied -ne $build.bandsApplied -or
    $reopen.totalBandLengthMm -ne $build.totalBandLengthMm -or
    $reopen.nativeCalculatedHoles -ne $build.nativeCalculatedHoles)) {
    throw 'Invalid or mismatched reopen evidence.'
}
[pscustomobject]@{
    Status = if ($reopen) {'ReopenedVerified'} elseif ($published) {'SavedReopenRequired'} else {'BuiltSaveNotConfirmed'}
    SourceUnchanged = $sourceOk
    Objects = $build.objects
    Panels = $build.panelCount
    Bands = $build.bandsApplied
    BandLengthMm = $build.totalBandLengthMm
    CalculatedHoles = $build.nativeCalculatedHoles
    SavedFileVerified = $published
    ReopenedVerified = [bool]$reopen
    ManufacturingBlankSizesVerified = $false
}
$drill = if ($reopen) {$reopen.drilling} else {$build.drilling}
$drill.bodies | Select-Object panelId,@{N='Holes'; E={$_.holes.Count}} | Format-Table
