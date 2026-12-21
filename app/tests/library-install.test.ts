import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkInstalledLibrary, renameWithRetry } from '../scripts/library-files.mjs';

const INSTALL = path.resolve(__dirname, '../scripts/install-library.mjs');
const folders: string[] = [];
afterEach(() => {
  for (const dir of folders.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});
function tempFolder(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gto-library-'));
  folders.push(dir);
  return dir;
}

const sha = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');
const FLOPS = ['Kc9d3h', 'Qc9c6c'];

/** A two-flop library in the shape cfr-library writes, with small made-up files. */
function writeSource(dir: string, version: string): void {
  const entries = FLOPS.map((flop, i) => {
    const files = { spot: `files/btn-vs-bb/${flop}.spot`, turns: `files/btn-vs-bb/${flop}.turns` };
    const body = { spot: Buffer.from(`spot ${flop} ${i}`), turns: Buffer.from(`turns ${flop} ${i}`.repeat(10)) };
    for (const kind of ['spot', 'turns'] as const) {
      fs.mkdirSync(path.join(dir, 'files/btn-vs-bb'), { recursive: true });
      fs.writeFileSync(path.join(dir, files[kind]), body[kind]);
    }
    return {
      id: `btn-vs-bb__${flop}`,
      role: 'library',
      matchup: 'btn-vs-bb',
      flop,
      files,
      bytes: { spot: body.spot.length, turns: body.turns.length },
      sha256: { spot: sha(body.spot), turns: sha(body.turns) },
    };
  });
  const manifest = {
    schema: 'library-manifest-v1',
    version,
    tree: { flopBets: '33,75' },
    matchups: ['btn-vs-bb'],
    flops: FLOPS,
    totals: { jobs: 2, done: 2, missing: [], failed: [], files: 4 },
    entries,
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
}

function install(source: string, publicDir: string): string {
  return execFileSync(process.execPath, [INSTALL, '--from', source, '--prune'], {
    env: { ...process.env, INSTALL_LIBRARY_PUBLIC: publicDir },
    encoding: 'utf8',
  });
}

function installed(version: string) {
  const source = tempFolder();
  const publicDir = tempFolder();
  writeSource(source, version);
  install(source, publicDir);
  return { source, publicDir, library: path.join(publicDir, 'library') };
}

/** A partial v2 library: a tree per pot type, a pot with two flops, one with one flop and one with none. */
type Manifest = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function writeV2Source(dir: string, version: string, tweak: (m: Manifest) => void = () => {}): void {
  const plan: [string, string, string][] = [
    ['btn-vs-bb-3bet', '3BP', 'Kc9d3h'],
    ['btn-vs-bb-3bet', '3BP', 'Qc9c6c'],
    ['sb-vs-bb-4bet', '4BP', 'Kc9d3h'],
  ];
  const entries = plan.map(([matchup, potType, flop], i) => {
    const files = { spot: `files/${matchup}/${flop}.spot`, turns: `files/${matchup}/${flop}.turns` };
    const body = { spot: Buffer.from(`spot ${matchup} ${flop} ${i}`), turns: Buffer.from(`turns ${matchup} ${flop} ${i}`.repeat(10)) };
    fs.mkdirSync(path.join(dir, `files/${matchup}`), { recursive: true });
    for (const kind of ['spot', 'turns'] as const) fs.writeFileSync(path.join(dir, files[kind]), body[kind]);
    return {
      id: `${matchup}__${flop}`,
      role: 'library',
      matchup,
      potType,
      flop,
      files,
      bytes: { spot: body.spot.length, turns: body.turns.length },
      sha256: { spot: sha(body.spot), turns: sha(body.turns) },
    };
  });
  const tree = { flopBets: '33,75' };
  const manifest: Manifest = {
    schema: 'library-manifest-v1',
    version,
    tree,
    trees: { SRP: tree, '3BP': { flopBets: '25,66' }, '4BP': { flopBets: '33' } },
    matchups: ['btn-vs-bb-3bet', 'sb-vs-bb-4bet', 'co-vs-btn'],
    flops: ['Kc9d3h', 'Qc9c6c'],
    totals: { jobs: 6, done: 3, missing: ['sb-vs-bb-4bet__Qc9c6c', 'co-vs-btn__Kc9d3h', 'co-vs-btn__Qc9c6c'], failed: [], files: 6 },
    entries,
  };
  tweak(manifest);
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
}

function installV2(tweak?: (m: Manifest) => void, args: string[] = ['--allow-missing']) {
  const source = tempFolder();
  const publicDir = tempFolder();
  writeV2Source(source, 'v2-test', tweak);
  const run = spawnSync(process.execPath, [INSTALL, '--from', source, ...args], {
    env: { ...process.env, INSTALL_LIBRARY_PUBLIC: publicDir },
    encoding: 'utf8',
  });
  return { run, library: path.join(publicDir, 'library') };
}

const locked = (code = 'EPERM') => Object.assign(new Error(`${code}: operation not permitted`), { code });

describe('renameWithRetry', () => {
  it('tries again while the folder is locked, then succeeds', () => {
    let calls = 0;
    const waited: number[] = [];
    const rename = () => {
      calls++;
      if (calls < 3) throw locked();
    };
    expect(renameWithRetry('a', 'b', { rename, sleep: (ms) => waited.push(ms), waits: [10, 20, 40] })).toBe(2);
    expect(waited).toEqual([10, 20]);
  });

  it('gives up with a plain message once the waits run out', () => {
    const rename = () => {
      throw locked('EBUSY');
    };
    expect(() => renameWithRetry('a.part', 'a', { rename, sleep: () => {}, waits: [10, 20] })).toThrow(
      /could not rename a\.part to a \(EBUSY\) after 3 tries.*Another program is holding the folder/,
    );
  });

  it('does not retry other errors', () => {
    let calls = 0;
    const rename = () => {
      calls++;
      throw Object.assign(new Error('gone'), { code: 'ENOENT' });
    };
    expect(() => renameWithRetry('a', 'b', { rename, sleep: () => {} })).toThrow('gone');
    expect(calls).toBe(1);
  });
});

describe('install-library with a v2 manifest', () => {
  it('installs a partial library and leaves out the pot with no flops', () => {
    const { run, library } = installV2();
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('3 flops (btn-vs-bb-3bet, sb-vs-bb-4bet)');
    expect(run.stdout).toContain('1 pot has no flops and is not offered (co-vs-btn)');
    const manifest = JSON.parse(fs.readFileSync(path.join(library, 'v2-test/manifest.json'), 'utf8'));
    expect(Object.keys(manifest.trees)).toEqual(['SRP', '3BP', '4BP']);
    expect(fs.existsSync(path.join(library, 'v2-test/files/btn-vs-bb-3bet/Qc9c6c.spot'))).toBe(true);
    expect(fs.existsSync(path.join(library, 'v2-test/files/sb-vs-bb-4bet/Qc9c6c.spot'))).toBe(false);
    expect(checkInstalledLibrary(library)).toEqual([]);
  });

  it('refuses a partial library unless told to allow missing flops', () => {
    const { run } = installV2(undefined, []);
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/3 missing and 0 failed jobs/);
  });

  it('refuses an unknown pot type and an entry whose pot type has no tree', () => {
    expect(installV2((m) => (m.entries[0].potType = '5BP')).run.stderr).toMatch(/unknown pot type 5BP/);
    expect(installV2((m) => delete m.trees['3BP']).run.stderr).toMatch(/no tree for pot type 3BP/);
    expect(installV2((m) => (m.trees.XYZ = m.tree)).run.stderr).toMatch(/unknown pot type XYZ/);
  });

  it('still installs a v1-1 manifest with one tree and no pot types', () => {
    const { library } = installed('v9-1');
    expect(fs.existsSync(path.join(library, 'v9-1/manifest.json'))).toBe(true);
  });
});

describe('install-library', () => {
  it('installs, and the release check passes', () => {
    const { library } = installed('v9-1');
    expect(JSON.parse(fs.readFileSync(path.join(library, 'current.json'), 'utf8'))).toEqual({ version: 'v9-1' });
    expect(checkInstalledLibrary(library)).toEqual([]);
  });

  it('runs again safely after an install that stopped half way', () => {
    const { source, publicDir, library } = installed('v9-1');
    // The state a failed swap leaves: a half copy at .part, the installed version moved to .old.
    fs.mkdirSync(path.join(library, 'v9-1.part/files'), { recursive: true });
    fs.writeFileSync(path.join(library, 'v9-1.part/files/half.spot'), 'half');
    fs.renameSync(path.join(library, 'v9-1'), path.join(library, 'v9-1.old'));
    install(source, publicDir);
    expect(fs.readdirSync(library).sort()).toEqual(['current.json', 'v9-1']);
    expect(checkInstalledLibrary(library)).toEqual([]);
  });
});

describe('checkInstalledLibrary, the release gate', () => {
  it('refuses when nothing is installed', () => {
    expect(checkInstalledLibrary(tempFolder())[0]).toMatch(/current\.json is missing/);
  });

  it('refuses when the folder current.json names is missing', () => {
    const { library } = installed('v9-1');
    fs.writeFileSync(path.join(library, 'current.json'), JSON.stringify({ version: 'v9-2' }));
    expect(checkInstalledLibrary(library)).toEqual([expect.stringMatching(/names v9-2, but .* is missing/)]);
  });

  it('refuses a pilot library', () => {
    const { library } = installed('pilot-2');
    expect(checkInstalledLibrary(library)).toEqual([expect.stringMatching(/pilot-2, a pilot library/)]);
  });

  it('refuses a file whose bytes changed', () => {
    const { library } = installed('v9-1');
    const file = path.join(library, 'v9-1/files/btn-vs-bb/Kc9d3h.spot');
    const body = fs.readFileSync(file);
    body[0] ^= 1;
    fs.writeFileSync(file, body);
    expect(checkInstalledLibrary(library)).toEqual(['btn-vs-bb__Kc9d3h: files/btn-vs-bb/Kc9d3h.spot does not match its sha256']);
  });

  it('refuses a missing file and a file the manifest does not list', () => {
    const { library } = installed('v9-1');
    fs.rmSync(path.join(library, 'v9-1/files/btn-vs-bb/Qc9c6c.turns'));
    fs.writeFileSync(path.join(library, 'v9-1/files/btn-vs-bb/extra.spot'), 'x');
    const problems = checkInstalledLibrary(library);
    expect(problems).toContain('1 file is not in the manifest, first files/btn-vs-bb/extra.spot');
    expect(problems).toContain('btn-vs-bb__Qc9c6c: files/btn-vs-bb/Qc9c6c.turns is missing');
  });

  it('refuses a manifest whose file count disagrees with its totals', () => {
    const { library } = installed('v9-1');
    const manifestPath = path.join(library, 'v9-1/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.totals.files = 6;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    expect(checkInstalledLibrary(library)).toEqual(['the manifest lists 4 library files, its totals say 6']);
  });
});
