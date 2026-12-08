import { describe, expect, it } from 'vitest';
import { nextPosition, positionOf } from '../src/components/grid/HandGrid';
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

describe('nextPosition with cells that cannot take focus', () => {
  const blocked = new Set(['3,4', '3,5', '0,0']);
  const canFocus = ({ row, col }: { row: number; col: number }) => !blocked.has(`${row},${col}`);

  it('steps over them', () => {
    expect(nextPosition('ArrowRight', { row: 3, col: 3 }, canFocus)).toEqual({ row: 3, col: 6 });
    expect(nextPosition('ArrowLeft', { row: 3, col: 6 }, canFocus)).toEqual({ row: 3, col: 3 });
  });

  it('stays put when nothing further on can take focus', () => {
    expect(nextPosition('ArrowLeft', { row: 0, col: 1 }, canFocus)).toEqual({ row: 0, col: 1 });
  });

  it('sends Home to the first cell of the row that can take focus', () => {
    expect(nextPosition('Home', { row: 0, col: 7 }, canFocus)).toEqual({ row: 0, col: 1 });
  });
});

describe('positionOf', () => {
  it('puts suited hands above the diagonal, offsuit below and pairs on it', () => {
    expect(positionOf('AKs')).toEqual({ row: 0, col: 1 });
    expect(positionOf('AKo')).toEqual({ row: 1, col: 0 });
    expect(positionOf('77')).toEqual({ row: 7, col: 7 });
    expect(positionOf('T9s')).toEqual({ row: 4, col: 5 });
  });

  it('gives null for text that is not a hand', () => {
    expect(positionOf('XYs')).toBeNull();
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
