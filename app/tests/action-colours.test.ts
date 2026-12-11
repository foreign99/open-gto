import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
  const colours = new Map<string, string>();
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) colours.set(m[1], m[2].toUpperCase());
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)\s*;/g)) {
    const target = colours.get(m[2]);
    if (target) colours.set(m[1], target);
  }
  return colours;
}

const t = rootColours();
const get = (name: string): string => {
  const value = t.get(name);
  if (!value) throw new Error(`${name} is not a colour in :root`);
  return value;
};

const ACTIONS = ['fold', 'call', 'raise', 'reraise', 'allin'] as const;
const CANVAS = '#0E0E0D';
const TRAY = '#121110';
const RAISED = '#1D1C19';

describe('action colours', () => {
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

  it('every pair of neighbouring fills is 3:1 apart, directly or through the divider between them', () => {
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

describe('Explore reads the same action colours as Learn', () => {
  const STEPS = ['--act-bet-1', '--act-bet-2', '--act-bet-3', '--act-bet-4'] as const;

  it('fold is the Learn blue and check or call is the Learn green', () => {
    expect(get('--action-fold')).toBe(get('--act-fold-fill'));
    expect(get('--action-fold-ink')).toBe(get('--act-fold-ink'));
    expect(get('--action-call')).toBe(get('--act-call-fill'));
    expect(get('--action-call-ink')).toBe(get('--act-call-ink'));
  });

  it('bets run from the lightest red to the darkest, in four steps 1.5:1 or more apart', () => {
    for (let i = 0; i < STEPS.length - 1; i++) {
      expect(luminance(get(STEPS[i]))).toBeGreaterThan(luminance(get(STEPS[i + 1])));
      expect(ratio(get(STEPS[i]), get(STEPS[i + 1]))).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('every step is red, with no orange, and the third is the Learn raise', () => {
    for (const step of STEPS) {
      const hue = hueOf(get(step));
      expect(hue >= 345 || hue <= 12, `${step} hue ${hue.toFixed(0)}`).toBe(true);
    }
    expect(get('--act-bet-3')).toBe(get('--act-raise-fill'));
  });

  it('the hand label reads 4.5:1 on every step', () => {
    for (const step of STEPS) expect(ratio(get(`${step}-ink`), get(step))).toBeGreaterThanOrEqual(4.5);
  });

  it('the old Explore names point at the steps', () => {
    expect(get('--action-raise-small')).toBe(get('--act-bet-1'));
    expect(get('--action-raise-mid')).toBe(get('--act-bet-2'));
    expect(get('--action-raise-big')).toBe(get('--act-bet-3'));
    expect(get('--action-raise-over')).toBe(get('--act-bet-4'));
  });
});
