param(
    [ValidateSet('Model', 'NoModel', 'Ping', 'Shutdown', 'Context', 'RejectContext')]
    [string] $Mode = 'Model',
    [ValidateRange(1, 65535)]
    [int] $Port = 18765,
    [ValidatePattern('^[0-9a-f]{64}$')]
    [string] $PreviousContext,
    [ValidateRange(0, 100000)]
    [int] $ExpectedObjects,
    [ValidateRange(0, 100000)]
    [int] $ExpectedPanels,
    [switch] $ExpectWritable
)

$ErrorActionPreference = 'Stop'
$tokenPath = Join-Path $env:USERPROFILE '.bazis-mcp-token'
$token = [IO.File]::ReadAllText($tokenPath).Trim()
if ($token -cnotmatch '^[0-9a-f]{64}$') { throw 'Invalid local bridge token file.' }

function Invoke-Bridge {
    param([string] $Method, [hashtable] $Parameters = @{}, [switch] $Anonymous)
    $headers = @{}
    if (!$Anonymous) { $headers.Authorization = "Bearer $token" }
    $body = ConvertTo-Json -Compress -Depth 4 @{ version = 3; method = $Method; params = $Parameters }
    $response = Invoke-WebRequest -Method Post -Uri "http://127.0.0.1:${Port}/rpc" -NoProxy -MaximumRedirection 0 `
        -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 6 -SkipHttpErrorCheck
    $payload = $response.Content | ConvertFrom-Json
    if ($payload.version -ne 3) { throw 'Bridge protocol mismatch.' }
    @{ Status = [int]$response.StatusCode; Payload = $payload }
}

function Get-Result {
    param([string] $Method, [hashtable] $Parameters = @{})
    $response = Invoke-Bridge $Method $Parameters
    if ($response.Status -ne 200 -or !$response.Payload.ok) {
        throw "$Method failed with HTTP $($response.Status) / $($response.Payload.error.code)."
    }
    $response.Payload.result
}

function Measure-PageResults {
    param([string] $Method, [string] $ModelContext)
    $offset = 0
    $seen = [Collections.Generic.HashSet[string]]::new()
    $firstUid = $null
    $rootCount = 0
    do {
        $page = Get-Result $Method @{ offset = $offset; limit = 100; modelContext = $ModelContext }
        if ($page.modelContext -cne $ModelContext) { throw 'Page context mismatch.' }
        foreach ($item in $page.items) {
            if (![string]$item.uid -or !$seen.Add([string]$item.uid)) { throw "$Method returned an empty or duplicate UID." }
            if ($Method -eq 'panels') {
                if ($item.kind -ne 'panel') { throw 'Panel filter returned another type.' }
                if ($item.geometrySemantics.lengthUnit -cne 'mm' -or
                    $item.geometrySemantics.positionFrame -cne 'ownerLocal' -or
                    $item.geometrySemantics.sizeFrame -cne 'objectLocal' -or
                    $item.geometrySemantics.boundsFrame -cne 'global') { throw 'Invalid geometry semantics.' }
                if ($null -eq $item.readIssues) { throw 'Missing readIssues.' }
                foreach ($issue in $item.readIssues) { Write-Host "Panel field unavailable: $($issue.field) / $($issue.code)" }
            }
            if ($null -eq $item.parentUid) { $rootCount++ }
            if ($null -eq $firstUid) { $firstUid = $item.uid }
        }
        if ($null -ne $page.nextOffset -and ($page.nextOffset -le $offset -or $page.nextOffset -ne $seen.Count)) {
            throw "$Method returned an invalid continuation offset."
        }
        $offset = $page.nextOffset
    } while ($null -ne $offset)
    if ($page.total -ne $seen.Count) { throw "$Method total differs from the paged count." }
    @{ Count = $seen.Count; FirstUid = $firstUid; Roots = $rootCount }
}

if ($Mode -eq 'Shutdown') {
    if (!(Get-Result 'shutdown').stopping) { throw 'Shutdown was not acknowledged.' }
    for ($attempt = 0; $attempt -lt 35; $attempt++) {
        $socket = [Net.Sockets.TcpClient]::new()
        try {
            $socket.Connect('127.0.0.1', $Port)
        } catch [Net.Sockets.SocketException] {
            if ($_.Exception.SocketErrorCode -eq [Net.Sockets.SocketError]::ConnectionRefused) {
                Write-Host 'Shutdown acknowledged and port released.'
                return
            }
            throw
        } finally {
            $socket.Dispose()
        }
        Start-Sleep -Milliseconds 200
    }
    throw 'Port remained occupied after shutdown.'
}

$anonymous = Invoke-Bridge 'ping' -Anonymous
if ($anonymous.Status -ne 401 -or $anonymous.Payload.error.code -ne 'UNAUTHORIZED') {
    throw 'Bridge did not reject an unauthenticated request.'
}
if (!(Get-Result 'ping').ready) { throw 'Bridge did not report readiness.' }
$environment = Get-Result 'environment'
$expectedReadOnly = !$ExpectWritable.IsPresent
if ($environment.api -ne 9 -or $environment.readOnly -isnot [bool] -or $environment.readOnly -ne $expectedReadOnly) {
    throw "Unexpected BAZIS environment. Expected Script API 9 and readOnly=$expectedReadOnly; received API=$($environment.api), readOnly=$($environment.readOnly)."
}

if ($Mode -eq 'Context') {
    $model = Get-Result 'model'
    if ($model.modelContext -cnotmatch '^[0-9a-f]{64}$') { throw 'Invalid model context.' }
    Write-Output $model.modelContext
    return
}
if ($Mode -eq 'RejectContext') {
    if (!$PreviousContext) { throw 'Provide -PreviousContext.' }
    $response = Invoke-Bridge 'tree' @{ modelContext = $PreviousContext }
    if ($response.Status -ne 409 -or $response.Payload.error.code -ne 'MODEL_CONTEXT_CHANGED') { throw 'Previous model context was not rejected.' }
    Write-Host 'Previous model context rejected.'
    return
}

if ($Mode -eq 'NoModel') {
    foreach ($method in @('model', 'tree', 'panels', 'object')) {
        $parameters = if ($method -eq 'object') { @{ uid = '1'; modelContext = ('0' * 64) } } elseif ($method -eq 'model') { @{} } else { @{ modelContext = ('0' * 64) } }
        $response = Invoke-Bridge $method $parameters
        if ($response.Status -ne 409 -or $response.Payload.error.code -ne 'NO_MODEL') {
            throw "$method did not report NO_MODEL. Check whether BAZIS kept an empty document active."
        }
    }
    Write-Host 'No-model handling passed.'
} elseif ($Mode -eq 'Model') {
    $model = Get-Result 'model'
    if ($model.modelContext -cnotmatch '^[0-9a-f]{64}$') { throw 'Invalid model context.' }
    $badContext = Invoke-Bridge 'tree' @{ modelContext = ('0' * 64) }
    if ($badContext.Status -ne 409 -or $badContext.Payload.error.code -ne 'MODEL_CONTEXT_CHANGED') { throw 'Stale model context was not rejected.' }
    $tree = Measure-PageResults 'tree' $model.modelContext
    $panels = Measure-PageResults 'panels' $model.modelContext
    if ($tree.Roots -ne $model.rootObjects) { throw 'Root object count differs from the tree.' }
    if ($tree.FirstUid) {
        if ((Get-Result 'object' @{ uid = $tree.FirstUid; modelContext = $model.modelContext }).uid -ne $tree.FirstUid) {
            throw 'Object lookup returned a different UID.'
        }
    }
    if ($panels.FirstUid) {
        if ((Get-Result 'object' @{ uid = $panels.FirstUid; modelContext = $model.modelContext }).kind -ne 'panel') {
            throw 'Panel lookup returned a different type.'
        }
    }
    if ($PSBoundParameters.ContainsKey('ExpectedObjects') -and $tree.Count -ne $ExpectedObjects) {
        throw 'Model differs from the expected object count.'
    }
    if ($PSBoundParameters.ContainsKey('ExpectedPanels') -and $panels.Count -ne $ExpectedPanels) {
        throw 'Model differs from the expected panel count.'
    }
    Write-Host "Model checks passed. Objects $($tree.Count), panels $($panels.Count)."
}

Write-Host "Authenticated requests passed. Script API $($environment.api), Node $($environment.node), readOnly=$($environment.readOnly)."
