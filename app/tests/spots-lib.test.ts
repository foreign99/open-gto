import { describe, expect, it } from 'vitest';
import { formatBb, getSpot, gradePick, groupedSpots, lineFor, shortcutKeys, spotPlace, valueGapOf, variationsOf } from '../src/lib/spots';
import { emptySpotsProgress, isSpotDone, parseSpotsProgress, withSpotDone } from '../src/lib/spots-progress';
import { readFileSync } from 'node:fs';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const spot = (id: string) => {
  const found = getSpot(id);
  if (!found) throw new Error(id);
  return found;
};

describe('grading a pick', () => {
  const freq = spot('straight-draw-as-raiser').answer.freq.main;
  it('the most frequent action is what the solve does most', () => {
    expect(gradePick(freq, 'Bet 1.82').grade).toBe('most');
  });
  it('an action under 25% is rarely played, with its own share, even when the spot is close', () => {
    expect(gradePick(freq, 'Check')).toEqual({ grade: 'rare', share: freq.Check });
    expect(gradePick(freq, 'Bet 4.13').grade).toBe('rare');
  });
  it('an action at 25% or more is also played', () => {
    expect(gradePick(spot('flush-draw-facing-bet').answer.freq.main, 'Raise 4.55').grade).toBe('also');
    expect(gradePick({ A: 0.75, B: 0.25 }, 'B').grade).toBe('also');
    expect(gradePick({ A: 0.76, B: 0.24 }, 'B').grade).toBe('rare');
  });
});

describe('values are close', () => {
  it('is never said next to an action under 25%', () => {
    expect(valueGapOf(spot('ak-top-pair').answer).valuesAreClose).toBe(false);
    expect(valueGapOf(spot('straight-draw-as-raiser').answer).valuesAreClose).toBe(false);
  });
  it('is said when the gap is small and both actions pass the rule', () => {
    expect(valueGapOf(spot('flush-draw-facing-bet').answer).valuesAreClose).toBe(true);
  });
  it('formats small gaps to three places', () => {
    expect(formatBb(0.019)).toBe('0.02');
    expect(formatBb(-0.001)).toBe('0.001');
  });
});

describe('order and lines', () => {
  it('lists the spots in the learner order with neighbours', () => {
    expect(groupedSpots().map((entry) => entry.spots.length)).toEqual([4, 2, 2]);
    expect(spotPlace('ak-top-pair').previous).toBeUndefined();
    expect(spotPlace('ak-top-pair').next?.id).toBe('ak-misses-dry-flop');
    expect(spotPlace('turn-bluff-catcher').next).toBeUndefined();
  });
  it('rewrites the dealt-card step of a variation from its own board', () => {
    const base = spot('ak-top-pair');
    const wet = variationsOf(base)[0];
    expect(lineFor(base, wet)).toContain('Flop K♠9♠8♦.');
    expect(lineFor(base, wet)).not.toContain('Flop K♠7♦2♣.');
    const tight = variationsOf(spot('ak-misses-dry-flop'))[1];
    expect(lineFor(spot('ak-misses-dry-flop'), tight)).toBe(tight.line);
  });
  it('maps number keys, and F and R where the action exists', () => {
    const keys = shortcutKeys(spot('middle-pair-facing-bet').question.options);
    expect([keys.get('1'), keys.get('f'), keys.get('r')]).toEqual([0, 0, 2]);
    expect(shortcutKeys(spot('ak-top-pair').question.options).has('f')).toBe(false);
  });
});

describe('spot progress', () => {
  it('keeps the first time and ignores unknown ids', () => {
    const first = withSpotDone(emptySpotsProgress(), 'a-spot', ['a-spot'], '2026-12-10T10:00:00.000Z');
    expect(isSpotDone(first, 'a-spot')).toBe(true);
    expect(withSpotDone(first, 'a-spot', ['a-spot'], '2026-12-11T10:00:00.000Z')).toBe(first);
    expect(withSpotDone(first, 'other', ['a-spot'])).toBe(first);
  });
  it('rebuilds stored text and refuses bad parts', () => {
    expect(parseSpotsProgress('not json')).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress(JSON.stringify({ version: 9, done: {} }))).toEqual(emptySpotsProgress());
    const parsed = parseSpotsProgress(JSON.stringify({ version: 1, done: { good: '2026-12-10T10:00:00.000Z', bad: 'x', __proto__: 1, 'Bad Id': '2026-12-10T10:00:00.000Z' } }));
    expect(Object.keys(parsed.done)).toEqual(['good']);
  });
});

describe('bar colours', () => {
  const css = readFileSync(new URL('../src/styles/spots.css', import.meta.url), 'utf8');
  const token = (name: string) => new RegExp(String.raw`--${name}:\s*(#[0-9a-fA-F]{6})`).exec(css)?.[1] ?? '';
  it('every bar colour is 3:1 against its track, and segment text is 4.5:1 on its colour', () => {
    for (const name of ['spot-fold', 'spot-passive', 'spot-small', 'spot-big', 'spot-allin']) {
      expect(contrastRatio(token(name), token('spot-track')), name).toBeGreaterThanOrEqual(3);
    }
    for (const name of ['spot-passive', 'spot-small', 'spot-allin']) {
      expect(contrastRatio(token('spot-seg-ink-dark'), token(name)), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(token('spot-seg-ink-light'), token('spot-big'))).toBeGreaterThanOrEqual(4.5);
  });
});
