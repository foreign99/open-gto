// The solved library's manifest (written by cfr-library tools/library.js merge) and where the
// build serves it from: <base>/current.json names the version, <base>/<version>/manifest.json lists
// the files, and each file path in the manifest is relative to the version folder.
import type { LibraryTree } from './pack';

export interface LibraryEntry {
  id: string;
  role: 'library' | 'holdout';
  matchup: string;
  flop: string;
  files: { spot: string; turns: string };
  bytes: { spot: number; turns: number };
  sha256: { spot: string; turns: string };
  reachedPctPot: number;
}

export interface LibraryManifest {
  schema: 'library-manifest-v1';
  version: string;
  tree: LibraryTree;
  solve: { targetExploitability: number; rakePct: number; rakeCapBb: number };
  matchups: string[];
  flops: string[];
  entries: LibraryEntry[];
}

export interface LibraryPointer {
  version: string;
}

/** Where the library is served from. Set VITE_LIBRARY_BASE_URL to point a build elsewhere. */
export const LIBRARY_BASE: string =
  (import.meta.env?.VITE_LIBRARY_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '/library';

const SAFE_SEGMENT = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,128}$/;

/** True for a version name that stays one folder under the library base. */
export function isSafeVersion(version: unknown): version is string {
  return typeof version === 'string' && SAFE_SEGMENT.test(version);
}

/** True for a relative file path that stays inside the version folder: no `..`, no leading slash, no scheme. */
export function isSafeFilePath(path: unknown): path is string {
  return typeof path === 'string' && path.length <= 512 && path.split('/').every((segment) => SAFE_SEGMENT.test(segment));
}

export function versionBase(version: string, base: string = LIBRARY_BASE): string {
  return `${base}/${encodeURIComponent(version)}`;
}

export function checkManifest(value: unknown): LibraryManifest {
  const m = value as Partial<LibraryManifest> | null;
  if (!m || m.schema !== 'library-manifest-v1' || !Array.isArray(m.entries) || !m.tree) {
    throw new Error('The library list is not in a form this page can read.');
  }
  return m as LibraryManifest;
}

/** The entries Explore offers: library flops only. Held-out flops exist to test neighbours. */
export function libraryEntries(manifest: LibraryManifest, matchup: string): LibraryEntry[] {
  return manifest.entries.filter((e) => e.role === 'library' && e.matchup === matchup);
}

/** Match-ups that have at least one library flop, in the order the manifest lists them. */
export function availableMatchups(manifest: LibraryManifest): string[] {
  return manifest.matchups.filter((m) => libraryEntries(manifest, m).length > 0);
}
