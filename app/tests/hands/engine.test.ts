import { describe, expect, it } from 'vitest';
import type { HandAction } from '@schema/hand.types';
import {
  activeSeats,
  applyAction,
  cardsDue,
  createHand,
  dealBoard,
  legalActions,
  liveSeats,
  potTotal,
  skipToSeat,
  type HandState,
} from '../../src/lib/hands/engine';
import { buildPots } from '../../src/lib/hands/pots';
import { computeResults, replayHand } from '../../src/lib/hands/replay';
import { isCardText } from '../../src/lib/cards';
import { type HandSpec, makeHand, parseActionToken } from './helpers';

/** Hundredths from a plain amount: 2.5 is 250. */
const h = (amount: number): number => Math.round(amount * 100);

function start(spec: HandSpec = {}): HandState {
  const dealt = createHand(makeHand(spec));
  if (!dealt.ok) throw new Error(dealt.reason);
  return dealt.state;
}

/** Plays a script from the deal and returns the final state; throws on the first illegal step. */
function play(spec: HandSpec): HandState {
  const replay = replayHand(makeHand(spec));
  if (replay.error) throw new Error(`step ${replay.error.index}: ${replay.error.reason}`);
  return replay.states[replay.states.length - 1];
}

/** Continues from a state with more script: actions, and cards for the street that is due. */
function carryOn(state: HandState, script: string): HandState {
  let current = state;
  let cards: string[] = [];
  for (const token of script.split(/\s+/).filter((t) => t && t !== '/')) {
    let next;
    if (isCardText(token)) {
      cards.push(token);
      if (cards.length !== cardsDue(current)?.count) continue;
      next = dealBoard(current, cards);
      cards = [];
    } else next = applyAction(current, parseActionToken(token));
    if (!next.ok) throw new Error(next.reason);
    current = next.state;
  }
  return current;
}

/** Everyone calls and the big blind checks, which closes the street. */
function limpAround(state: HandState): HandState {
  let current = state;
  while (current.phase === 'betting') {
    const legal = legalActions(current);
    const next = applyAction(current, { seat: current.toAct as number, act: legal?.actions.includes('check') ? 'check' : 'call' });
    if (!next.ok) throw new Error(next.reason);
    current = next.state;
  }
  return current;
}

function attempt(state: HandState, action: HandAction) {
  return applyAction(state, action);
}

const reasonOf = (result: { ok: boolean; reason?: string }): string => (result.ok ? '' : (result.reason ?? ''));

describe('posts', () => {
  it('posts the small and big blind and finds the first seat to act', () => {
    const state = start();
    expect(state.bets).toMatchObject({ 5: h(0.5), 6: h(1), 1: 0 });
    expect(state.stacks[5]).toBe(h(99.5));
    expect(state.currentBet).toBe(h(1));
    expect(state.toAct).toBe(1);
    expect(potTotal(state)).toBe(h(1.5));
  });

  it('posts an ante from every player before the cards, outside their blinds', () => {
    const state = start({ ante: { type: 'every', amount: 0.1 } });
    expect(state.invested[1]).toBe(h(0.1));
    expect(state.bets[1]).toBe(0);
    expect(state.invested[5]).toBe(h(0.6));
    expect(state.bets[5]).toBe(h(0.5));
    expect(state.invested[6]).toBe(h(1.1));
    expect(potTotal(state)).toBe(h(0.6 + 1.5));
    expect(state.currentBet).toBe(h(1));
  });

  it('has the big blind post a big blind ante in full on top of the blind', () => {
    const state = start({ ante: { type: 'bb', amount: 1 } });
    expect(state.invested[6]).toBe(h(2));
    expect(state.bets[6]).toBe(h(1));
    expect(state.invested[1]).toBe(0);
    expect(potTotal(state)).toBe(h(2.5));
    expect(state.currentBet).toBe(h(1));
  });

  it('refuses setups the engine cannot deal', () => {
    expect(createHand(makeHand({ seats: [1] })).ok).toBe(false);
    expect(createHand(makeHand({ button: 9 })).ok).toBe(false);
    expect(createHand(makeHand({ stacks: 0 })).ok).toBe(false);
    expect(createHand(makeHand({ smallBlind: 2, bigBlind: 1 })).ok).toBe(false);
    expect(createHand(makeHand({ seats: [2, 5], button: 2, straddle: 2 })).ok).toBe(false);
    expect(createHand(makeHand({ straddle: 1 })).ok).toBe(false);
  });
});

describe('order of action before the flop', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9])('starts after the big blind and ends on the big blind at %i players', (players) => {
    const tableSize = players <= 6 ? 6 : 9;
    for (let buttonIndex = 0; buttonIndex < players; buttonIndex++) {
      const seats = Array.from({ length: players }, (_, i) => i + 1);
      const button = seats[buttonIndex];
      const next = (seat: number): number => seats[(seats.indexOf(seat) + 1) % players];
      const state = start({ seats, button, tableSize });
      const small = players === 2 ? button : next(button);
      const big = next(small);
      const first = players === 2 ? button : next(big);
      expect(state.toAct).toBe(first);
      expect(state.pending[0]).toBe(first);
      expect(state.pending[players - 1]).toBe(big);
      expect(state.pending).toHaveLength(players);
      expect(state.bets[small]).toBe(h(0.5));
      expect(state.bets[big]).toBe(h(1));
    }
  });

  it('has the button post the small blind and act first heads-up', () => {
    const state = start({ seats: [2, 5], button: 2 });
    expect(state.bets[2]).toBe(h(0.5));
    expect(state.bets[5]).toBe(h(1));
    expect(state.toAct).toBe(2);
    expect(legalActions(state)?.toCall).toBe(h(0.5));
  });

  it('skips seats that are empty at a nine seat table', () => {
    const state = start({ tableSize: 9, seats: [1, 3, 4, 6, 8, 9], button: 4 });
    expect(state.bets).toMatchObject({ 6: h(0.5), 8: h(1) });
    expect(state.pending).toEqual([9, 1, 3, 4, 6, 8]);
  });

  it('lets the big blind check or raise when the pot is limped', () => {
    const state = play({ script: '1:c 2:c 3:c 4:c 5:c' });
    const legal = legalActions(state);
    expect(state.toAct).toBe(6);
    expect(legal?.actions).toEqual(['check', 'raise']);
    expect(legal?.toCall).toBe(0);
    expect(legal?.aggressive?.minTo).toBe(h(2));
    const closed = carryOn(state, '6:x');
    expect(closed.phase).toBe('board');
    expect(cardsDue(closed)).toEqual({ street: 'flop', count: 3 });
  });

  it('lets the big blind raise a limped pot and sends the action round again', () => {
    const state = play({ script: '1:c 2:f 3:f 4:f 5:c 6:r4' });
    expect(state.toAct).toBe(1);
    expect(state.pending).toEqual([1, 5]);
  });
});

describe('the straddle', () => {
  it('posts under the gun, acts last, and may check or raise when limped to', () => {
    const state = start({ button: 4, straddle: 2 });
    expect(state.bets[1]).toBe(h(2));
    expect(state.currentBet).toBe(h(2));
    expect(state.toAct).toBe(2);
    expect(state.pending).toEqual([2, 3, 4, 5, 6, 1]);
    const limped = carryOn(state, '2:c 3:c 4:c 5:c 6:c');
    expect(limped.toAct).toBe(1);
    expect(legalActions(limped)?.actions).toEqual(['check', 'raise']);
  });

  // Robert's Rules of Poker, no-limit rule 2: "A straddle bet sets a new minimum bring-in,
  // and is not treated as a raise." The straddle plays as the big blind, so a raise adds at
  // least the straddle: to 4 over a straddle of 2.
  it('makes the smallest raise over a straddle twice the straddle', () => {
    expect(legalActions(start({ straddle: 2 }))?.aggressive?.minTo).toBe(h(4));
    expect(legalActions(start({ straddle: 3 }))?.aggressive?.minTo).toBe(h(6));
    expect(reasonOf(attempt(start({ button: 4, straddle: 2 }), { seat: 2, act: 'raise', to: 3 }))).toContain('less than the minimum');
  });

  it('goes back to the big blind as the minimum bet after the flop', () => {
    const flop = carryOn(limpAround(start({ button: 4, straddle: 2 })), 'Qs 7d 2c');
    expect(legalActions(flop)?.aggressive).toMatchObject({ kind: 'bet', minTo: h(1) });
  });

  it('works at three players, where the button straddles', () => {
    const state = start({ seats: [1, 2, 3], button: 1, straddle: 2 });
    expect(state.bets[1]).toBe(h(2));
    expect(state.toAct).toBe(2);
    expect(state.pending).toEqual([2, 3, 1]);
  });
});

describe('order of action after the flop', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9])('starts with the first seat after the button at %i players', (players) => {
    const tableSize = players <= 6 ? 6 : 9;
    const seats = Array.from({ length: players }, (_, i) => i + 1);
    const state = dealBoard(limpAround(start({ seats, tableSize, button: seats[players - 1] })), ['Qs', '7d', '2c']);
    if (!state.ok) throw new Error(state.reason);
    expect(state.state.phase).toBe('betting');
    expect(state.state.street).toBe('flop');
    expect(state.state.toAct).toBe(seats[0]);
    expect(state.state.pending[players - 1]).toBe(seats[players - 1]);
  });

  it('has the big blind act first and the button last heads-up', () => {
    const state = carryOn(start({ seats: [2, 5], button: 2 }), '2:c 5:x Qs 7d 2c');
    expect(state.toAct).toBe(5);
    expect(state.pending).toEqual([5, 2]);
  });

  it('skips folded seats and all-in seats', () => {
    const state = play({ stacks: { 5: 2 }, script: '1:f 2:f 3:r2.5 4:f 5:c! 6:f Qs 7d 2c' });
    expect(state.street).toBe('flop');
    expect(state.allIn).toContain(5);
    expect(liveSeats(state)).toEqual([3, 5]);
    expect(activeSeats(state)).toEqual([3]);
    expect(state.phase).toBe('board');
    expect(state.runout).toBe(true);
  });

  it('starts the flop at the first seat that is still in', () => {
    const state = play({ script: '1:f 2:f 3:f 4:f 5:r3 6:c Qs 7d 2c' });
    expect(state.toAct).toBe(5);
    expect(state.pending).toEqual([5, 6]);
  });
});

describe('legal actions', () => {
  it('offers check and bet when there is no bet, and fold, call and raise facing one', () => {
    const flop = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c' });
    expect(legalActions(flop)?.actions).toEqual(['check', 'bet']);
    const facing = carryOn(flop, '6:b3');
    expect(legalActions(facing)?.actions).toEqual(['fold', 'call', 'raise']);
    expect(legalActions(facing)?.callAmount).toBe(h(3));
  });

  it('offers fold, call and raise before the flop with only the blinds in', () => {
    const legal = legalActions(start());
    expect(legal?.actions).toEqual(['fold', 'call', 'raise']);
    expect(legal?.callAmount).toBe(h(1));
    expect(legal?.aggressive).toEqual({ kind: 'raise', minTo: h(2), maxTo: h(100) });
  });

  it('returns null when nobody is to act', () => {
    const board = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c' });
    expect(board.phase).toBe('board');
    expect(legalActions(board)).toBeNull();
    expect(board.toAct).toBeNull();
  });

  it('rejects an action out of turn with the seat that is next', () => {
    const result = attempt(start(), { seat: 3, act: 'fold' });
    expect(reasonOf(result)).toBe('Seat 3 acts out of turn, seat 1 is next, preflop');
  });

  it('rejects a check while facing a bet', () => {
    expect(reasonOf(attempt(start(), { seat: 1, act: 'check' }))).toBe('Seat 1 checks while facing a bet, preflop');
  });

  it('rejects a call with nothing to call', () => {
    const flop = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c' });
    expect(reasonOf(attempt(flop, { seat: 6, act: 'call' }))).toContain('calls with nothing to call');
  });

  it('rejects a bet when a raise is needed, and a raise when a bet is needed', () => {
    expect(reasonOf(attempt(start(), { seat: 1, act: 'bet', to: 3 }))).toContain('but must raise');
    const flop = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c' });
    expect(reasonOf(attempt(flop, { seat: 6, act: 'raise', to: 3 }))).toContain('but must bet');
  });

  it('rejects an amount that is missing, more than the stack, or an all-in claim that is false', () => {
    expect(reasonOf(attempt(start(), { seat: 1, act: 'raise' }))).toContain('without an amount');
    expect(reasonOf(attempt(start(), { seat: 1, act: 'raise', to: 101 }))).toContain('more than their stack');
    expect(reasonOf(attempt(start(), { seat: 1, act: 'raise', to: 5, allIn: true }))).toContain('marked all-in but has chips left');
    expect(reasonOf(attempt(start(), { seat: 1, act: 'call', allIn: true }))).toContain('marked all-in but has chips left');
  });

  // The record allows two decimals. An amount the parser would refuse must not get past the
  // engine, or a saved hand could never be opened again.
  it('rejects amounts the record cannot store', () => {
    expect(reasonOf(attempt(start(), { seat: 1, act: 'raise', to: 2.555 }))).toContain('two decimals');
    expect(reasonOf(attempt(start(), { seat: 1, act: 'raise', to: 1e12 }))).not.toBe('');
    expect(createHand(makeHand({ stacks: 100.005 })).ok).toBe(false);
    expect(createHand(makeHand({ ante: { type: 'every', amount: 0.125 } })).ok).toBe(false);
    expect(createHand(makeHand({ ante: { type: 'every', amount: -1 } })).ok).toBe(false);
    expect(createHand(makeHand({ straddle: 2.001 })).ok).toBe(false);
  });

  it('rejects actions before the board is dealt and after the hand is over', () => {
    const board = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c' });
    expect(reasonOf(attempt(board, { seat: 6, act: 'check' }))).toContain('before the flop is dealt');
    const over = play({ script: '1:f 2:f 3:f 4:f 5:f' });
    expect(over.phase).toBe('ended');
    expect(reasonOf(attempt(over, { seat: 6, act: 'check' }))).toContain('after the hand is over');
  });

  it('rejects cards that repeat, are not cards, or arrive at the wrong time', () => {
    const board = play({ heroSeat: 4, heroCards: 'AhKd', script: '1:f 2:f 3:f 4:r2.5 5:f 6:c' });
    expect(dealBoard(board, ['Qs', '7d']).ok).toBe(false);
    expect(reasonOf(dealBoard(board, ['Qs', '7d', 'Ah']))).toBe('Ah is already in the hand');
    expect(reasonOf(dealBoard(board, ['Qs', 'Qs', '2c']))).toBe('Qs is already in the hand');
    expect(reasonOf(dealBoard(board, ['Qs', '7d', 'Xx']))).toBe('A board card is not a card');
    expect(reasonOf(dealBoard(start(), ['Qs', '7d', '2c']))).toBe('No cards are due');
  });
});

describe('minimum raise', () => {
  it('makes the smallest re-raise to 4 after a raise to 2.5, as the addendum says', () => {
    const state = carryOn(start(), '1:r2.5');
    expect(legalActions(state)?.aggressive).toMatchObject({ kind: 'raise', minTo: h(4) });
    expect(reasonOf(attempt(state, { seat: 2, act: 'raise', to: 3.9 }))).toContain('less than the minimum');
    expect(attempt(state, { seat: 2, act: 'raise', to: 4 }).ok).toBe(true);
  });

  it('keeps the largest increment on the street', () => {
    const afterThreeBet = carryOn(start(), '1:r2.5 2:r4');
    expect(legalActions(afterThreeBet)?.aggressive?.minTo).toBe(h(5.5));
    const afterBigRaise = carryOn(start(), '1:r2.5 2:r9');
    expect(legalActions(afterBigRaise)?.aggressive?.minTo).toBe(h(15.5));
  });

  it('makes the first bet after the flop at least the big blind and raises at least the bet', () => {
    const flop = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c' });
    expect(legalActions(flop)?.aggressive).toMatchObject({ kind: 'bet', minTo: h(1) });
    expect(reasonOf(attempt(flop, { seat: 6, act: 'bet', to: 0.5 }))).toContain('less than the minimum');
    const facing = carryOn(flop, '6:b6.8');
    expect(legalActions(facing)?.aggressive).toMatchObject({ kind: 'raise', minTo: h(13.6) });
  });

  it('starts every street with the big blind as the minimum again', () => {
    const turn = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:b10 4:r30 6:c 5h' });
    expect(turn.street).toBe('turn');
    expect(turn.raiseIncrement).toBe(h(1));
    expect(legalActions(turn)?.aggressive?.minTo).toBe(h(1));
  });

  it('allows a raise below the minimum only as an all-in', () => {
    const state = carryOn(start({ stacks: { 2: 3.2 } }), '1:r2.5');
    expect(legalActions(state)?.aggressive).toMatchObject({ minTo: h(3.2), maxTo: h(3.2) });
    expect(attempt(state, { seat: 2, act: 'raise', to: 3.2, allIn: true }).ok).toBe(true);
  });

  it('does not offer a raise when the stack only covers the call', () => {
    const state = carryOn(start({ stacks: { 2: 2.5 } }), '1:r2.5');
    expect(legalActions(state)?.actions).toEqual(['fold', 'call']);
    expect(legalActions(state)?.aggressive).toBeNull();
  });

  it('does not offer a raise when every other player is all-in', () => {
    const heads = carryOn(start({ stacks: { 1: 5 } }), '1:r5! 2:f 3:f 4:f 5:f');
    expect(heads.toAct).toBe(6);
    expect(legalActions(heads)?.aggressive).toBeNull();
    expect(legalActions(heads)?.actions).toEqual(['fold', 'call']);
  });
});

describe('short all-ins do not reopen the betting', () => {
  // Seat 2 has 15 in total. Seat 1 raised to 10 (an increment of 9), so seat 2's shove to 15 is short.
  const spec: HandSpec = { stacks: { 2: 15 } };

  it('does not let a seat that already acted raise again, but lets one that has not', () => {
    const afterShove = carryOn(start(spec), '1:r10 2:r15!');
    expect(afterShove.raiseIncrement).toBe(h(9));
    expect(afterShove.currentBet).toBe(h(15));
    expect(afterShove.toAct).toBe(3);
    expect(legalActions(afterShove)?.aggressive?.minTo).toBe(h(24));
    const backToRaiser = carryOn(afterShove, '3:c 4:f 5:f 6:f');
    expect(backToRaiser.toAct).toBe(1);
    expect(legalActions(backToRaiser)?.actions).toEqual(['fold', 'call']);
    expect(reasonOf(attempt(backToRaiser, { seat: 1, act: 'raise', to: 30 }))).toContain('cannot raise');
  });

  it('closes the street when the original raiser just calls the short all-in', () => {
    const state = play({ ...spec, script: '1:r10 2:r15! 3:f 4:f 5:f 6:f 1:c' });
    expect(state.phase).toBe('board');
  });

  it('lets a seat that has not acted since a full raise still raise after a short all-in', () => {
    // 1 bets 10 (full), 2 raises to 30 (full), 3 shoves 35 (short). Seat 1 has not acted since the raise to 30.
    const state = carryOn(start({ stacks: { 3: 35 } }), '1:r10 2:r30 3:r35!');
    const afterOthers = carryOn(state, '4:f 5:f 6:f');
    expect(afterOthers.toAct).toBe(1);
    expect(legalActions(afterOthers)?.aggressive).toMatchObject({ minTo: h(35 + 20) });
    const raiser = carryOn(afterOthers, '1:c');
    expect(raiser.toAct).toBe(2);
    expect(legalActions(raiser)?.actions).toEqual(['fold', 'call']);
  });

  it('reopens the betting for everyone after a full raise all-in', () => {
    const state = carryOn(start({ stacks: { 2: 20 } }), '1:r10 2:r20!');
    expect(state.raiseIncrement).toBe(h(10));
    const backToRaiser = carryOn(state, '3:c 4:f 5:f 6:f');
    expect(legalActions(backToRaiser)?.aggressive).toMatchObject({ kind: 'raise', minTo: h(30) });
  });

  // TDA rule 49-A: "an all-in wager (or cumulative multiple short all-ins) totaling less than
  // a full bet or raise will not reopen betting". Two short all-ins that add up to a full
  // raise over what a seat last matched do reopen it, and the minimum raise stays the last
  // full raise of the round.
  it('reopens the betting when two short all-ins add up to a full raise', () => {
    const state = carryOn(start({ stacks: { 2: 13, 3: 20 } }), '1:r10 2:r13! 3:r20! 4:c 5:f 6:f');
    expect(state.toAct).toBe(1);
    expect(legalActions(state)?.actions).toEqual(['fold', 'call', 'raise']);
    expect(legalActions(state)?.aggressive?.minTo).toBe(h(29));
  });

  it('does not reopen when the short all-ins add up to less than a full raise', () => {
    const state = carryOn(start({ stacks: { 2: 13, 3: 18 } }), '1:r10 2:r13! 3:r18! 4:c 5:f 6:f');
    expect(state.toAct).toBe(1);
    expect(legalActions(state)?.actions).toEqual(['fold', 'call']);
  });

  it('counts from what a caller matched, not from the first bet', () => {
    // Seat 4 called 13 after the first short all-in, so it faces only 7 more: no raise.
    const state = carryOn(start({ stacks: { 2: 13, 5: 20 } }), '1:r10 2:r13! 3:f 4:c 5:r20! 6:f 1:c');
    expect(state.toAct).toBe(4);
    expect(legalActions(state)?.actions).toEqual(['fold', 'call']);
  });

  it('treats an all-in for less than the current bet as a call', () => {
    const state = carryOn(start({ stacks: { 2: 6 } }), '1:r10 2:c!');
    expect(state.stacks[2]).toBe(0);
    expect(state.bets[2]).toBe(h(6));
    expect(state.currentBet).toBe(h(10));
    expect(state.raiseIncrement).toBe(h(9));
  });
});

describe('calls, all-ins and uncalled bets', () => {
  it('turns a call for more than the stack into an all-in call', () => {
    const state = carryOn(start({ stacks: { 2: 6 } }), '1:r10');
    const legal = legalActions(state);
    expect(legal).toMatchObject({ toCall: h(10), callAmount: h(6), callIsAllIn: true });
    const called = attempt(state, { seat: 2, act: 'call', allIn: true });
    expect(called.ok && called.state.allIn).toContain(2);
  });

  it('returns an uncalled bet before the pot is awarded', () => {
    const state = play({ heroSeat: 4, heroCards: 'AsQs', script: '1:f 2:f 3:r2.5 4:r7.5 5:f 6:f 3:c Kh 8c 3d 3:x 4:b5.4 3:f' });
    expect(state.phase).toBe('ended');
    expect(state.invested[4]).toBe(h(7.5));
    expect(state.stacks[4]).toBe(h(100 - 7.5));
    expect(state.bets[4]).toBe(0);
    expect(potTotal(state)).toBe(h(7.5 + 7.5 + 1.5));
  });

  it('returns the part of a raise that nobody could call', () => {
    const state = play({ script: '1:r50 2:f 3:f 4:f 5:f 6:f' });
    expect(state.phase).toBe('ended');
    expect(state.invested[1]).toBe(h(1));
    expect(state.stacks[1]).toBe(h(99));
  });

  it('refunds the difference when a bet is called all-in for less', () => {
    const state = play({ stacks: { 4: 30 }, script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:b40 4:c!' });
    expect(state.invested[6]).toBe(h(2.5 + 27.5));
    expect(state.invested[4]).toBe(h(30));
    expect(state.stacks[6]).toBe(h(70));
    expect(state.phase).toBe('board');
  });
});

describe('a short big blind', () => {
  it('posts the blind first and the big blind ante from what is left', () => {
    const state = start({ ante: { type: 'bb', amount: 1 }, stacks: { 6: 1.5 } });
    expect(state.bets[6]).toBe(h(1));
    expect(state.invested[6]).toBe(h(1.5));
    expect(state.allIn).toContain(6);
    expect(state.currentBet).toBe(h(1));
  });

  it('puts the big blind ante in the main pot as dead money', () => {
    const state = play({ ante: { type: 'bb', amount: 1 }, stacks: { 6: 2 }, script: '1:r5 2:c 3:f 4:f 5:f' });
    expect(state.invested).toMatchObject({ 1: h(5), 2: h(5), 5: h(0.5), 6: h(2) });
    expect(buildPots(state)).toEqual([
      { amount: h(1 + 1 + 1 + 0.5 + 1), eligible: [1, 2, 6] },
      { amount: h(4 + 4), eligible: [1, 2] },
    ]);
  });

  it('gives the big blind no side pot of its own ante', () => {
    const state = play({ ante: { type: 'bb', amount: 1 }, stacks: { 6: 2 }, script: '1:c 2:f 3:f 4:f 5:f' });
    expect(buildPots(state)).toEqual([{ amount: h(1 + 1 + 0.5 + 1), eligible: [1, 6] }]);
  });

  it('makes the others call and raise from the full big blind when the blind is all-in for less', () => {
    const state = start({ stacks: { 6: 0.6 } });
    expect(state.bets[6]).toBe(h(0.6));
    expect(state.allIn).toContain(6);
    expect(state.currentBet).toBe(h(1));
    expect(legalActions(state)).toMatchObject({ toCall: h(1), aggressive: { kind: 'raise', minTo: h(2) } });
    const called = carryOn(state, '1:c 2:f 3:f 4:f 5:c');
    expect(called.invested).toMatchObject({ 1: h(1), 5: h(1), 6: h(0.6) });
    expect(buildPots(called)).toEqual([
      { amount: h(0.6 * 3), eligible: [1, 5, 6] },
      { amount: h(0.4 * 2), eligible: [1, 5] },
    ]);
  });

  it('returns the part of a lone call above the short big blind', () => {
    const state = play({ stacks: { 6: 0.6 }, script: '1:c 2:f 3:f 4:f 5:f' });
    expect(state.invested).toMatchObject({ 1: h(0.6), 6: h(0.6) });
    expect(buildPots(state)).toEqual([{ amount: h(0.6 + 0.6 + 0.5), eligible: [1, 6] }]);
  });
});

describe('side pots', () => {
  it('builds a main pot and two side pots from three all-ins of different sizes', () => {
    const state = play({
      seats: [1, 2, 3, 4],
      tableSize: 6,
      button: 1,
      stacks: { 1: 30, 2: 60, 3: 100, 4: 100 },
      script: '4:r100! 1:c! 2:c! 3:f',
    });
    expect(state.phase).toBe('board');
    expect(state.runout).toBe(true);
    expect(state.invested).toMatchObject({ 1: h(30), 2: h(60), 3: h(1), 4: h(60) });
    expect(state.stacks[4]).toBe(h(40));
    const pots = buildPots(state);
    expect(pots).toEqual([
      { amount: h(91), eligible: [1, 2, 4] },
      { amount: h(60), eligible: [2, 4] },
    ]);
  });

  it('builds a third pot when a deeper stack calls a shorter one', () => {
    const state = play({
      seats: [1, 2, 3, 4],
      tableSize: 6,
      button: 1,
      stacks: { 1: 30, 2: 60, 3: 90, 4: 200 },
      script: '4:r200! 1:c! 2:c! 3:c!',
    });
    expect(state.invested).toMatchObject({ 1: h(30), 2: h(60), 3: h(90), 4: h(90) });
    expect(buildPots(state)).toEqual([
      { amount: h(120), eligible: [1, 2, 3, 4] },
      { amount: h(90), eligible: [2, 3, 4] },
      { amount: h(60), eligible: [3, 4] },
    ]);
    expect(buildPots(state).reduce((sum, pot) => sum + pot.amount, 0)).toBe(potTotal(state));
  });

  it('keeps folded players chips in the pots they paid into', () => {
    const state = play({ stacks: { 3: 10 }, script: '1:r3 2:f 3:r10! 4:f 5:f 6:f 1:c Qs 7d 2c' });
    expect(buildPots(state)).toEqual([{ amount: h(10 + 10 + 0.5 + 1), eligible: [1, 3] }]);
  });
});

describe('skip to seat', () => {
  it('folds the seats in between before any action', () => {
    const result = skipToSeat(start(), 4);
    expect(result.ok && result.actions).toEqual([
      { seat: 1, act: 'fold' },
      { seat: 2, act: 'fold' },
      { seat: 3, act: 'fold' },
    ]);
    expect(result.ok && result.state.toAct).toBe(4);
    expect(result.ok && result.state.folded).toEqual([1, 2, 3]);
  });

  it('works after a raise, folding the seats that face it', () => {
    const state = carryOn(start(), '1:f 2:f 3:f 4:r2.5');
    const result = skipToSeat(state, 6);
    expect(result.ok && result.actions).toEqual([{ seat: 5, act: 'fold' }]);
    const later = carryOn(start(), '1:r2.5');
    const skipped = skipToSeat(later, 6);
    expect(skipped.ok && skipped.actions.map((a) => a.seat)).toEqual([2, 3, 4, 5]);
  });

  it('checks the seats in between after the flop when there is no bet', () => {
    const flop = play({ script: '1:f 2:f 3:r3 4:c 5:f 6:f Qs 7d 2c' });
    expect(flop.pending).toEqual([3, 4]);
    const result = skipToSeat(flop, 4);
    expect(result.ok && result.actions).toEqual([{ seat: 3, act: 'check' }]);
    expect(result.ok && result.state.folded).not.toContain(3);
  });

  it('fails for a seat that is not later in the order', () => {
    expect(skipToSeat(start(), 1).ok).toBe(false);
    expect(skipToSeat(start(), 9).ok).toBe(false);
    const board = play({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c' });
    expect(skipToSeat(board, 6).ok).toBe(false);
  });

  it('leaves the state alone when it fails', () => {
    const state = start();
    const before = JSON.stringify(state);
    skipToSeat(state, 1);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('the example hands', () => {
  it('reproduces Hand A: hero loses 11.1 and ends the river with the figures of the plan', () => {
    const hand = makeHand({
      heroSeat: 4,
      heroCards: 'AhKd',
      script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:x 4:b1.8 6:c 5h 6:x 4:x 2d 6:b6.8 4:c',
      shown: [{ seat: 6, cards: null }],
      winners: [{ pot: 0, seats: [6] }],
    });
    const replay = replayHand(hand);
    expect(replay.error).toBeNull();
    expect(replay.steps).toHaveLength(16);
    const actionCount = replay.steps.filter((s) => s.kind === 'action').length;
    expect(actionCount).toBe(13);
    const flopStart = replay.states[replay.steps.findIndex((s) => s.kind === 'board' && s.street === 'flop') + 1];
    expect(potTotal(flopStart)).toBe(h(5.5));
    const beforeRiverBet = replay.states[replay.steps.findIndex((s, i) => s.kind === 'action' && s.street === 'river' && i > 0)];
    expect(potTotal(beforeRiverBet)).toBe(h(9.1));
    const afterBet = replay.states[replay.states.length - 2];
    expect(afterBet.bets[6]).toBe(h(6.8));
    expect(afterBet.stacks[4]).toBe(h(95.7));
    const results = computeResults(hand);
    const player = (seat: number) => results?.players.find((p) => p.seat === seat);
    expect(results?.resolved).toBe(true);
    expect(player(4)).toMatchObject({ invested: h(11.1), won: 0, net: -h(11.1) });
    expect(player(6)).toMatchObject({ invested: h(11.1), won: h(22.2 + 0.5), net: h(11.6) });
    expect(player(5)?.net).toBe(-h(0.5));
    const total = results?.players.reduce((sum, p) => sum + p.net, 0);
    expect(total).toBe(0);
  });

  it('reproduces Hand B: hero wins 9 and the flop bet is returned', () => {
    const hand = makeHand({ heroSeat: 4, heroCards: 'AsQs', script: '1:f 2:f 3:r2.5 4:r7.5 5:f 6:f 3:c Kh 8c 3d 3:x 4:b5.4 3:f' });
    const replay = replayHand(hand);
    expect(replay.error).toBeNull();
    const results = computeResults(hand);
    expect(results?.players.find((p) => p.seat === 4)?.net).toBe(h(9));
    expect(results?.players.find((p) => p.seat === 3)?.net).toBe(-h(7.5));
    expect(results?.players.find((p) => p.seat === 5)?.net).toBe(-h(0.5));
    expect(results?.players.find((p) => p.seat === 6)?.net).toBe(-h(1));
    const finalState = replay.states[replay.states.length - 1];
    expect(finalState.stacks[4]).toBe(h(100 - 7.5));
  });

  it('includes dead money in an all-in win: 101.5 big blinds, not 100', () => {
    const hand = makeHand({
      heroSeat: 3,
      heroCards: 'QsQd',
      script: '1:r3 2:f 3:r10 4:f 5:f 6:f 1:r100! 3:c! 2c 7d 9h Qc 3s',
      shown: [{ seat: 1, cards: 'AhKd' }],
    });
    // Seat 1 is under the gun here; seats 5 and 6 are the blinds.
    const results = computeResults(hand);
    expect(replayHand(hand).error).toBeNull();
    expect(results?.resolved).toBe(true);
    expect(results?.players.find((p) => p.seat === 3)?.net).toBe(h(100 + 0.5 + 1));
    expect(results?.players.find((p) => p.seat === 1)?.net).toBe(-h(100));
  });
});
