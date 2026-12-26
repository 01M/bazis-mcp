import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { property } from '../fixtures/property.mjs';
import { findPinnedFixture, localLabPath, readPinnedFixture, readSingleLinkFile, canonicalEvidence } from '../scripts/local-files.mjs';

const data = Buffer.from('BZ85 synthetic test payload');
const pin = { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
const cabinet = 'cabinet-' + 'a'.repeat(32);
const measured = 'measured-' + 'b'.repeat(32);

function setup(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync.native(tmpdir()), 'bazis-fixture-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const lab = path.join(root, 'BazisMcpLab');
  fs.mkdirSync(lab);
  return { root, lab, put(dir, name, bytes = data) {
    const file = path.join(lab, dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes, { flag: 'wx' });
    return file;
  } };
}

test('fixture discovery accepts only the two fixed names beneath direct lab children', t => {
  const { lab, put } = setup(t);
  put(cabinet, 'Start-MeasuredDraft.b3d');
  put(measured, 'model.b3d');
  put(measured, 'candidate.b3d');
  put(measured + '0', 'Start-MeasuredDraft.b3d');
  put(path.join('nested', cabinet), 'model.b3d');
  assert.throws(() => findPinnedFixture(lab, pin), /No pinned/);
  const first = put(measured, 'Start-MeasuredDraft.b3d');
  assert.deepEqual(findPinnedFixture(lab, pin), data);
  fs.writeFileSync(first, Buffer.alloc(data.length));
  assert.throws(() => findPinnedFixture(lab, pin), /No pinned/);
  put(cabinet, 'model.b3d');
  assert.deepEqual(findPinnedFixture(lab, pin), data);
  assert.throws(() => readPinnedFixture(first, pin), /digest mismatch/);
});

test('Windows short aliases preserve preparation compatibility but never change P1 evidence spelling', t => {
  const { lab, put } = setup(t);
  const file = put(cabinet, 'model.b3d');
  const native = fs.realpathSync.native;
  t.mock.method(fs.realpathSync, 'native', input => input === lab ? lab + '-expanded' : native(input));
  assert.deepEqual(findPinnedFixture(lab, pin), data);
  assert.throws(() => canonicalEvidence(lab, 'directory'), /realpath/);
  assert.throws(() => readSingleLinkFile(file, data.length), /realpath/);
});

test('fixture paths reject linked files and linked parents without reading bytes', t => {
  const { lab, put } = setup(t);
  const actual = put(cabinet, 'model.b3d');
  fs.linkSync(actual, path.join(lab, 'hardlink.b3d'));
  put('outside-search', 'Start-MeasuredDraft.b3d');
  fs.symlinkSync(path.join(lab, 'outside-search'), path.join(lab, measured),
    process.platform === 'win32' ? 'junction' : 'dir');
  const reads = t.mock.method(fs, 'readSync');
  assert.throws(() => readPinnedFixture(actual, pin), /single-link/);
  assert.throws(() => readPinnedFixture(path.join(lab, measured, 'Start-MeasuredDraft.b3d'), pin), /junction|realpath/);
  assert.throws(() => findPinnedFixture(lab, pin), /No pinned/);
  assert.equal(reads.mock.callCount(), 0);
});

test('fixture search requires absolute local app data and refuses a redirected lab root', t => {
  const { root, lab, put } = setup(t);
  const original = process.env.LOCALAPPDATA;
  t.after(() => {
    if (original === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = original;
  });
  delete process.env.LOCALAPPDATA;
  assert.throws(localLabPath, /absolute local/);
  process.env.LOCALAPPDATA = '.';
  assert.throws(localLabPath, /absolute local/);
  if (process.platform === 'win32') {
    process.env.LOCALAPPDATA = '/drive-relative';
    assert.throws(localLabPath, /absolute local/);
  }
  process.env.LOCALAPPDATA = '//server/share';
  assert.throws(localLabPath, /absolute local/);
  process.env.LOCALAPPDATA = root;
  assert.equal(localLabPath(), lab);
  put(cabinet, 'model.b3d');
  const redirect = path.join(root, 'linked-lab');
  fs.symlinkSync(lab, redirect, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => findPinnedFixture(redirect, pin), /junction|realpath/);
});

test('property: fixture size and digest are independently enforced before use', t => {
  const { lab, put } = setup(t);
  const file = put(cabinet, 'model.b3d');
  const reads = t.mock.method(fs, 'readSync');
  property('fixture-pin', 24, r => {
    const bad = Buffer.from(data);
    bad[r.int(0, bad.length - 1)] ^= r.int(1, 255);
    fs.writeFileSync(file, bad);
    assert.throws(() => readPinnedFixture(file, pin), /digest mismatch/);
    assert.throws(() => findPinnedFixture(lab, pin), /No pinned/);
    for (const length of [r.int(1, data.length - 1), r.int(data.length + 1, 8192)]) {
      fs.writeFileSync(file, Buffer.alloc(length));
      const before = reads.mock.callCount();
      assert.throws(() => readPinnedFixture(file, pin), /incorrectly sized/);
      assert.equal(reads.mock.callCount(), before);
    }
  });
});
