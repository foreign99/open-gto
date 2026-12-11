/**
 * What the preflop library screen draws, worked out from the line: one box per seat with its
 * actions, and the table with each seat's chips, stack and the pot. No React in here.
 */
import { getSeatsForFormat, type Seat, type TableFormat } from '@schema/preflop.types';
import type { VsRaiseChart } from '@schema/vs-raise.types';
import { chipKind, type ActionKind } from './action-kind';
import { spellOutBigBlinds } from './preflop';
import { walkLine, type WalkAction, type WalkOption, type WalkSource, type WalkState } from './preflop-walk';
import { seatSubject } from './vs-raise-labels';

/** Every seat starts with this many big blinds, as the settings say. */
export const STACK_BB = 100;
const SMALL_BLIND_BB = 0.5;
const BIG_BLIND_BB = 1;

// ---------------------------------------------------------------------------
// Seat boxes
// ---------------------------------------------------------------------------

/** One decision of a seat. Most seats make one; the opener and the re-raiser make two. */
export interface BoxStep {
  /** Where this decision sits in the action list. */
  actionIndex: number;
  /** Set only on a seat that decides twice: "Opening", "Facing the re-raise". */
  label: string | null;
  options: WalkOption[];
  /** What the seat did, for a collapsed step: "Raised to 2.5bb". Null while this is the decision to make. */
  summary: string | null;
  /** The action taken, or null while this is the decision to make. */
  chosen: WalkAction | null;
  acting: boolean;
}

/** `assumed`: the seat folds because the charts after a re-raise take it for granted. */
export type BoxStatus = 'acting' | 'done' | 'assumed' | 'waiting' | 'not-reached';

export interface SeatBox {
  seat: Seat;
  status: BoxStatus;
  steps: BoxStep[];
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function decidedSteps(source: WalkSource, state: WalkState): Map<Seat, BoxStep[]> {
  const { actions } = state;
  const bySeat = new Map<Seat, BoxStep[]>();
  actions.forEach((chosen, actionIndex) => {
    const before = walkLine(source, actions.slice(0, actionIndex));
    if (!before.seat) return;
    const said = state.chips.find((chip) => chip.actionIndex === actionIndex);
    const summary = said ? capitalise(said.text) : null;
    const step: BoxStep = { actionIndex, label: null, options: before.options, summary, chosen, acting: false };
    bySeat.set(before.seat, [...(bySeat.get(before.seat) ?? []), step]);
  });
  return bySeat;
}

function addActingStep(steps: Map<Seat, BoxStep[]>, state: WalkState): void {
  if (!state.seat) return;
  const step: BoxStep = { actionIndex: state.actions.length, label: null, options: state.options, summary: null, chosen: null, acting: true };
  steps.set(state.seat, [...(steps.get(state.seat) ?? []), step]);
}

/**
 * A seat that decides twice says which decision is which. The first seat to come back is the
 * opener facing the re-raise; the next is the re-raiser facing the all-in.
 */
function labelRepeatSteps(steps: Map<Seat, BoxStep[]>): void {
  const repeats = [...steps.values()].filter((list) => list.length > 1).sort((a, b) => a[1].actionIndex - b[1].actionIndex);
  repeats.forEach((list, index) => {
    list[0].label = index === 0 ? 'Opening' : 'Facing the raise';
    list[1].label = index === 0 ? 'Facing the re-raise' : 'Facing the all-in';
  });
}

function statusOf(steps: readonly BoxStep[], assumed: boolean, state: WalkState): BoxStatus {
  if (steps.some((step) => step.acting)) return 'acting';
  if (assumed) return 'assumed';
  if (steps.length > 0) return 'done';
  return state.status === 'ended' || state.status === 'not-solved' ? 'not-reached' : 'waiting';
}

/** The seats in the order they act, each with what it chose and what it could have chosen. */
export function seatBoxes(source: WalkSource, state: WalkState): SeatBox[] {
  const steps = decidedSteps(source, state);
  addActingStep(steps, state);
  labelRepeatSteps(steps);
  const assumed = new Set(state.chips.filter((chip) => chip.actionIndex === null).map((chip) => chip.seat));
  return getSeatsForFormat(source.format).map((seat) => {
    const own = steps.get(seat) ?? [];
    return { seat, status: statusOf(own, assumed.has(seat), state), steps: own };
  });
}

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

export interface TableSeat {
  seat: Seat;
  /** Big blinds in front of the seat this round, blinds included. */
  put: number;
  /** Big blinds behind. */
  stack: number;
  folded: boolean;
  acting: boolean;
  dealer: boolean;
  /** What the seat last did, in words: "raised to 2.5bb", "folded", "has not acted". */
  doing: string;
  /** The colour of what put chips in front of the seat. Null when none did (a blind, a fold). */
  chipKind: ActionKind | null;
}

export interface TableView {
  seats: TableSeat[];
  pot: number;
  /** The same facts as plain text, for the picture's description. */
  summary: string;
}

const SIZE_PATTERN = /(\d+(?:\.\d+)?)bb/;

/** The size a chip names, or the whole stack for an all-in with no size. */
function sizeOf(text: string): number | null {
  const found = SIZE_PATTERN.exec(text);
  if (found) return Number(found[1]);
  return text.includes('all-in') ? STACK_BB : null;
}

function startingBets(seats: readonly Seat[]): Map<Seat, number> {
  const bets = new Map<Seat, number>();
  if (seats.includes('SB')) bets.set('SB', SMALL_BLIND_BB);
  if (seats.includes('BB')) bets.set('BB', BIG_BLIND_BB);
  return bets;
}

function isFold(text: string): boolean {
  return text.startsWith('fold');
}

function doingOf(text: string | undefined, assumed: boolean): string {
  if (text === undefined) return 'has not acted';
  return assumed ? 'folds' : text;
}

function buildSummary(seats: readonly TableSeat[], pot: number, toAct: Seat | null, count: number): string {
  const parts = seats.map((s) => {
    const front = s.put > 0 ? `${s.put}bb in front` : 'nothing in front';
    const dealer = s.dealer ? ', has the dealer button' : '';
    return `${seatSubject(s.seat)}${dealer}: ${s.doing}, ${front}, ${s.stack}bb behind.`;
  });
  const turn = toAct ? ` ${seatSubject(toAct)} is to act.` : ' Nobody is to act.';
  return spellOutBigBlinds(`${count} players, ${STACK_BB}bb each. ${parts.join(' ')} Pot ${pot}bb.${turn}`);
}

/** Who has put what in, from the chips of the line: a call matches the highest bet so far. */
export function tableView(source: WalkSource, state: WalkState): TableView {
  const order = getSeatsForFormat(source.format);
  const puts = startingBets(order);
  const folded = new Set<Seat>();
  const last = new Map<Seat, { text: string; assumed: boolean }>();
  let top = BIG_BLIND_BB;
  for (const chip of state.chips) {
    last.set(chip.seat, { text: chip.text, assumed: chip.actionIndex === null });
    if (isFold(chip.text)) {
      folded.add(chip.seat);
      continue;
    }
    const size = chip.text === 'called' ? top : sizeOf(chip.text);
    if (size === null) continue;
    puts.set(chip.seat, size);
    top = Math.max(top, size);
  }
  const seats = order.map((seat): TableSeat => {
    const put = puts.get(seat) ?? 0;
    const said = last.get(seat);
    return {
      seat,
      put,
      stack: STACK_BB - put,
      folded: folded.has(seat),
      acting: state.seat === seat,
      dealer: seat === 'BTN',
      doing: doingOf(said?.text, said?.assumed ?? false),
      chipKind: chipKind(said?.text),
    };
  });
  const pot = seats.reduce((sum, s) => sum + s.put, 0);
  return { seats, pot, summary: buildSummary(seats, pot, state.seat, order.length) };
}

// ---------------------------------------------------------------------------
// The table of a chart that is not a walk (first to act, facing a raise)
// ---------------------------------------------------------------------------

/** A raise already on the table: who made it, what it was raised to, and which colour it is drawn in. */
export interface SpotBet {
  seat: Seat;
  toBb: number;
  kind: ActionKind;
}

const BET_WORDS: Record<ActionKind, string> = {
  fold: 'folded',
  call: 'called',
  raise: 'raised to',
  reraise: 're-raised to',
  allin: 'went all-in for',
};

function betText(bet: SpotBet | undefined): string | undefined {
  return bet ? `${BET_WORDS[bet.kind]} ${bet.toBb}bb` : undefined;
}

/**
 * The table for one chart. `hero` is the seat the chart is for and is ringed; the bets are the
 * raises before it. Seats ahead of the last seat to act that put nothing in have folded.
 */
export function spotTableView(format: TableFormat, hero: Seat | null, bets: readonly SpotBet[] = []): TableView {
  const order = getSeatsForFormat(format);
  const betOf = new Map(bets.map((bet) => [bet.seat, bet]));
  const starting = startingBets(order);
  const lastActor = Math.max(-1, ...[hero, ...bets.map((bet) => bet.seat)].map((seat) => (seat ? order.indexOf(seat) : -1)));
  const seats = order.map((seat, index): TableSeat => {
    const bet = betOf.get(seat);
    const folded = !bet && seat !== hero && index < lastActor;
    const put = folded ? 0 : (bet?.toBb ?? starting.get(seat) ?? 0);
    const doing = betText(bet) ?? (folded ? 'folded' : seat === hero ? 'is to act' : 'has not acted');
    return { seat, put, stack: STACK_BB - put, folded, acting: seat === hero, dealer: seat === 'BTN', doing, chipKind: bet?.kind ?? null };
  });
  const pot = seats.reduce((sum, s) => sum + s.put, 0);
  return { seats, pot, summary: buildSummary(seats, pot, hero, order.length) };
}

/** The table for a chart after a raise: the opener (and the re-raiser) with their chips, you ringed. */
export function vsRaiseTableView(chart: VsRaiseChart): TableView {
  const { heroSeat, villainSeat, sizes, situation } = chart;
  const bets: SpotBet[] =
    situation === 'facing-open'
      ? [{ seat: villainSeat, toBb: sizes.openToBb, kind: 'raise' }]
      : situation === 'facing-3bet'
        ? [
            { seat: heroSeat, toBb: sizes.openToBb, kind: 'raise' },
            { seat: villainSeat, toBb: sizes.threeBetToBb ?? 0, kind: 'reraise' },
          ]
        : [
            { seat: heroSeat, toBb: sizes.threeBetToBb ?? 0, kind: 'reraise' },
            { seat: villainSeat, toBb: STACK_BB, kind: 'allin' },
          ];
  return spotTableView(chart.format, heroSeat, bets);
}
