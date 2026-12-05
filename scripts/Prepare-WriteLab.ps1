param(
    [Parameter(Mandatory)]
    [string] $SourceModel,
    [switch] $Authorize,
    [switch] $AuthorizeSave
)

$ErrorActionPreference = 'Stop'
if (!$Authorize) { throw 'Explicit local operator authorization is required (-Authorize).' }
$expected = 'FB3415E8A6229C0B6113247B89138E9602BF7866B590C762BBB491BBC93F8E5B'

function Assert-NoReparsePoint([string] $Path) {
    $item = Get-Item -LiteralPath $Path -Force
    while ($null -ne $item) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Reparse points are not permitted in laboratory paths.'
        }
        if ($item.FullName -eq [IO.Path]::GetPathRoot($item.FullName)) { break }
        $parent = [IO.Path]::GetDirectoryName($item.FullName)
        if (!$parent -or $parent -eq $item.FullName) { break }
        $item = Get-Item -LiteralPath $parent -Force
    }
}

$source = Get-Item -LiteralPath $SourceModel
Assert-NoReparsePoint $source.FullName
if ($source.PSIsContainer -or $source.Length -ne 31158 -or
    (Get-FileHash -LiteralPath $source.FullName -Algorithm SHA256).Hash -cne $expected) {
    throw 'Only the known synthetic creation-probe fixture is permitted.'
}
Assert-NoReparsePoint $env:LOCALAPPDATA
$lab = Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
if (!(Test-Path -LiteralPath $lab)) { New-Item -ItemType Directory -Path $lab | Out-Null }
Assert-NoReparsePoint $lab
$run = Join-Path $lab ('write-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run | Out-Null
Assert-NoReparsePoint $run
$model = Join-Path $run 'model.b3d'
[IO.File]::Copy($source.FullName, $model, $false)
Assert-NoReparsePoint $model
if ((Get-FileHash -LiteralPath $model -Algorithm SHA256).Hash -cne $expected) {
    throw 'Copied fixture hash mismatch.'
}

$scope = if ($AuthorizeSave) { 'create-panel-in-block-and-save' } else { 'create-panel-in-block' }
$grant = @{
    filename = $model
    sha256 = $expected.ToLowerInvariant()
    scope = $scope
    expiresAt = [DateTimeOffset]::UtcNow.AddMinutes(15).ToUnixTimeMilliseconds()
} | ConvertTo-Json -Compress
$repo = Split-Path -Parent $PSScriptRoot
$template = [IO.File]::ReadAllText((Join-Path $repo 'bridge\bazis-bridge.js'))
$marker = 'const localGrant = null; // BAZIS_LOCAL_GRANT'
if ([regex]::Matches($template, [regex]::Escape($marker)).Count -ne 1) {
    throw 'Unexpected bridge template.'
}
$script = Join-Path $run 'bridge.js'
$content = $template.Replace($marker, ('const localGrant = ' + $grant + '; // BAZIS_LOCAL_GRANT'))
$stream = [IO.File]::Open($script, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try {
    $bytes = [Text.UTF8Encoding]::new($false).GetBytes($content)
    $stream.Write($bytes, 0, $bytes.Length)
} finally { $stream.Dispose() }
[pscustomobject]@{
    ModelPath = $model
    ScriptPath = $script
    ExpiresInMinutes = 15
    AuthorizedAttempts = 1
    AuthorizedSaveAttempts = [int]$AuthorizeSave.IsPresent
}
