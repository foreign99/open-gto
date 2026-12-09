import { clockwiseFrom, formatHundredths, positionsFor, type HandState } from '../../lib/hands';
import { longName } from '../../lib/hand-builder/layout';
import type { TableSeat } from './HandTable';

/** What each seat shows at one moment of a hand. `names` maps seat number to position name. */
export function seatViews(
  state: HandState,
  names: Readonly<Record<number, string>>,
  heroSeat: number | null,
  options: { winners?: readonly number[]; acting?: number | null } = {},
): Record<number, TableSeat> {
  const views: Record<number, TableSeat> = {};
  for (const seat of state.seats) {
    const name = names[seat] ?? `S${seat}`;
    const folded = state.folded.includes(seat);
    views[seat] = {
      seat,
      name,
      long: longName(name),
      stack: formatHundredths(state.stacks[seat]),
      bet: state.bets[seat] > 0 ? formatHundredths(state.bets[seat]) : null,
      status: folded ? 'folded' : state.allIn.includes(seat) ? 'all-in' : 'live',
      acting: (options.acting === undefined ? state.toAct : options.acting) === seat,
      hero: seat === heroSeat,
      dealer: seat === state.button,
      winner: options.winners?.includes(seat) || undefined,
    };
  }
  return views;
}

/** The seats in order of action before the flop, the big blind last. */
export function actionOrder(seats: readonly number[], button: number): number[] {
  const names = positionsFor(seats, button);
  const bigBlind = names ? seats.find((seat) => names[seat] === 'BB') : undefined;
  return clockwiseFrom(seats, bigBlind ?? button);
}
