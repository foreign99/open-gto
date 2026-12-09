import { describe, expect, it } from 'vitest';
import { matchesQuery } from '../src/shell/CommandPalette';

const cutoff = { group: 'Opening charts', label: 'Cutoff, 6 players', hint: 'CO' } as const;

describe('search palette matching', () => {
  it('shows everything for an empty query', () => {
    expect(matchesQuery(cutoff, '')).toBe(true);
    expect(matchesQuery(cutoff, '   ')).toBe(true);
  });

  it('needs every word, in any order and any case', () => {
    expect(matchesQuery(cutoff, 'cutoff 6')).toBe(true);
    expect(matchesQuery(cutoff, '6 CUTOFF')).toBe(true);
    expect(matchesQuery(cutoff, 'cutoff 9')).toBe(false);
  });

  it('matches the hint and the group as well as the label', () => {
    expect(matchesQuery(cutoff, 'co')).toBe(true);
    expect(matchesQuery(cutoff, 'charts')).toBe(true);
  });
});
