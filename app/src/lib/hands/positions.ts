import type { Seat } from '@schema/preflop.types';

/**
 * Position names, in the order of play before the flop, for each number of seats dealt in.
 * Each seat gets the name the app's charts give the seat with the same number of players
 * behind it (six-player names up to six players, nine-player names above), so a saved hand
 * links to the right chart. With fewer players the early names drop off: five players are
 * HJ, CO, BTN, SB, BB. This differs from PLAN.md 3.4, which kept UTG for the first seat.
 */
const NAMES_BY_PLAYERS: Readonly<Record<number, readonly Seat[]>> = {
  2: ['SB', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['CO', 'BTN', 'SB', 'BB'],
  5: ['HJ', 'CO', 'BTN', 'SB', 'BB'],
  6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  7: ['UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  8: ['UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  9: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 9;

/** Seats in play order starting at the seat after `from`, going clockwise, `from` last. */
export function clockwiseFrom(seats: readonly number[], from: number): number[] {
  const sorted = [...seats].sort((a, b) => a - b);
  const index = sorted.indexOf(from);
  return [...sorted.slice(index + 1), ...sorted.slice(0, index + 1)];
}

/**
 * Position names counted back from the button over the seats dealt in. Returns a map from
 * seat number to position name, or null when the seats are not a valid table (fewer than
 * two or more than nine, repeated, or the button is not one of them).
 *
 * With two players the button is the small blind and is named "SB"; the other seat is "BB".
 * With three, the button is "BTN".
 */
export function positionsFor(seats: readonly number[], button: number): Record<number, Seat> | null {
  const unique = new Set(seats);
  const count = unique.size;
  if (count !== seats.length || count < MIN_PLAYERS || count > MAX_PLAYERS || !unique.has(button)) return null;
  const names = NAMES_BY_PLAYERS[count];
  const clockwiseFromButton = clockwiseFrom(seats, button);
  const bigBlind = clockwiseFromButton[count === MIN_PLAYERS ? 0 : 1];
  const result: Record<number, Seat> = {};
  clockwiseFrom(seats, bigBlind).forEach((seat, i) => {
    result[seat] = names[i];
  });
  return result;
}
