import { describe, expect, it } from 'vitest';
import { availableMatchups, libraryEntries, type LibraryManifest } from '../src/lib/library/manifest';
import { matchupLine, raiserTitle } from '../src/lib/library/matchup';
import { groupFlops } from '../src/lib/library/texture';
import fixture from './fixtures/library/manifest.json';
import { MULTI_PLAN, multiMatchupManifest } from './fixtures/library/multi-manifest';

// Needs no installed library: one committed fixture entry stands in for every flop the plan lists.
const template = (fixture as LibraryManifest).entries.find((e) => e.role === 'library')!;
const real: LibraryManifest = {
  ...(fixture as LibraryManifest),
  entries: [...new Set(Object.values(MULTI_PLAN).flat())].map((flop) => ({ ...template, id: `btn-vs-bb__${flop}`, flop })),
};
const fake = multiMatchupManifest(real);

describe('a manifest with several match-ups', () => {
  it('offers every match-up in manifest order, with no code change', () => {
    expect(availableMatchups(fake)).toEqual(['utg-vs-bb', 'hj-vs-bb', 'co-vs-bb', 'btn-vs-bb']);
  });

  it('lists each match-up its own flops', () => {
    for (const [matchup, flops] of Object.entries(MULTI_PLAN)) {
      expect(libraryEntries(fake, matchup).map((e) => e.flop).sort()).toEqual([...flops].sort());
    }
  });

  it('names the raiser in plain words', () => {
    expect(availableMatchups(fake).map(raiserTitle)).toEqual(['First seat', 'Hijack', 'Cutoff', 'Button']);
    expect(matchupLine('btn-vs-bb')).toBe('Button raised, big blind called');
  });

  it('groups each match-up list on its own', () => {
    const titles = (m: string) => groupFlops(libraryEntries(fake, m).map((e) => e.flop)).map((g) => g.title);
    expect(titles('utg-vs-bb')).toEqual(['King high']);
    expect(titles('btn-vs-bb')).toEqual(['King high', 'Low and connected', 'Paired', 'Three of one suit']);
  });
});
