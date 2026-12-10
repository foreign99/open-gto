import type { LibraryManifest } from '../../../src/lib/library/manifest';

/** Which flops each match-up lists, in the order the match-ups are listed. */
export const MULTI_PLAN: Record<string, string[]> = {
  'utg-vs-bb': ['Kc9d3h'],
  'hj-vs-bb': ['Qc9c6c', 'KdKc9h'],
  'co-vs-bb': ['Qc9c6c', '8c6d4h', 'Kc9d3h'],
  'btn-vs-bb': ['Kc9d3h', 'KdKc9h', 'Qc9c6c', '8c6d4h', 'KcJc9d'],
};

/**
 * A small made-up manifest with several match-ups, built from one real manifest: every entry
 * points at a real file of that flop, so a flop opens whichever match-up lists it. Only the
 * match-up names and which flops each lists differ.
 */
export function multiMatchupManifest(real: LibraryManifest, plan: Record<string, string[]> = MULTI_PLAN): LibraryManifest {
  const byFlop = new Map(real.entries.filter((e) => e.role === 'library').map((e) => [e.flop, e]));
  const entries = Object.entries(plan).flatMap(([matchup, flops]) =>
    flops.map((flop) => {
      const source = byFlop.get(flop);
      if (!source) throw new Error(`the real manifest has no library flop ${flop}`);
      return { ...source, id: `${matchup}__${flop}`, matchup };
    }),
  );
  return {
    ...real,
    matchups: Object.keys(plan),
    flops: [...new Set(Object.values(plan).flat())],
    entries,
  };
}
