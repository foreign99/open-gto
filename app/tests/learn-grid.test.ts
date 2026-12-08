import { describe, expect, it } from 'vitest';
import { nextPosition } from '../src/components/PreflopMatrix';
import { OPEN_STATE_LABEL, openStateStyle } from '../src/lib/open-state-style';
import { raiseToBb } from '../src/components/learn/RaiseSizeControl';

describe('nextPosition', () => {
  it('moves one cell with the arrow keys and stops at the edges', () => {
    expect(nextPosition('ArrowRight', { row: 3, col: 3 })).toEqual({ row: 3, col: 4 });
    expect(nextPosition('ArrowLeft', { row: 3, col: 3 })).toEqual({ row: 3, col: 2 });
    expect(nextPosition('ArrowDown', { row: 3, col: 3 })).toEqual({ row: 4, col: 3 });
    expect(nextPosition('ArrowUp', { row: 3, col: 3 })).toEqual({ row: 2, col: 3 });
    expect(nextPosition('ArrowRight', { row: 0, col: 12 })).toEqual({ row: 0, col: 12 });
    expect(nextPosition('ArrowUp', { row: 0, col: 0 })).toEqual({ row: 0, col: 0 });
  });

  it('jumps to the ends of the row with Home and End', () => {
    expect(nextPosition('Home', { row: 5, col: 7 })).toEqual({ row: 5, col: 0 });
    expect(nextPosition('End', { row: 5, col: 7 })).toEqual({ row: 5, col: 12 });
  });

  it('ignores other keys', () => {
    expect(nextPosition('a', { row: 1, col: 1 })).toBeNull();
    expect(nextPosition('Enter', { row: 1, col: 1 })).toBeNull();
  });
});

describe('openStateStyle', () => {
  it('gives the three states different fills and a different shape cue', () => {
    const always = openStateStyle('always');
    const sometimes = openStateStyle('sometimes');
    const never = openStateStyle('never');
    const fills = [always.style.background, sometimes.style.background, never.style.background];
    expect(new Set(fills).size).toBe(3);
    // The corner mark is the cue that does not depend on colour.
    expect(sometimes.className).toBe('open-sometimes');
    expect(always.className).toBe('');
    expect(never.className).toBe('');
  });

  it('labels all three states', () => {
    expect(Object.keys(OPEN_STATE_LABEL)).toEqual(['always', 'sometimes', 'never']);
  });
});

describe('raiseToBb', () => {
  it('adds half a big blind for the small blind only', () => {
    expect(raiseToBb('CO', 2.5)).toBe(2.5);
    expect(raiseToBb('SB', 2.5)).toBe(3);
    expect(raiseToBb('SB', 3)).toBe(3.5);
  });
});
