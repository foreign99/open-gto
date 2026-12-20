/**
 * The table for one preflop chart (first to act, facing a raise): each seat's chips, stack and
 * the pot. No React in here.
 */
import { getSeatsForFormat, type Seat, type TableFormat } from '@schema/preflop.types';
import type { VsRaiseChart } from '@schema/vs-raise.types';
import type { ActionKind } from './action-kind';
import { spellOutBigBlinds } from './preflop';
import { seatSubject } from './vs-raise-labels';

/** Every seat starts with this many big blinds, as the settings say. */
export const STACK_BB = 100;
const SMALL_BLIND_BB = 0.5;
const BIG_BLIND_BB = 1;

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

function startingBets(seats: readonly Seat[]): Map<Seat, number> {
  const bets = new Map<Seat, number>();
  if (seats.includes('SB')) bets.set('SB', SMALL_BLIND_BB);
  if (seats.includes('BB')) bets.set('BB', BIG_BLIND_BB);
  return bets;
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
        : situation === 'facing-4bet'
          ? [
              { seat: heroSeat, toBb: sizes.threeBetToBb ?? 0, kind: 'reraise' },
              { seat: villainSeat, toBb: sizes.fourBetToBb ?? 0, kind: 'reraise' },
            ]
          : situation === 'facing-5bet-allin'
            ? [
                { seat: heroSeat, toBb: sizes.fourBetToBb ?? 0, kind: 'reraise' },
                { seat: villainSeat, toBb: STACK_BB, kind: 'allin' },
              ]
            : [
                { seat: heroSeat, toBb: sizes.threeBetToBb ?? 0, kind: 'reraise' },
                { seat: villainSeat, toBb: STACK_BB, kind: 'allin' },
              ];
  return spotTableView(chart.format, heroSeat, bets);
}
