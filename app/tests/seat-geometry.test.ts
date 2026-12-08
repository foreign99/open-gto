import { describe, expect, it } from 'vitest';
import { seatPoint, seatStateFor } from '../src/components/table/seat-geometry';
import { openingSeats } from '../src/lib/preflop';

const TABLES = [
  { name: 'six seats', seats: [...openingSeats('6max'), 'BB'] },
  { name: 'nine seats', seats: [...openingSeats('9max'), 'BB'] },
];

describe('seatPoint', () => {
  for (const { name, seats } of TABLES) {
    const points = seats.map((_, index) => seatPoint(index, seats.length));
    const at = (seat: string) => points[seats.indexOf(seat)];

    it(`${name}: the small blind sits at the bottom centre`, () => {
      expect(at('SB').x).toBeCloseTo(50);
      expect(at('SB').y).toBeGreaterThan(85);
    });

    it(`${name}: the button is right of the small blind and the big blind left of it`, () => {
      expect(at('BTN').x).toBeGreaterThan(at('SB').x);
      expect(at('BB').x).toBeLessThan(at('SB').x);
      expect(at('BTN').y).toBeCloseTo(at('BB').y);
    });

    it(`${name}: every seat is inside the box and no two seats share a spot`, () => {
      for (const point of points) {
        expect(point.x).toBeGreaterThan(0);
        expect(point.x).toBeLessThan(100);
        expect(point.y).toBeGreaterThan(0);
        expect(point.y).toBeLessThan(100);
      }
      const spots = new Set(points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`));
      expect(spots.size).toBe(seats.length);
    });

    it(`${name}: the layout mirrors left to right around the small blind`, () => {
      const smallBlind = seats.indexOf('SB');
      for (let step = 1; step <= Math.floor((seats.length - 1) / 2); step += 1) {
        const before = points[(smallBlind - step + seats.length) % seats.length];
        const after = points[(smallBlind + step) % seats.length];
        expect(before.x + after.x).toBeCloseTo(100);
        expect(before.y).toBeCloseTo(after.y);
      }
    });
  }
});

describe('seatStateFor', () => {
  it('marks seats before the hero as folded and seats after as still to act', () => {
    const seats = [...openingSeats('9max'), 'BB'];
    const hero = seats.indexOf('LJ');
    const states = seats.map((_, index) => seatStateFor(index, hero));
    expect(states).toEqual([
      'folded',
      'folded',
      'folded',
      'hero',
      'to-act',
      'to-act',
      'to-act',
      'to-act',
      'to-act',
    ]);
  });
});
