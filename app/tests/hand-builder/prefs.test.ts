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

  it('loads old prefs without unit or per-seat stacks', () => {
    const oldShape = JSON.stringify({
      version: 1,
      tableSize: 6,
      stack: 150,
      smallBlind: 0.5,
      bigBlind: 1,
      ante: { type: 'none', amount: 0 },
      straddle: null,
      stakesLabel: '0.5/1',
      lastPresets: { open: 'p2.5' },
    });
    const parsed = parseHandPrefs(oldShape);
    expect(parsed.unit).toBe('bb');
    expect(parsed.stack).toBe(150);
    expect(parsed.stacks).toEqual({});
  });

  it('remembers unit and per-seat stacks and ignores invalid stack entries', () => {
    const stored = JSON.stringify({
      version: 1,
      tableSize: 6,
      unit: 'usd',
      stack: 200,
      stacks: { 1: 88, 3: 240, 5: 515.5, 6: -10, 99: 100, 2: 'bad' },
      smallBlind: 1,
      bigBlind: 2,
    });
    const parsed = parseHandPrefs(stored);
    expect(parsed.unit).toBe('usd');
    expect(parsed.smallBlind).toBe(1);
    expect(parsed.bigBlind).toBe(2);
    expect(parsed.stacks).toEqual({ 1: 88, 3: 240, 5: 515.5 });
  });

  it('falls back to the stored unit defaults when stored blinds are invalid', () => {
    const badChips = parseHandPrefs(JSON.stringify({ unit: 'chips', smallBlind: 500, bigBlind: 200 }));
    expect([badChips.smallBlind, badChips.bigBlind]).toEqual([100, 200]);

    const badUsd = parseHandPrefs(JSON.stringify({ unit: 'usd', smallBlind: -1, bigBlind: 'bad' }));
    expect([badUsd.smallBlind, badUsd.bigBlind]).toEqual([1, 2]);

    const badBb = parseHandPrefs(JSON.stringify({ unit: 'bb', smallBlind: 5, bigBlind: 1 }));
    expect([badBb.smallBlind, badBb.bigBlind]).toEqual([0.5, 1]);
  });
});
