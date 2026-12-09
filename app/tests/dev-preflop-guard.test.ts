import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertNotSolved,
  DEV_PLACEHOLDER_TARGETS,
  SOLVED_FILE_NAMES,
} from '../scripts/dev-preflop-guard.mjs';

const folders: string[] = [];
function tempFolder(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gto-guard-'));
  folders.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of folders.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('dev placeholder generator guard', () => {
  it('does not list the solved six-player cash file as a target', () => {
    const names = DEV_PLACEHOLDER_TARGETS.map(([game, format, stack]) => `${game}-${format}-${stack}bb.json`);
    for (const solved of SOLVED_FILE_NAMES) expect(names).not.toContain(solved);
  });

  it('refuses to write the solved six-player file, even into an empty folder', () => {
    expect(() => assertNotSolved(tempFolder(), 'cash-6max-100bb.json')).toThrow(/solved charts/);
  });

  it('refuses to overwrite any file whose source status is solved', () => {
    const dir = tempFolder();
    fs.writeFileSync(path.join(dir, 'cash-9max-100bb.json'), JSON.stringify({ source: { status: 'solved' } }));
    expect(() => assertNotSolved(dir, 'cash-9max-100bb.json')).toThrow(/"solved"/);
  });

  it('allows a placeholder file to be replaced or created', () => {
    const dir = tempFolder();
    expect(() => assertNotSolved(dir, 'cash-9max-100bb.json')).not.toThrow();
    fs.writeFileSync(path.join(dir, 'cash-9max-100bb.json'), JSON.stringify({ source: { status: 'dev-placeholder' } }));
    expect(() => assertNotSolved(dir, 'cash-9max-100bb.json')).not.toThrow();
  });
});
