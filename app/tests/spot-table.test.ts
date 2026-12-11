import { describe, expect, it } from 'vitest';
import { parseLearnPrefs, prefsWithFormat } from '../src/lib/learn-prefs';
import { SPOT_MODES } from '../src/lib/spot-modes';
import { spotTableView } from '../src/lib/walk-view';

describe('spotTableView', () => {
  it('rings the seat the chart is for and folds the seats before it', () => {
    const view = spotTableView('6max', 'CO');
    const states = Object.fromEntries(view.seats.map((s) => [s.seat, s.folded ? 'folded' : s.acting ? 'acting' : 'waiting']));
    expect(states).toMatchObject({ UTG: 'folded', HJ: 'folded', CO: 'acting', BTN: 'waiting', SB: 'waiting', BB: 'waiting' });
    expect(view.pot).toBe(1.5);
  });

  it('puts the raise in front of the opener and counts it in the pot', () => {
    const view = spotTableView('6max', 'HJ', [{ seat: 'UTG', toBb: 2.5, kind: 'raise' }]);
    expect(view.seats.find((s) => s.seat === 'UTG')).toMatchObject({ put: 2.5, chipKind: 'raise', folded: false });
    expect(view.pot).toBe(4);
  });

  it('draws nine seats at a nine-player table', () => {
    expect(spotTableView('9max', null).seats).toHaveLength(9);
  });
});

describe('spot modes', () => {
  it('names the three modes in plain words', () => {
    expect(SPOT_MODES.map((m) => m.label)).toEqual(['First to act', 'Facing a raise', 'Any situation']);
    for (const mode of SPOT_MODES) expect(mode.description).not.toMatch(/--|—/);
  });
});

describe('table size preference', () => {
  it('keeps a nine-player choice and drops a seat the table lacks', () => {
    const next = prefsWithFormat({ seat: 'UTG', openSizeBb: 2.5 }, '9max');
    expect(parseLearnPrefs(JSON.stringify(next)).format).toBe('9max');
    expect(prefsWithFormat(next, '6max').format).toBeUndefined();
  });
});
