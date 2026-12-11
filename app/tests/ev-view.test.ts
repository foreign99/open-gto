import { describe, expect, it } from 'vitest';
import {
  bestEv,
  chartEvMax,
  chartHasEv,
  evCellColours,
  evInk,
  evRgb,
  evStrength,
  formatEv,
  formatEvShort,
  luminanceOf,
  spokenEv,
} from '../src/lib/ev-view';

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

describe('the EV colour scale', () => {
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
