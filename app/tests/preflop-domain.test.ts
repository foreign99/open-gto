import type { PreflopChart } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import mtt6Max20 from '../src/data/preflop/mtt-6max-20bb.json';
import {
  classifyHandStrategy,
  computeRangeSummary,
  getSeatDisplayLabel,
  getValidHeroSeats,
  getValidVillainSeats,
  mapSeatAcrossFormats,
} from '../src/lib/preflop';

describe('preflop domain helpers', () => {
  it('maps 6-max UTG to 9-max LJ and early 9-max seats back to 6-max UTG', () => {
    expect(mapSeatAcrossFormats('UTG', '9max')).toBe('LJ');
    expect(mapSeatAcrossFormats('LJ', '6max')).toBe('UTG');
    expect(mapSeatAcrossFormats('UTG+1', '6max')).toBe('UTG');
    expect(mapSeatAcrossFormats('UTG+2', '6max')).toBe('UTG');
    expect(mapSeatAcrossFormats('BTN', '9max')).toBe('BTN');
  });

  it('shows dual seat labels for ambiguous 6-max/9-max seats', () => {
    expect(getSeatDisplayLabel('LJ', '9max')).toBe('LJ (UTG in 6-max)');
    expect(getSeatDisplayLabel('UTG', '6max')).toBe('UTG (LJ in 9-max)');
    expect(getSeatDisplayLabel('BTN', '9max')).toBe('BTN');
  });

  it('enforces 9 distinct seats in 9-max and 6 in 6-max', () => {
    expect(getValidHeroSeats('9max', 'open')).toEqual([
      'UTG',
      'UTG+1',
      'UTG+2',
      'LJ',
      'HJ',
      'CO',
      'BTN',
      'SB',
    ]);
    expect(getValidVillainSeats('9max', 'LJ', 'facing-open')).toEqual([
      'UTG',
      'UTG+1',
      'UTG+2',
    ]);
    expect(getValidVillainSeats('6max', 'CO', 'facing-3bet')).toEqual(['BTN', 'SB', 'BB']);
  });

  it('computes combo-weighted action percentages summing to 100% for Cash and 20bb MTT', () => {
    const btnOpen = cash6Max.charts.find((c) => c.id === 'cash-100bb-6max-btn-open-2.5') as PreflopChart;
    const summary = computeRangeSummary(btnOpen);
    expect(summary.allinPct + summary.raisePct + summary.callPct + summary.foldPct).toBeCloseTo(
      100,
      4,
    );
    expect(summary.playedPct).toBeGreaterThan(30);

    const mtt20Shove = mtt6Max20.charts.find(
      (c) => c.id === 'mtt-20bb-6max-btn-open',
    ) as PreflopChart;
    const mttSummary = computeRangeSummary(mtt20Shove);
    expect(
      mttSummary.allinPct + mttSummary.raisePct + mttSummary.callPct + mttSummary.foldPct,
    ).toBeCloseTo(100, 4);
    expect(mttSummary.allinPct).toBeGreaterThan(0);
  });

  it('classifies pure vs mixed strategies including all-in accurately', () => {
    expect(classifyHandStrategy({ raise: 0, allin: 100, call: 0, fold: 0 })).toEqual({
      dominant: 'allin',
      dominantFrequency: 100,
      isMixed: false,
    });
    expect(classifyHandStrategy({ raise: 65, allin: 0, call: 35, fold: 0 })).toEqual({
      dominant: 'raise',
      dominantFrequency: 65,
      isMixed: true,
    });
  });
});
