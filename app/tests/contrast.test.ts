import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CSS_PATH = new URL('../src/styles/index.css', import.meta.url);
const MIN_TEXT_RATIO = 4.5;

/** Reads every `--name: #rrggbb;` declaration from the first :root block, and every alias of one. */
export function parseTokens(css: string): Map<string, string> {
  const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css);
  if (!root) throw new Error('No :root block found in index.css');
  const tokens = new Map<string, string>();
  for (const match of root[1].matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens.set(match[1], match[2]);
  }
  // A token that points at another (`--open-fold: var(--act-fold-fill)`) takes that token's colour.
  for (const match of root[1].matchAll(/(--[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)\s*;/g)) {
    const target = tokens.get(match[2]);
    if (target) tokens.set(match[1], target);
  }
  return tokens;
}

function channelToLinear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance of a #rrggbb colour. */
export function relativeLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = channelToLinear((n >> 16) & 255);
  const g = channelToLinear((n >> 8) & 255);
  const b = channelToLinear(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rrggbb colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Extend these lists when you add a token. A text token must be listed against
 * every surface it is meant to sit on.
 */
const SURFACES = ['--bg-canvas', '--bg-surface', '--bg-subtle', '--bg-raised', '--bg-overlay'] as const;

const TEXT_ON_SURFACES: ReadonlyArray<{ text: string; surfaces: readonly string[] }> = [
  { text: '--ink-primary', surfaces: SURFACES },
  { text: '--ink-muted', surfaces: SURFACES },
  { text: '--ink-faint', surfaces: SURFACES },
  { text: '--brand-primary', surfaces: SURFACES },
  { text: '--brand-hover', surfaces: SURFACES },
  { text: '--brand-primary', surfaces: ['--brand-soft'] },
  { text: '--ink-primary', surfaces: ['--brand-soft', '--matrix-tray'] },
  { text: '--ink-muted', surfaces: ['--matrix-tray'] },
  { text: '--matrix-oor-ink', surfaces: ['--matrix-oor-bg'] },
  { text: '--warn-ink', surfaces: ['--warn-bg', '--bg-canvas'] },
  // Card suits in running text and in the Explore card picker.
  { text: '--suit-spade', surfaces: [...SURFACES, '--bg-subtle'] },
  { text: '--suit-heart', surfaces: [...SURFACES, '--bg-subtle'] },
  { text: '--suit-diamond', surfaces: [...SURFACES, '--bg-subtle'] },
  { text: '--suit-club', surfaces: [...SURFACES, '--bg-subtle'] },
  // Real pairings found in the screens: selected spot (muted on brand-soft), grade badge text,
  // fold label on the shared fold fill, dimmed Explore cells.
  { text: '--ink-muted', surfaces: ['--brand-soft', '--warn-bg'] },
  { text: '--ink-primary', surfaces: ['--action-fold', '--open-fold'] },
  // Playing cards: suit inks on the ivory card face.
  { text: '--card-spade', surfaces: ['--card-face'] },
  { text: '--card-heart', surfaces: ['--card-face'] },
  { text: '--card-diamond', surfaces: ['--card-face'] },
  { text: '--card-club', surfaces: ['--card-face'] },
  { text: '--ink-faint', surfaces: ['--matrix-tray'] },
  // Drill one spot: the action words on an answered button and in the verdict.
  { text: '--act-fold-text', surfaces: ['--bg-raised', '--bg-surface'] },
  { text: '--act-call-text', surfaces: ['--bg-raised', '--bg-surface'] },
  { text: '--act-raise-text', surfaces: ['--bg-raised', '--bg-surface'] },
  { text: '--act-allin-text', surfaces: ['--bg-raised', '--bg-surface'] },
  // The words printed on the felt of the table, which is lit from the middle to the rail.
  { text: '--ink-primary', surfaces: ['--felt-surface', '--felt-hi', '--felt-lo'] },
];

/** Fill and the ink printed on it. */
const FILL_AND_INK: ReadonlyArray<readonly [string, string]> = [
  ['--brand-primary', '--brand-ink'],
  // Every stop of the brushed champagne fill.
  ['--brand-hi', '--brand-ink'],
  ['--brand-lo', '--brand-ink'],
  ['--open-raise', '--open-raise-ink'],
  // A full raise cell is lit from --open-raise-hi at the top to --open-raise-lo at the foot.
  ['--open-raise-hi', '--open-raise-ink'],
  ['--open-raise-lo', '--open-raise-ink'],
  // A mixed cell's white name also crosses its dark part.
  ['--open-fold', '--open-raise-ink'],
  ['--open-fold', '--open-fold-ink'],
  ['--action-fold', '--action-fold-ink'],
  ['--action-call', '--action-call-ink'],
  ['--action-raise-small', '--action-raise-small-ink'],
  ['--action-raise-mid', '--action-raise-mid-ink'],
  ['--action-raise-big', '--action-raise-big-ink'],
  // Drill one spot: an unanswered action button, and the "My answers" cells.
  ['--act-fold-fill', '--act-fold-ink'],
  ['--act-call-fill', '--act-call-ink'],
  ['--act-raise-fill', '--act-raise-ink'],
  ['--act-allin-fill', '--act-allin-ink'],
];

/** Non-text edges that must be visible (3:1, WCAG 1.4.11) against the surfaces they sit on. */
const EDGES_ON_SURFACES: ReadonlyArray<{ edge: string; surfaces: readonly string[] }> = [
  { edge: '--cell-edge', surfaces: ['--bg-canvas', '--bg-surface', '--matrix-tray'] },
  // Opening chart: the edge of a fold cell, and the raise fill itself.
  { edge: '--open-fold-edge', surfaces: ['--bg-canvas', '--bg-surface', '--matrix-tray'] },
  { edge: '--open-raise', surfaces: ['--bg-canvas', '--bg-surface', '--matrix-tray'] },
  // The blue fold fill is itself 3:1 against the page and the tray it sits on. In a mixed cell the
  // raise and fold parts are parted by a seam (tests/action-colours.test.ts).
  { edge: '--open-fold', surfaces: ['--bg-canvas', '--matrix-tray'] },
  // The close-decision mark: a white dot on the red and dark parts of a cell, with a dark ring.
  {
    edge: '--close-mark',
    surfaces: ['--open-raise', '--open-raise-hi', '--open-raise-lo', '--open-fold', '--close-mark-edge'],
  },
  // Lessons: the right and wrong rings and icons on an answer button, and the red segment of the step bar.
  { edge: '--suit-club', surfaces: ['--bg-raised', '--bg-surface', '--bg-canvas'] },
  { edge: '--suit-heart', surfaces: ['--bg-raised', '--bg-surface', '--bg-canvas'] },
  { edge: '--open-raise', surfaces: ['--bg-surface'] },
  // Drill one spot: the answer buttons are 3:1 against the panel they sit on.
  { edge: '--act-fold-edge', surfaces: ['--bg-surface', '--bg-canvas'] },
  { edge: '--act-call-fill', surfaces: ['--bg-surface', '--bg-canvas'] },
  { edge: '--act-raise-fill', surfaces: ['--bg-surface', '--bg-canvas'] },
  { edge: '--act-allin-edge', surfaces: ['--bg-surface', '--bg-canvas'] },
  // Seats, segmented radios and option buttons: the outline is what marks an unchosen one.
  {
    edge: '--control-edge',
    surfaces: ['--bg-canvas', '--bg-surface', '--bg-subtle', '--bg-raised', '--bg-overlay'],
  },
];

describe('theme contrast (WCAG 2.x, 4.5:1)', () => {
  const tokens = parseTokens(readFileSync(CSS_PATH, 'utf8'));
  const colour = (name: string): string => {
    const value = tokens.get(name);
    if (!value) throw new Error(`Token ${name} is not defined as a #rrggbb colour in :root`);
    return value;
  };

  it('computes known reference ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  it('declares the Graphite & Champagne base colours', () => {
    expect(colour('--bg-canvas')).toBe('#0E0E0D');
    expect(colour('--bg-surface')).toBe('#161513');
    expect(colour('--bg-raised')).toBe('#1D1C19');
    expect(colour('--ink-primary')).toBe('#F3EFE6');
    expect(colour('--ink-muted')).toBe('#B4AD9F');
    expect(colour('--brand-primary')).toBe('#D6BC8B');
    expect(colour('--brand-ink')).toBe('#1A1711');
    expect(colour('--border-hairline')).toBe('#24221E');
    expect(colour('--border-strong')).toBe('#3B3832');
  });

  for (const { text, surfaces } of TEXT_ON_SURFACES) {
    for (const surface of surfaces) {
      it(`${text} on ${surface}`, () => {
        expect(contrastRatio(colour(text), colour(surface))).toBeGreaterThanOrEqual(
          MIN_TEXT_RATIO,
        );
      });
    }
  }

  for (const [fill, ink] of FILL_AND_INK) {
    it(`${ink} on ${fill}`, () => {
      expect(contrastRatio(colour(ink), colour(fill))).toBeGreaterThanOrEqual(MIN_TEXT_RATIO);
    });
  }

  for (const { edge, surfaces } of EDGES_ON_SURFACES) {
    for (const surface of surfaces) {
      it(`${edge} edge on ${surface} (3:1)`, () => {
        expect(contrastRatio(colour(edge), colour(surface))).toBeGreaterThanOrEqual(3);
      });
    }
  }

  it('sets color-scheme: dark on the root', () => {
    expect(readFileSync(CSS_PATH, 'utf8')).toMatch(/:root\s*\{[^}]*color-scheme:\s*dark/);
  });
});
