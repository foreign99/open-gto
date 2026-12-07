import { describe, expect, it } from 'vitest';
import { DEFAULT_LEARN_PREFS, parseLearnPrefs } from '../src/lib/learn-prefs';

describe('parseLearnPrefs', () => {
  it('reads a saved seat and size', () => {
    expect(parseLearnPrefs('{"seat":"BTN","openSizeBb":3}')).toEqual({ seat: 'BTN', openSizeBb: 3 });
    expect(parseLearnPrefs('{"seat":"SB","openSizeBb":2}')).toEqual({ seat: 'SB', openSizeBb: 2 });
  });

  it('falls back to the defaults for missing or unreadable data', () => {
    expect(parseLearnPrefs(null)).toEqual(DEFAULT_LEARN_PREFS);
    expect(parseLearnPrefs('')).toEqual(DEFAULT_LEARN_PREFS);
    expect(parseLearnPrefs('not json')).toEqual(DEFAULT_LEARN_PREFS);
    expect(parseLearnPrefs('null')).toEqual(DEFAULT_LEARN_PREFS);
    expect(parseLearnPrefs('42')).toEqual(DEFAULT_LEARN_PREFS);
    expect(parseLearnPrefs('[]')).toEqual(DEFAULT_LEARN_PREFS);
  });

  it('replaces only the field that is bad', () => {
    expect(parseLearnPrefs('{"seat":"BB","openSizeBb":3}')).toEqual({
      seat: DEFAULT_LEARN_PREFS.seat,
      openSizeBb: 3,
    });
    expect(parseLearnPrefs('{"seat":"HJ","openSizeBb":"3"}')).toEqual({
      seat: 'HJ',
      openSizeBb: DEFAULT_LEARN_PREFS.openSizeBb,
    });
    expect(parseLearnPrefs('{"seat":"HJ","openSizeBb":7}')).toEqual({
      seat: 'HJ',
      openSizeBb: DEFAULT_LEARN_PREFS.openSizeBb,
    });
    expect(parseLearnPrefs('{}')).toEqual(DEFAULT_LEARN_PREFS);
  });

  it('defaults to the 2.5 big blind raise', () => {
    expect(DEFAULT_LEARN_PREFS.openSizeBb).toBe(2.5);
  });
});
