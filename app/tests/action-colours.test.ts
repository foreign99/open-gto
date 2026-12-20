import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getPostflopActionToken } from '../src/lib/postflop';

const css = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8');

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The colours of the first :root block; a token that points at another takes its colour. */
function rootColours(): Map<string, string> {
  const block = /:root\s*\{([\s\S]*?)\r?\n\}/.exec(css)![1];
  const colors = new Map<string, string>();
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) colors.set(m[1], m[2].toUpperCase());
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)\s*;/g)) {
    const target = colors.get(m[2]);
    if (target) colors.set(m[1], target);
  }
  return colors;
}

const t = rootColours();
const get = (name: string): string => {
  const value = t.get(name);
  if (!value) throw new Error(`${name} is not a color in :root`);
  return value;
};

const ACTIONS = ['fold', 'call', 'raise', 'reraise', 'allin'] as const;
const CANVAS = '#0E0E0D';
const TRAY = '#121110';
const RAISED = '#1D1C19';

describe('action colors', () => {
  for (const action of ACTIONS) {
    it(`${action}: label reads 4.5:1 on its fill`, () => {
      expect(ratio(get(`--act-${action}-ink`), get(`--act-${action}-fill`))).toBeGreaterThanOrEqual(4.5);
    });

    it(`${action}: the fill is 3:1 against the page, with no outline needed`, () => {
      const fill = get(`--act-${action}-fill`);
      if (action === 'allin') {
        // The all-in is dark; its light edge and stripe carry it.
        expect(ratio(get('--act-allin-edge'), CANVAS)).toBeGreaterThanOrEqual(3);
        return;
      }
      expect(ratio(fill, CANVAS)).toBeGreaterThanOrEqual(3);
      expect(ratio(fill, TRAY)).toBeGreaterThanOrEqual(3);
    });

    it(`${action}: edge is 3:1 on a seat box and its chip text reads 4.5:1`, () => {
      expect(ratio(get(`--act-${action}-edge`), RAISED)).toBeGreaterThanOrEqual(3);
      expect(ratio(get(`--act-${action}-text`), CANVAS)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(get(`--act-${action}-text`), RAISED)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('the lit ends of a raise fill keep 4.5:1 for their label', () => {
    expect(ratio(get('--act-raise-ink'), get('--act-raise-hi'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(get('--act-raise-ink'), get('--act-raise-lo'))).toBeGreaterThanOrEqual(4.5);
  });

  it('the raise label and the dimmer fold label read on the fold fill and the cell label on every fill but call', () => {
    expect(ratio(get('--act-raise-ink'), get('--act-fold-fill'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(get('--act-fold-ink'), get('--act-fold-fill'))).toBeGreaterThanOrEqual(4.5);
    for (const action of ['fold', 'raise', 'allin'] as const) {
      expect(ratio(get('--act-cell-ink'), get(`--act-${action}-fill`))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('every pair of neighboring fills is 3:1 apart, directly or through the divider between them', () => {
    const order = ['fold', 'call', 'raise', 'allin'] as const;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const [a, b] = [get(`--act-${order[i]}-fill`), get(`--act-${order[j]}-fill`)];
        const divider = get(order[j] === 'allin' ? '--act-allin-divider' : '--act-divider');
        const through = ratio(divider, a) >= 3 && ratio(divider, b) >= 3;
        expect(ratio(a, b) >= 3 || through, `${order[i]} next to ${order[j]}`).toBe(true);
      }
    }
  });

  it('a mixed opening cell parts raise from fold with a seam', () => {
    expect(/--act-open-seam:\s*[1-9]/.test(css)).toBe(true);
    expect(ratio(get('--act-divider'), get('--act-raise-fill'))).toBeGreaterThanOrEqual(3);
    expect(ratio(get('--act-divider'), get('--act-fold-fill'))).toBeGreaterThanOrEqual(3);
  });

  it('the close dot is 3:1 on raise and fold, and its ring marks it on the rest', () => {
    for (const action of ['raise', 'fold']) {
      expect(ratio(get('--act-close-fill'), get(`--act-${action}-fill`))).toBeGreaterThanOrEqual(3);
    }
    for (const action of ACTIONS) {
      const dot = ratio(get('--act-close-fill'), get(`--act-${action}-fill`));
      const ring = ratio(get('--act-close-edge'), get(`--act-${action}-fill`));
      expect(Math.max(dot, ring)).toBeGreaterThanOrEqual(3);
    }
  });

  it('the not-in-range edge is 3:1 against the tray', () => {
    expect(ratio(get('--act-oor-edge'), TRAY)).toBeGreaterThanOrEqual(3);
  });
});

function hueOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

describe('Explore reads the same action colors as Learn', () => {
  const STEPS = ['--act-bet-1', '--act-bet-2', '--act-bet-3'] as const;
  const APPROVED_MID = '#843744';

  it('fold is the Learn blue and check or call is the Learn green', () => {
    expect(get('--action-fold')).toBe(get('--act-fold-fill'));
    expect(get('--action-fold-ink')).toBe(get('--act-fold-ink'));
    expect(get('--action-call')).toBe(get('--act-call-fill'));
    expect(get('--action-call-ink')).toBe(get('--act-call-ink'));
  });

  it('bets come in three sizes: small is the Learn raise red, large is the Learn all-in dark red', () => {
    expect(get('--act-bet-1')).toBe(get('--act-raise-fill'));
    expect(get('--act-bet-2')).toBe(APPROVED_MID);
    expect(get('--act-bet-3')).toBe(get('--act-allin-fill'));
  });

  it('no step is magenta or purple: every hue is red, and each gets darker with the size', () => {
    const hues = STEPS.map((step) => hueOf(get(step)));
    for (const [i, h] of hues.entries()) {
      expect(h >= 340 || h <= 15, `step ${i + 1} hue ${h.toFixed(0)}`).toBe(true);
    }
    const lum = STEPS.map((step) => ratio(get(step), '#000000'));
    expect(lum[0]).toBeGreaterThan(lum[1]);
    expect(lum[1]).toBeGreaterThan(lum[2]);
  });

  it('every step stands out from the page and the sizes are told apart by 1.25:1 or more', () => {
    expect(ratio(get('--act-bet-1'), CANVAS)).toBeGreaterThanOrEqual(2.7);
    expect(ratio(get('--act-bet-2'), CANVAS)).toBeGreaterThanOrEqual(1.5);
    expect(ratio(get('--act-bet-1'), get('--act-bet-2'))).toBeGreaterThanOrEqual(1.25);
    expect(ratio(get('--act-bet-2'), get('--act-bet-3'))).toBeGreaterThanOrEqual(1.25);
  });

  it('the largest bet and all in carry the stripe, so they read without color', () => {
    expect(getPostflopActionToken('Bet', 150).hatch).toBe(true);
    expect(getPostflopActionToken('AllIn', 0).hatch).toBe(true);
    expect(getPostflopActionToken('Bet', 33).hatch).toBe(false);
    expect(getPostflopActionToken('Check', 0).hatch).toBe(false);
  });

  it('the hand label reads 4.5:1 on every step', () => {
    for (const step of STEPS) expect(ratio(get(`${step}-ink`), get(step))).toBeGreaterThanOrEqual(4.5);
  });

  it('the names Explore and Common spots use point at the steps, with no fourth size left', () => {
    expect(get('--action-raise-small')).toBe(get('--act-bet-1'));
    expect(get('--action-raise-mid')).toBe(get('--act-bet-2'));
    expect(get('--action-raise-big')).toBe(get('--act-bet-3'));
    expect(t.has('--act-bet-4')).toBe(false);
    expect(t.has('--action-raise-over')).toBe(false);
  });

  it('Common spots read the same tokens, so no orange or salmon is left in a chart', () => {
    const spots = readFileSync(new URL('../src/styles/spots.css', import.meta.url), 'utf8');
    expect(spots).toContain('--spot-small: var(--action-raise-small)');
    expect(spots).toContain('--spot-big: var(--action-raise-mid)');
    expect(spots).toContain('--spot-allin: var(--action-raise-big)');
    expect(spots).not.toMatch(/#(f4a261|f2b15a|c8433a)/i);
  });
});
