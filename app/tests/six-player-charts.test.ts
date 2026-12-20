import type { PreflopChart, PreflopDataset } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import { isPlaceholderDataset } from '../src/lib/charts';

const dataset = cash6Max as unknown as PreflopDataset;
const chartById = (id: string): PreflopChart => {
  const chart = dataset.charts.find((c) => c.id === id);
  if (!chart) throw new Error(`no chart ${id}`);
  return chart;
};

const LIMITS_NOTE =
  'These ranges come from our own computer solve with simplified rules (see About these charts). Hands marked "close" are near-ties: raising and folding are worth almost the same, less than 0.05 big blinds per hand, which is smaller than the error of the model. For those hands either choice is fine, and a future update may flip them. Learn the clear raises and clear folds first.';

/** The 2.5bb charts are the average of four rounds of the solve and carry their own limits note. */
const LIMITS_NOTE_2_5 =
  'These ranges come from our own computer solve with simplified rules (see About these charts). They are the average of four rounds of the solve, so a hand that switched between raising and folding from one round to the next shows as a mix. The model estimates what each hand wins after the flop from solves of 39 sample flops, including three-bet pots and the four-bet pots it has measured. These charts are in review: the measurement behind them has not settled, so a range can still move by a point or two. Hands marked "close" are near-ties: raising and folding are less than 0.05 big blinds per hand apart, so either choice is fine. Learn the clear raises and clear folds first.';

/** Every 2bb and 3bb chart says that its three-bet pots are not measured yet. */
const NOT_REMEASURED =
  'Three-bet pots are not yet measured for this raise size. The UTG, HJ and CO ranges at this size are probably a few points too wide: measuring those pots at 2.5 big blinds made these seats open 4 to 6 percent fewer hands.';

const NAMED_NOTES: Record<string, string> = {
  'cash-100bb-6max-UTG-open-2': NOT_REMEASURED,
  'cash-100bb-6max-HJ-open-2': NOT_REMEASURED,
  'cash-100bb-6max-CO-open-2': NOT_REMEASURED,
  'cash-100bb-6max-BTN-open-2': `65s and 54s are at the edge of this range. 65s is close: the solve raises it about three times in four. 54s is a fold by a small margin, about 0.08 big blinds per hand, so it is not marked close. ${NOT_REMEASURED}`,
  'cash-100bb-6max-SB-open-2': `96s shows as a fold between 86s and T6s, which are raised. All three are close to break even; treat 96s as a close call. ${NOT_REMEASURED}`,
  'cash-100bb-6max-UTG-open-3': NOT_REMEASURED,
  'cash-100bb-6max-HJ-open-3': NOT_REMEASURED,
  'cash-100bb-6max-CO-open-3': NOT_REMEASURED,
  'cash-100bb-6max-BTN-open-3': `65s shows as a fold while 54s and 76s are raised. This comes from the model's limited sample of flops, not from poker logic: 65s is not worse than 54s. Treat 65s and 54s as close calls. ${NOT_REMEASURED}`,
  'cash-100bb-6max-SB-open-3': NOT_REMEASURED,
};

/** Hand classes and combos marked close, per seat and size (APP-HANDOFF.md of the solver run; 2.5bb from the average of rounds 25 to 28). */
const CLOSE_COUNTS: Record<string, [number, number]> = {
  'UTG@2': [20, 146], 'HJ@2': [18, 122], 'CO@2': [21, 148], 'BTN@2': [19, 148], 'SB@2': [15, 108],
  'UTG@2.5': [28, 174], 'HJ@2.5': [26, 164], 'CO@2.5': [28, 202], 'BTN@2.5': [26, 188], 'SB@2.5': [25, 174],
  'UTG@3': [29, 208], 'HJ@3': [25, 184], 'CO@3': [23, 166], 'BTN@3': [27, 188], 'SB@3': [11, 84],
};

describe('the shipped six-player charts', () => {
  it('are solved data, not placeholders, and come from the pinned fork commit', () => {
    expect(isPlaceholderDataset(dataset)).toBe(false);
    expect(dataset.charts).toHaveLength(15);
    expect(dataset.source.provenance?.forkCommit).toBe('ac48c9f');
  });

  it('carry the exact limits note on every chart', () => {
    for (const chart of dataset.charts) {
      expect(chart.limitsNote, chart.id).toBe(chart.openSizeBb === 2.5 ? LIMITS_NOTE_2_5 : LIMITS_NOTE);
    }
  });

  it('carry the named notes on the ten 2bb and 3bb charts only, word for word', () => {
    const named = dataset.charts.filter((c) => c.namedNote !== undefined).map((c) => c.id);
    expect(named.sort()).toEqual(Object.keys(NAMED_NOTES).sort());
    for (const [id, text] of Object.entries(NAMED_NOTES)) expect(chartById(id).namedNote, id).toBe(text);
  });

  it('count their close hands as the solver run reported', () => {
    for (const chart of dataset.charts) {
      const mark = chart.provenance?.closeMark;
      const expected = CLOSE_COUNTS[`${chart.heroSeat}@${chart.openSizeBb}`];
      expect([mark?.closeHandClasses, mark?.closeCombos], chart.id).toEqual(expected);
      expect(mark?.namedNoteHandsNotMarkedClose ?? [], chart.id).toEqual([]);
    }
  });

  it('mark the hands the reviewer named, and leave 54s at 2bb and 2.5bb unmarked', () => {
    const closeAt = (id: string, hand: string) => chartById(id).hands[hand].close;
    expect(closeAt('cash-100bb-6max-BTN-open-3', '65s')).toBe(true);
    expect(closeAt('cash-100bb-6max-BTN-open-3', '54s')).toBe(true);
    expect(closeAt('cash-100bb-6max-BTN-open-2.5', '54s')).toBe(false);
    expect(closeAt('cash-100bb-6max-BTN-open-2.5', '65s')).toBe(true);
    expect(closeAt('cash-100bb-6max-UTG-open-2', 'T9s')).toBe(true);
    expect(closeAt('cash-100bb-6max-BTN-open-2', '54s')).toBe(false);
    expect(chartById('cash-100bb-6max-BTN-open-3').hands['65s']).toMatchObject({ raise: 0, fold: 100, evGapBb: -0.047 });
  });

  it('give every hand an EV gap', () => {
    for (const chart of dataset.charts) {
      for (const [hand, cell] of Object.entries(chart.hands)) {
        expect(typeof cell.evGapBb, `${chart.id} ${hand}`).toBe('number');
      }
    }
  });

  it('contain no local path and no cut-off text', () => {
    const text = JSON.stringify(dataset);
    expect(text).not.toMatch(/\b[A-Za-z]:[\\/]/);
    expect(text).not.toMatch(/undefin/i);
  });
});
