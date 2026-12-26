// Test-only, serial runner. A suite pays for one pwsh startup. Each request
// gets a fresh runspace, per-call temp directory and explicit process state.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after } from 'node:test';

const driver = String.raw`
$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$original=[Environment]::GetEnvironmentVariables()
$cwd=[Environment]::CurrentDirectory
while ($null -ne ($line=[Console]::ReadLine())) {
  $request=ConvertFrom-Json -InputObject $line -AsHashtable
  $ps=[PowerShell]::Create()
  $result=@{id=$request.id;stdout='';error=$null}
  try {
    foreach($key in $request.env.Keys){[Environment]::SetEnvironmentVariable($key,$request.env[$key])}
    [Environment]::CurrentDirectory=$request.cwd
    $source='$ErrorActionPreference="Stop";$global:LASTEXITCODE=0;'+[char]10+$request.body+[char]10+'$global:caseCompleted=$true'
    [void]$ps.AddCommand('Set-Location').AddParameter('LiteralPath',$request.cwd).AddStatement().AddScript($source)
    try {
      $output=$ps.Invoke()
      $state=$ps.Runspace.SessionStateProxy
      # HadErrors includes expected exceptions caught by negative test cases.
      if ($ps.Streams.Error.Count) {throw ($ps.Streams.Error | Out-String)}
      # An explicit exit from AddScript may report Completed with exit code 0.
      if ($state.GetVariable('caseCompleted') -ne $true) {throw 'PowerShell case exited early'}
      $code=$state.GetVariable('LASTEXITCODE')
      if ($code -ne 0) {throw "PowerShell LASTEXITCODE=$code"}
      $result.stdout=($output | Out-String -Width 4096)
    } catch {
      $result.error=$_.Exception.Message + [char]10 + $_.ScriptStackTrace
    }
  } finally {
    $ps.Dispose()
    [Environment]::CurrentDirectory=$cwd
    foreach($key in [Environment]::GetEnvironmentVariables().Keys) {
      if (!$original.ContainsKey($key)) {Remove-Item -LiteralPath ('Env:'+$key)}
    }
    foreach($key in $original.Keys) {
      if ([Environment]::GetEnvironmentVariable($key) -cne $original[$key]) {
        [Environment]::SetEnvironmentVariable($key,$original[$key])
      }
    }
  }
  [Console]::WriteLine((ConvertTo-Json -Compress -InputObject $result))
}
`;

let session, busy = false, serial = 0;
function start() {
  const child = spawn('pwsh', ['-NoProfile', '-NonInteractive', '-Command', driver], { windowsHide: true });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let diagnostic = '';
  child.stderr.setEncoding('utf8').on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-8192); });
  child.on('error', error => { diagnostic += error.message; });
  child.stdin.on('error', error => { diagnostic += error.message; child.kill(); });
  const closed = new Promise(resolve => child.once('close', code => resolve(code)));
  return { child, lines, closed, diagnostic: () => diagnostic };
}

after(async () => {
  if (!session) return;
  session.child.stdin.end();
  if (await session.closed !== 0) throw Error('PowerShell host failed: ' + session.diagnostic());
});

export class PowerShellFailure extends Error {}

export async function runPowerShell(body, { cwd = process.cwd(), env = {}, timeout = 30000 } = {}) {
  if (busy) throw Error('PowerShell cases must be serial');
  const { child, lines, diagnostic } = session ??= start();
  const id = ++serial;
  const temp = mkdtempSync(join(tmpdir(), 'bazis-pwsh-'));
  const timer = setTimeout(() => child.kill(), timeout);
  busy = true;
  try {
    child.stdin.write(JSON.stringify({ id, body, cwd, env: { LOCALAPPDATA: temp, ...env, TEMP: temp, TMP: temp } }) + '\n');
    const { value, done } = await lines.next();
    if (done) throw Error('Premature PowerShell EOF or timeout: ' + diagnostic());
    const result = JSON.parse(value);
    if (result.id !== id || typeof result.stdout !== 'string') throw Error('Wrong PowerShell response');
    if (result.error !== null) {
      throw new PowerShellFailure('BAZIS_PROPERTY_SEED=' + (process.env.BAZIS_PROPERTY_SEED ?? '12648430') + '\n' + result.error);
    }
    return result;
  } finally {
    busy = false;
    clearTimeout(timer);
    rmSync(temp, { recursive: true, force: true });
  }
}
