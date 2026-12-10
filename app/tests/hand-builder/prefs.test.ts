import { describe, expect, it } from 'vitest';
import { HANDS_DB_NAME } from '../../src/lib/hand-builder/db';
import { DEFAULT_HAND_PREFS, HAND_PREFS_KEY, parseHandPrefs } from '../../src/lib/hand-builder/prefs';

describe('remembered choices', () => {
  it('pins the storage names', () => {
    expect(HAND_PREFS_KEY).toBe('opengto.handPrefs.v1');
    expect(HANDS_DB_NAME).toBe('opengto.hands');
  });

  it('falls back to the defaults for missing, broken or wrong text', () => {
    for (const text of [null, '', 'nope', '[]', '42', '{"stack":"lots"}']) {
      expect(parseHandPrefs(text)).toEqual(expect.objectContaining({ stack: 100, smallBlind: 0.5, bigBlind: 1, tableSize: 6 }));
    }
  });

  it('keeps good fields and repairs bad ones one by one', () => {
    const prefs = parseHandPrefs(JSON.stringify({ tableSize: 9, stack: 200, smallBlind: 2, bigBlind: 1, stakesLabel: 'x'.repeat(100), lastPresets: { open: 'p2.5', '<b>': 'x', raise: '<script>' } }));
    expect(prefs.tableSize).toBe(9);
    expect(prefs.stack).toBe(200);
    expect([prefs.smallBlind, prefs.bigBlind]).toEqual([0.5, 1]);
    expect(prefs.stakesLabel).toHaveLength(40);
    expect(prefs.lastPresets).toEqual({ open: 'p2.5' });
  });

  it('reads an ante and a straddle', () => {
    const prefs = parseHandPrefs(JSON.stringify({ ante: { type: 'bb', amount: 1 }, straddle: { amount: 2 } }));
    expect(prefs.ante).toEqual({ type: 'bb', amount: 1 });
    expect(prefs.straddle).toEqual({ amount: 2 });
    expect(parseHandPrefs(JSON.stringify({ ante: { type: 'weird' } })).ante).toEqual(DEFAULT_HAND_PREFS.ante);
  });
});
