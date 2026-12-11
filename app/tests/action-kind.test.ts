import { describe, expect, it } from 'vitest';
import { actionKind, chipKind } from '../src/lib/action-kind';

describe('actionKind', () => {
  it('tells the opening raise from a re-raise by the chart wording', () => {
    expect(actionKind('raise', 'Raise to 2.5bb')).toBe('raise');
    expect(actionKind('raise', 'Raised to 2.5bb')).toBe('raise');
    expect(actionKind('raise', 'Three-bet to 7.5bb')).toBe('reraise');
    expect(actionKind('raise', 'Re-raise to 7.5bb')).toBe('reraise');
    expect(actionKind('raise', null)).toBe('reraise');
  });

  it('passes the other actions through', () => {
    expect(actionKind('fold', 'Fold')).toBe('fold');
    expect(actionKind('call', 'Call 7.5bb')).toBe('call');
    expect(actionKind('allin', 'All-in 100bb')).toBe('allin');
  });
});

describe('chipKind', () => {
  it('reads what put the chips in front of a seat', () => {
    expect(chipKind('raised to 2.5bb')).toBe('raise');
    expect(chipKind('re-raised to 7.5bb')).toBe('reraise');
    expect(chipKind('called')).toBe('call');
    expect(chipKind('went all-in for 100bb')).toBe('allin');
  });

  it('gives nothing for a fold or no action', () => {
    expect(chipKind('folded')).toBeNull();
    expect(chipKind('folds, as the chart assumes')).toBeNull();
    expect(chipKind(undefined)).toBeNull();
  });
});
