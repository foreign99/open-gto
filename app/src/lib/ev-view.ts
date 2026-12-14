/**
 * Expected value (EV) for preflop charts. A cell's `evBb` holds the average result of each
 * action in big blinds, counted from that decision and compared with folding, so fold is 0.
 * Opening charts without `evBb` fall back to `{ fold: 0, raise: evGapBb }`. Everything the
 * screens print about EV comes from here: the numbers, the spoken form, the color scale of
 * the EV view and the copy.
 */

export type EvMap = Partial<Record<string, number | null>> | null | undefined;

export interface OpeningEvInput {
  evBb?: EvMap;
  evGapBb?: number | null;
}

export type ChartView = 'strategy' | 'ev';

export const EV_NOTE =
  'EV is the average result of an action in big blinds, compared with folding. These values come from our own solve and will not match other solvers exactly.';
export const EV_LEGEND_TEXT = 'EV of the best action, in big blinds, compared with folding.';
export const EV_UNAVAILABLE = 'EV is not available for this chart yet.';

/** Decimals printed in the hand detail: 0.01 for the opening charts, 0.1 for a chart that is in review. */
export type EvDecimals = 1 | 2;

const MINUS = '−';

function rounded(value: number, decimals: EvDecimals): number {
  const scale = decimals === 1 ? 10 : 100;
  const result = Math.round(Math.abs(value) * scale) / scale;
  return value < 0 ? -result : result;
}

/** "+0.42bb", "0bb" for zero (fold), "−0.51bb" for a loss. */
export function formatEv(value: number, decimals: EvDecimals): string {
  const shown = rounded(value, decimals);
  if (shown === 0) return '0bb';
  return `${shown > 0 ? '+' : MINUS}${Math.abs(shown).toFixed(decimals)}bb`;
}

/** The number alone, for a grid cell: "+2.31", "0". */
export function formatEvShort(value: number, decimals: EvDecimals): string {
  return formatEv(value, decimals).replace(/bb$/, '');
}

/** The same value for a screen reader: "plus 0.42 big blinds". */
export function spokenEv(value: number, decimals: EvDecimals): string {
  const shown = rounded(value, decimals);
  if (shown === 0) return '0 big blinds';
  return `${shown > 0 ? 'plus' : 'minus'} ${Math.abs(shown).toFixed(decimals)} big blinds`;
}

/**
 * EV map for an opening-chart hand: stored `evBb` when present, otherwise
 * `{ fold: 0, raise: evGapBb }` when `evGapBb` is a finite number, otherwise null.
 */
export function openingHandEv(hand: OpeningEvInput | null | undefined): EvMap {
  if (!hand) return null;
  if (hand.evBb != null) return hand.evBb;
  if (typeof hand.evGapBb === 'number' && Number.isFinite(hand.evGapBb)) {
    return { fold: 0, raise: hand.evGapBb };
  }
  return null;
}

/** Two decimals for stored `evBb`, one decimal for the `evGapBb` fallback. */
export function openingEvDecimals(hand: OpeningEvInput | null | undefined): EvDecimals {
  return hand?.evBb != null ? 2 : 1;
}

/** One action's EV, or null when the cell has none stored for it. */
export function evOf(ev: EvMap, action: string): number | null {
  const value = ev?.[action];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The EV of the best action the cell offers, or null when the cell has no EV. */
export function bestEv(ev: EvMap): number | null {
  if (!ev) return null;
  const values = Object.values(ev).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return values.length === 0 ? null : Math.max(...values);
}

/** True when at least one hand on the chart carries an EV. */
export function chartHasEv(cells: Iterable<EvMap>): boolean {
  for (const ev of cells) if (bestEv(ev) !== null) return true;
  return false;
}

/** The largest best-action EV on the chart; the top of the colour scale. Never below 0.1. */
export function chartEvMax(cells: Iterable<EvMap>): number {
  let max = 0;
  for (const ev of cells) max = Math.max(max, bestEv(ev) ?? 0);
  return Math.max(max, 0.1);
}

// ---------------------------------------------------------------------------
// The colour scale
// ---------------------------------------------------------------------------

type Rgb = readonly [number, number, number];

/** Neutral at 0, then a warm gold that gets stronger as EV rises. Not one of the action colours. */
const STOPS: ReadonlyArray<readonly [number, Rgb]> = [
  [0, [38, 36, 32]],
  [0.5, [138, 116, 64]],
  [1, [232, 207, 150]],
];

export const EV_INK_DARK = '#000000';
export const EV_INK_LIGHT = '#FFFFFF';

function mix(a: Rgb, b: Rgb, f: number): Rgb {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * f)) as unknown as Rgb;
}

/** How strong the shade is for a value, 0 (fold only) to 1 (the best hand on the chart). */
export function evStrength(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.pow(Math.min(1, value / max), 0.6);
}

/** The fill at a strength between 0 and 1, as [r, g, b]. */
export function evRgb(strength: number): Rgb {
  const s = Math.min(1, Math.max(0, strength));
  for (let i = 1; i < STOPS.length; i++) {
    const [end, to] = STOPS[i];
    const [start, from] = STOPS[i - 1];
    if (s <= end) return mix(from, to, (s - start) / (end - start));
  }
  return STOPS[STOPS.length - 1][1];
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of an [r, g, b] colour. */
export function luminanceOf([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Pure black or white, whichever reads better; the worst case is 4.58:1. */
export function evInk(rgb: Rgb): string {
  return luminanceOf(rgb) > 0.179 ? EV_INK_DARK : EV_INK_LIGHT;
}

const css = (rgb: Rgb) => `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;

/** The fill and label colour for a cell's best EV. */
export function evCellColours(value: number, max: number): { background: string; color: string } {
  const rgb = evRgb(evStrength(value, max));
  return { background: css(rgb), color: evInk(rgb) };
}

/** The legend's ramp, from neutral to the strongest shade. */
export function evRampCss(): string {
  return `linear-gradient(90deg, ${STOPS.map(([at, rgb]) => `${css(rgb)} ${at * 100}%`).join(', ')})`;
}
