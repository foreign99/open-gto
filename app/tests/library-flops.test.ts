import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cardFromString } from '../../schema/postflop-chunk';
import {
  canonicalFlop,
  flopCards,
  matchFlop,
  parseFlopInput,
  suitMapBetween,
} from '../src/lib/library/flops';

interface NearestReference {
  classes: number;
  lists: Record<'pilot' | 'greedy100', { flops: string[]; nearest: Record<string, [string, number] | null> }>;
}

const reference = JSON.parse(
  readFileSync(resolve(__dirname, 'fixtures/library/nearest.json'), 'utf8'),
) as NearestReference;

const cards = (s: string) => flopCards(s);

describe('flop classes', () => {
  it('puts the 22,100 flops into 1,755 classes, the same keys as the library tool', () => {
    const keys = new Set<string>();
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) keys.add(canonicalFlop([a, b, c]));
    expect(keys.size).toBe(1755);
    expect([...keys].sort()).toEqual(Object.keys(reference.lists.pilot.nearest).sort());
  });

  it('maps a flop onto a suit-relabelled copy and back', () => {
    const stored = cards('KcJc9d');
    const shown = cards('KhJh9s');
    const map = suitMapBetween(shown, stored)!;
    expect(map).not.toBeNull();
    const back = shown.map((c) => ((c >> 2) << 2) | map[c & 3]).sort((x, y) => y - x);
    expect(back).toEqual([...stored].sort((x, y) => y - x));
    expect(suitMapBetween(cards('KhJs9s'), stored)).toBeNull();
  });
});

describe('matchFlop', () => {
  const pilot = reference.lists.pilot.flops;

  it('opens an exact flop with its own suits', () => {
    const hit = matchFlop(cards('Kc9d3h'), pilot);
    expect(hit.kind).toBe('same');
    if (hit.kind === 'same') {
      expect(hit.flop).toBe('Kc9d3h');
      expect([...hit.displayToStored]).toEqual([0, 1, 2, 3]);
    }
  });

  it('treats a suit-relabelled flop as the same flop and returns the suit map', () => {
    const hit = matchFlop(cards('Ks9h3c'), pilot);
    expect(hit.kind).toBe('same');
    if (hit.kind === 'same') {
      expect(hit.flop).toBe('Kc9d3h');
      // shown spades are stored clubs, hearts are diamonds, clubs are hearts
      expect(hit.displayToStored[3]).toBe(0);
      expect(hit.displayToStored[2]).toBe(1);
      expect(hit.displayToStored[0]).toBe(2);
    }
    const paired = matchFlop(cards('KsKh9c'), pilot);
    expect(paired.kind === 'same' && paired.flop).toBe('KdKc9h');
  });

  it('finds the nearest flop as the library tool does, for every flop class and both lists', () => {
    for (const list of ['pilot', 'greedy100'] as const) {
      const { flops, nearest } = reference.lists[list];
      const keys = new Set(flops.map((f) => canonicalFlop(cards(f))));
      for (const [key, want] of Object.entries(nearest)) {
        const hit = matchFlop(cards(key), flops);
        if (keys.has(key)) {
          expect(hit.kind, key).toBe('same');
          expect(want?.[1], key).toBe(0);
        } else if (want === null) {
          expect(hit.kind, key).toBe('none');
        } else {
          expect(hit, key).toEqual({ kind: 'nearest', flop: want[0], distance: want[1] });
        }
      }
    }
  }, 60_000);

  it('matches the held-out pilot flops to the neighbours in the phase 0 report', () => {
    expect(matchFlop(cards('Kc8d3h'), pilot)).toEqual({ kind: 'nearest', flop: 'Kc9d3h', distance: 4 });
    expect(matchFlop(cards('Ac9d3h'), pilot)).toEqual({ kind: 'nearest', flop: 'Kc9d3h', distance: 3 });
    expect(matchFlop(cards('KcKd3h'), pilot)).toEqual({ kind: 'nearest', flop: 'KdKc9h', distance: 8 });
  });

  it('breaks ties toward the higher flop, whatever the list order', () => {
    // J-7-2 rainbow sits 5 steps from both Q-7-2 and T-7-2 (the library tool agrees).
    const list = ['Tc7d2h', 'Qc7d2h'];
    const a = matchFlop(cards('Jc7d2h'), list);
    const b = matchFlop(cards('Jc7d2h'), [...list].reverse());
    expect(a).toEqual(b);
    expect(a).toEqual({ kind: 'nearest', flop: 'Qc7d2h', distance: 5 });
  });

  it('never offers a flop of another suit pattern or pairing', () => {
    expect(matchFlop(cards('AsAhAd'), pilot)).toEqual({ kind: 'none' });
    expect(matchFlop(cards('Kh9d3d'), pilot).kind).toBe('none');
  });
});

describe('parseFlopInput', () => {
  it('reads short names, symbols and tens', () => {
    const want = ['Ks', '9d', '3h'].map(cardFromString).sort((a, b) => b - a);
    expect(parseFlopInput('Ks9d3h')).toEqual({ ok: true, cards: want });
    expect(parseFlopInput(' k♠ 9♦ 3♥ ')).toEqual({ ok: true, cards: want });
    expect(parseFlopInput('3h, 9d, Ks')).toEqual({ ok: true, cards: want });
    const ten = parseFlopInput('10sTd2c');
    expect(ten.ok && ten.cards.length).toBe(3);
  });

  it('explains a bad entry in plain words', () => {
    expect(parseFlopInput('Ks9d')).toEqual({ ok: false, message: 'Use three cards, like Kh8c4d.' });
    expect(parseFlopInput('Ks9d3x')).toEqual({ ok: false, message: 'Use three cards, like Kh8c4d.' });
    expect(parseFlopInput('KsKs3h')).toEqual({ ok: false, message: 'That flop has the same card twice.' });
  });
});
