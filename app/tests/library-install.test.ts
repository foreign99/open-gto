import { execFileSync } from 'node:child_process';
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
