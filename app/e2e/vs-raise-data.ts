/**
 * What the committed facing-a-raise data holds, read the way the app reads it, so a browser test
 * that needs a ready or a held chart picks one from the data instead of naming a seat pair that
 * one export happens to hold back. Lines are the codes of the Learn address (`a=f,f,r,r`).
 */
import { readFileSync } from 'node:fs';

const dataset = JSON.parse(readFileSync(new URL('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json', import.meta.url), 'utf8'));
const status = JSON.parse(readFileSync(new URL('../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json', import.meta.url), 'utf8'));

interface Chart {
  id: string;
  situation: string;
  heroSeat: string;
  villainSeat: string;
  totals: Record<string, number | undefined>;
}
const charts = dataset.charts as Chart[];

export const isReady = (chart: Chart | undefined): chart is Chart => chart !== undefined && status.charts[chart.id]?.ready === true;
export const isHeld = (chart: Chart): boolean => status.charts[chart.id]?.ready !== true;
export const offers = (chart: Chart, action: string): boolean => (chart.totals[action] ?? 0) >= 0.05;
export const findChart = (situation: string, hero: string, villain: string): Chart | undefined =>
  charts.find((c) => c.situation === situation && c.heroSeat === hero && c.villainSeat === villain);

export const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
export const SUBJECT: Record<string, string> = { UTG: 'Under the gun', HJ: 'Hijack', CO: 'Cutoff', BTN: 'Button', SB: 'Small blind', BB: 'Big blind' };
/** "the hijack", "under the gun": a seat in the middle of a sentence. */
export const phrase = (seat: string): string => (seat === 'UTG' ? 'under the gun' : `the ${SUBJECT[seat].toLowerCase()}`);

/** The opener raises, the seats between fold, the three-bettor re-raises: the opener is to act. */
export function lineToThreeBet(opener: string, bettor: string): string {
  const [o, b] = [SEATS.indexOf(opener), SEATS.indexOf(bettor)];
  return SEATS.slice(0, b + 1)
    .map((_, i) => (i < o ? 'f' : i === o || i === b ? 'r' : 'f'))
    .join(',');
}

export interface ThreeBet {
  opener: string;
  bettor: string;
  /** The address query that ends on the opener facing the three-bet. */
  line: string;
  title: string;
}

function threeBetOf(chart: Chart): ThreeBet {
  return {
    opener: chart.heroSeat,
    bettor: chart.villainSeat,
    line: lineToThreeBet(chart.heroSeat, chart.villainSeat),
    title: `${SUBJECT[chart.heroSeat]} facing a re-raise from ${phrase(chart.villainSeat)}`,
  };
}

/** The first facing-3bet chart the status file marks ready. */
export function readyThreeBet(): ThreeBet {
  const chart = charts.find((c) => c.situation === 'facing-3bet' && isReady(c));
  if (!chart) throw new Error('the data has no ready facing-3bet chart');
  return threeBetOf(chart);
}

export interface HeldAllin extends ThreeBet {
  /** The all-in chart that is held back, its id and the reason its status gives. */
  chartId: string;
  reason: string;
  /** The line that ends on that held chart: the three-bet, then the opener's all-in. */
  allinLine: string;
}

/** Held facing-4bet-allin charts the walk reaches: the facing-3bet chart before each is ready and offers the all-in. */
export function heldAllinSpots(): HeldAllin[] {
  return charts
    .filter((c) => c.situation === 'facing-4bet-allin' && isHeld(c))
    .flatMap((held) => {
      const three = findChart('facing-3bet', held.villainSeat, held.heroSeat);
      if (!isReady(three) || !offers(three, 'allin')) return [];
      const reason = status.noteTexts[status.charts[held.id]?.heldNote ?? ''] ?? '';
      return [{ ...threeBetOf(three), chartId: held.id, reason, allinLine: `${lineToThreeBet(held.villainSeat, held.heroSeat)},a` }];
    });
}

export function firstHeldAllin(): HeldAllin {
  const spot = heldAllinSpots()[0];
  if (!spot) throw new Error('the data has no held facing-4bet-allin chart behind a ready line');
  return spot;
}

/**
 * The id of a held chart the walk reaches, so its address ends on the "no chart" message. A held
 * chart behind an action the charts never take opens the spot before it instead.
 */
export function heldChartId(): string {
  return firstHeldAllin().chartId;
}
