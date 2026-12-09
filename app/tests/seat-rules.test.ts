import { describe, expect, it } from 'vitest';
import type { Seat } from '@schema/preflop.types';
import { playersToAct } from '../src/lib/drill';
import {
  actionOrder,
  firstToAct,
  lastToAct,
  nextButton,
  orderSentence,
  rightSeat,
  seatFullName,
  seatsIn,
  spokenSeat,
  unnamedSeatName,
} from '../src/lib/seat-rules';

describe('the order of action', () => {
  it('runs from under the gun to the big blind before the flop', () => {
    expect(actionOrder('6max', 'preflop')).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(actionOrder('9max', 'preflop')).toEqual(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  });

  it('runs from the small blind to the button after the flop', () => {
    expect(actionOrder('6max', 'postflop')).toEqual(['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN']);
    expect(actionOrder('9max', 'postflop')).toEqual(['SB', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN']);
  });

  it('skips seats that have folded', () => {
    const inHand: Seat[] = ['BTN', 'SB', 'BB'];
    expect(actionOrder('6max', 'postflop', inHand)).toEqual(['SB', 'BB', 'BTN']);
    expect(actionOrder('6max', 'preflop', inHand)).toEqual(['BTN', 'SB', 'BB']);
  });

  it('names who acts first and last', () => {
    for (const format of ['6max', '9max'] as const) {
      expect(firstToAct(format, 'preflop')).toBe('UTG');
      expect(lastToAct(format, 'preflop')).toBe('BB');
      expect(firstToAct(format, 'postflop')).toBe('SB');
      expect(lastToAct(format, 'postflop')).toBe('BTN');
    }
    expect(firstToAct('6max', 'postflop', ['BTN', 'SB', 'BB'])).toBe('SB');
    expect(firstToAct('6max', 'postflop', ['CO', 'BTN'])).toBe('CO');
    expect(lastToAct('6max', 'postflop', ['SB', 'BB'])).toBe('BB');
  });

  it('puts the button on the small blind after the hand, at both sizes', () => {
    expect(nextButton('6max')).toBe('SB');
    expect(nextButton('9max')).toBe('SB');
  });

  it('agrees with the drill about who is still to act behind each seat', () => {
    for (const format of ['6max', '9max'] as const) {
      const order = actionOrder(format, 'preflop');
      order.forEach((seat, index) => expect(playersToAct(seat, format)).toBe(order.length - 1 - index));
    }
  });
});

describe('the right seat of a tap question', () => {
  it('uses a named seat as written', () => {
    expect(rightSeat({ seat: 'LJ' }, '9max')).toBe('LJ');
  });

  it('computes every rule from the table', () => {
    expect(rightSeat({ rule: 'firstToAct', street: 'preflop' }, '6max')).toBe('UTG');
    expect(rightSeat({ rule: 'lastToAct', street: 'postflop' }, '9max')).toBe('BTN');
    expect(rightSeat({ rule: 'firstToAct', street: 'postflop' }, '6max', { inHand: ['BTN', 'BB'] })).toBe('BB');
    expect(rightSeat({ rule: 'nextButton' }, '6max')).toBe('SB');
  });
});

describe('seat words', () => {
  it('spells out every seat, the big blind too', () => {
    expect(spokenSeat('UTG')).toBe('under the gun');
    expect(spokenSeat('UTG+2')).toBe('under the gun plus two');
    expect(spokenSeat('BB')).toBe('big blind');
    expect(seatFullName('CO')).toBe('Cutoff');
    expect(seatFullName('BB')).toBe('Big blind');
  });

  it('writes the order of action as a sentence', () => {
    expect(orderSentence(actionOrder('6max', 'preflop'))).toBe(
      'Order: under the gun, hijack, cutoff, button, small blind, big blind',
    );
  });

  it('describes an unnamed seat by its place to the left of the D marker, without its name', () => {
    expect(unnamedSeatName('BTN', '6max')).toBe('Seat with the D marker');
    expect(unnamedSeatName('SB', '6max')).toBe('Seat 1 place to the left of the D marker');
    expect(unnamedSeatName('BB', '6max')).toBe('Seat 2 places to the left of the D marker');
    expect(unnamedSeatName('UTG', '6max')).toBe('Seat 3 places to the left of the D marker');
    expect(unnamedSeatName('CO', '6max')).toBe('Seat 5 places to the left of the D marker');
    expect(unnamedSeatName('UTG', '9max')).toBe('Seat 3 places to the left of the D marker');
    expect(unnamedSeatName('CO', '9max')).toBe('Seat 8 places to the left of the D marker');
    for (const format of ['6max', '9max'] as const) {
      const places = actionOrder(format, 'preflop').map((seat) => unnamedSeatName(seat, format));
      expect(new Set(places).size).toBe(places.length);
      for (const seat of actionOrder(format, 'preflop')) {
        expect(unnamedSeatName(seat, format)).not.toContain(seat);
      }
    }
  });

  it('turns a selection into seats', () => {
    expect(seatsIn(undefined, '6max')).toEqual([]);
    expect(seatsIn([], '6max')).toEqual([]);
    expect(seatsIn(['BTN'], '6max')).toEqual(['BTN']);
    expect(seatsIn('all', '6max')).toHaveLength(6);
    expect(seatsIn('all', '9max')).toHaveLength(9);
  });
});
