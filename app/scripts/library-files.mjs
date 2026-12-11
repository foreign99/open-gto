// Shared by install-library.mjs and check-library.mjs: a rename that survives Windows briefly
// locking a folder, and the check that the installed library is the one its manifest describes.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import path from 'node:path';

/** Waits between rename tries, in ms: about 6 s in all. */
export const RENAME_WAITS = [100, 200, 400, 800, 1600, 3200];
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Renames `from` to `to`, trying again while Windows holds the folder (a virus scanner, the search
 * indexer or an open Explorer window). Throws a plain message once the waits run out.
 */
export function renameWithRetry(from, to, { rename = renameSync, sleep = sleepSync, waits = RENAME_WAITS } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      rename(from, to);
      return attempt;
    } catch (error) {
      if (!LOCKED.has(error?.code)) throw error;
      if (attempt >= waits.length) {
        const seconds = (waits.reduce((s, w) => s + w, 0) / 1000).toFixed(1);
        throw new Error(
          `could not rename ${from} to ${to} (${error.code}) after ${attempt + 1} tries over ${seconds} s. ` +
            'Another program is holding the folder: close Explorer windows, editors and dev servers that use it, then run the install again.',
        );
      }
      sleep(waits[attempt]);
    }
  }
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function listFiles(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listFiles(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

/**
 * Checks the library a release would ship: the version current.json names is installed, is not a
 * pilot, and its folder holds exactly the files its manifest lists, each with the stated size and
 * sha256. Returns the problems found; an empty list means the library is fit to release.
 */
export function checkInstalledLibrary(libraryDir) {
  const currentPath = path.join(libraryDir, 'current.json');
  if (!existsSync(currentPath)) return [`${currentPath} is missing; install a library first`];
  let version;
  try {
    version = JSON.parse(readFileSync(currentPath, 'utf8')).version;
  } catch {
    return [`${currentPath} is not valid JSON`];
  }
  if (typeof version !== 'string' || !/^[a-z0-9][a-z0-9.-]*$/.test(version)) return [`current.json names no valid version`];
  if (/^pilot/i.test(version)) return [`current.json names ${version}, a pilot library; install the full library to release`];

  const dir = path.join(libraryDir, version);
  const manifestPath = path.join(dir, 'manifest.json');
  if (!existsSync(dir)) return [`current.json names ${version}, but ${dir} is missing`];
  if (!existsSync(manifestPath)) return [`${manifestPath} is missing`];
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const problems = [];
  if (manifest.version !== version) problems.push(`the manifest in ${version} says version ${manifest.version}`);
  if (/pilot/i.test(manifest.version ?? '')) problems.push(`the manifest version ${manifest.version} is a pilot`);

  const library = (manifest.entries ?? []).filter((e) => e.role === 'library');
  const heldOut = (manifest.entries ?? []).length - library.length;
  const listed = new Set(library.flatMap((e) => [e.files.spot, e.files.turns]));
  const expected = (manifest.totals?.files ?? -1) - heldOut * 2;
  if (library.length === 0) problems.push('the manifest lists no library flops');
  if (listed.size !== expected) problems.push(`the manifest lists ${listed.size} library files, its totals say ${expected}`);

  const onDisk = listFiles(dir).filter((f) => f !== 'manifest.json');
  const extra = onDisk.filter((f) => !listed.has(f));
  if (onDisk.length !== listed.size) problems.push(`${version} holds ${onDisk.length} files, the manifest lists ${listed.size}`);
  if (extra.length) problems.push(`${extra.length === 1 ? '1 file is' : `${extra.length} files are`} not in the manifest, first ${extra[0]}`);

  for (const e of library) {
    for (const kind of ['spot', 'turns']) {
      const p = path.join(dir, e.files[kind]);
      if (!existsSync(p)) {
        problems.push(`${e.id}: ${e.files[kind]} is missing`);
        continue;
      }
      const buf = readFileSync(p);
      if (buf.length !== e.bytes[kind]) problems.push(`${e.id}: ${e.files[kind]} has ${buf.length} bytes, the manifest says ${e.bytes[kind]}`);
      else if (sha256(buf) !== e.sha256[kind]) problems.push(`${e.id}: ${e.files[kind]} does not match its sha256`);
    }
  }
  return problems;
}
