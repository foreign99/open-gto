import type { PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { DEFAULT_PLAY_LINE, chartTotals, playHand, type PlaySource } from '../src/lib/hand-play';
import { HAND_TYPES, handTypeRows } from '../src/lib/hand-types';
import { createVsRaiseLibrary, heldVsRaiseReasons } from '../src/lib/vs-raise';
import { handAt } from '../src/lib/preflop';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const src: PlaySource = {
  format: '6max',
  openSizeBb: 2.5,
  opening: open6 as unknown as PreflopDataset,
  vsRaise: createVsRaiseLibrary(dataset, status),
  held: heldVsRaiseReasons(dataset, status),
};

const allHands = Array.from({ length: 169 }, (_, k) => handAt(Math.floor(k / 13), k % 13));

describe('hand types', () => {
  it('puts every one of the 169 hands in exactly one of twelve types', () => {
    expect(HAND_TYPES).toHaveLength(12);
    for (const hand of allHands) expect(HAND_TYPES.filter((t) => t.has(hand)).map((t) => t.id)).toHaveLength(1);
  });

  it.each([
    ['AA', 'big-pairs'],
    ['QQ', 'big-pairs'],
    ['JJ', 'middle-pairs'],
    ['77', 'middle-pairs'],
    ['66', 'small-pairs'],
    ['ATs', 'big-suited-aces'],
    ['A9s', 'middle-suited-aces'],
    ['A5s', 'wheel-suited-aces'],
    ['KQs', 'suited-broadway'],
    ['T9s', 'suited-connectors'],
    ['75s', 'suited-connectors'],
    ['K5s', 'other-suited'],
    ['AJo', 'offsuit-aces'],
    ['KTo', 'offsuit-broadway'],
    ['98o', 'other-offsuit'],
  ])('puts %s in %s', (hand, id) => {
    expect(HAND_TYPES.find((t) => t.has(hand))?.id).toBe(id);
  });
});

describe('hand type shares', () => {
  it('weights hands by combinations: AKs counts 4 and AKo counts 12', () => {
    const ref = playHand(src, []).node!.ref;
    const rows = handTypeRows(ref);
    const aces = rows.find((r) => r.type.id === 'offsuit-aces')!;
    const hands = allHands.filter((h) => aces.type.has(h) && ref.chart.hands[h]);
    expect(hands.length).toBeGreaterThan(0);
    expect(aces.combos).toBeCloseTo(hands.length * 12, 6);
  });

  it('adds back up to the chart totals, opening and facing a raise', () => {
    for (const line of [[], DEFAULT_PLAY_LINE]) {
      const ref = playHand(src, line).node!.ref;
      const totals = chartTotals(ref);
      const rows = handTypeRows(ref);
      const weight = rows.reduce((n, r) => n + r.combos, 0);
      for (const action of ['fold', 'call', 'raise', 'allin'] as const) {
        const sum = rows.reduce((n, r) => n + r.shares[action] * r.combos, 0) / weight;
        expect(sum).toBeCloseTo(totals[action], 0);
      }
    }
  });

  it('weights by how often the seat reaches the hand when facing a three-bet', () => {
    let differs = 0;
    for (const chart of src.vsRaise!.charts.filter((c) => c.situation === 'facing-3bet')) {
      const ref = { kind: 'vs-raise' as const, chart };
      for (const row of handTypeRows(ref)) {
        let weight = 0;
        let raise = 0;
        let plain = 0;
        let count = 0;
        for (const hand of allHands) {
          const cell = ref.chart.hands[hand];
          if (!row.type.has(hand) || !cell?.inRange || cell.heroWeight < 0.05) continue;
          const combos = hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12;
          weight += combos * cell.heroWeight;
          raise += (cell.raise ?? 0) * combos * cell.heroWeight;
          plain += cell.raise ?? 0;
          count += 1;
        }
        expect(row.shares.raise).toBeCloseTo(raise / weight, 6);
        if (Math.abs(raise / weight - plain / count) > 0.5) differs += 1;
      }
    }
    expect(differs).toBeGreaterThan(0);
  });

  it('gives each row shares that add to 100 and the most played action', () => {
    const rows = handTypeRows(playHand(src, DEFAULT_PLAY_LINE).node!.ref);
    expect(rows.length).toBeGreaterThan(6);
    for (const r of rows) {
      const sum = r.shares.fold + r.shares.call + r.shares.raise + r.shares.allin;
      expect(sum).toBeGreaterThan(99);
      expect(sum).toBeLessThan(101);
      expect(r.shares[r.top]).toBe(Math.max(...Object.values(r.shares)));
    }
  });
});
