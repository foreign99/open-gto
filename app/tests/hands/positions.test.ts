import { describe, expect, it } from 'vitest';
import { SEATS_6MAX, SEATS_9MAX } from '@schema/preflop.types';
import { clockwiseFrom, positionsFor } from '../../src/lib/hands/positions';

/**
 * Names from the first seat to act to the big blind, for each number of players dealt in.
 * A seat keeps the chart name of the seat with the same number of players behind it, so a
 * saved hand links to the right range: five players are HJ to BB of the six-player chart,
 * seven are UTG+2 to BB of the nine-player chart. Early names drop off first.
 */
const EXPECTED: Record<number, string[]> = {
  2: ['SB', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['CO', 'BTN', 'SB', 'BB'],
  5: ['HJ', 'CO', 'BTN', 'SB', 'BB'],
  6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  7: ['UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  8: ['UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  9: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
};

describe('positions from the button', () => {
  for (const tableSize of [6, 9]) {
    for (let players = 2; players <= tableSize; players++) {
      it(`names ${players} players at a ${tableSize} seat table, wherever the button is`, () => {
        const seats = Array.from({ length: players }, (_, i) => i + 1);
        for (const button of seats) {
          const positions = positionsFor(seats, button);
          expect(positions).not.toBeNull();
          const bigBlind = seats[(seats.indexOf(button) + (players === 2 ? 1 : 2)) % players];
          const afterBigBlind = clockwiseFrom(seats, bigBlind);
          expect(afterBigBlind.map((seat) => positions?.[seat])).toEqual(EXPECTED[players]);
          expect(positions?.[button]).toBe(players === 2 ? 'SB' : 'BTN');
        }
      });
    }
  }

  it('counts back from the button over the seats dealt in, so empty seats do not leave gaps', () => {
    const positions = positionsFor([1, 3, 4, 6, 8, 9], 4);
    expect(positions).toEqual({ 4: 'BTN', 6: 'SB', 8: 'BB', 9: 'UTG', 1: 'HJ', 3: 'CO' });
  });

  it('has the button as the small blind with two players, on either seat', () => {
    expect(positionsFor([2, 5], 2)).toEqual({ 2: 'SB', 5: 'BB' });
    expect(positionsFor([2, 5], 5)).toEqual({ 5: 'SB', 2: 'BB' });
  });

  it('handles a button on a high seat number wrapping past seat 1', () => {
    const positions = positionsFor([1, 2, 3, 4, 5, 6], 6);
    expect(positions).toEqual({ 6: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG', 4: 'HJ', 5: 'CO' });
  });

  it('uses only names the app already has', () => {
    const known = new Set<string>([...SEATS_6MAX, ...SEATS_9MAX]);
    for (const names of Object.values(EXPECTED)) names.forEach((name) => expect(known.has(name)).toBe(true));
  });

  it('names every seat as the chart seat with the same number of players behind it', () => {
    for (let players = 2; players <= 9; players++) {
      const chart = players <= 6 ? SEATS_6MAX : SEATS_9MAX;
      expect(EXPECTED[players]).toEqual(chart.slice(chart.length - players));
    }
  });

  it('gives the app six and nine player names at six and nine players', () => {
    expect(EXPECTED[6]).toEqual([...SEATS_6MAX]);
    expect(EXPECTED[9]).toEqual([...SEATS_9MAX]);
  });

  it('returns null for tables that are not valid', () => {
    expect(positionsFor([1], 1)).toBeNull();
    expect(positionsFor([], 1)).toBeNull();
    expect(positionsFor([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1)).toBeNull();
    expect(positionsFor([1, 2, 2, 3], 1)).toBeNull();
    expect(positionsFor([1, 2, 3], 4)).toBeNull();
  });
});
