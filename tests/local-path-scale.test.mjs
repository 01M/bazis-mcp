import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {canonical, canonicalEvidence} from '../scripts/local-files.mjs';

function tree(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(), 'bazis-long-local-name-')));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const leaf = path.join(root, 'first', 'second', 'third', 'fourth', 'payload.bin');
  fs.mkdirSync(path.dirname(leaf), {recursive:true});
  fs.writeFileSync(leaf, 'synthetic', {flag:'wx'});
  return {root, leaf};
}

test('canonical leaf uses one native resolution while P1 checks every ancestor', t => {
  const {leaf} = tree(t);
  const stat = t.mock.method(fs, 'lstatSync');
  const native = t.mock.method(fs.realpathSync, 'native');
  canonical(leaf, 'file');
  assert.equal(stat.mock.callCount(), 1);
  assert.equal(native.mock.callCount(), 1);
  canonicalEvidence(leaf, 'file');
  const visited = stat.mock.calls.slice(1).map(c => c.arguments[0]);
  const expected = [leaf];
  while (path.dirname(expected.at(-1)) !== expected.at(-1)) expected.push(path.dirname(expected.at(-1)));
  assert.deepStrictEqual(visited, expected);
  assert.deepStrictEqual(native.mock.calls.slice(1).map(c => c.arguments[0]), expected);
  assert.throws(() => canonical(leaf, 'directory'), /ordinary directory/);
  assert.throws(() => canonical(path.dirname(leaf), 'file'), /single-link/);
});

test('local paths reject linked ancestors, hardlinks and file symlinks', t => {
  const {root, leaf} = tree(t);
  const junction = path.join(root, 'alias');
  fs.symlinkSync(path.join(root, 'first'), junction, process.platform === 'win32' ? 'junction' : 'dir');
  const redirected = path.join(junction, 'second', 'third', 'fourth', 'payload.bin');
  for (const check of [canonical, canonicalEvidence]) {
    assert.throws(() => check(redirected, 'file'), /junction|realpath/);
    assert.throws(() => check(junction, 'directory'), /junction/);
  }
  const second = path.join(root, 'extra.bin');
  fs.linkSync(leaf, second);
  for (const check of [canonical, canonicalEvidence]) {
    for (const file of [leaf, second]) assert.throws(() => check(file, 'file'), /single-link/);
  }
  const symbolic = path.join(root, 'symbolic.bin');
  try {
    fs.symlinkSync(leaf, symbolic, 'file');
  } catch (err) {
    if (process.platform !== 'win32' || err.code !== 'EPERM' || process.env.GITHUB_ACTIONS === 'true') throw err;
    t.diagnostic('File symlink unavailable locally (EPERM). Real junction and hardlink verified.');
    return;
  }
  for (const check of [canonical, canonicalEvidence]) assert.throws(() => check(symbolic, 'file'), /Symlink/);
  t.diagnostic('Real file symlink, directory link and hardlink rejected.');
});

if (process.platform === 'win32') test('real Windows 8.3 spelling uses the ancestor walk and fails P1', t => {
  const {root, leaf} = tree(t);
  // Ask Windows for an existing alias. Never guess a suffix or change volume settings.
  for (const cwd of [root, process.env.ProgramFiles].filter(Boolean)) {
    const spelling = execFileSync('cmd.exe', ['/d', '/u', '/v:off', '/c', 'for %I in (.) do @echo "%~sI"'],
      {cwd, windowsHide:true, windowsVerbatimArguments:true, encoding:'utf16le'}).trim().slice(1, -1);
    const expanded = fs.realpathSync.native(cwd);
    if (spelling.toLowerCase() === expanded.toLowerCase()) continue;
    assert.match(spelling, /~[0-9]/);
    assert.equal(fs.realpathSync.native(spelling), expanded);
    const target = cwd === root ? path.join(spelling, path.relative(root, leaf)) : spelling;
    const kind = cwd === root ? 'file' : 'directory';
    const stat = t.mock.method(fs, 'lstatSync');
    canonical(target, kind);
    assert.ok(stat.mock.calls.some(c => c.arguments[0] === path.dirname(target)));
    assert.throws(() => canonicalEvidence(target, kind), /realpath/);
    t.diagnostic('Real Windows 8.3 alias accepted for preparation and rejected by P1.');
    return;
  }
  assert.fail('A real 8.3 alias is required for this Windows check.');
});
