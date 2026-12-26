// Intake pins an operator-supplied file. Only API 9 can establish model.Count.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {localLabPath,privateDirectory,readSingleLinkFile,requireLocal} from './local-files.mjs';
import {PINNED_SYNTHETIC_FIXTURE} from './measured-draft-plan.mjs';

const limit = 64 * 1024 * 1024;

export function emptySeedPin(data) {
  if (!Buffer.isBuffer(data) || data.length <= 4 || data.length > limit ||
      !data.subarray(0,4).equals(Buffer.from('BZ85'))) throw Error('Expected a bounded BZ85 seed.');
  const sha256 = createHash('sha256').update(data).digest('hex');
  if (sha256 === PINNED_SYNTHETIC_FIXTURE.sha256) throw Error('The legacy fixture cannot be an empty seed.');
  return {bytes:data.length,sha256};
}

// lstat identifies junctions and symlinks. Also reject mapped network drives
// and other Windows reparse tags (including cloud placeholders) before reading.
// The path is data only, never part of the command.
function checkWindowsSource(file) {
  if (process.platform !== 'win32') return;
  const command = `
    $ErrorActionPreference = 'Stop'
    $paths = @($env:BAZIS_SEED_INPUT, $env:LOCALAPPDATA)
    $lab = [IO.Path]::Combine($env:LOCALAPPDATA,'BazisMcpLab')
    if ([IO.Directory]::Exists($lab)) { $paths += $lab }
    foreach ($p in $paths) {
      $drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($p))
      if ($drive.DriveType -notin 'Fixed','Removable','Ram') { exit 1 }
      while ($p) {
        if ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) { exit 1 }
        $p = [IO.Path]::GetDirectoryName($p)
      }
    }`;
  localLabPath();
  try {
    execFileSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',command],
      {env:{...process.env,BAZIS_SEED_INPUT:file},windowsHide:true,stdio:'ignore',timeout:15000});
  } catch {
    throw Error('Cannot establish a local seed path without reparse points.');
  }
}

export function readEmptySeed(file) {
  requireLocal(file);
  if (path.extname(file).toLowerCase() !== '.b3d' || path.normalize(file) !== file)
    throw Error('Expected a canonical .b3d seed path.');
  checkWindowsSource(file);
  privateDirectory(path.dirname(file));
  const data = readSingleLinkFile(file,limit);
  emptySeedPin(data);
  return data;
}
