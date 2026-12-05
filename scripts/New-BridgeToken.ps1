$ErrorActionPreference = 'Stop'
$tokenPath = Join-Path $env:USERPROFILE '.bazis-mcp-token'
if (Test-Path -LiteralPath $tokenPath) {
    $existing = [IO.File]::ReadAllText($tokenPath).Trim()
    if ($existing -cnotmatch '^[0-9a-f]{64}$') { throw 'Existing token file has an invalid format.' }
    Write-Host 'Using the existing BAZIS bridge token file.'
    return
}
$token = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
$stream = [IO.File]::Open($tokenPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try {
    $bytes = [Text.Encoding]::ASCII.GetBytes($token)
    $stream.Write($bytes, 0, $bytes.Length)
} finally {
    $stream.Dispose()
}
Write-Host 'BAZIS bridge token created in your Windows profile.'
