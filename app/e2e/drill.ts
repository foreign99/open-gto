import type { Page } from '@playwright/test';
import { chooseMixedView } from './helpers';

export type Answer = 'raise' | 'fold';
export type GradeName = 'Best' | 'Fine' | 'Rarely right' | 'Mistake';

const RANK_LETTER: Record<string, string> = {
  Ace: 'A', King: 'K', Queen: 'Q', Jack: 'J', Ten: 'T', Nine: '9', Eight: '8',
  Seven: '7', Six: '6', Five: '5', Four: '4', Three: '3', Two: '2',
};
const RANK_ORDER = 'AKQJT98765432';

/** The grade the product rules give when the chosen action is used `p` percent of the time. */
export function gradeFor(p: number): GradeName {
  if (p >= 50) return 'Best';
  if (p >= 25) return 'Fine';
  if (p >= 5) return 'Rarely right';
  return 'Mistake';
}

/**
 * The reveal shows a percentage rounded to a whole number, so a hand at 4.6% reads "5%" but
 * is graded a mistake. Any grade the rule gives for a value that rounds to `shown` is accepted.
 */
export function gradesPossibleFor(shown: number, tolerance = 0.5): GradeName[] {
  const grades = new Set<GradeName>([
    gradeFor(Math.max(0, shown - tolerance)),
    gradeFor(Math.min(100, shown + tolerance - 0.0001)),
  ]);
  return [...grades];
}

export function isCorrect(grade: GradeName): boolean {
  return grade === 'Best' || grade === 'Fine';
}

/** "Your hand: King of spades and Ten of diamonds" becomes "KTo". */
export function handClassFromCards(groupName: string): string {
  const cards = [...groupName.matchAll(/(Ace|King|Queen|Jack|Ten|Nine|Eight|Seven|Six|Five|Four|Three|Two) of (\w+)/g)];
  if (cards.length !== 2) throw new Error(`Cannot read two cards from "${groupName}"`);
  const [a, b] = cards.map((m) => ({ rank: RANK_LETTER[m[1]], suit: m[2] }));
  const [hi, lo] = RANK_ORDER.indexOf(a.rank) <= RANK_ORDER.indexOf(b.rank) ? [a, b] : [b, a];
  if (hi.rank === lo.rank) return `${hi.rank}${lo.rank}`;
  return `${hi.rank}${lo.rank}${hi.suit === lo.suit ? 's' : 'o'}`;
}

/**
 * Reads the Learn chart for the current seat and size, with exact percentages on, into
 * hand class to raise percentage. "under 1%" is read as 0.
 */
export async function readLearnChart(page: Page): Promise<Map<string, number>> {
  await chooseMixedView(page);
  await page.getByRole('switch', { name: 'Show exact percentages' }).check();
  const cells = await page
    .getByRole('grid', { name: 'Starting hands, 13 by 13' })
    .getByRole('button')
    .evaluateAll((buttons) =>
      buttons.map((b) => [b.getAttribute('data-hand') ?? '', b.getAttribute('aria-label') ?? ''] as const),
    );
  const chart = new Map<string, number>();
  for (const [hand, label] of cells) {
    const match = /raise (\d+)%/.exec(label);
    chart.set(hand, match ? Number(match[1]) : 0);
  }
  return chart;
}

/**
 * The frequency in brackets in "The solver raises this hand about one time in
 * four (25%)." Near a threshold it has one decimal place, such as "(24.9%)". `tolerance` is
 * how far the true value can be from the shown one (half a unit of the last digit).
 */
export function parseRevealPercent(text: string): { value: number; tolerance: number } {
  const match = /\((\d+(?:\.(\d))?)%\)/.exec(text);
  if (!match) throw new Error(`No percentage in "${text}"`);
  return { value: Number(match[1]), tolerance: match[2] === undefined ? 0.5 : 0.05 };
}

/** The hands the Learn chart on screen marks as close decisions (named in each cell's label). */
export async function readCloseHands(page: Page): Promise<Set<string>> {
  const hands = await page
    .getByRole('grid', { name: 'Starting hands, 13 by 13' })
    .getByRole('button', { name: /close decision/ })
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('data-hand') ?? ''));
  return new Set(hands);
}
