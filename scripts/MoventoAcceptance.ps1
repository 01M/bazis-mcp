[CmdletBinding()]
param(
    [ValidateSet('Prepare','Script','Reopen','Verifier','Summary')]
    [string]$Action = 'Prepare',
    [string]$ReferenceModel,
    [string]$ReferencePath,
    [string]$RunDirectory,
    [ValidateRange(0,100)][int]$UnitIndex = 0,
    [double]$WidthMm,
    [switch]$ExplicitGeometry,
    [switch]$AutoReopen
)
$ErrorActionPreference = 'Stop'
$lab = Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
$fixtureHash = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'
function Report([string]$Directory,[string]$Name) {
    $p = Join-Path $Directory $Name
    if (Test-Path -LiteralPath $p -PathType Leaf) { Get-Content -LiteralPath $p -Raw | ConvertFrom-Json }
}
function Copy-Path([string]$Path) {
    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw "File not found: $Path" }
    Set-Clipboard -Value $Path
    Write-Host "Clipboard: $Path"
}
if ($Action -eq 'Prepare') {
    if (!$ReferencePath) {
        $ReferencePath = Get-ChildItem -LiteralPath $lab -Directory -Filter 'reference-*' |
            ForEach-Object {
                $p = Join-Path $_.FullName 'reference.json'
                if (Test-Path -LiteralPath $p -PathType Leaf) { Get-Item -LiteralPath $p }
            } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$ReferencePath) { throw 'No reference report.' }
    $ReferencePath = (Resolve-Path -LiteralPath $ReferencePath).Path
    $ref = Get-Content -LiteralPath $ReferencePath -Raw | ConvertFrom-Json
    if (!$ReferenceModel) {
        # Only hash files of the reported size. Do not scan the whole PC or cloud folders.
        $ReferenceModel = Get-ChildItem -LiteralPath (Join-Path $HOME 'Downloads') -Filter '*.b3d' -File -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.Length -eq $ref.source.bytes -and (Get-FileHash -LiteralPath $_.FullName).Hash -ieq $ref.source.sha256 } |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$ReferenceModel) {
        Add-Type -AssemblyName System.Windows.Forms
        $dialog = [System.Windows.Forms.OpenFileDialog]::new()
        try {
            $dialog.Title = 'Select the original B3D used for the captured reference (read only)'
            $dialog.Filter = 'BAZIS model (*.b3d)|*.b3d'
            $dialog.InitialDirectory = Join-Path $HOME 'Downloads'
            if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { throw 'No reference B3D selected.' }
            $ReferenceModel = $dialog.FileName
        } finally { $dialog.Dispose() }
    }
    $ReferenceModel = (Resolve-Path -LiteralPath $ReferenceModel).Path
    if ((Get-FileHash -LiteralPath $ReferenceModel).Hash -ine $ref.source.sha256) { throw 'The selected B3D is not the captured reference.' }
    $fixture = Get-ChildItem -LiteralPath $lab -Directory -Filter 'cabinet-*' |
        ForEach-Object {
            $p = Join-Path $_.FullName 'model.b3d'
            if (Test-Path -LiteralPath $p -PathType Leaf) { Get-Item -LiteralPath $p }
        } | Where-Object { $_.Length -eq 31158 -and (Get-FileHash -LiteralPath $_.FullName).Hash -ieq $fixtureHash } |
        Select-Object -First 1 -ExpandProperty FullName
    if (!$fixture) { throw 'No pinned synthetic fixture.' }
    $catalog = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bazis\Фурнитура\Antarion'
    $script = Join-Path $PSScriptRoot 'Prepare-MoventoReference.mjs'
    $width = if ($PSBoundParameters.ContainsKey('WidthMm')) { $WidthMm.ToString([Globalization.CultureInfo]::InvariantCulture) } else { 'reference' }
    $elastic = if ($ExplicitGeometry) { 'explicit' } else { 'native-first' }
    $reload = if ($AutoReopen) { 'auto' } else { 'manual' }
    $json = node $script $ReferencePath $ReferenceModel $fixture $catalog --authorize --authorize-save $UnitIndex $width $elastic $reload
    if ($LASTEXITCODE -ne 0) { throw 'Preparation failed.' }
    $session = $json | ConvertFrom-Json
    $session | Format-List | Out-Host
    Copy-Path $session.ModelPath
    return
}
if (!$RunDirectory) {
    $RunDirectory = Get-ChildItem -LiteralPath $lab -Directory -Filter 'movento-*' |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'session.json') -PathType Leaf } |
        Sort-Object CreationTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (!$RunDirectory) { throw 'No module session.' }
$dir = (Resolve-Path -LiteralPath $RunDirectory).Path
if ((Split-Path $dir -Parent) -ine $lab -or (Split-Path $dir -Leaf) -notmatch '^movento-[a-f0-9]{32}$') {
    throw 'Wrong module directory.'
}
$session = Report $dir 'session.json'
if (!$session -or $session.RunDirectory -ine $dir -or
    $session.ModelPath -ine (Join-Path $dir 'model.b3d') -or
    $session.ScriptPath -ine (Join-Path $dir 'build-movento.js') -or
    $session.OutputPath -ine (Join-Path $dir 'export\result.b3d') -or
    $session.VerifierPath -ine (Join-Path $dir 'verify-movento.js')) { throw 'Wrong module session.' }
if ($Action -eq 'Script') { Copy-Path $session.ScriptPath; return }
foreach ($name in @('build-failure.json','reopen-failure.json')) {
    $failed = Report $dir $name
    if ($failed) {
        $failed | ConvertTo-Json -Depth 20 | Out-Host
        throw "Module failed at $name; do not retry this session."
    }
}
$build = Report $dir 'build-result.json'
if (!$build -or $build.status -ne 'saved-draft') { throw 'No completed module build. Check native log; do not rerun uncertain writes.' }
$inputHash = if ($session.TemplateSha256) { $session.TemplateSha256 } else { $fixtureHash }
if ($session.TemplateSha256 -and (Get-FileHash -LiteralPath $session.TemplatePath).Hash -ine $inputHash) { throw 'Original template changed.' }
if ((Get-FileHash -LiteralPath $session.ModelPath).Hash -ine $inputHash -or
    (Get-FileHash -LiteralPath $session.OutputPath).Hash -ine $build.file.sha256 -or
    (Get-Item -LiteralPath $session.OutputPath).Length -ne $build.file.bytes) { throw 'File verification failed.' }
if ($Action -eq 'Reopen') { Copy-Path $session.OutputPath; return }
if ($Action -eq 'Verifier') { Copy-Path $session.VerifierPath; return }
$reopen = Report $dir 'reopen-result.json'
if ($reopen -and ($reopen.status -ne 'reopened-draft' -or $reopen.file.sha256 -cne $build.file.sha256 -or
    !$reopen.inspection.runnerHolesMatched -or !$reopen.inspection.joineryHolesMatched)) { throw 'Reopen evidence mismatch.' }
$b = $build.inspection
if (!$b.runnerHolesMatched -or !$b.joineryHolesMatched -or
    $b.panels.Count -ne ($session.ExpectedWallPanels + $session.ExpectedDrawerPanels) -or
    $b.joinery.Count -ne $session.ExpectedJoinery -or $b.joineryHoles.Count -ne $session.ExpectedJoineryHoles -or
    $b.runnerHoles.Count -ne $session.ExpectedRunnerHoles) { throw 'Unexpected acceptance counts.' }
[pscustomobject]@{
    Status = if ($reopen) {'ReopenedReferenceDraft'} else {'SavedReopenRequired'}
    SourceUnchanged = $true
    CarcassWidthMm = $session.CarcassWidthMm
    BuildMethod = $build.buildMethod
    TemplateWidthMm = $session.TemplateWidthMm
    ElasticDiagnostic = $build.elasticDiagnostic
    ReopenMethod = $reopen.method
    FixtureFree = ($b.fixtureFree -eq $true -and $reopen.inspection.fixtureFree -eq $true)
    PositionsVerified = ($b.positionsVerified -eq $true -and $reopen.inspection.positionsVerified -eq $true)
    Panels = $b.panels.Count
    Bands = ($b.panels | Measure-Object bands -Sum).Sum
    Veneers = ($b.panels | Measure-Object veneers -Sum).Sum
    NativeJoinery = $b.joinery.Count
    JoineryHoles = $b.joineryHoles.Count
    RunnerHoles = $b.runnerHoles.Count
    TotalHoles = $b.joineryHoles.Count + $b.runnerHoles.Count
    SavedFileVerified = $true
    ReopenedVerified = [bool]$reopen
    EngineeringApproved = $false
    ManufacturingBlankSizesVerified = $false
    RunDirectory = $dir
}
