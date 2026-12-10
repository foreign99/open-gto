import type { PreflopChart, PreflopDataset } from '@schema/preflop.types';
import { OPENING_SEATS_9MAX } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';
import { canDrillOn, findOpenChart, isPlaceholderDataset } from '../src/lib/charts';
import { drillChartsFromDataset } from '../src/lib/drill';
import { computeRangeSummary } from '../src/lib/preflop';

const dataset = cash9Max as unknown as PreflopDataset;
const six = cash6Max as unknown as PreflopDataset;
const chartOf = (seat: string): PreflopChart => {
  const chart = findOpenChart(dataset, seat as PreflopChart['heroSeat'], 2.5);
  if (!chart) throw new Error(`no chart for ${seat}`);
  return chart;
};

/** Share of all hands each chart raises, from the final file (N9 review section 1, 10,000 iterations). */
const RFI: Record<string, number> = {
  UTG: 13.06, 'UTG+1': 14.72, 'UTG+2': 16.62, LJ: 22.09, HJ: 25.97, CO: 32.93, BTN: 44.14, SB: 44.4,
};

/** Hand classes and combos marked close, per seat (N9 review section 1). */
const CLOSE_COUNTS: Record<string, [number, number]> = {
  UTG: [23, 138], 'UTG+1': [22, 140], 'UTG+2': [17, 120], LJ: [16, 114], HJ: [9, 60], CO: [17, 124], BTN: [20, 136], SB: [12, 96],
};

const LIMITS_NOTE =
  'These ranges come from our own computer solve of a nine-player table with simplified rules (see About these charts). Only one open size was solved: 2.5 big blinds, or 3 from the small blind. Hands marked "close" are near-ties: raising and folding are worth almost the same, less than 0.05 big blinds per hand, which is smaller than the error of the model. For those hands either choice is fine, and a future update may flip them. Learn the clear raises and clear folds first.';
const TIE_TAIL =
  "The order comes from the model's limited sample of flops. T9s is not a better hand than JTs, and either choice with these two costs almost nothing. Some pots this seat plays, mostly after a three-bet, use a standard estimate instead of measured numbers, so how wide this seat opens may move by about one percent of hands in a future update.";
const LATE =
  'This chart comes from the nine-player solve, but part of the model is reused from six players. How much of its equity each hand keeps after the flop was not measured at nine players for the pots this seat opens. Where the six-player 2.5 big blind tables measured the same pot, those numbers are copied, with the six-player first seat standing in for LJ. The other pots, mostly when a later seat calls or three-bets, use a standard estimate. Only UTG, UTG+1 and UTG+2 had their own pots measured at nine players.';
/** The final note texts of N9-REVIEW.md section 6, word for word. UTG+2 has none. */
const NAMED_NOTES: Record<string, string> = {
  UTG: `T9s shows as a part-time raise while JTs, a stronger hand, is folded. Both are close: T9s is worth the same raised or folded, and raising JTs costs about 0.02 big blinds per hand. ${TIE_TAIL}`,
  'UTG+1': `T9s shows as a raise about half the time while JTs, a stronger hand, is folded. T9s is also raised more often here than from UTG+2. All of these are close: T9s is worth the same raised or folded, and raising JTs costs about 0.02 big blinds per hand. ${TIE_TAIL}`,
  LJ: LATE,
  HJ: LATE,
  CO: `${LATE} A2o, Q9o and Q7s are near-ties.`,
  BTN: `${LATE} 76s is raised, 65s and 54s are folded. All three are close; the model cannot reliably separate them.`,
  SB: 'This chart comes from the nine-player solve, but part of the model is reused from six players. How much of its equity each hand keeps after the flop was not measured at nine players: those numbers are copied from the six-player 2.5 big blind tables. Only UTG, UTG+1 and UTG+2 had their own pots measured at nine players. J5s shows as a raise and J6s as a mix. Both are near-ties.',
};
/** Hands each named note calls close: the close mark must agree. */
const NAMED_HANDS: Record<string, string[]> = {
  UTG: ['T9s', 'JTs'], 'UTG+1': ['T9s', 'JTs'], CO: ['A2o', 'Q9o', 'Q7s'], BTN: ['76s', '65s', '54s'], SB: ['J5s', 'J6s'],
};

describe('the shipped nine-player charts', () => {
  it('are solved data that a production build can drill, from the public fork commit', () => {
    expect(isPlaceholderDataset(dataset)).toBe(false);
    expect(canDrillOn(dataset, true)).toBe(true);
    expect(dataset.source.status).toBe('solved');
    expect(dataset.source.provenance?.forkCommit).toBe('8b4ff34');
    expect(dataset.source.label).toContain('(nine-seats, commit 8b4ff34)');
    expect(dataset.source.provenance?.iterations).toBe(10000);
  });

  it('hold one opening chart per seat, with the ids the app already used', () => {
    expect(dataset.charts.map((c) => c.heroSeat)).toEqual([...OPENING_SEATS_9MAX]);
    expect(dataset.charts.map((c) => c.id)).toEqual(OPENING_SEATS_9MAX.map((seat) => `cash-100bb-9max-${seat.toLowerCase()}-open`));
    for (const chart of dataset.charts) {
      expect(chart.situation, chart.id).toBe('open');
      expect(chart.openSizeBb, chart.id).toBe(2.5);
      expect(chart.raiseLabel, chart.id).toBe(chart.heroSeat === 'SB' ? 'Raise to 3bb' : 'Raise to 2.5bb');
    }
  });

  it('use the same rake label as the six-player charts', () => {
    expect(dataset.rakeProfile).toEqual(six.rakeProfile);
  });

  it('raise the share of hands the final file reports, seat by seat', () => {
    for (const seat of OPENING_SEATS_9MAX) {
      const summary = computeRangeSummary(chartOf(seat));
      expect(Number((summary.raisePct + summary.allinPct).toFixed(2)), seat).toBe(RFI[seat]);
    }
    const solved = (dataset.source.provenance?.params as { perSize: Record<string, { calibration: { rfiSolvedPct: Record<string, number> } }> })
      .perSize['2.5'].calibration.rfiSolvedPct;
    expect(solved).toEqual(RFI);
  });

  it('raise AA every time and fold 72o every time at every seat', () => {
    for (const seat of OPENING_SEATS_9MAX) {
      expect(chartOf(seat).hands.AA, seat).toMatchObject({ raise: 100, fold: 0, close: false });
      expect(chartOf(seat).hands['72o'], seat).toMatchObject({ raise: 0, fold: 100, close: false });
    }
  });

  it('show T9s at its solved share with the close mark at UTG and UTG+1, next to a folded JTs', () => {
    expect(chartOf('UTG').hands.T9s).toEqual({ raise: 19.3, call: 0, fold: 80.7, evGapBb: 0.0002, close: true });
    expect(chartOf('UTG+1').hands.T9s).toEqual({ raise: 56.2, call: 0, fold: 43.8, evGapBb: 0.0001, close: true });
    expect(chartOf('UTG').hands.JTs).toMatchObject({ raise: 0.2, close: true });
    expect(chartOf('UTG+1').hands.JTs).toMatchObject({ raise: 0.2, close: true });
  });

  it('count their close hands as the review did', () => {
    for (const seat of OPENING_SEATS_9MAX) {
      const chart = chartOf(seat);
      const close = Object.entries(chart.hands).filter(([, cell]) => cell.close);
      const combos = close.reduce((sum, [hand]) => sum + (hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12), 0);
      expect([close.length, combos], seat).toEqual(CLOSE_COUNTS[seat]);
      expect([chart.provenance?.closeMark?.closeHandClasses, chart.provenance?.closeMark?.closeCombos], seat).toEqual(CLOSE_COUNTS[seat]);
    }
  });

  it('carry the limits note on every chart and the final named notes word for word', () => {
    for (const chart of dataset.charts) {
      expect(chart.limitsNote, chart.id).toBe(LIMITS_NOTE);
      expect(chart.namedNote, chart.id).toBe(NAMED_NOTES[chart.heroSeat]);
    }
    expect(chartOf('UTG+2').namedNote).toBeUndefined();
  });

  it('mark close every hand a named note calls close', () => {
    for (const [seat, hands] of Object.entries(NAMED_HANDS)) {
      for (const hand of hands) expect(chartOf(seat).hands[hand].close, `${seat} ${hand}`).toBe(true);
    }
  });

  it('flag the five late seats as reusing six-player numbers, and not the three early seats', () => {
    const reused = dataset.charts.filter((c) => c.isReusedApproximation).map((c) => c.heroSeat);
    expect(reused).toEqual(['LJ', 'HJ', 'CO', 'BTN', 'SB']);
  });

  it('keep their notes in plain text: no long dashes, no double hyphens, no draft marker', () => {
    const texts = dataset.charts.flatMap((c) => [c.summaryNote, c.limitsNote, c.namedNote].filter(Boolean)) as string[];
    for (const text of [...texts, dataset.source.label]) expect(text).not.toMatch(/[–—]|--/);
    expect(JSON.stringify(dataset)).not.toMatch(/draft/i);
  });

  it('give every hand an EV gap and contain no local path or cut-off text', () => {
    for (const chart of dataset.charts) {
      for (const [hand, cell] of Object.entries(chart.hands)) expect(typeof cell.evGapBb, `${chart.id} ${hand}`).toBe('number');
    }
    const text = JSON.stringify(dataset);
    expect(text).not.toMatch(/\b[A-Za-z]:[\\/]/);
    expect(text).not.toMatch(/undefin/i);
  });

  it('feed a drill chart for every seat', () => {
    const charts = drillChartsFromDataset(dataset);
    expect(charts.map((c) => c.seat)).toEqual([...OPENING_SEATS_9MAX]);
    expect(charts.find((c) => c.seat === 'UTG')?.raisePct.T9s).toBe(19.3);
  });
});
