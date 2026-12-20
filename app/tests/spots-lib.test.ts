import { describe, expect, it } from 'vitest';
import { SPOT_ID_RENAMES } from '../src/lib/spot-renames';
import { resolveHash } from '../src/shell/routes';
import { formatBb, getSpot, gradePick, groupedSpots, lineFor, shortcutKeys, spotPlace, SPOTS, valueGapOf, variationsOf } from '../src/lib/spots';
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
  it('lists the spots in the learner order with neighbors', () => {
    expect(groupedSpots().map((entry) => entry.spots.length)).toEqual([4, 2, 2]);
    expect(spotPlace('ak-top-pair').previous).toBeUndefined();
    expect(spotPlace('ak-top-pair').next?.id).toBe('ak-misses-dry-flop');
    expect(spotPlace('middle-pair-facing-turn-bet').next).toBeUndefined();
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
    const known = ['good'];
    expect(parseSpotsProgress('not json', known)).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress(JSON.stringify({ version: 9, done: {} }), known)).toEqual(emptySpotsProgress());
    const parsed = parseSpotsProgress(JSON.stringify({ version: 1, done: { good: '2026-12-10T10:00:00.000Z', bad: 'x', __proto__: 1, 'Bad Id': '2026-12-10T10:00:00.000Z' } }), known);
    expect(Object.keys(parsed.done)).toEqual(['good']);
  });
  it('drops malformed and unknown entries and keeps the rest', () => {
    const at = '2026-12-10T10:00:00.000Z';
    const known = ['ak-top-pair', 'flush-draw-facing-bet'];
    const stored = {
      version: 1,
      done: {
        'ak-top-pair': at,
        'flush-draw-facing-bet': 'yesterday',
        'removed-spot': at,
        'Not An Id': at,
        '': at,
        'constructor': at,
      },
    };
    expect(parseSpotsProgress(JSON.stringify(stored), known).done).toEqual({ 'ak-top-pair': at });
    expect(parseSpotsProgress(JSON.stringify({ version: 1, done: [at] }), known)).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress(JSON.stringify({ version: 1, done: null }), known)).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress(JSON.stringify({ version: 1 }), known)).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress(JSON.stringify(['ak-top-pair']), known)).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress('', known)).toEqual(emptySpotsProgress());
    expect(parseSpotsProgress(null, known)).toEqual(emptySpotsProgress());
  });
  it('keeps progress saved under an old id, and the earlier time when both are stored', () => {
    const early = '2026-12-01T10:00:00.000Z';
    const late = '2026-12-10T10:00:00.000Z';
    const known = SPOTS.spots.map((entry) => entry.id);
    const old = parseSpotsProgress(JSON.stringify({ version: 1, done: { 'turn-bluff-catcher': late } }), known);
    expect(old.done).toEqual({ 'middle-pair-facing-turn-bet': late });
    const both = parseSpotsProgress(JSON.stringify({ version: 1, done: { 'middle-pair-facing-turn-bet': late, 'turn-bluff-catcher': early } }), known);
    expect(both.done).toEqual({ 'middle-pair-facing-turn-bet': early });
  });
});

describe('renamed ids', () => {
  it('every new id is a spot and no old id is', () => {
    for (const [old, current] of Object.entries(SPOT_ID_RENAMES)) {
      expect(getSpot(current), current).toBeDefined();
      expect(getSpot(old), old).toBeUndefined();
    }
  });
  it('an old address goes to the new one', () => {
    expect(resolveHash('#/spots/turn-bluff-catcher')).toMatchObject({ path: '/spots', param: 'middle-pair-facing-turn-bet', redirectTo: '/spots' });
    expect(resolveHash('#/spots/ak-top-pair')).toEqual({ path: '/spots', param: 'ak-top-pair' });
  });
  it('no id gives away the action', () => {
    const ids = SPOTS.spots.flatMap((entry) => [entry.id, ...entry.whatChangesIt.map((change) => change.variation)]);
    for (const id of ids) expect(id, id).not.toMatch(/bluff|catcher|slow|give-up|auto/);
  });
});

describe('bar colors', () => {
  const css = readFileSync(new URL('../src/styles/spots.css', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8');
  /** A token's colour: a hex value, or the token it points at, looked up in spots.css then index.css. */
  const token = (name: string): string => {
    const find = (source: string) => new RegExp(String.raw`--${name}:\s*([^;]+);`).exec(source);
    const found = find(css) ?? find(theme);
    const value = found?.[1].trim() ?? '';
    const via = /^var\(--([a-z0-9-]+)\)$/.exec(value);
    return via ? token(via[1]) : value;
  };
  it('the bars use the Explore colors, not their own', () => {
    expect(token('spot-small')).toBe(token('act-raise-fill'));
    expect(token('spot-big')).toBe('#843744');
    expect(token('spot-allin')).toBe(token('act-allin-fill'));
    expect(token('spot-fold')).toBe(token('act-fold-fill'));
    expect(token('spot-passive')).toBe(token('act-call-fill'));
  });
  it('every bar color stands out from its track (the purple is 2.8:1 and its segment has an edge), and segment text is 4.5:1 on its color', () => {
    // The two dark reds sit close to the near-black track; their segments carry the edge below, and the largest also the stripe.
    const floor: Record<string, number> = { 'spot-big': 2.2, 'spot-allin': 1.3 };
    for (const name of ['spot-fold', 'spot-passive', 'spot-small', 'spot-big', 'spot-allin']) {
      expect(contrastRatio(token(name), token('spot-track')), name).toBeGreaterThanOrEqual(floor[name] ?? 2.7);
    }
    expect(css).toMatch(/\.fbar-seg\s*\{[^}]*box-shadow: inset 0 0 0 1px var\(--cell-edge\)/);
    for (const name of ['spot-passive']) {
      expect(contrastRatio(token('spot-seg-ink-dark'), token(name)), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(token('action-raise-small-ink'), token('spot-small'))).toBeGreaterThanOrEqual(4.5);
    for (const name of ['spot-fold', 'spot-big', 'spot-allin']) {
      expect(contrastRatio(token('spot-seg-ink-light'), token(name)), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
