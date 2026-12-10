import { describe, expect, it } from 'vitest';
import { seatName } from '../src/components/drill/seat-info';
import { LONG_NAMES } from '../src/lib/hand-builder/layout';
import { seatTitle } from '../src/lib/postflop';
import { seatFullName } from '../src/lib/seat-rules';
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
    expect(availableMatchups(fake).map(raiserTitle)).toEqual(['Under the gun', 'Hijack', 'Cutoff', 'Button']);
    expect(matchupLine('btn-vs-bb')).toBe('Button raised, big blind called');
  });

  it('calls the first seat the same thing in the match-up button, the decision panel, the charts and the hand builder', () => {
    const button = raiserTitle('utg-vs-bb');
    expect(button).toBe('Under the gun');
    expect(seatTitle('UTG')).toBe(button);
    expect(seatName('UTG')).toBe(button);
    expect(seatFullName('UTG')).toBe(button);
    expect(LONG_NAMES.UTG).toBe(button);
    expect(matchupLine('utg-vs-bb')).toBe('Under the gun raised, big blind called');
    expect(JSON.stringify(availableMatchups(fake).map(raiserTitle))).not.toMatch(/first seat/i);
  });

  it('groups each match-up list on its own', () => {
    const titles = (m: string) => groupFlops(libraryEntries(fake, m).map((e) => e.flop)).map((g) => g.title);
    expect(titles('utg-vs-bb')).toEqual(['King high']);
    expect(titles('btn-vs-bb')).toEqual(['King high', 'Low and connected', 'Paired', 'Three of one suit']);
  });
});
