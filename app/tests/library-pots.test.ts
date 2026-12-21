import { describe, expect, it } from 'vitest';
import notes from '../src/content/library/notes.json';
import { describeLibraryTree, LIVE_RIVER } from '../src/lib/library/describe';
import {
  availablePotTypes,
  availablePots,
  checkManifest,
  defaultMatchup,
  matchupsOfType,
  potTypeOf,
  treeFor,
  type LibraryEntry,
  type LibraryManifest,
} from '../src/lib/library/manifest';
import {
  matchupLine,
  potFromHeader,
  choosePot,
  hasOtherPlayers,
  inTableOrder,
  openersOf,
  otherGroupName,
  othersOf,
  type PotChange,
  potLabel,
  spotLabel,
  potLine,
  potOf,
  raiserTitle,
  usesPlainLabels,
} from '../src/lib/library/matchup';
import { describePreflopLine } from '../src/lib/postflop';
import fixture from './fixtures/library/manifest.json';

const base = fixture as unknown as LibraryManifest;
const srpTree = base.tree;
const threeTree = { ...srpTree, flopBets: '25,66', riverRaises: 'allin' };
const fourTree = { ...srpTree, flopBets: '33', flopRaises: 'allin', turnBets: '50', riverBets: 'allin', riverRaises: 'allin', raiseCap: 1 };

function entry(matchup: string, potType?: LibraryEntry['potType'], flop = 'Kc9d3h'): LibraryEntry {
  return { ...base.entries[0], id: `${matchup}__${flop}`, matchup, flop, ...(potType ? { potType } : {}) };
}

const v2: LibraryManifest = {
  ...base,
  version: 'v2-test',
  trees: { SRP: srpTree, '3BP': threeTree, '4BP': fourTree },
  matchups: ['btn-vs-bb-3bet', 'sb-vs-bb-4bet', 'co-vs-btn', 'sb-vs-bb', 'utg-vs-sb-3bet'],
  flops: ['Kc9d3h'],
  entries: [entry('btn-vs-bb-3bet', '3BP'), entry('sb-vs-bb-4bet', '4BP'), entry('co-vs-btn', 'SRP'), entry('sb-vs-bb', 'SRP')],
};

describe('the preflop line from data', () => {
  it('names a raise the big blind called', () => {
    expect(matchupLine('btn-vs-bb')).toBe('Button raised, big blind called');
    expect(matchupLine('utg-vs-btn', 'SRP')).toBe('Under the gun raised, button called');
  });

  it('keeps the opener first when the opener is out of position', () => {
    const line = describePreflopLine({ potType: 'SRP', openerSeat: 'SB', oopSeat: 'SB', ipSeat: 'BB' });
    expect(line).toBe('Small blind raised, big blind called');
    expect(matchupLine('sb-vs-bb', 'SRP')).toBe(line);
  });

  it('names a caller who is not the big blind', () => {
    expect(describePreflopLine({ potType: 'SRP', openerSeat: 'CO', oopSeat: 'CO', ipSeat: 'BTN' })).toBe('Cutoff raised, button called');
  });

  it('writes the three-bet line', () => {
    expect(describePreflopLine({ potType: '3BP', openerSeat: 'BTN', oopSeat: 'BB', ipSeat: 'BTN' })).toBe(
      'Button raised, big blind re-raised, button called',
    );
    expect(matchupLine('co-vs-btn-3bet', '3BP')).toBe('Cutoff raised, button re-raised, cutoff called');
  });

  it('writes the four-bet line', () => {
    expect(describePreflopLine({ potType: '4BP', openerSeat: 'SB', oopSeat: 'SB', ipSeat: 'BB' })).toBe(
      'Small blind raised, big blind re-raised, small blind four-bet, big blind called',
    );
  });

  it('treats a seat pair without an opener as the seat in position having raised', () => {
    expect(describePreflopLine({ potType: 'SRP', oopSeat: 'BB', ipSeat: 'BTN' })).toBe('Button raised, big blind called');
  });

  it('reads a version v1-1 header with no pot type or opener as a single-raised pot', () => {
    const pot = potFromHeader({ id: 'co-vs-bb', oop: 'BB', ip: 'CO' });
    expect(pot).toMatchObject({ potType: 'SRP', opener: 'co', other: 'bb' });
    expect(potLine(pot)).toBe('Cutoff raised, big blind called');
  });

  it('takes the opener and pot type from a v2 header, not from the id', () => {
    const pot = potFromHeader({ id: 'sb-vs-bb-4bet', oop: 'SB', ip: 'BB', potType: '4BP', opener: 'SB' });
    expect(potLine(pot)).toBe('Small blind raised, big blind re-raised, small blind four-bet, big blind called');
    const other = potFromHeader({ id: 'x', oop: 'CO', ip: 'BTN', potType: '3BP', opener: 'CO' });
    expect(potLine(other)).toBe('Cutoff raised, button re-raised, cutoff called');
  });

  it('uses the manifest pot type before the id suffix', () => {
    expect(potOf('btn-vs-bb-3bet').potType).toBe('3BP');
    expect(potOf('sb-vs-bb-4bet').potType).toBe('4BP');
    expect(potOf('sb-vs-bb', '3BP').potType).toBe('3BP');
    expect(raiserTitle('sb-vs-bb')).toBe('Small blind');
  });

  it('has no dashes as punctuation in any line', () => {
    for (const t of ['SRP', '3BP', '4BP']) expect(matchupLine('btn-vs-bb', t)).not.toMatch(/[\u2013\u2014]|--/);
  });
});

describe('a manifest with several pot types', () => {
  it('reads the tree of the pot type and falls back to tree', () => {
    expect(treeFor(v2, '3BP')).toBe(threeTree);
    expect(treeFor(v2, '4BP')).toBe(fourTree);
    expect(treeFor(base, '3BP')).toBe(base.tree);
    expect(treeFor({ tree: srpTree, trees: { SRP: threeTree } }, '4BP')).toBe(srpTree);
  });

  it('reads a pot type from the entry', () => {
    expect(potTypeOf(v2, 'sb-vs-bb-4bet')).toBe('4BP');
    expect(potTypeOf(base, 'btn-vs-bb')).toBe('SRP');
  });

  it('offers only the kinds and pots it has flops for, in kind order', () => {
    expect(availablePotTypes(v2)).toEqual(['SRP', '3BP', '4BP']);
    expect(matchupsOfType(v2, 'SRP')).toEqual(['co-vs-btn', 'sb-vs-bb']);
    expect(availablePots(v2).map((p) => p.id)).not.toContain('utg-vs-sb-3bet');
    const noFour: LibraryManifest = { ...v2, entries: v2.entries.filter((e) => e.potType !== '4BP') };
    expect(availablePotTypes(noFour)).toEqual(['SRP', '3BP']);
  });

  it('opens on button against big blind, else the first single-raised pot', () => {
    expect(defaultMatchup(v2)).toBe('co-vs-btn');
    expect(defaultMatchup({ ...v2, matchups: [...v2.matchups, 'btn-vs-bb'], entries: [...v2.entries, entry('btn-vs-bb', 'SRP')] })).toBe('btn-vs-bb');
    expect(defaultMatchup({ ...v2, entries: v2.entries.filter((e) => e.potType !== 'SRP') })).toBe('btn-vs-bb-3bet');
  });

  it('checks a manifest that has trees', () => {
    expect(checkManifest(v2)).toBe(v2);
    expect(() => checkManifest({ ...v2, trees: 'x' })).toThrow(/not in a form/);
    expect(checkManifest(base)).toBe(base);
  });

  it('labels pots by opener alone only when every pot is a raise the big blind called', () => {
    expect(usesPlainLabels(availablePots(base))).toBe(true);
    const pots = availablePots(v2);
    expect(usesPlainLabels(pots)).toBe(false);
    expect(potLabel(potOf('sb-vs-bb'), false)).toBe('Small blind vs big blind');
    expect(potLabel(potOf('btn-vs-bb'), true)).toBe('Button');
    expect(spotLabel(potOf('btn-vs-bb'), true)).toBe('Button');
    expect(spotLabel(potOf('btn-vs-bb', 'SRP'), false)).toBe('Button vs big blind');
    expect(spotLabel(potOf('btn-vs-bb-3bet'), false)).toBe('Button vs big blind, three-bet');
    expect(spotLabel(potOf('sb-vs-bb-4bet'), false)).toBe('Small blind vs big blind, four-bet');
  });

  it('puts openers and other players in table order', () => {
    const pots = [potOf('btn-vs-sb'), potOf('utg-vs-bb'), potOf('btn-vs-bb'), potOf('sb-vs-bb'), potOf('co-vs-btn'), potOf('btn-vs-co')];
    expect(openersOf(pots, 'SRP')).toEqual(['utg', 'co', 'btn', 'sb']);
    expect(othersOf(pots, 'SRP', 'btn')).toEqual(['co', 'sb', 'bb']);
    expect(inTableOrder(pots).map((p) => p.id)).toEqual(['utg-vs-bb', 'co-vs-btn', 'btn-vs-co', 'btn-vs-sb', 'btn-vs-bb', 'sb-vs-bb']);
    expect(openersOf(pots, '3BP')).toEqual([]);
  });

  it('asks for the other player only when some pot has one that is not the big blind', () => {
    expect(hasOtherPlayers(availablePots(base))).toBe(false);
    expect(hasOtherPlayers(availablePots(v2))).toBe(true);
    expect(otherGroupName('SRP')).toBe('Who called');
    expect(otherGroupName('3BP')).toBe('Who re-raised');
    expect(otherGroupName('4BP')).toBe('Who re-raised');
  });

  describe('choosePot', () => {
    const pots = ['btn-vs-bb', 'btn-vs-sb', 'co-vs-bb', 'btn-vs-bb-3bet', 'btn-vs-sb-3bet', 'co-vs-btn-3bet', 'sb-vs-bb-4bet', 'btn-vs-bb-4bet'].map((id) => potOf(id));
    const id = (current: string, change: PotChange) => choosePot(pots, potOf(current), change)?.id;

    it('keeps opener and other player when the kind changes and that pot exists', () => {
      expect(id('btn-vs-sb', { kind: '3BP' })).toBe('btn-vs-sb-3bet');
      expect(id('btn-vs-bb', { kind: '4BP' })).toBe('btn-vs-bb-4bet');
    });

    it('keeps the opener, then falls back to the first pot of the kind', () => {
      expect(id('btn-vs-sb', { kind: '4BP' })).toBe('btn-vs-bb-4bet');
      expect(id('co-vs-bb', { kind: '3BP' })).toBe('co-vs-btn-3bet');
      expect(id('co-vs-bb', { kind: '4BP' })).toBe('btn-vs-bb-4bet');
    });

    it('keeps the other player when the opener changes and that pot exists', () => {
      expect(id('btn-vs-bb', { opener: 'co' })).toBe('co-vs-bb');
      expect(id('btn-vs-sb', { opener: 'co' })).toBe('co-vs-bb');
    });

    it('changes the other player inside the opener and kind', () => {
      expect(id('btn-vs-bb', { other: 'sb' })).toBe('btn-vs-sb');
      expect(id('btn-vs-bb-3bet', { other: 'sb' })).toBe('btn-vs-sb-3bet');
    });
  });
});

describe('the tree in words', () => {
  const rake = { pct: 5, capBb: 3 };

  it('keeps the single-raised wording', () => {
    expect(describeLibraryTree(srpTree, rake)[3]).toBe('After calling on one street, the big blind does not bet first on the next.');
  });

  it('names the seat out of position and says all in', () => {
    const lines = describeLibraryTree(fourTree, rake, { oopSeat: 'SB', river: LIVE_RIVER['4BP'] });
    expect(lines[0]).toBe('Flop: bets of a third of the pot; a raise is all in.');
    expect(lines).toContain('After calling on one street, the small blind does not bet first on the next.');
  });

  it('names no seat when the pots differ in who acts first, and gives under the gun a noun', () => {
    expect(describeLibraryTree(srpTree, rake, { oopSeat: null })[3]).toBe('After calling on one street, the player who acts first does not bet first on the next.');
    expect(describeLibraryTree(srpTree, rake, { oopSeat: 'UTG' })[3]).toBe('After calling on one street, the player under the gun does not bet first on the next.');
  });

  it('solves the river live in every pot kind, each with its own sizes', () => {
    expect(LIVE_RIVER).toEqual({
      SRP: { betSizes: '33%, 66%, 125%', raiseSizes: '60%' },
      '3BP': { betSizes: '33%, 75%', raiseSizes: 'a' },
      '4BP': { betSizes: 'a', raiseSizes: '' },
    });
    const river = (kind: keyof typeof LIVE_RIVER) => describeLibraryTree(srpTree, rake, { river: LIVE_RIVER[kind] })[4];
    expect(river('SRP')).toBe(
      'River: your browser solves it when you pick the card, with bets of a third of the pot, two thirds of the pot or 125% of the pot; raises are 60% of the pot. The first player may bet even after calling on the turn.',
    );
    expect(river('3BP')).toBe(
      'River: your browser solves it when you pick the card, with bets of a third of the pot or three quarters of the pot; a raise is all in. The first player may bet even after calling on the turn.',
    );
    expect(river('4BP')).toBe('River: your browser solves it when you pick the card, and the only bet is all in. The first player may bet even after calling on the turn.');
    for (const kind of ['SRP', '3BP', '4BP'] as const) expect(river(kind)).not.toMatch(/[–—]|--/);
  });
});

describe('library notes per pot kind', () => {
  it('has one general note for each kind and none that says only the big blind calls', () => {
    expect(Object.keys(notes.general).sort()).toEqual(['3BP', '4BP', 'SRP']);
    for (const text of Object.values(notes.general)) {
      expect(text).not.toMatch(/big blind calls/);
      expect(text).not.toMatch(/[\u2013\u2014]|--/);
    }
    expect(notes.general['3BP']).toMatch(/re-raised/);
    expect(notes.general['4BP']).toMatch(/four-bet/);
  });

  it('ties the per-pot notes to version v1-1', () => {
    expect(notes.matchupNotesVersion).toBe('v1-1');
  });
});
