/**
 * View logic for the facing-a-raise screens: how a cell is split into action fills, what its
 * accessible name says, the rows of the hand detail, the picker rules and the answer keys. No
 * React in here, so the tests run it directly. All strategy text comes from vs-raise-labels.ts
 * and from the data; this file only arranges it.
 */
import { getSeatsForFormat, type Seat } from '@schema/preflop.types';
import type { VsRaiseAction, VsRaiseChart, VsRaiseSituation } from '@schema/vs-raise.types';
import { mostPlayedAction } from './chart-style';
import { formatBigBlinds } from './close-mark';
import { handName } from './preflop';
import {
  heroSeatsFor,
  listVsRaiseCharts,
  villainSeatsFor,
  type VsRaiseCellView,
  type VsRaiseLibrary,
} from './vs-raise';
import { actionLabel, formatShare, NOT_IN_RANGE_LABEL } from './vs-raise-labels';

/** The fixed order of the fills in a cell, left to right, and of the answer buttons. */
export const ACTION_ORDER: readonly VsRaiseAction[] = ['fold', 'call', 'raise', 'allin'];

/** The action names the chart uses, in the fixed order. */
export function orderedActions(chart: Pick<VsRaiseChart, 'actions'>): VsRaiseAction[] {
  return ACTION_ORDER.filter((action) => chart.actions.includes(action));
}

/** Short action names for a sentence: "fold", "call", "three-bet", "all-in". The raise name comes from the chart's own label. */
export function shortActionName(chart: Pick<VsRaiseChart, 'raiseLabel'>, action: VsRaiseAction): string {
  switch (action) {
    case 'fold':
      return 'fold';
    case 'call':
      return 'call';
    case 'allin':
      return 'all-in';
    case 'raise': {
      const head = chart.raiseLabel?.split(' to ')[0]?.trim().toLowerCase();
      return head || 'raise';
    }
  }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The same short name with a capital, for a total or a row. */
export function shortActionTitle(chart: Pick<VsRaiseChart, 'raiseLabel'>, action: VsRaiseAction): string {
  return capitalise(shortActionName(chart, action));
}

export interface CellFill {
  action: VsRaiseAction;
  /** The solve's share, 0 to 100. */
  pct: number;
  /** The share of the cell's width, 0 to 100. Equal to `pct` once the shares are scaled to add up to 100. */
  widthPct: number;
}

/**
 * The fills of an in-range cell, in the fixed action order. Actions with no share are left out.
 * Shares come rounded to 0.1, so they can add up to a little over or under 100; the widths are
 * scaled so the fills always fill the cell exactly.
 */
export function cellFills(chart: Pick<VsRaiseChart, 'actions'>, cell: Pick<VsRaiseCellView, 'shares' | 'inRange'>): CellFill[] {
  if (!cell.shares || !cell.inRange) return [];
  const shares = cell.shares;
  const present = orderedActions(chart).filter((action) => (shares[action] ?? 0) > 0);
  const total = present.reduce((sum, action) => sum + (shares[action] ?? 0), 0);
  if (total <= 0) return [];
  return present.map((action) => ({
    action,
    pct: shares[action] ?? 0,
    widthPct: ((shares[action] ?? 0) / total) * 100,
  }));
}

/**
 * The one fill of the Simplified view: the most played action over the whole cell. Empty for a
 * cell with no shares. Ties go to the less aggressive action (see `mostPlayedAction`).
 */
export function simplifiedFills(
  chart: Pick<VsRaiseChart, 'actions'>,
  cell: Pick<VsRaiseCellView, 'shares' | 'inRange'>,
): CellFill[] {
  if (!cell.shares || !cell.inRange) return [];
  const offered: Partial<Record<VsRaiseAction, number>> = {};
  for (const action of orderedActions(chart)) offered[action] = cell.shares[action] ?? 0;
  const action = mostPlayedAction(offered);
  return action ? [{ action, pct: cell.shares[action] ?? 0, widthPct: 100 }] : [];
}

/** "Ace King suited, three-bet": the Simplified name of a cell, with ", close decision" when marked. */
export function simplifiedCellName(
  chart: Pick<VsRaiseChart, 'actions' | 'raiseLabel'>,
  cell: VsRaiseCellView,
): string {
  const name = handName(cell.hand);
  const [fill] = simplifiedFills(chart, cell);
  if (!fill) return `${name}: ${NOT_IN_RANGE_LABEL.toLowerCase()}`;
  const base = `${name}, ${shortActionName(chart, fill.action)}`;
  return cell.isClose ? `${base}, close decision` : base;
}

/** Shares under this are left out of a cell's spoken name; the hand detail still lists them. */
const NAME_MIN_PCT = 1;

/** "Ace King suited: three-bet 62%, call 38%", with ", close decision" when marked, or the grey wording. */
export function cellAccessibleName(chart: Pick<VsRaiseChart, 'actions' | 'raiseLabel'>, cell: VsRaiseCellView): string {
  const name = handName(cell.hand);
  if (!cell.inRange || !cell.shares) return `${name}: ${NOT_IN_RANGE_LABEL.toLowerCase()}`;
  const fills = cellFills(chart, cell);
  const loud = fills.filter((fill) => fill.pct >= NAME_MIN_PCT);
  const shown = (loud.length > 0 ? loud : fills).slice().sort((a, b) => b.pct - a.pct);
  const parts = shown.map((fill) => `${shortActionName(chart, fill.action)} ${formatShare(fill.pct)}`);
  const base = `${name}: ${parts.join(', ')}`;
  return cell.isClose ? `${base}, close decision` : base;
}

export interface DetailRow {
  action: VsRaiseAction;
  /** From `actionLabel`: "Fold", "Call 2.5bb", "Three-bet to 7.5bb". */
  label: string;
  pct: number;
  /** "62%", "under 1%", "0%". */
  text: string;
}

/** One row per action the chart offers, in the fixed order, with its exact share. Empty for a grey cell. */
export function detailRows(chart: VsRaiseChart, cell: VsRaiseCellView): DetailRow[] {
  const shares = cell.shares;
  if (!shares || !cell.inRange) return [];
  return orderedActions(chart).map((action) => {
    const pct = shares[action] ?? 0;
    return { action, label: actionLabel(chart, action), pct, text: formatShare(pct) };
  });
}

/** The value gap in a sentence, or null when the solve did not store the hand. */
export function describeGap(cell: Pick<VsRaiseCellView, 'gapBb'>): string | null {
  if (cell.gapBb === null) return null;
  return `The best action is worth ${formatBigBlinds(cell.gapBb)} big blinds more than the next best.`;
}

export interface TotalRow {
  action: VsRaiseAction;
  label: string;
  pct: number;
  text: string;
}

/** The chart's totals, in the fixed order, leaving out actions the whole range never takes. */
export function totalRows(chart: VsRaiseChart): TotalRow[] {
  return orderedActions(chart)
    .map((action) => ({ action, pct: chart.totals[action] ?? 0 }))
    .filter((row) => row.pct >= 0.05)
    .map((row) => ({
      ...row,
      label: shortActionTitle(chart, row.action),
      text: formatShare(row.pct),
    }));
}

// ---------------------------------------------------------------------------
// Pickers
// ---------------------------------------------------------------------------

/** The situation names on the pickers: the opening charts are its own screen. */
export const SITUATION_CHOICE_LABEL: Record<VsRaiseSituation, string> = {
  'facing-open': 'Facing a raise',
  'facing-3bet': 'Raised and re-raised',
  'facing-4bet': 'Four-bet',
  'facing-4bet-allin': 'All-in four-bet',
  'facing-5bet-allin': 'Five-bet all-in',
};

export interface Pick3 {
  situation: VsRaiseSituation;
  hero: Seat;
  villain: Seat;
}

/** The first of `wanted` in `options`, else the first option. */
function keepOrFirst<T>(options: readonly T[], wanted: T | undefined): T | undefined {
  return wanted !== undefined && options.includes(wanted) ? wanted : options[0];
}

/**
 * The pick after a change. Each level keeps its old value when the new level still offers it,
 * otherwise it takes the first seat on offer. Null when the library has no chart for the situation.
 */
export function settlePick(lib: VsRaiseLibrary, want: Partial<Pick3> & { situation: VsRaiseSituation }): Pick3 | null {
  const hero = keepOrFirst(heroSeatsFor(lib, want.situation), want.hero);
  if (!hero) return null;
  const villain = keepOrFirst(villainSeatsFor(lib, want.situation, hero), want.villain);
  if (!villain) return null;
  return { situation: want.situation, hero, villain };
}

/** The pick that shows a chart. */
export function pickOf(chart: Pick<VsRaiseChart, 'situation' | 'heroSeat' | 'villainSeat'>): Pick3 {
  return { situation: chart.situation, hero: chart.heroSeat, villain: chart.villainSeat };
}

// ---------------------------------------------------------------------------
// Practice set-up
// ---------------------------------------------------------------------------

export interface PracticeSetup {
  situation: VsRaiseSituation;
  hero: Seat | 'all';
  villain: Seat | 'all';
}

/** Seats of the other player that have a chart for this situation and hero ("all" takes every hero). */
export function villainOptions(lib: VsRaiseLibrary, situation: VsRaiseSituation, hero: Seat | 'all'): Seat[] {
  if (hero !== 'all') return villainSeatsFor(lib, situation, hero);
  const seats = new Set(listVsRaiseCharts(lib, { situation }).map((chart) => chart.villainSeat));
  return getSeatsForFormat(lib.format).filter((seat) => seats.has(seat));
}

/** The set-up with any seat that has no chart turned back to "all". */
export function settleSetup(lib: VsRaiseLibrary, setup: PracticeSetup): PracticeSetup {
  const heroes = heroSeatsFor(lib, setup.situation);
  const hero = setup.hero === 'all' || heroes.includes(setup.hero) ? setup.hero : 'all';
  const villains = villainOptions(lib, setup.situation, hero);
  const villain = setup.villain === 'all' || villains.includes(setup.villain) ? setup.villain : 'all';
  return { situation: setup.situation, hero, villain };
}

/** The ready charts a set-up asks about. */
export function chartsForSetup(lib: VsRaiseLibrary, setup: PracticeSetup): VsRaiseChart[] {
  return listVsRaiseCharts(lib, {
    situation: setup.situation,
    ...(setup.hero === 'all' ? {} : { heroSeat: setup.hero }),
    ...(setup.villain === 'all' ? {} : { villainSeat: setup.villain }),
  });
}

// ---------------------------------------------------------------------------
// Answer keys
// ---------------------------------------------------------------------------

/**
 * The key for each answer. Fold and the raise keep the opening drill's F and R; call and all-in
 * take C and A.
 */
export const ANSWER_KEY: Record<VsRaiseAction, string> = { fold: 'F', call: 'C', raise: 'R', allin: 'A' };

/** The action a pressed key answers with, if the chart offers it. */
export function actionForKey(key: string, actions: readonly VsRaiseAction[]): VsRaiseAction | null {
  const upper = key.toUpperCase();
  const match = ACTION_ORDER.find((action) => ANSWER_KEY[action] === upper);
  return match && actions.includes(match) ? match : null;
}
