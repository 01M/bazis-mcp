[CmdletBinding()]
param(
    [ValidateSet('Prepare','Script','Reopen','Verifier','Summary')]
    [string]$Action = 'Prepare',
    [string]$RunDirectory,
    [string]$SpecPath
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$lab = Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
$fixtureHash = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'
function Read-Report([string]$Directory,[string]$Name) {
    $file = Join-Path $Directory $Name
    if (Test-Path -LiteralPath $file -PathType Leaf) {
        Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
    }
}
function Copy-Path([string]$Path) {
    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw "File missing: $Path" }
    Set-Clipboard -Value $Path
    Write-Host "Clipboard: $Path"
}
if ($Action -eq 'Prepare') {
    Push-Location $repo
    try {
        $dirty = git status --porcelain
        if ($LASTEXITCODE -ne 0 -or $dirty) { throw 'Expected a clean checkout.' }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
        $source = Get-ChildItem -LiteralPath $lab -Directory -Filter 'cabinet-*' |
            Sort-Object LastWriteTime -Descending |
            Where-Object {
                $fixture = Join-Path $_.FullName 'model.b3d'
                (Test-Path -LiteralPath (Join-Path $_.FullName 'reopen-result.json')) -and
                (Test-Path -LiteralPath $fixture -PathType Leaf) -and
                ((Get-Item -LiteralPath $fixture).Length -eq 31158) -and
                ((Get-FileHash -LiteralPath $fixture).Hash -ieq $fixtureHash)
            } | Select-Object -First 1
        if (!$source) { throw 'No previously verified cabinet fixture found.' }
        $prepareArgs = @((Join-Path $source.FullName 'model.b3d'), '--authorize', '--authorize-save')
        if ($SpecPath) { $prepareArgs += @('--spec',(Resolve-Path -LiteralPath $SpecPath).Path) }
        $json = node ./scripts/Prepare-FurnitureAcceptance.mjs @prepareArgs
        if ($LASTEXITCODE -ne 0) { throw 'Preparation failed.' }
        $session = $json | ConvertFrom-Json
        $session | Format-List | Out-Host
        Copy-Path $session.ModelPath
    } finally { Pop-Location }
    return
}
if (!$RunDirectory) {
    $run = Get-ChildItem -LiteralPath $lab -Directory -Filter 'cabinet-*' |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'furniture-session.json') -PathType Leaf } |
        Sort-Object CreationTime -Descending | Select-Object -First 1
    if (!$run) { throw 'No furniture acceptance session.' }
} else { $run = Get-Item -LiteralPath $RunDirectory }
if (!$run.PSIsContainer -or $run.Name -notmatch '^cabinet-[0-9a-f]{32}$' -or
    $run.Parent.FullName -ine $lab) { throw 'Wrong furniture laboratory directory.' }
$dir = $run.FullName
$session = Read-Report $dir 'furniture-session.json'
if (!$session -or $session.RunDirectory -ine $dir -or
    $session.ModelPath -ine (Join-Path $dir 'model.b3d') -or
    $session.ScriptPath -ine (Join-Path $dir 'build-furniture.js') -or
    $session.VerifierPath -ine (Join-Path $dir 'verify-furniture.js') -or
    $session.OutputPath -ine (Join-Path $dir 'furniture-export\result.b3d')) {
    throw 'Wrong furniture session paths.'
}
if ($Action -eq 'Script') { Copy-Path $session.ScriptPath; return }
if ((Get-FileHash -LiteralPath $session.ModelPath).Hash -ine $fixtureHash) {
    throw 'Source fixture changed.'
}
foreach ($name in @('probe-failure.json','hardware-failure.json','furniture-reopen-failure.json')) {
    $failure = Read-Report $dir $name
    if ($failure) {
        [pscustomobject]@{
            Status = $failure.status
            Message = $failure.message
            Rollback = $failure.rollbackProjection
            Stage = $name
            Directory = $dir
        } | Format-List | Out-Host
        if ($failure.mounts) {
            $failure.mounts | Select-Object side,y,rootTargetCounts,targetCounts,
                transferGeometryPreserved,transferHolesPreserved | Format-Table | Out-Host
        }
        throw 'Acceptance failed or uncertain. Do not retry this session.'
    }
}
$build = Read-Report $dir 'furniture-build-result.json'
$save = Read-Report $dir 'furniture-save-result.json'
$reopen = Read-Report $dir 'furniture-reopen-result.json'
if (!$build -or $build.status -ne 'committed-in-memory' -or !$build.sourceUnchanged) {
    throw "No complete build evidence in $dir. Do not retry an uncertain build."
}
$b = $build.inspection
if ($b.hinges -ne 4 -or $b.newHoles -ne 20 -or $b.oldHoles -ne 16 -or $b.totalHoles -ne 36) {
    throw 'Unexpected furniture acceptance counts.'
}
if (!$save -or $save.status -ne 'saved-reopen-required' -or !$save.saved -or
    $save.relativePath -cne 'furniture-export/result.b3d' -or
    (Get-Item -LiteralPath $session.OutputPath).Length -ne $save.bytes -or
    (Get-FileHash -LiteralPath $session.OutputPath).Hash -ine $save.sha256) {
    throw 'Missing or invalid published output. Do not retry.'
}
if ($Action -eq 'Reopen') { Copy-Path $session.OutputPath; return }
if ($Action -eq 'Verifier') { Copy-Path $session.VerifierPath; return }
if ($reopen) {
    if ($reopen.status -ne 'reopened-verified' -or !$reopen.sourceUnchanged -or
        $reopen.sha256 -cne $save.sha256 -or $reopen.bytes -ne $save.bytes) {
        throw 'Reopen evidence mismatch.'
    }
    foreach ($key in @('objects','panels','bands','bandLengthMm','hinges','newHoles','oldHoles','totalHoles')) {
        if ($reopen.$key -ne $b.$key) { throw "Reopen mismatch: $key" }
    }
    foreach ($p in $b.holesByPanel.PSObject.Properties) {
        if ($reopen.holesByPanel.($p.Name) -ne $p.Value) { throw "Reopen drilling mismatch: $($p.Name)" }
    }
}
[pscustomobject]@{
    Status = if ($reopen) {'ReopenedVerified'} else {'SavedReopenRequired'}
    SourceUnchanged = $true
    Objects = $b.objects
    Panels = $b.panels
    Bands = $b.bands
    BandLengthMm = $b.bandLengthMm
    Hinges = $b.hinges
    NewCalculatedHoles = $b.newHoles
    TotalCalculatedHoles = $b.totalHoles
    SavedFileVerified = $true
    ReopenedVerified = [bool]$reopen
    EngineeringApproved = $false
    ManufacturingBlankSizesVerified = $false
    RunDirectory = $dir
}
$b.holesByPanel.PSObject.Properties | Select-Object Name,@{N='Holes';E={$_.Value}} | Format-Table
