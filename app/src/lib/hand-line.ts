/**
 * What the one-layout screens draw for a preflop hand, worked out from the state of the hand:
 * the cards of the line strip, the shortcuts of the Spots menu, the lines that the first-to-act
 * and facing-a-raise tabs start on, and the figures on the action tiles. No React in here.
 */
import { getSeatsForFormat, type Seat, type TableFormat } from '@schema/preflop.types';
import type { VsRaiseChart, VsRaiseSituation } from '@schema/vs-raise.types';
import { evOf, openingHandEv, type EvMap } from './ev-view';
import {
  leadsToNoChart,
  NOT_SOLVED_HINT,
  playCells,
  playHand,
  type PlayAction,
  type PlayChartRef,
  type PlayNode,
  type PlayOption,
  type PlaySource,
  type PlayState,
} from './hand-play';
import { actionKind, type ActionKind } from './action-kind';
import { bb } from './hand-play-view';
import { seatSubject } from './vs-raise-labels';

// ---------------------------------------------------------------------------
// The strip
// ---------------------------------------------------------------------------

export interface StripChoice {
  id: string;
  label: string;
  /** The action the hand took at this card. */
  taken?: boolean;
  /** A choice with no chart. It stays on the card, dimmed, with the reason. */
  disabled?: boolean;
  hint?: string;
  /** Short words for a button, when the label is long: "Bet 33%" for "Bet 1.8bb (33%)". */
  short?: string;
  /** The action's color: from the kind, or from a fill and ink the chart draws its own way. */
  kind?: ActionKind;
  fill?: string;
  ink?: string;
}

export type StripItem =
  | {
      kind: 'step';
      id: string;
      seat: string;
      /** The seat's name for a screen reader. */
      seatName: string;
      stack: string;
      choices: StripChoice[];
      /** True for the seat that acts now: its choices can be taken. */
      isNow: boolean;
    }
  | { kind: 'slim'; id: string; text: string; backTo?: boolean }
  | { kind: 'board'; id: string; cards: string[]; label: string };

/** "Raise 2.5bb", "Fold", "3-bet 7.5bb": a choice as the strip says it. */
export function optionText(option: Pick<PlayOption, 'name' | 'size'>): string {
  return option.size ? `${option.name} ${option.size}` : option.name;
}

/** "BTN bet 4.1bb": what a past decision says on its chip, from the seat and the label of the action taken. */
export function chipText(seat: string, label: string): string {
  const plain = label.replace(/\s*\(\d+%\)$/, '');
  return `${seat} ${plain.charAt(0).toLowerCase()}${plain.slice(1)}`;
}

function foldedText(seats: readonly string[]): string {
  return `${seats.join(', ')} ${seats.length > 1 ? 'fold' : 'folds'}`;
}

/** The stack a seat had before the step with this index. */
function stackBefore(src: PlaySource, state: PlayState, stepIndex: number, seat: Seat): string {
  const before = playHand(src, state.actions.slice(0, stepIndex));
  return bb(before.seats.find((s) => s.seat === seat)?.stack ?? 0);
}

/** The steps taken, with each run of folds collapsed to one slim card. */
function pastItems(src: PlaySource, state: PlayState): StripItem[] {
  const items: StripItem[] = [];
  let folds: { seat: Seat; index: number }[] = [];
  const flush = () => {
    if (folds.length === 0) return;
    items.push({ kind: 'slim', id: `back-${folds[0].index}`, text: foldedText(folds.map((f) => f.seat)), backTo: true });
    folds = [];
  };
  for (const step of state.steps) {
    if (step.action === 'fold') {
      folds.push({ seat: step.seat, index: step.index });
      continue;
    }
    flush();
    items.push({
      kind: 'step',
      id: `back-${step.index}`,
      seat: step.seat,
      seatName: seatSubject(step.seat),
      stack: stackBefore(src, state, step.index, step.seat),
      isNow: false,
      choices: step.node.options.map((o) => ({
        id: o.action,
        label: optionText(o),
        taken: o.action === step.action,
        kind: actionKind(o.action, o.label),
      })),
    });
  }
  flush();
  return items;
}

function nowItem(src: PlaySource, state: PlayState, node: PlayNode): StripItem {
  const seat = state.seats.find((s) => s.isToAct);
  return {
    kind: 'step',
    id: 'now',
    seat: node.seat,
    seatName: seatSubject(node.seat),
    stack: bb(seat?.stack ?? 0),
    isNow: true,
    choices: node.options.map((o) => {
      const disabled = leadsToNoChart(src, state.actions, state.steps.length, o.action);
      return { id: o.action, label: optionText(o), disabled, hint: disabled ? NOT_SOLVED_HINT : undefined, kind: actionKind(o.action, o.label) };
    }),
  };
}

/** The whole line of a library hand as strip cards: what was done, the seat to act, who waits, how it ended. */
export function libraryStrip(src: PlaySource, state: PlayState): StripItem[] {
  const items = pastItems(src, state);
  if (state.node) items.push(nowItem(src, state, state.node));
  const waiting = state.seats.filter((s) => s.steps.length === 0 && !s.isToAct && !s.folded).map((s) => s.seat);
  if (waiting.length > 0) items.push({ kind: 'slim', id: 'waiting', text: `${waiting.join(', ')} ${waiting.length > 1 ? 'wait' : 'waits'}` });
  if (state.end) {
    items.push({ kind: 'slim', id: 'end', text: state.end.kind === 'flop' ? 'To the flop' : state.end.title });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Lines that a tab or a shortcut starts on
// ---------------------------------------------------------------------------

function foldsBefore(order: readonly Seat[], seat: Seat): PlayAction[] {
  return order.slice(0, order.indexOf(seat)).map(() => 'fold');
}

function foldsBetween(order: readonly Seat[], from: Seat, to: Seat): PlayAction[] {
  return order.slice(order.indexOf(from) + 1, order.indexOf(to)).map(() => 'fold');
}

/** Everyone before `seat` folds and `seat` is to act. */
export function firstToActLine(format: TableFormat, seat: Seat): PlayAction[] {
  return foldsBefore(getSeatsForFormat(format), seat);
}

/** `opener` raises, the seats between fold, and `hero` is to act. */
export function facingOpenLine(format: TableFormat, hero: Seat, opener: Seat): PlayAction[] {
  const order = getSeatsForFormat(format);
  return [...foldsBefore(order, opener), 'raise', ...foldsBetween(order, opener, hero)];
}

/** `opener` raises, `bettor` re-raises, the seats between fold, and the opener is to act. */
export function facingThreeBetLine(format: TableFormat, opener: Seat, bettor: Seat): PlayAction[] {
  const order = getSeatsForFormat(format);
  return [...foldsBefore(order, opener), 'raise', ...foldsBetween(order, opener, bettor), 'raise'];
}

/** The line that ends on the decision of a facing-a-raise chart. */
export function lineForChart(chart: Pick<VsRaiseChart, 'format' | 'situation' | 'heroSeat' | 'villainSeat'>): PlayAction[] {
  if (chart.situation === 'facing-open') return facingOpenLine(chart.format, chart.heroSeat, chart.villainSeat);
  if (chart.situation === 'facing-3bet') return facingThreeBetLine(chart.format, chart.heroSeat, chart.villainSeat);
  if (chart.situation === 'facing-4bet') return [...facingThreeBetLine(chart.format, chart.villainSeat, chart.heroSeat), 'raise'];
  if (chart.situation === 'facing-5bet-allin') return [...facingThreeBetLine(chart.format, chart.heroSeat, chart.villainSeat), 'raise', 'allin'];
  return [...facingThreeBetLine(chart.format, chart.villainSeat, chart.heroSeat), 'allin'];
}

const HELD_ID = /-([A-Z]+)-vs-([A-Z]+)-facing-(open|3bet|4bet-allin|4bet|5bet-allin)-/;
const SITUATION_OF_ID: Record<string, VsRaiseSituation> = {
  open: 'facing-open',
  '3bet': 'facing-3bet',
  '4bet': 'facing-4bet',
  '4bet-allin': 'facing-4bet-allin',
  '5bet-allin': 'facing-5bet-allin',
};

/** The line to the spot a held chart is for, read from its id, so the screen can say the chart is held back. */
export function lineForHeldChartId(format: TableFormat, id: string): PlayAction[] | null {
  const match = HELD_ID.exec(id);
  if (!match) return null;
  const [, heroSeat, villainSeat, kind] = match as unknown as [string, Seat, Seat, string];
  return lineForChart({ format, situation: SITUATION_OF_ID[kind], heroSeat, villainSeat });
}

// ---------------------------------------------------------------------------
// The Spots menu
// ---------------------------------------------------------------------------

export interface SpotShortcut {
  id: string;
  label: string;
  actions: PlayAction[];
}

const FACING_RAISE: readonly (readonly [Seat, Seat])[] = [
  ['BB', 'BTN'],
  ['BB', 'CO'],
  ['BB', 'UTG'],
  ['SB', 'BTN'],
  ['BTN', 'CO'],
  ['CO', 'UTG'],
];

const FACING_THREE_BET: readonly (readonly [Seat, Seat])[] = [
  ['CO', 'BB'],
  ['BTN', 'BB'],
  ['UTG', 'BB'],
  ['BTN', 'SB'],
];

/** Hero is the three-bettor, then the opener who four-bets. */
const FACING_FOUR_BET: readonly (readonly [Seat, Seat])[] = [
  ['BB', 'SB'],
  ['BB', 'BTN'],
  ['BB', 'CO'],
  ['BB', 'HJ'],
  ['BB', 'UTG'],
  ['SB', 'BTN'],
];

/** Hero is the opener who four-bet, then the three-bettor who is all-in. */
const FACING_FIVE_BET_ALLIN: readonly (readonly [Seat, Seat])[] = [
  ['SB', 'BB'],
  ['BTN', 'BB'],
  ['CO', 'BB'],
  ['HJ', 'BB'],
  ['UTG', 'BB'],
  ['BTN', 'SB'],
];

function shortcut(id: string, label: string, actions: PlayAction[]): SpotShortcut {
  return { id, label, actions };
}

function reachesChart(src: PlaySource, actions: PlayAction[]): boolean {
  const state = playHand(src, actions);
  return state.node !== null && state.actions.length === actions.length;
}

/** Common spots, each one only when the data has its chart. */
export function spotShortcuts(src: PlaySource): SpotShortcut[] {
  const { format } = src;
  const order = getSeatsForFormat(format);
  const list: SpotShortcut[] = order
    .slice(0, -1)
    .map((seat) => shortcut(`open-${seat}`, `${seat} first to act`, firstToActLine(format, seat)));
  for (const [hero, villain] of FACING_RAISE) {
    list.push(shortcut(`raise-${hero}-${villain}`, `${hero} facing a ${villain} raise`, facingOpenLine(format, hero, villain)));
  }
  for (const [opener, bettor] of FACING_THREE_BET) {
    list.push(shortcut(`3bet-${opener}-${bettor}`, `${opener} facing a ${bettor} three-bet`, facingThreeBetLine(format, opener, bettor)));
  }
  for (const [hero, opener] of FACING_FOUR_BET) {
    list.push(shortcut(`4bet-${hero}-${opener}`, `${hero} facing a ${opener} four-bet`, lineForChart({ format, situation: 'facing-4bet', heroSeat: hero, villainSeat: opener })));
  }
  for (const [opener, bettor] of FACING_FIVE_BET_ALLIN) {
    list.push(shortcut(`5bet-${opener}-${bettor}`, `${opener} facing a ${bettor} all-in`, lineForChart({ format, situation: 'facing-5bet-allin', heroSeat: opener, villainSeat: bettor })));
  }
  return list.filter((item) => reachesChart(src, item.actions));
}

// ---------------------------------------------------------------------------
// The action tiles
// ---------------------------------------------------------------------------

export interface ActionStat {
  action: PlayAction;
  pct: number;
  /** Combinations of the range that take the action. */
  combos: number;
  /** Average value of the action over the hands that take it, in big blinds against folding. Null when the data has none. */
  evBb: number | null;
}

/** The EV map of one hand of a chart. */
export function handEvMap(ref: PlayChartRef, hand: string): EvMap {
  return ref.kind === 'open' ? openingHandEv(ref.chart.hands[hand]) : ref.chart.hands[hand]?.evBb;
}

/** Percent of the range, combinations and average EV of each action the seat can take. */
export function actionStats(node: PlayNode): ActionStat[] {
  const rows = node.options.map((o) => ({ action: o.action, pct: o.pct, combos: 0, evSum: 0, evWeight: 0 }));
  for (const { hand, cell } of playCells(node.ref)) {
    if (!cell || !cell.inRange) continue;
    const ev = handEvMap(node.ref, hand);
    for (const row of rows) {
      const weight = (cell.combos * cell.weight * cell.shares[row.action]) / 100;
      row.combos += weight;
      const value = row.action === 'fold' ? null : evOf(ev, row.action);
      if (value === null) continue;
      row.evSum += weight * value;
      row.evWeight += weight;
    }
  }
  return rows.map((r) => ({ action: r.action, pct: r.pct, combos: r.combos, evBb: r.evWeight > 0 ? r.evSum / r.evWeight : null }));
}

/** "37.5%", "<1%": a share on a tile. */
export function tilePercent(pct: number): string {
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct * 10) / 10}%`;
}

export function signedBb(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded > 0 ? '+' : ''}${rounded}bb`;
}

// ---------------------------------------------------------------------------
// The way on from the flop
// ---------------------------------------------------------------------------

/** The Explore address for a hand that reached the flop: the matchup when Explore has it, else Explore itself. */
export function exploreMatchup(state: PlayState): string | null {
  const opener = state.steps.find((s) => s.action === 'raise' && s.node.kind === 'open')?.seat;
  const threeBet = state.steps.some((s) => s.node.kind === 'facing-open' && s.action === 'raise');
  if (!opener || threeBet || state.end?.kind !== 'flop') return null;
  return `${opener.toLowerCase()}-vs-bb`;
}
