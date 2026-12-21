import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import notes from '../src/content/library/notes.json';
import { describeLibraryTree } from '../src/lib/library/describe';
import type { LibraryManifest } from '../src/lib/library/manifest';

const manifest = JSON.parse(
  readFileSync(resolve(__dirname, 'fixtures/library/manifest.json'), 'utf8'),
) as LibraryManifest;

describe('describeLibraryTree', () => {
  it('says exactly what the pilot tree solved', () => {
    expect(describeLibraryTree(manifest.tree, { pct: manifest.solve.rakePct, capBb: manifest.solve.rakeCapBb })).toEqual([
      'Flop: bets of a third of the pot or three quarters of the pot; raises go to 2.5 times the bet.',
      'Turn: bets of two thirds of the pot; a raise is all in.',
      'At most two raises after a bet on each street. All in is an option once the stack is 1.5 times the pot or less.',
      'After calling on one street, the big blind does not bet first on the next.',
      'River: your browser solves it when you pick the card, with bets of a third of the pot, two thirds of the pot or 125% of the pot; raises are 60% of the pot. The first player may bet even after calling on the turn.',
      'Rake: 5% of the pot, capped at 3 big blinds.',
    ]);
  });
});

describe('library notes', () => {
  it('has the general note and the cutoff and hijack notes, with no dashes as punctuation', () => {
    expect(notes.general.SRP).toMatch(/our own six-player preflop solve/);
    expect(Object.keys(notes.matchups).sort()).toEqual(['co-vs-bb', 'hj-vs-bb']);
    for (const text of [...Object.values(notes.general), ...Object.values(notes.matchups)]) {
      expect(text).not.toMatch(/[\u2013\u2014]|--/);
    }
  });
});
