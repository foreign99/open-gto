/**
 * The line logic of "Play a hand": one hand at a six-player, 100bb table with a 2.5bb raise,
 * walked seat by seat with two players in the pot. Given the actions chosen so far, it says who
 * acts next, which chart that seat reads, what each seat has put in, the pot and the odds, or
 * how the hand ended. No React in here.
 *
 * What the charts can follow:
 * - Opening: each seat from the opening chart while everyone before it folded.
 * - Facing an open: the next seats read the facing-a-raise chart (fold, call, three-bet).
 * - The opener facing a three-bet (fold, call, four-bet, all-in).
 * - The three-bettor facing an all-in, when that chart is ready.
 * A chart that is held back or missing is never shown: the line stops with "No chart for this
 * spot yet". A call with players still to act, and a cold four-bet, are planned and not solved.
 */
import { getComboCount, type PreflopChart, type PreflopDataset, type Seat } from '@schema/preflop.types';
import type { VsRaiseSituation } from '@schema/vs-raise.types';
import { findOpenChart, raiseFrequency } from './charts';
import { vsRaiseChartId, type WalkAction, type WalkChartRef } from './preflop-walk';
import { findVsRaiseChart, type VsRaiseLibrary } from './vs-raise';
import { actionLabel, seatSubject, vsRaiseTitle } from './vs-raise-labels';
import { handAt, seatPhrase } from './preflop';

export type PlayAction = WalkAction;
export type PlayChartRef = WalkChartRef;

/** The six seats in acting order, blinds last. */
export const PLAY_SEATS: readonly Seat[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
export const PLAY_STACK_BB = 100;
export const PLAY_OPEN_SIZE_BB = 2.5;
const SMALL_BLIND_BB = 0.5;
const BIG_BLIND_BB = 1;
const ACTION_ORDER: readonly PlayAction[] = ['fold', 'call', 'raise', 'allin'];

/** A hand already under way, so the first view shows what the page does: the big blind facing a cutoff raise. */
export const DEFAULT_PLAY_LINE: readonly PlayAction[] = ['fold', 'fold', 'raise', 'fold', 'fold'];

export const NO_CHART_TITLE = 'No chart for this spot yet';

/** Where the charts come from. The facing-a-raise library holds the ready charts; `held` the ids of the rest. */
export interface PlaySource {
  opening: PreflopDataset;
  vsRaise: VsRaiseLibrary;
  held: ReadonlyMap<string, string | null>;
}

export type PlayNodeKind = 'open' | 'facing-open' | 'facing-3bet' | 'facing-allin';

export interface PlayOption {
  action: PlayAction;
  /** The chart's own words: "Fold", "Raise to 2.5bb", "Three-bet to 7.5bb". */
  label: string;
  /** The short name for a chip: "Fold", "Call", "Raise", "3-bet", "4-bet", "All-in". */
  name: string;
  /** The bet a chip shows, "2.5bb", or null for a fold. */
  size: string | null;
  /** How many of the seat's hands take this action, 0 to 100. */
  pct: number;
}

/** One decision: who acts, which chart they read and what they can do. */
export interface PlayNode {
  kind: PlayNodeKind;
  seat: Seat;
  /** The seat that opened the betting, when there is one. */
  opener: Seat | null;
  /** The seat that three-bet, when there is one. */
  bettor: Seat | null;
  ref: PlayChartRef;
  title: string;
  options: PlayOption[];
}

/** One action taken: its seat, the decision it was taken at and what was picked. */
export interface PlayStep {
  index: number;
  seat: Seat;
  node: PlayNode;
  action: PlayAction;
}

export type PlayEndKind = 'win' | 'flop' | 'allin' | 'planned' | 'no-chart';

export interface PlayEnd {
  kind: PlayEndKind;
  title: string;
  detail: string;
}

export interface PlaySeat {
  seat: Seat;
  /** Big blinds in front of the seat this round, blinds included. */
  put: number;
  /** Big blinds behind. */
  stack: number;
  folded: boolean;
  /** True when the seat is taken to have folded because the charts assume it, not because it was picked. */
  assumedFold: boolean;
  /** What the seat did, in order. A seat can act twice (an opener facing a three-bet). */
  steps: PlayStep[];
  /** "Posts 0.5bb", "Waiting", a planned note and so on, for a seat with no step to show. */
  note: string | null;
  isToAct: boolean;
}

export interface PlayState {
  seats: PlaySeat[];
  steps: PlayStep[];
  /** The decision to make, or null when the hand has ended. */
  node: PlayNode | null;
  end: PlayEnd | null;
  pot: number;
  /** What the seat to act must add to call; null when the hand has ended. */
  toCall: number | null;
  /** To call as a share of the pot after calling, 0 to 100. Null when there is nothing to call or the hand ended. */
  potOddsPct: number | null;
  /** The actions that were followed. Shorter than the ones asked for when the rest did not fit the line. */
  actions: PlayAction[];
}

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------

type Lookup = { found: true; ref: PlayChartRef } | { found: false; held: boolean };

function lookup(src: PlaySource, kind: PlayNodeKind, seat: Seat, opener: Seat | null, bettor: Seat | null): Lookup {
  if (kind === 'open') {
    const chart = findOpenChart(src.opening, seat, PLAY_OPEN_SIZE_BB);
    return chart ? { found: true, ref: { kind: 'open', chart } } : { found: false, held: false };
  }
  const situation: VsRaiseSituation = kind === 'facing-open' ? 'facing-open' : kind === 'facing-3bet' ? 'facing-3bet' : 'facing-4bet-allin';
  const [hero, villain] = kind === 'facing-open' ? [seat, opener as Seat] : kind === 'facing-3bet' ? [seat, bettor as Seat] : [seat, opener as Seat];
  const chart = findVsRaiseChart(src.vsRaise, situation, hero, villain);
  if (chart) return { found: true, ref: { kind: 'vs-raise', chart } };
  const id = vsRaiseChartId(src.vsRaise.format, hero, villain, situation, src.vsRaise.openSizeBb);
  return { found: false, held: src.held.has(id) };
}

/** The share of the chart's hands that take each action, 0 to 100, each hand counted by its combinations and how often it reaches the spot. */
export function chartTotals(ref: PlayChartRef): Record<PlayAction, number> {
  if (ref.kind === 'vs-raise') {
    const { totals } = ref.chart;
    return {
      fold: totals.fold ?? 0,
      call: totals.call ?? 0,
      raise: totals.raise ?? 0,
      allin: totals.allin ?? 0,
    };
  }
  const sums: Record<PlayAction, number> = {
    fold: 0,
    call: 0,
    raise: 0,
    allin: 0,
  };
  let weight = 0;
  for (const hand of Object.keys(ref.chart.hands)) {
    const cell = playCell(ref, hand);
    if (!cell) continue;
    const combos = cell.combos * cell.weight;
    weight += combos;
    for (const action of ACTION_ORDER) sums[action] += cell.shares[action] * combos;
  }
  const scale = weight > 0 ? 1 / weight : 0;
  return {
    fold: sums.fold * scale,
    call: sums.call * scale,
    raise: sums.raise * scale,
    allin: sums.allin * scale,
  };
}

/** One hand of a chart, whichever kind of chart it is. */
export interface PlayCell {
  hand: string;
  combos: number;
  /** How often the seat holds this hand at the spot, 0 to 1. Always 1 on an opening chart. */
  weight: number;
  /** False when the solver did not store the hand or the seat almost never holds it here. */
  inRange: boolean;
  /** Share of each action, 0 to 100. An opening chart's all-in counts as a raise. */
  shares: Record<PlayAction, number>;
  /** The action taken most often. Ties go to the less aggressive one. */
  top: PlayAction;
}

function topOf(shares: Record<PlayAction, number>): PlayAction {
  let top: PlayAction = 'fold';
  for (const action of ACTION_ORDER) if (shares[action] > shares[top]) top = action;
  return top;
}

const MIN_WEIGHT = 0.05;

/** The hand's shares, weight and most played action. Null when the chart does not store the hand. */
export function playCell(ref: PlayChartRef, hand: string): PlayCell | null {
  const combos = getComboCount(hand);
  if (ref.kind === 'open') {
    const f = ref.chart.hands[hand];
    if (!f) return null;
    const raise = raiseFrequency(f);
    const shares = { fold: f.fold, call: f.call, raise, allin: 0 };
    return {
      hand,
      combos,
      weight: 1,
      inRange: true,
      shares,
      top: topOf(shares),
    };
  }
  const c = ref.chart.hands[hand];
  if (!c?.inRange) return null;
  const shares = {
    fold: c.fold ?? 0,
    call: c.call ?? 0,
    raise: c.raise ?? 0,
    allin: c.allin ?? 0,
  };
  return {
    hand,
    combos,
    weight: c.heroWeight,
    inRange: c.heroWeight >= MIN_WEIGHT,
    shares,
    top: topOf(shares),
  };
}

/** Every one of the 169 hands, in grid order, with its cell. A hand the chart does not store has a null cell. */
export function playCells(ref: PlayChartRef): { hand: string; cell: PlayCell | null }[] {
  const out: { hand: string; cell: PlayCell | null }[] = [];
  for (let row = 0; row < 13; row += 1) {
    for (let col = 0; col < 13; col += 1) {
      const hand = handAt(row, col);
      out.push({ hand, cell: playCell(ref, hand) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Options and words
// ---------------------------------------------------------------------------

const SIZE_AT_END = /(\d+(?:\.\d+)?bb)$/;

/** The short name of an action at a decision: "Fold", "Call", "Raise", "3-bet", "4-bet", "All-in". */
export function actionName(kind: PlayNodeKind, action: PlayAction): string {
  if (action === 'fold') return 'Fold';
  if (action === 'call') return 'Call';
  if (action === 'allin') return 'All-in';
  return kind === 'open' ? 'Raise' : kind === 'facing-open' ? '3-bet' : '4-bet';
}

function labelOf(ref: PlayChartRef, action: PlayAction): string {
  if (ref.kind === 'open') return action === 'fold' ? 'Fold' : ref.chart.raiseLabel;
  return actionLabel(ref.chart, action);
}

function optionsOf(kind: PlayNodeKind, ref: PlayChartRef): PlayOption[] {
  const totals = chartTotals(ref);
  const offered = ref.kind === 'open' ? (['fold', 'raise'] as const) : ref.chart.actions;
  return ACTION_ORDER.filter((action) => offered.includes(action as never) && (action === 'fold' || totals[action] > 0)).map((action) => {
    const label = labelOf(ref, action);
    return {
      action,
      label,
      name: actionName(kind, action),
      size: SIZE_AT_END.exec(label)?.[1] ?? null,
      pct: totals[action],
    };
  });
}

function titleOf(seat: Seat, ref: PlayChartRef): string {
  if (ref.kind === 'open') return `${seatSubject(seat)}, first to act`;
  return vsRaiseTitle(ref.chart);
}

/** The raise size of an opening chart, "Raise to 2.5bb" to 2.5. The small blind raises to 3. */
function openTo(chart: PreflopChart): number {
  const found = /(\d+(?:\.\d+)?)bb/.exec(chart.raiseLabel);
  return found ? Number(found[1]) : PLAY_OPEN_SIZE_BB;
}

function raiseTo(ref: PlayChartRef): number | null {
  if (ref.kind === 'open') return openTo(ref.chart);
  return ref.chart.sizes.raiseToBb ?? null;
}

// ---------------------------------------------------------------------------
// The walk
// ---------------------------------------------------------------------------

interface Frame {
  kind: PlayNodeKind;
  seat: Seat;
}

const seatAfter = (seat: Seat): Seat | null => PLAY_SEATS[PLAY_SEATS.indexOf(seat) + 1] ?? null;
const win = (title: string, detail: string): PlayEnd => ({
  kind: 'win',
  title,
  detail,
});

function noChart(held: boolean, seat: Seat, versus: Seat, what: string): PlayEnd {
  const why = held ? 'is still held for review' : 'is not in the charts yet';
  return {
    kind: 'no-chart',
    title: NO_CHART_TITLE,
    detail: `${seatSubject(seat)} ${what} ${seatPhrase(versus)} ${why}.`,
  };
}

/**
 * Replays `wanted` from the blinds and returns the position it reaches. An action the position
 * does not offer stops the replay there, so `actions` can be shorter than `wanted`.
 */
export function playHand(src: PlaySource, wanted: readonly PlayAction[]): PlayState {
  const put = new Map<Seat, number>(PLAY_SEATS.map((seat) => [seat, seat === 'SB' ? SMALL_BLIND_BB : seat === 'BB' ? BIG_BLIND_BB : 0]));
  const folded = new Set<Seat>();
  const assumed = new Set<Seat>();
  const notes = new Map<Seat, string>();
  const steps: PlayStep[] = [];
  let opener: Seat | null = null;
  let bettor: Seat | null = null;
  let bet = BIG_BLIND_BB;
  let end: PlayEnd | null = null;
  let frame: Frame | null = { kind: 'open', seat: 'UTG' };

  const nodeFor = (f: Frame): PlayNode | PlayEnd => {
    const found = lookup(src, f.kind, f.seat, opener, bettor);
    if (!found.found) {
      const versus = f.kind === 'facing-3bet' ? (bettor as Seat) : (opener as Seat);
      const what = f.kind === 'facing-3bet' ? 'facing a re-raise from' : f.kind === 'facing-allin' ? 'facing an all-in from' : 'facing a raise from';
      return noChart(found.held, f.seat, versus ?? f.seat, f.kind === 'open' ? 'first to act' : what);
    }
    return {
      kind: f.kind,
      seat: f.seat,
      opener,
      bettor,
      ref: found.ref,
      title: titleOf(f.seat, found.ref),
      options: optionsOf(f.kind, found.ref),
    };
  };

  const resolve = (): PlayNode | null => {
    while (frame && !end) {
      const made = nodeFor(frame);
      if ('options' in made) return made;
      end = made;
    }
    return null;
  };

  let node = resolve();
  const applied: PlayAction[] = [];
  for (const action of wanted) {
    if (!node || !node.options.some((o) => o.action === action)) break;
    applied.push(action);
    steps.push({ index: steps.length, seat: node.seat, node, action });
    const seat = node.seat;
    if (node.kind === 'open') {
      if (action === 'raise') {
        opener = seat;
        bet = raiseTo(node.ref) ?? PLAY_OPEN_SIZE_BB;
        put.set(seat, bet);
        const next = seatAfter(seat);
        frame = next ? { kind: 'facing-open', seat: next } : null;
      } else {
        folded.add(seat);
        const next = seatAfter(seat);
        if (next === 'BB' || next === null) {
          frame = null;
          end = win('Everyone folds', 'The big blind wins the blinds.');
        } else frame = { kind: 'open', seat: next as Seat };
      }
    } else if (node.kind === 'facing-open') {
      if (action === 'fold') {
        folded.add(seat);
        const next = seatAfter(seat);
        if (next) frame = { kind: 'facing-open', seat: next };
        else {
          frame = null;
          end = win(`${seatSubject(opener as Seat)} wins the pot`, 'Everyone behind folded.');
        }
      } else if (action === 'call') {
        put.set(seat, bet);
        frame = null;
        if (seat === 'BB')
          end = {
            kind: 'flop',
            title: 'To the flop',
            detail: `${seatSubject(opener as Seat)} against the big blind in a single-raised pot.`,
          };
        else {
          for (const behind of PLAY_SEATS.slice(PLAY_SEATS.indexOf(seat) + 1)) notes.set(behind, 'Three-player spot. Planned, not solved yet.');
          end = {
            kind: 'planned',
            title: `${seatSubject(seat)} calls`,
            detail: 'With a caller in the pot, the seats behind are in a three-player spot. Those charts are planned.',
          };
        }
      } else {
        bettor = seat;
        bet = raiseTo(node.ref) ?? bet;
        put.set(seat, bet);
        for (const behind of PLAY_SEATS.slice(PLAY_SEATS.indexOf(seat) + 1)) {
          assumed.add(behind);
          folded.add(behind);
          notes.set(behind, 'Cold four-bet spot. Planned. Folds for now.');
        }
        frame = { kind: 'facing-3bet', seat: opener as Seat };
      }
    } else if (node.kind === 'facing-3bet') {
      if (action === 'fold') {
        folded.add(seat);
        frame = null;
        end = win(`${seatSubject(bettor as Seat)} wins the pot`, `${seatSubject(seat)} folds to the three-bet.`);
      } else if (action === 'call') {
        put.set(seat, bet);
        frame = null;
        end = {
          kind: 'flop',
          title: 'To the flop',
          detail: `${seatSubject(seat)} against ${seatPhrase(bettor as Seat)} in a three-bet pot.`,
        };
      } else if (action === 'raise') {
        bet = raiseTo(node.ref) ?? bet;
        put.set(seat, bet);
        frame = null;
        end = noChart(false, bettor as Seat, seat, 'facing a four-bet from');
      } else {
        bet = PLAY_STACK_BB;
        put.set(seat, PLAY_STACK_BB);
        frame = { kind: 'facing-allin', seat: bettor as Seat };
      }
    } else {
      if (action === 'fold') {
        folded.add(seat);
        frame = null;
        end = win(`${seatSubject(opener as Seat)} wins the pot`, `${seatSubject(seat)} folds to the all-in.`);
      } else {
        put.set(seat, PLAY_STACK_BB);
        frame = null;
        end = {
          kind: 'allin',
          title: 'All-in before the flop',
          detail: `${seatSubject(opener as Seat)} against ${seatPhrase(seat)} for ${PLAY_STACK_BB}bb each.`,
        };
      }
    }
    node = frame && !end ? resolve() : null;
  }

  const toAct = node?.seat ?? null;
  const seats = PLAY_SEATS.map((seat): PlaySeat => {
    const mine = steps.filter((step) => step.seat === seat);
    const putIn =
      folded.has(seat) && !mine.some((s) => s.action !== 'fold') && !assumed.has(seat)
        ? seat === 'SB'
          ? SMALL_BLIND_BB
          : seat === 'BB'
            ? BIG_BLIND_BB
            : 0
        : (put.get(seat) ?? 0);
    const blind = seat === 'SB' ? 'Posts 0.5bb' : seat === 'BB' ? 'Posts 1bb' : null;
    const note = mine.length > 0 || seat === toAct ? null : (notes.get(seat) ?? blind ?? (end ? 'Did not act' : 'Waiting'));
    return {
      seat,
      put: putIn,
      stack: PLAY_STACK_BB - putIn,
      folded: folded.has(seat),
      assumedFold: assumed.has(seat),
      steps: mine,
      note,
      isToAct: seat === toAct,
    };
  });
  const pot = seats.reduce((sum, s) => sum + s.put, 0);
  const toCall = node ? Math.max(0, bet - (put.get(node.seat) ?? 0)) : null;
  const potOddsPct = node && toCall !== null && toCall > 0 ? (toCall / (pot + toCall)) * 100 : null;
  return { seats, steps, node, end, pot, toCall, potOddsPct, actions: applied };
}
