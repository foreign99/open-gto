// Copies a verified solved library (the merged output of cfr-library tools/library.js) into
// app/public/library/<version>/ for the build, and points app/public/library/current.json at it.
//
//   node scripts/install-library.mjs --from <library-out> [--prune] [--allow-missing]
//
// Reads version v1-1 (one tree, single-raised pots) and v2 (a tree per pot type in `trees`, a `potType` on each
// entry). A partial v2 library installs with --allow-missing: a pot with fewer flops lists only those, and a
// pot with none is left out, so Explore does not offer it.
//
// Checks before anything is copied: the manifest schema and counts, every library flop's two files
// (present, byte count and sha256 as the manifest says, none over 25 MiB), and the file count of
// the whole build (Cloudflare Pages takes at most 20,000 files). Held-out flops are not copied:
// they exist to test neighbours, and Explore does not offer them.
// --prune removes other versions from app/public/library; without it they stay and are counted.
// The copy goes to <version>.part and is renamed into place, retrying while Windows holds a folder.
// A run that stopped half way leaves at most a .part or .old folder, which the next run clears.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renameWithRetry } from './library-files.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// INSTALL_LIBRARY_PUBLIC points the install at another public folder (the tests use a temp one).
const PUBLIC = process.env.INSTALL_LIBRARY_PUBLIC ? path.resolve(process.env.INSTALL_LIBRARY_PUBLIC) : path.join(APP, 'public');
const TARGET = path.join(PUBLIC, 'library');
const POT_TYPES = ['SRP', '3BP', '4BP'];
const MAX_FILES = 20000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
// Files the build adds beside public/: 34 measured in app/dist on 9 Dec 2026, with room to grow.
const APP_FILES_ALLOWANCE = 100;

function fail(message) {
  console.error(`install-library: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = { prune: false, allowMissing: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--prune') out.prune = true;
    else if (argv[i] === '--allow-missing') out.allowMissing = true;
    else if (argv[i] === '--from') out.from = argv[++i];
    else fail(`unknown argument ${argv[i]}`);
  }
  if (!out.from) fail('usage: node scripts/install-library.mjs --from <library-out> [--prune] [--allow-missing]');
  return out;
}

/** The pot types and trees of a v2 manifest must be known ones, and every entry needs a tree to read. */
function checkPotTypes(manifest, library) {
  const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObject(manifest.tree)) fail('manifest has no tree');
  if (manifest.trees !== undefined) {
    if (!isObject(manifest.trees)) fail('manifest trees is not an object');
    for (const [type, tree] of Object.entries(manifest.trees)) {
      if (!POT_TYPES.includes(type)) fail(`trees has the unknown pot type ${type}`);
      if (!isObject(tree)) fail(`trees.${type} is not a tree`);
    }
  }
  for (const e of library) {
    if (e.potType !== undefined && !POT_TYPES.includes(e.potType)) fail(`${e.id}: unknown pot type ${e.potType}`);
    if (e.potType && manifest.trees && !manifest.trees[e.potType] && e.potType !== 'SRP') {
      fail(`${e.id}: no tree for pot type ${e.potType}`);
    }
  }
}

function countFiles(dir, skip = () => false) {
  if (!existsSync(dir)) return { files: 0, largest: 0, largestPath: '' };
  let files = 0;
  let largest = 0;
  let largestPath = '';
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (skip(p)) continue;
    if (e.isDirectory()) {
      const sub = countFiles(p, skip);
      files += sub.files;
      if (sub.largest > largest) ({ largest, largestPath } = sub);
    } else {
      files++;
      const size = statSync(p).size;
      if (size > largest) {
        largest = size;
        largestPath = p;
      }
    }
  }
  return { files, largest, largestPath };
}

/** Moves the new copy into place; if that fails, puts the old version back so current.json still holds. */
function swapIn(temp, dest, old) {
  const hadOld = existsSync(dest);
  try {
    if (hadOld) renameWithRetry(dest, old);
    renameWithRetry(temp, dest);
  } catch (error) {
    const stranded = hadOld && !existsSync(dest) && !restore(old, dest);
    const left = stranded ? ` The installed version is at ${old}; the next run moves it back first.` : '';
    fail(`${error.message}${left}`);
  }
}

function restore(old, dest) {
  try {
    renameWithRetry(old, dest);
    return true;
  } catch {
    return false;
  }
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const from = path.resolve(args.from);
  const manifestPath = path.join(from, 'manifest.json');
  if (!existsSync(manifestPath)) fail(`${manifestPath} not found`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  if (manifest.schema !== 'library-manifest-v1') fail(`manifest schema ${manifest.schema}, expected library-manifest-v1`);
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(manifest.version ?? '')) fail(`version "${manifest.version}" is not a safe folder name`);
  const t = manifest.totals ?? {};
  if (t.done !== manifest.entries.length) fail(`totals.done is ${t.done} but the manifest lists ${manifest.entries.length} entries`);
  if ((t.missing?.length || t.failed?.length) && !args.allowMissing) {
    fail(`${t.missing?.length ?? 0} missing and ${t.failed?.length ?? 0} failed jobs; pass --allow-missing to install the rest`);
  }

  const library = manifest.entries.filter((e) => e.role === 'library');
  const want = new Set(manifest.matchups.flatMap((m) => manifest.flops.map((f) => `${m}__${f}`)));
  const have = new Set(library.map((e) => e.id));
  const absent = [...want].filter((id) => !have.has(id));
  if (absent.length && !args.allowMissing) fail(`${absent.length} library flops have no entry, first ${absent[0]}`);
  if (library.length === 0) fail('no library entries');
  checkPotTypes(manifest, library);

  for (const e of library) {
    for (const kind of ['spot', 'turns']) {
      const rel = e.files[kind];
      if (rel.includes('..') || path.isAbsolute(rel)) fail(`${e.id}: unsafe path ${rel}`);
      const p = path.join(from, rel);
      if (!existsSync(p)) fail(`${e.id}: ${rel} is missing`);
      const buf = readFileSync(p);
      if (buf.length !== e.bytes[kind]) fail(`${e.id}: ${rel} has ${buf.length} bytes, the manifest says ${e.bytes[kind]}`);
      if (buf.length > MAX_FILE_BYTES) fail(`${e.id}: ${rel} is over 25 MiB`);
      if (sha256(buf) !== e.sha256[kind]) fail(`${e.id}: ${rel} does not match its sha256`);
    }
  }

  const dest = path.join(TARGET, manifest.version);
  const temp = `${dest}.part`;
  const old = `${dest}.old`;
  const replaced = (p) => p === dest || p === temp || p === old || p === path.join(TARGET, 'current.json') || (args.prune && path.dirname(p) === TARGET);
  const others = countFiles(PUBLIC, replaced);
  const adding = library.length * 2 + 2; // the flop files, manifest.json, current.json
  const total = others.files + adding + APP_FILES_ALLOWANCE;
  if (total > MAX_FILES) fail(`the build would hold about ${total} files, over the ${MAX_FILES} limit`);
  if (others.largest > MAX_FILE_BYTES) fail(`${others.largestPath} is over 25 MiB`);

  const clear = (p) => rmSync(p, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 });
  // A run that failed between its two renames left the installed version at .old: put it back.
  if (!existsSync(dest) && existsSync(old)) renameWithRetry(old, dest);
  clear(temp);
  clear(old);
  for (const e of library) {
    for (const kind of ['spot', 'turns']) {
      const out = path.join(temp, e.files[kind]);
      mkdirSync(path.dirname(out), { recursive: true });
      copyFileSync(path.join(from, e.files[kind]), out);
    }
  }
  copyFileSync(manifestPath, path.join(temp, 'manifest.json'));
  swapIn(temp, dest, old);
  clear(old);
  if (args.prune) {
    for (const name of readdirSync(TARGET)) {
      const p = path.join(TARGET, name);
      if (p !== dest && name !== 'current.json') rmSync(p, { recursive: true, force: true });
    }
  }
  writeFileSync(path.join(TARGET, 'current.json'), JSON.stringify({ version: manifest.version }) + '\n');

  const bytes = library.reduce((s, e) => s + e.bytes.spot + e.bytes.turns, 0);
  const matchups = [...new Set(library.map((e) => e.matchup))];
  const noFlops = manifest.matchups.filter((m) => !matchups.includes(m));
  console.log(
    `installed library ${manifest.version}: ${library.length} flops (${matchups.join(', ')}), ${library.length * 2} files, ` +
      `${(bytes / 2 ** 20).toFixed(1)} MiB; build about ${total} files of ${MAX_FILES}` +
      (manifest.entries.length > library.length ? `; ${manifest.entries.length - library.length} held-out flops not copied` : '') +
      (noFlops.length ? `; ${noFlops.length} ${noFlops.length === 1 ? 'pot has' : 'pots have'} no flops and ${noFlops.length === 1 ? 'is' : 'are'} not offered (${noFlops.join(', ')})` : ''),
  );
}

main();
