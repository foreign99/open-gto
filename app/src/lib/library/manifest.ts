// The solved library's manifest (written by cfr-library tools/library.js merge) and where the
// build serves it from: <base>/current.json names the version, <base>/<version>/manifest.json lists
// the files, and each file path in the manifest is relative to the version folder.
import { POT_TYPES, potOf, type Pot, type PotType } from './matchup';
import type { LibraryTree } from './pack';

export interface LibraryEntry {
  id: string;
  role: 'library' | 'holdout';
  matchup: string;
  /** Absent in version v1-1, whose pots are all single-raised. */
  potType?: PotType;
  flop: string;
  files: { spot: string; turns: string };
  bytes: { spot: number; turns: number };
  sha256: { spot: string; turns: string };
  reachedPctPot: number;
}

export interface LibraryManifest {
  schema: 'library-manifest-v1';
  version: string;
  /** The single-raised tree, and the tree of a manifest that has no `trees`. */
  tree: LibraryTree;
  /** One tree per pot type, in a manifest with more than one kind of pot. */
  trees?: Partial<Record<PotType, LibraryTree>>;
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
  if (m.trees !== undefined && (typeof m.trees !== 'object' || m.trees === null)) {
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

/** The tree of one pot type: `trees` when the manifest has it, else the single `tree`. */
export function treeFor(manifest: Pick<LibraryManifest, 'tree' | 'trees'>, potType: PotType): LibraryTree {
  return manifest.trees?.[potType] ?? manifest.tree;
}

/** A match-up's pot type: its first library entry's, else the match-up id's suffix. */
export function potTypeOf(manifest: LibraryManifest, matchup: string): PotType {
  const entry = manifest.entries.find((e) => e.matchup === matchup);
  return potOf(matchup, entry?.potType).potType;
}

/** The pot types the installed library has pots for, in the order single-raised, three-bet, four-bet. */
export function availablePotTypes(manifest: LibraryManifest): PotType[] {
  const have = new Set(availableMatchups(manifest).map((m) => potTypeOf(manifest, m)));
  return POT_TYPES.filter((t) => have.has(t));
}

/** The available match-ups of one pot type, in the order the manifest lists them. */
export function matchupsOfType(manifest: LibraryManifest, potType: PotType): string[] {
  return availableMatchups(manifest).filter((m) => potTypeOf(manifest, m) === potType);
}

/** Where Explore opens: button against big blind, else the first single-raised pot, else the first pot. */
export function defaultMatchup(manifest: LibraryManifest): string | undefined {
  const all = availableMatchups(manifest);
  if (all.includes('btn-vs-bb')) return 'btn-vs-bb';
  return matchupsOfType(manifest, 'SRP')[0] ?? all[0];
}

/** Every available match-up as a pot, in the manifest's order. */
export function availablePots(manifest: LibraryManifest): Pot[] {
  return availableMatchups(manifest).map((m) => potOf(m, manifest.entries.find((e) => e.matchup === m)?.potType));
}
