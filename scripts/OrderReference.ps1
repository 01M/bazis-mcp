[CmdletBinding()]
param([switch]$Collect)
$ErrorActionPreference = 'Stop'
$lab = Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
if ($Collect) {
    $file = Get-ChildItem -LiteralPath $lab -Directory -Filter 'reference-*' |
        ForEach-Object {
            $p = Join-Path $_.FullName 'reference.json'
            if (Test-Path -LiteralPath $p -PathType Leaf) { Get-Item -LiteralPath $p }
        } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (!$file) { throw 'No reference report found. Run the native script first.' }
    $report = Get-Content -LiteralPath $file.FullName -Raw | ConvertFrom-Json
    $report.summary | Format-List | Out-Host
    Set-Clipboard -Value $file.FullName
    explorer.exe "/select,$($file.FullName)"
    Write-Host "Reference: $($file.FullName)"
    return
}
$source = Join-Path (Split-Path $PSScriptRoot -Parent) 'bridge\inspect-order-reference.js'
$template = Get-Content -LiteralPath $source -Raw
$marker = 'const catalogCandidates = []; // BAZIS_REFERENCE_CATALOG'
if (!$template.Contains($marker)) { throw 'Unexpected reference script template.' }
$catalog = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bazis\Фурнитура\Antarion'
$candidates = @()
if (Test-Path -LiteralPath $catalog -PathType Container) {
    $candidates = @(Get-ChildItem -LiteralPath $catalog -File -Recurse |
        Where-Object {
            $_.Extension -in '.fr3d','.f3d' -and
            $_.FullName -match 'TANDEM|MOVENTO|LEGRABOX|MERIVOBOX|METABOX'
        } | ForEach-Object { [IO.Path]::GetRelativePath($catalog,$_.FullName) })
}
$json = ConvertTo-Json -InputObject $candidates -Compress
$dir = Join-Path $lab ('reference-script-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$script = Join-Path $dir 'inspect-reference.js'
$template.Replace($marker, "const catalogCandidates = $json; // BAZIS_REFERENCE_CATALOG") |
    Set-Content -LiteralPath $script -Encoding utf8NoBOM
Set-Clipboard -Value $script
Write-Host "Reference script copied to clipboard: $script"
Write-Host "Catalog candidate files: $($candidates.Count)"
Write-Host 'Open a saved, approved copy of a completed order and run this script in BAZIS. It reads the model only.'
