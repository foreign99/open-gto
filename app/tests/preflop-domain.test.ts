import { ALL_CANONICAL_HANDS, type PreflopChart } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import { classifyOpen } from '../src/lib/charts';
import {
  BB_REASON,
  comboCount,
  computeRangeSummary,
  formatPercent,
  getSeatInfo,
  handAt,
  handName,
  openingPercentage,
  OPENING_SEATS,
  seatPhrase,
  TOTAL_COMBOS,
} from '../src/lib/preflop';

function chartOf(hands: PreflopChart['hands']): Pick<PreflopChart, 'hands'> {
  return { hands };
}

const FOLD_ALL = Object.fromEntries(
  ALL_CANONICAL_HANDS.map((hand) => [hand, { raise: 0, call: 0, fold: 100 }]),
);

describe('handName', () => {
  it('writes out suited, offsuit and pair hands', () => {
    expect(handName('KTs')).toBe('King Ten suited');
    expect(handName('AKo')).toBe('Ace King offsuit');
    expect(handName('72o')).toBe('Seven Two offsuit');
    expect(handName('AA')).toBe('Pair of Aces');
    expect(handName('66')).toBe('Pair of Sixes');
    expect(handName('22')).toBe('Pair of Twos');
  });

  it('names all 169 hands without a gap', () => {
    for (const hand of ALL_CANONICAL_HANDS) expect(handName(hand)).not.toMatch(/undefined/);
  });
});

describe('handAt', () => {
  it('puts pairs on the diagonal, suited above it and offsuit below', () => {
    expect(handAt(0, 0)).toBe('AA');
    expect(handAt(0, 1)).toBe('AKs');
    expect(handAt(1, 0)).toBe('AKo');
    expect(handAt(12, 12)).toBe('22');
    expect(handAt(4, 5)).toBe('T9s');
  });

  it('covers each of the 169 hands exactly once', () => {
    const seen = new Set<string>();
    for (let row = 0; row < 13; row++) for (let col = 0; col < 13; col++) seen.add(handAt(row, col));
    expect(seen.size).toBe(169);
  });
});

describe('comboCount and openingPercentage', () => {
  it('counts pairs 6, suited 4 and offsuit 12, 1,326 in all', () => {
    expect(comboCount('AA')).toBe(6);
    expect(comboCount('AKs')).toBe(4);
    expect(comboCount('AKo')).toBe(12);
    expect(ALL_CANONICAL_HANDS.reduce((sum, hand) => sum + comboCount(hand), 0)).toBe(TOTAL_COMBOS);
  });

  it('is 0 for a chart that folds everything and 100 for one that raises everything', () => {
    expect(openingPercentage(chartOf(FOLD_ALL))).toBe(0);
    const raiseAll = Object.fromEntries(
      ALL_CANONICAL_HANDS.map((hand) => [hand, { raise: 100, call: 0, fold: 0 }]),
    );
    expect(openingPercentage(chartOf(raiseAll))).toBeCloseTo(100, 10);
  });

  it('weights each hand by its combinations and raise share', () => {
    // AA (6 combos) always, AKs (4) half the time, AKo (12) never: 6 + 2 = 8 of 1,326.
    const hands = {
      ...FOLD_ALL,
      AA: { raise: 100, call: 0, fold: 0 },
      AKs: { raise: 50, call: 0, fold: 50 },
    };
    expect(openingPercentage(chartOf(hands))).toBeCloseTo((8 / 1326) * 100, 10);
  });

  it('adds a small all-in share to the raise and leaves a larger one out', () => {
    const small = { ...FOLD_ALL, AA: { raise: 99.8, allin: 0.2, call: 0, fold: 0 } };
    expect(openingPercentage(chartOf(small))).toBeCloseTo((6 / 1326) * 100, 10);
    const large = { ...FOLD_ALL, AA: { raise: 90, allin: 10, call: 0, fold: 0 } };
    expect(openingPercentage(chartOf(large))).toBeCloseTo((5.4 / 1326) * 100, 10);
  });

  it('gives a sensible, narrowing result on the shipped opening charts', () => {
    const open = (id: string) =>
      openingPercentage(cash6Max.charts.find((c) => c.id === id) as PreflopChart);
    expect(open('cash-100bb-6max-btn-open-2.5')).toBeGreaterThan(open('cash-100bb-6max-utg-open-2.5'));
    expect(open('cash-100bb-6max-co-open-2')).toBeGreaterThan(open('cash-100bb-6max-co-open-3'));
  });
});

describe('classifyOpen thresholds', () => {
  it('is always at 95 and above, never at 5 and below', () => {
    expect(classifyOpen(100)).toBe('always');
    expect(classifyOpen(95)).toBe('always');
    expect(classifyOpen(94.9)).toBe('sometimes');
    expect(classifyOpen(5.1)).toBe('sometimes');
    expect(classifyOpen(5)).toBe('never');
    expect(classifyOpen(0)).toBe('never');
  });
});

describe('computeRangeSummary', () => {
  it('returns combo-weighted action shares that sum to 100', () => {
    const btnOpen = cash6Max.charts.find((c) => c.id === 'cash-100bb-6max-btn-open-2.5') as PreflopChart;
    const summary = computeRangeSummary(btnOpen);
    expect(summary.allinPct + summary.raisePct + summary.callPct + summary.foldPct).toBeCloseTo(100, 4);
    expect(summary.playedPct).toBeGreaterThan(30);
  });
});

describe('seat wording', () => {
  it('has the five opening seats, first to act first', () => {
    expect(OPENING_SEATS).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
  });

  it('gives every seat a plain label and gloss, with no 9-max wording', () => {
    for (const seat of [...OPENING_SEATS, 'BB'] as const) {
      const info = getSeatInfo(seat);
      expect(info.label.startsWith(seat)).toBe(true);
      expect(info.gloss.length).toBeGreaterThan(10);
      expect(`${info.label} ${info.gloss} ${info.name}`).not.toMatch(/9-?max|lojack|\bLJ\b/i);
    }
    expect(BB_REASON).toBe('The big blind never opens: if everyone folds, the hand is over.');
  });

  it('reads inside a sentence', () => {
    expect(`From ${seatPhrase('CO')}`).toBe('From the cutoff');
    expect(`From ${seatPhrase('UTG')}`).toBe('From under the gun');
    expect(`From ${seatPhrase('SB')}`).toBe('From the small blind');
  });
});

describe('formatPercent', () => {
  it('rounds to whole numbers and says "under 1%" for a tiny share', () => {
    expect(formatPercent(27.6)).toBe('28%');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(0.4)).toBe('under 1%');
    expect(formatPercent(100)).toBe('100%');
  });
});
