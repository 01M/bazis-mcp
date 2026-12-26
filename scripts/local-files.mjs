// Leaf module shared by offline preparation and the independent P1 evidence intake.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const key = s => process.platform === 'win32' ? s.toLowerCase() : s;

// The native resolver expands Windows 8.3 aliases. P1 evidence has always
// required the expanded spelling. Local preparation accepts either Windows
// spelling while refusing junctions and links.
export const canonical = (target, kind) => checkPath(target, kind, fs.realpathSync, true);
export const canonicalEvidence = (target, kind) => checkPath(target, kind, fs.realpathSync.native);

function checkPath(target, kind, realpath, fast = false) {
  if (typeof target !== 'string' || !path.isAbsolute(target) || path.normalize(target) !== target ||
      key(path.resolve(target)) !== key(target)) throw Error('Noncanonical path.');
  let resolveEach = true;
  for (let cursor = target; ; cursor = path.dirname(cursor)) {
    const stat = fs.lstatSync(cursor, { bigint: true });
    if (stat.isSymbolicLink()) throw Error('Symlink or junction in path.');
    if (cursor === target && kind === 'file') {
      if (!stat.isFile() || stat.nlink !== 1n) throw Error('Expected single-link regular file.');
    } else if ((cursor !== target || kind === 'directory') && !stat.isDirectory()) {
      throw Error('Expected ordinary directory.');
    }
    if (fast && cursor === target) {
      // Exact native resolution covers every component of the existing leaf.
      // On case-only differences still lstat every parent (case-sensitive NTFS).
      // 8.3 aliases and redirects use the original full component walk.
      const resolved = fs.realpathSync.native(target);
      if (resolved === target) return;
      resolveEach = key(resolved) !== key(target);
    }
    if (resolveEach && key(realpath(cursor)) !== key(cursor)) throw Error('Noncanonical realpath.');
    if (path.dirname(cursor) === cursor) break;
  }
}

const sameMetadata = (a, b) => a.isFile() && b.isFile() && a.ino === b.ino && a.size === b.size &&
  a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs && a.nlink === 1n && b.nlink === 1n;
const sameFile = (a, b) => a.dev === b.dev && sameMetadata(a, b);

// Windows Node 22.14 reports different dev identifiers via path and handle.
// Compare devices within each API and reopen the path to verify volume + inode.
function matchesPath(file, stat, initial) {
  const current = fs.lstatSync(file, { bigint: true });
  if (!sameFile(initial, current) || !sameMetadata(stat, current)) return false;
  if (process.platform !== 'win32') return sameFile(stat, current);
  const probe = fs.openSync(file, fs.constants.O_RDONLY);
  try {
    return sameFile(stat, fs.fstatSync(probe, { bigint: true }));
  } finally {
    fs.closeSync(probe);
  }
}

export function readSingleLinkFile(file, max, { exactSize = false, nativeSpelling = true } = {}) {
  const checkFile = nativeSpelling ? canonicalEvidence : canonical;
  checkFile(file, 'file');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fs.fstatSync(fd, { bigint: true });
    const initial = fs.lstatSync(file, { bigint: true });
    if (!stat.isFile() || stat.ino === 0n || stat.size <= 0n || stat.size > BigInt(max) ||
        (exactSize && stat.size !== BigInt(max)) || !matchesPath(file, stat, initial)) {
      throw Error('Unstable, empty or incorrectly sized evidence.');
    }
    const buf = Buffer.alloc(Number(stat.size));
    let offset = 0;
    while (offset < buf.length) {
      const got = fs.readSync(fd, buf, offset, buf.length - offset, null);
      if (!got) throw Error('Evidence truncated.');
      offset += got;
    }
    checkFile(file, 'file');
    if (!sameFile(stat, fs.fstatSync(fd, { bigint: true })) || !matchesPath(file, stat, initial)) {
      throw Error('Evidence changed while reading.');
    }
    return buf;
  } finally {
    fs.closeSync(fd);
  }
}

export function requireLocal(target) {
  if (!target || !path.isAbsolute(target) || /^[/\\]{2}/.test(target) ||
      (process.platform === 'win32' && path.parse(target).root.length === 1) ||
      target.slice(path.parse(target).root.length).includes(':')) {
    throw Error('Expected an absolute local path.');
  }
}

export function localLabPath() {
  const base = process.env.LOCALAPPDATA;
  requireLocal(base);
  return path.join(base, 'BazisMcpLab');
}

export function privateDirectory(dir) {
  requireLocal(dir);
  canonicalEvidence(dir, 'directory');
  for (let p=dir;;p=path.dirname(p)) {
    if (fs.lstatSync(path.join(p,'.git'),{throwIfNoEntry:false}) || path.basename(p).toLowerCase()==='.git')
      throw Error('Private inputs and output must be outside Git');
    if (path.dirname(p)===p) break;
  }
  return dir;
}

export function ensureLocalLab() {
  const lab = localLabPath();
  privateDirectory(process.env.LOCALAPPDATA);
  if (!fs.lstatSync(lab, {throwIfNoEntry:false})) fs.mkdirSync(lab);
  return privateDirectory(lab);
}

// The pin comes from the trusted preparer, never a CLI/MCP parameter.
export function readPinnedFixture(filename, pin) {
  const file = path.resolve(filename);
  requireLocal(file);
  const bytes = readSingleLinkFile(file, pin.bytes, { exactSize: true, nativeSpelling: false });
  if (createHash('sha256').update(bytes).digest('hex') !== pin.sha256) {
    throw Error('Synthetic fixture digest mismatch. Never substitute a customer B3D.');
  }
  return bytes;
}

export function findPinnedFixture(lab, pin) {
  requireLocal(lab);
  canonical(lab);
  for (const entry of fs.readdirSync(lab, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    let filename;
    if (/^cabinet-[a-f0-9]{32}$/i.test(entry.name)) filename = 'model.b3d';
    else if (/^measured-[a-f0-9]{32}$/i.test(entry.name)) filename = 'Start-MeasuredDraft.b3d';
    else continue;
    try {
      return readPinnedFixture(path.join(lab, entry.name, filename), pin);
    } catch {
      // Other sessions can be incomplete, inaccessible or unrelated.
    }
  }
  throw Error('No pinned synthetic fixture in BazisMcpLab. Never substitute a customer B3D.');
}
