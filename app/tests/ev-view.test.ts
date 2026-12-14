import type { PreflopDataset } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6MaxData from '../src/data/preflop/cash-6max-100bb.json';
import cash9MaxData from '../src/data/preflop/cash-9max-100bb.json';
import {
  bestEv,
  chartEvMax,
  chartHasEv,
  evCellColours,
  evInk,
  evOf,
  evRgb,
  evStrength,
  formatEv,
  formatEvShort,
  luminanceOf,
  openingEvDecimals,
  openingHandEv,
  spokenEv,
} from '../src/lib/ev-view';

const cash6Max = cash6MaxData as unknown as PreflopDataset;
const cash9Max = cash9MaxData as unknown as PreflopDataset;

const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe('EV text', () => {
  it('rounds to 0.01 with a sign', () => {
    expect(formatEv(0.416, 2)).toBe('+0.42bb');
    expect(formatEv(2.31, 2)).toBe('+2.31bb');
    expect(formatEv(-0.51, 2)).toBe('−0.51bb');
  });

  it('rounds to 0.1 where the chart is in review', () => {
    expect(formatEv(0.416, 1)).toBe('+0.4bb');
    expect(formatEv(-0.51, 1)).toBe('−0.5bb');
    expect(formatEv(4.43, 1)).toBe('+4.4bb');
  });

  it('prints fold and anything that rounds to nothing as 0bb', () => {
    expect(formatEv(0, 2)).toBe('0bb');
    expect(formatEv(0.004, 2)).toBe('0bb');
    expect(formatEv(-0.04, 1)).toBe('0bb');
    expect(formatEvShort(0, 2)).toBe('0');
    expect(formatEvShort(1.25, 2)).toBe('+1.25');
  });

  it('has a spoken form', () => {
    expect(spokenEv(0.42, 2)).toBe('plus 0.42 big blinds');
    expect(spokenEv(-0.51, 2)).toBe('minus 0.51 big blinds');
    expect(spokenEv(0, 2)).toBe('0 big blinds');
  });
});

describe('best EV', () => {
  it('is the largest stored value, and null when nothing is stored', () => {
    expect(bestEv({ fold: 0, raise: 2.31, allin: 0.94 })).toBe(2.31);
    expect(bestEv({ fold: 0, raise: -1.42, allin: -4.27 })).toBe(0);
    expect(bestEv({ fold: null, call: null })).toBeNull();
    expect(bestEv(null)).toBeNull();
    expect(bestEv(undefined)).toBeNull();
  });

  it('says whether a chart has EV, and where the scale ends', () => {
    expect(chartHasEv([null, { fold: 0, raise: 1 }])).toBe(true);
    expect(chartHasEv([null, undefined, { fold: null }])).toBe(false);
    expect(chartEvMax([{ fold: 0, raise: 2 }, { fold: 0, raise: 5.5 }])).toBe(5.5);
    expect(chartEvMax([{ fold: 0 }])).toBe(0.1);
  });
});

describe('the EV color scale', () => {
  it('is neutral at 0 and stronger as EV rises', () => {
    expect(evStrength(0, 5)).toBe(0);
    expect(evStrength(-1, 5)).toBe(0);
    expect(evStrength(5, 5)).toBe(1);
    expect(evStrength(1, 5)).toBeLessThan(evStrength(2, 5));
    let last = -1;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const y = luminanceOf(evRgb(t));
      expect(y).toBeGreaterThan(last);
      last = y;
    }
  });

  it('keeps the label at 4.5:1 or better on every shade', () => {
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const rgb = evRgb(t);
      const ink = evInk(rgb) === '#000000' ? 0 : 1;
      expect(ratio(luminanceOf(rgb), ink), `strength ${t.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('gives a fold-only hand the neutral fill and the best hand the strongest', () => {
    expect(evCellColours(0, 6).background).toBe('rgb(38 36 32)');
    expect(evCellColours(6, 6).background).toBe('rgb(232 207 150)');
  });
});

describe('opening hand EV fallback', () => {
  it('returns evBb when present and uses two decimals', () => {
    const hand = { evBb: { fold: 0, raise: 2.31, allin: 0.94 }, evGapBb: 2.31 };
    expect(openingHandEv(hand)).toEqual({ fold: 0, raise: 2.31, allin: 0.94 });
    expect(openingEvDecimals(hand)).toBe(2);
  });

  it('falls back to fold 0 and raise evGapBb with no all-in and one decimal', () => {
    const positive = { evGapBb: 1.42 };
    const ev = openingHandEv(positive);
    expect(ev).toEqual({ fold: 0, raise: 1.42 });
    expect(evOf(ev, 'allin')).toBeNull();
    expect(openingEvDecimals(positive)).toBe(1);

    expect(openingHandEv({ evBb: null, evGapBb: -0.35 })).toEqual({ fold: 0, raise: -0.35 });
    expect(openingHandEv({ evGapBb: 0 })).toEqual({ fold: 0, raise: 0 });
  });

  it('returns null when neither evBb nor a finite evGapBb is present', () => {
    expect(openingHandEv(null)).toBeNull();
    expect(openingHandEv(undefined)).toBeNull();
    expect(openingHandEv({})).toBeNull();
    expect(openingHandEv({ evBb: null, evGapBb: null })).toBeNull();
    expect(openingHandEv({ evGapBb: Number.NaN })).toBeNull();
    expect(openingHandEv({ evGapBb: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it('matches evBb.raise and evGapBb within 0.005 on every hand of the 6-max 2.5bb charts', () => {
    const charts = cash6Max.charts.filter((c) => c.openSizeBb === 2.5);
    expect(charts.length).toBe(5);
    for (const chart of charts) {
      for (const [hand, freq] of Object.entries(chart.hands)) {
        const raiseEv = evOf(freq.evBb, 'raise');
        expect(raiseEv, `${chart.id} ${hand} evBb.raise`).not.toBeNull();
        expect(typeof freq.evGapBb, `${chart.id} ${hand} evGapBb`).toBe('number');
        const diff = Math.abs((raiseEv as number) - (freq.evGapBb as number));
        expect(diff, `${chart.id} ${hand}`).toBeLessThanOrEqual(0.005 + 1e-9);
      }
    }
  });

  it('reports chartHasEv true for every nine-player chart and every six-player opening chart', () => {
    expect(cash9Max.charts.length).toBeGreaterThan(0);
    for (const chart of [...cash9Max.charts, ...cash6Max.charts]) {
      const cells = Object.values(chart.hands).map(openingHandEv);
      expect(chartHasEv(cells), chart.id).toBe(true);
    }
  });
});
