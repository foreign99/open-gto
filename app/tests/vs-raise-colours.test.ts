import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8');
// A token that points at another (`--vr-fold: var(--act-fold-fill)`) takes that token's colour.
const token = (name: string): string => {
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(css)![1].trim();
  const alias = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  return alias ? token(alias[1]) : value;
};
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const fills = { fold: '--vr-fold', call: '--vr-call', raise: '--vr-raise', allin: '--vr-allin' } as const;
const divider = token('--vr-divider');
// The all-in is dark, so it has a light line of its own where it meets a neighbour.
const allinDivider = token('--act-allin-divider');

describe('facing-a-raise fills', () => {
  const names = Object.keys(fills) as (keyof typeof fills)[];
  for (const a of names) {
    for (const b of names.filter((n) => names.indexOf(n) > names.indexOf(a))) {
      it(`${a} and ${b} are 3:1 apart or both 3:1 against the divider`, () => {
        const fa = token(fills[a]);
        const fb = token(fills[b]);
        const direct = ratio(fa, fb) >= 3;
        const line = a === 'allin' || b === 'allin' ? allinDivider : divider;
        const viaDivider = ratio(fa, line) >= 3 && ratio(fb, line) >= 3;
        expect(direct || viaDivider).toBe(true);
      });
    }
  }

  it('answer ink reads at 4.5:1 on its button', () => {
    expect(ratio(token('--vr-call-ink'), token('--vr-call'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token('--vr-allin-ink'), token('--vr-allin'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token('--act-raise-ink'), token('--vr-raise'))).toBeGreaterThanOrEqual(4.5);
  });

  it('the dashed edge of an out-of-range cell is 3:1 against the tray', () => {
    expect(ratio(token('--vr-oor-edge'), token('--matrix-tray'))).toBeGreaterThanOrEqual(3);
  });

  it('answers not chosen keep their text at 4.5:1 after the reveal', () => {
    const vrCss = readFileSync(new URL('../src/styles/vs-raise.css', import.meta.url), 'utf8');
    const rule = /\.vr-answer\[data-chosen='false'\]\s*\{([^}]*)\}/.exec(vrCss)![1];
    expect(rule).not.toMatch(/opacity/);
    const alpha = Number(/inset 0 0 0 100vmax rgb\(14 14 13 \/ ([\d.]+)\)/.exec(rule)![1]);
    const dim = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * (1 - alpha) + [14, 14, 13][i] * alpha));
      return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    };
    expect(ratio(token('--vr-call-ink'), dim(token('--vr-call')))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token('--vr-allin-ink'), dim(token('--vr-allin')))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token('--act-raise-ink'), dim(token('--vr-raise')))).toBeGreaterThanOrEqual(4.5);
  });
});
