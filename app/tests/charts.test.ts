import type { PreflopDataset } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';
import {
  canDrillOn,
  classifyOpen,
  findOpenChart,
  isPlaceholderDataset,
  listOpenSizes,
  raiseFrequency,
} from '../src/lib/charts';
import { asPlaceholder } from './fixtures/placeholder-dataset';

const sixPlayer = cash6Max as unknown as PreflopDataset;
const ninePlayer = cash9Max as unknown as PreflopDataset;
const placeholder = asPlaceholder(ninePlayer);
const solved = {
  ...placeholder,
  isDevPlaceholder: false,
  source: { status: 'solved', label: 'Solved' },
} as PreflopDataset;

describe('classifyOpen', () => {
  it('is always at 95 and above', () => {
    expect(classifyOpen(100)).toBe('always');
    expect(classifyOpen(95)).toBe('always');
    expect(classifyOpen(94.9)).toBe('sometimes');
  });

  it('is never at 5 and below', () => {
    expect(classifyOpen(0)).toBe('never');
    expect(classifyOpen(5)).toBe('never');
    expect(classifyOpen(5.1)).toBe('sometimes');
  });

  it('is sometimes in between', () => {
    expect(classifyOpen(50)).toBe('sometimes');
  });
});

describe('raiseFrequency', () => {
  it('adds the all-in share to the raise, since an all-in is a raise when opening', () => {
    expect(raiseFrequency({ raise: 40, call: 0, fold: 60 })).toBe(40);
    expect(raiseFrequency({ raise: 40, allin: 0.4, call: 0, fold: 59.6 })).toBeCloseTo(40.4);
    expect(raiseFrequency({ raise: 40, allin: 10, call: 0, fold: 50 })).toBe(50);
    expect(raiseFrequency({ raise: 0, allin: 100, call: 0, fold: 0 })).toBe(100);
  });
});

describe('open chart lookups', () => {
  it('finds each seat and size', () => {
    expect(findOpenChart(sixPlayer, 'CO', 3)?.id).toBe('cash-100bb-6max-CO-open-3');
    expect(findOpenChart(sixPlayer, 'SB', 2.5)?.raiseLabel).toBe('Raise to 3bb');
    expect(findOpenChart(sixPlayer, 'BB', 2.5)).toBeUndefined();
    expect(findOpenChart(sixPlayer, 'UTG', 4)).toBeUndefined();
  });

  it('lists sizes smallest first', () => {
    expect(listOpenSizes(sixPlayer, 'BTN')).toEqual([2, 2.5, 3]);
  });
});

describe('placeholder guard', () => {
  it('refuses a placeholder fixture in production and allows it in development', () => {
    expect(isPlaceholderDataset(placeholder)).toBe(true);
    expect(canDrillOn(placeholder, true)).toBe(false);
    expect(canDrillOn(placeholder, false)).toBe(true);
  });

  it('lets the solved six-player and nine-player charts be drilled in production', () => {
    expect(isPlaceholderDataset(sixPlayer)).toBe(false);
    expect(canDrillOn(sixPlayer, true)).toBe(true);
    expect(isPlaceholderDataset(ninePlayer)).toBe(false);
    expect(canDrillOn(ninePlayer, true)).toBe(true);
  });

  it('allows solved data everywhere', () => {
    expect(isPlaceholderDataset(solved)).toBe(false);
    expect(canDrillOn(solved, true)).toBe(true);
    expect(canDrillOn(solved, false)).toBe(true);
  });

  it('treats a dataset as placeholder if either marker says so', () => {
    expect(canDrillOn({ ...solved, isDevPlaceholder: true }, true)).toBe(false);
    expect(
      canDrillOn({ ...solved, source: { status: 'dev-placeholder', label: 'x' } }, true),
    ).toBe(false);
  });
});
