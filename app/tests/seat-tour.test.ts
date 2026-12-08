import { getOpeningSeatsForFormat } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import { nextTourSeat } from '../src/components/landing/useSeatTour';

describe('nextTourSeat', () => {
  it('walks the six-player seats in order of action and starts over after the small blind', () => {
    const seats = getOpeningSeatsForFormat('6max');
    const walk: Array<(typeof seats)[number]> = ['BTN'];
    for (let step = 0; step < seats.length; step++) walk.push(nextTourSeat(seats, walk[walk.length - 1]));
    expect(walk).toEqual(['BTN', 'SB', 'UTG', 'HJ', 'CO', 'BTN']);
  });

  it('covers every nine-player seat', () => {
    const seats = getOpeningSeatsForFormat('9max');
    const seen = new Set([seats[0]]);
    let seat = seats[0];
    for (let step = 1; step < seats.length; step++) {
      seat = nextTourSeat(seats, seat);
      seen.add(seat);
    }
    expect(seen.size).toBe(seats.length);
    expect(nextTourSeat(seats, seat)).toBe(seats[0]);
  });
});
