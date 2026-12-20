/**
 * The line logic of "Any situation": one hand at a six-player or nine-player 100bb table,
 * walked seat by seat with two players in the pot. Given the actions chosen so far, it says who
 * acts next, which chart that seat reads, what each seat has put in, the pot and the odds, or
 * how the hand ended. No React in here.
 *
 * What the charts can follow:
 * - Opening: each seat from the opening chart while everyone before it folded.
 * - Facing an open (6-max 2.5bb): the next seats read the facing-a-raise chart (fold, call, three-bet).
 * - The opener facing a three-bet (fold, call, four-bet, all-in).
 * - The three-bettor facing the sized four-bet (fold, call, all-in), then the opener facing that
 *   all-in (fold, call).
 * - The three-bettor facing an all-in four-bet, when that chart is ready.
 * A chart that is held back or missing is never shown: the line stops with "No chart for this
 * spot yet". A call with players still to act, and a cold four-bet, are planned and not solved.
 */
import { getComboCount, getSeatsForFormat, type PreflopChart, type PreflopDataset, type Seat, type TableFormat } from '@schema/preflop.types';
import type { VsRaiseAction, VsRaiseChart, VsRaiseSituation } from '@schema/vs-raise.types';
import { findOpenChart, raiseFrequency } from './charts';
import { findVsRaiseChart, type VsRaiseLibrary } from './vs-raise';
import { actionLabel, seatSubject, vsRaiseTitle } from './vs-raise-labels';
import { handAt, seatPhrase } from './preflop';

export type PlayAction = VsRaiseAction;
export type WalkAction = PlayAction;
export type PlayChartRef = { kind: 'open'; chart: PreflopChart } | { kind: 'vs-raise'; chart: VsRaiseChart };
export type WalkChartRef = PlayChartRef;

export const ACTION_CODE: Record<PlayAction, string> = { fold: 'f', call: 'c', raise: 'r', allin: 'a' };

/** The six seats in acting order, blinds last. */
export const PLAY_SEATS: readonly Seat[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
export const PLAY_STACK_BB = 100;
export const PLAY_OPEN_SIZE_BB = 2.5;
export const DEFAULT_WALK_SIZE_BB = PLAY_OPEN_SIZE_BB;
const SMALL_BLIND_BB = 0.5;
const BIG_BLIND_BB = 1;
const ACTION_ORDER: readonly PlayAction[] = ['fold', 'call', 'raise', 'allin'];

/** A hand already under way: the big blind facing a cutoff raise at six players. */
export const DEFAULT_PLAY_LINE: readonly PlayAction[] = ['fold', 'fold', 'raise', 'fold', 'fold'];

export const NO_CHART_TITLE = 'No chart for this spot yet';

/** Why raising stops at a table whose facing-a-raise charts are not in the data. */
export function onlyOpeningText(format: TableFormat, openSizeBb: number): string {
  if (format === '9max') return 'Not solved yet. At nine players only the opening charts are solved.';
  return `Not solved yet. At the ${openSizeBb}bb raise size only the opening charts are solved. Choose 2.5bb for the charts after a raise.`;
}

/** The id the data uses for a facing-a-raise chart. */
export function vsRaiseChartId(format: TableFormat, hero: Seat, villain: Seat, situation: VsRaiseSituation, openSizeBb: number): string {
  return `cash-100bb-${format}-${hero}-vs-${villain}-${situation}-${openSizeBb}`;
}

/** Where the charts come from. The vs-raise library is used only when it matches the table. */
export interface PlaySource {
  format: TableFormat;
  openSizeBb: number;
  opening: PreflopDataset;
  vsRaise: VsRaiseLibrary | null;
  held: ReadonlyMap<string, string | null>;
}
export type WalkSource = PlaySource;

export type PlayNodeKind = 'open' | 'facing-open' | 'facing-3bet' | 'facing-4bet' | 'facing-allin' | 'facing-5bet-allin';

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
  format: TableFormat;
  openSizeBb: number;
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

type Lookup =
  | { found: true; ref: PlayChartRef }
  | { found: false; held: boolean; reason?: string | null };

const SITUATION_OF_NODE: Record<Exclude<PlayNodeKind, 'open'>, VsRaiseSituation> = {
  'facing-open': 'facing-open',
  'facing-3bet': 'facing-3bet',
  'facing-4bet': 'facing-4bet',
  'facing-allin': 'facing-4bet-allin',
  'facing-5bet-allin': 'facing-5bet-allin',
};

/** At these decisions the seat to act is the opener, so the other player is the three-bettor. */
const VILLAIN_IS_BETTOR: ReadonlySet<PlayNodeKind> = new Set(['facing-3bet', 'facing-5bet-allin']);

const WHAT_FACED: Record<PlayNodeKind, string> = {
  open: 'first to act',
  'facing-open': 'facing a raise from',
  'facing-3bet': 'facing a re-raise from',
  'facing-4bet': 'facing a four-bet from',
  'facing-allin': 'facing an all-in from',
  'facing-5bet-allin': 'facing an all-in from',
};

function lookup(src: PlaySource, kind: PlayNodeKind, seat: Seat, opener: Seat | null, bettor: Seat | null): Lookup {
  if (kind === 'open') {
    const chart = findOpenChart(src.opening, seat, src.openSizeBb);
    return chart ? { found: true, ref: { kind: 'open', chart } } : { found: false, held: false };
  }
  const library = src.vsRaise;
  if (!library || library.format !== src.format || library.openSizeBb !== src.openSizeBb) {
    return { found: false, held: false, reason: onlyOpeningText(src.format, src.openSizeBb) };
  }
  const situation = SITUATION_OF_NODE[kind];
  const villain = VILLAIN_IS_BETTOR.has(kind) ? (bettor as Seat) : (opener as Seat);
  const hero = seat;
  const chart = findVsRaiseChart(library, situation, hero, villain);
  if (chart) return { found: true, ref: { kind: 'vs-raise', chart } };
  const id = vsRaiseChartId(src.format, hero, villain, situation, src.openSizeBb);
  return { found: false, held: src.held.has(id), reason: src.held.get(id) ?? null };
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

/** Shares under this are not offered: the solve never takes the action here. */
const MIN_OFFER_PCT = 0.05;

const EARLY_ALLIN = 'Not solved yet. The data has no chart after an all-in at this point.';

function optionsOf(kind: PlayNodeKind, ref: PlayChartRef): PlayOption[] {
  const totals = chartTotals(ref);
  const offered = ref.kind === 'open' ? (['fold', 'raise'] as const) : ref.chart.actions;
  return ACTION_ORDER.filter(
    (action) => offered.includes(action as never) && (action === 'fold' || totals[action] >= MIN_OFFER_PCT),
  ).map((action) => {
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

/** The raise size of an opening chart, "Raise to 2.5bb" to 2.5. The small blind raises half a big blind more. */
function openTo(chart: PreflopChart, fallbackBb: number): number {
  const found = /(\d+(?:\.\d+)?)bb/.exec(chart.raiseLabel);
  return found ? Number(found[1]) : fallbackBb;
}

function raiseTo(ref: PlayChartRef, fallbackBb: number): number | null {
  if (ref.kind === 'open') return openTo(ref.chart, fallbackBb);
  return ref.chart.sizes.raiseToBb ?? null;
}

// ---------------------------------------------------------------------------
// The walk
// ---------------------------------------------------------------------------

interface Frame {
  kind: PlayNodeKind;
  seat: Seat;
}

const win = (title: string, detail: string): PlayEnd => ({
  kind: 'win',
  title,
  detail,
});

function noChart(held: boolean, seat: Seat, versus: Seat, what: string, reason?: string | null): PlayEnd {
  if (!held && reason) {
    return { kind: 'no-chart', title: NO_CHART_TITLE, detail: reason };
  }
  const why = held ? 'is still held for review' : 'is not in the charts yet';
  const base = `${seatSubject(seat)} ${what} ${seatPhrase(versus)} ${why}.`;
  return {
    kind: 'no-chart',
    title: NO_CHART_TITLE,
    detail: held && reason ? `${base} ${reason}` : base,
  };
}

/**
 * Replays `wanted` from the blinds and returns the position it reaches. An action the position
 * does not offer stops the replay there, so `actions` can be shorter than `wanted`.
 */
export function playHand(src: PlaySource, wanted: readonly PlayAction[]): PlayState {
  const order = getSeatsForFormat(src.format);
  const seatAfter = (seat: Seat): Seat | null => order[order.indexOf(seat) + 1] ?? null;
  const put = new Map<Seat, number>(order.map((seat) => [seat, seat === 'SB' ? SMALL_BLIND_BB : seat === 'BB' ? BIG_BLIND_BB : 0]));
  const folded = new Set<Seat>();
  const assumed = new Set<Seat>();
  const notes = new Map<Seat, string>();
  const steps: PlayStep[] = [];
  let opener: Seat | null = null;
  let bettor: Seat | null = null;
  let bet = BIG_BLIND_BB;
  let end: PlayEnd | null = null;
  let frame: Frame | null = { kind: 'open', seat: order[0] };

  const nodeFor = (f: Frame): PlayNode | PlayEnd => {
    const found = lookup(src, f.kind, f.seat, opener, bettor);
    if (!found.found) {
      const versus = VILLAIN_IS_BETTOR.has(f.kind) ? (bettor as Seat) : (opener as Seat);
      return noChart(found.held, f.seat, versus ?? f.seat, WHAT_FACED[f.kind], found.reason);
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
        bet = raiseTo(node.ref, src.openSizeBb) ?? src.openSizeBb;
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
          for (const behind of order.slice(order.indexOf(seat) + 1)) notes.set(behind, 'Three-player spot. Planned, not solved yet.');
          end = {
            kind: 'planned',
            title: `${seatSubject(seat)} calls`,
            detail: 'With a caller in the pot, the seats behind are in a three-player spot. Those charts are planned.',
          };
        }
      } else if (action === 'raise') {
        bettor = seat;
        bet = raiseTo(node.ref, src.openSizeBb) ?? bet;
        put.set(seat, bet);
        for (const behind of order.slice(order.indexOf(seat) + 1)) {
          assumed.add(behind);
          folded.add(behind);
          notes.set(behind, 'Cold four-bet spot. Planned. Folds for now.');
        }
        frame = { kind: 'facing-3bet', seat: opener as Seat };
      } else {
        bettor = seat;
        bet = (node.ref.kind === 'vs-raise' ? node.ref.chart.sizes.allinToBb : null) ?? PLAY_STACK_BB;
        put.set(seat, bet);
        frame = null;
        end = { kind: 'no-chart', title: NO_CHART_TITLE, detail: EARLY_ALLIN };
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
        bet = raiseTo(node.ref, src.openSizeBb) ?? bet;
        put.set(seat, bet);
        frame = { kind: 'facing-4bet', seat: bettor as Seat };
      } else {
        bet = PLAY_STACK_BB;
        put.set(seat, PLAY_STACK_BB);
        frame = { kind: 'facing-allin', seat: bettor as Seat };
      }
    } else if (node.kind === 'facing-4bet') {
      if (action === 'fold') {
        folded.add(seat);
        frame = null;
        end = win(`${seatSubject(opener as Seat)} wins the pot`, `${seatSubject(seat)} folds to the four-bet.`);
      } else if (action === 'call') {
        put.set(seat, bet);
        frame = null;
        end = {
          kind: 'flop',
          title: 'To the flop',
          detail: `${seatSubject(opener as Seat)} against ${seatPhrase(seat)} in a four-bet pot.`,
        };
      } else {
        bet = PLAY_STACK_BB;
        put.set(seat, PLAY_STACK_BB);
        frame = { kind: 'facing-5bet-allin', seat: opener as Seat };
      }
    } else if (node.kind === 'facing-5bet-allin') {
      if (action === 'fold') {
        folded.add(seat);
        frame = null;
        end = win(`${seatSubject(bettor as Seat)} wins the pot`, `${seatSubject(seat)} folds to the all-in.`);
      } else {
        put.set(seat, PLAY_STACK_BB);
        frame = null;
        end = {
          kind: 'allin',
          title: 'All-in before the flop',
          detail: `${seatSubject(bettor as Seat)} against ${seatPhrase(seat)} for ${PLAY_STACK_BB}bb each.`,
        };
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
  const seats = order.map((seat): PlaySeat => {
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
  return { format: src.format, openSizeBb: src.openSizeBb, seats, steps, node, end, pot, toCall, potOddsPct, actions: applied };
}

// ---------------------------------------------------------------------------
// Address
// ---------------------------------------------------------------------------

export interface WalkQuery {
  format: TableFormat;
  openSizeBb: number;
  /** The raw action codes, not yet checked against the data. */
  codes: string[];
}

/** What a control that cannot be picked says, in a tooltip and to a screen reader. */
export const NOT_SOLVED_HINT = 'Not solved yet';

/** True when taking `action` at the decision with this index leads to a spot the data has no chart for. */
export function leadsToNoChart(src: PlaySource, actions: readonly PlayAction[], stepIndex: number, action: PlayAction): boolean {
  return playHand(src, actions.slice(0, stepIndex).concat(action)).end?.kind === 'no-chart';
}

/** The raise sizes that would leave this line without a chart: every size but 2.5bb once someone has raised. */
export function sizesWithoutChart(format: TableFormat, actions: readonly PlayAction[]): number[] {
  const sizes = walkSizes(format);
  if (sizes.length < 2 || !actions.some((a) => a !== 'fold')) return [];
  return sizes.filter((size) => !hasRaiseCharts(format, size));
}

/** The table raise sizes that have opening charts: three at six players, one at nine. */
export function walkSizes(format: TableFormat): readonly number[] {
  return format === '9max' ? [DEFAULT_WALK_SIZE_BB] : [2, 2.5, 3];
}

/** True when the facing-a-raise charts apply: six players at the 2.5bb table size. */
export function hasRaiseCharts(format: TableFormat, openSizeBb: number): boolean {
  return format === '6max' && openSizeBb === DEFAULT_WALK_SIZE_BB;
}

/** Reads `?t=6&s=2.5&a=f,f,r`. Anything missing or odd falls back to six players and 2.5bb. */
export function parseWalkQuery(search: string): WalkQuery {
  const params = new URLSearchParams(search.replace(/^\?/, ''));
  const format: TableFormat = params.get('t') === '9' ? '9max' : '6max';
  const size = Number(params.get('s'));
  const raw = params.get('a');
  return {
    format,
    openSizeBb: walkSizes(format).includes(size) ? size : DEFAULT_WALK_SIZE_BB,
    codes: raw ? raw.split(',') : [],
  };
}

/** Turns codes into actions, stopping at the first one that is not a known code. */
export function actionsFromCodes(codes: readonly string[]): PlayAction[] {
  const actions: PlayAction[] = [];
  for (const code of codes) {
    const action = (Object.keys(ACTION_CODE) as PlayAction[]).find((key) => ACTION_CODE[key] === code);
    if (!action) break;
    actions.push(action);
  }
  return actions;
}

/** The codes of a line, as they sit in the address. */
export function codesOf(actions: readonly PlayAction[]): string[] {
  return actions.map((action) => ACTION_CODE[action]);
}

/** The query that holds a line: `t=6&s=2.5&a=f,f,r`. */
export function buildWalkQuery(format: TableFormat, openSizeBb: number, actions: readonly PlayAction[]): string {
  const line = codesOf(actions).join(',');
  return `t=${format === '9max' ? 9 : 6}&s=${openSizeBb}${line ? `&a=${line}` : ''}`;
}
