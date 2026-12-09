import { describe, expect, it } from 'vitest';
import type { Hand } from '@schema/hand.types';
import { applyStep, computeResults, editStep, removeLastSteps, replayHand, stateAfter, stepsOf, streetsOf, validateHand, type Step } from '../../src/lib/hands/replay';
import { potTotal } from '../../src/lib/hands/engine';
import { handA, handB, makeHand } from './helpers';

const h = (amount: number): number => Math.round(amount * 100);
const action = (street: Step['street'], seat: number, act: 'fold' | 'check' | 'call' | 'bet' | 'raise', to?: number): Step => ({
  kind: 'action',
  street,
  action: to === undefined ? { seat, act } : { seat, act, to },
});

describe('steps', () => {
  it('flattens streets into steps and back', () => {
    const hand = handA();
    const steps = stepsOf(hand.streets);
    expect(steps).toHaveLength(16);
    expect(steps[6]).toMatchObject({ kind: 'board', street: 'flop', cards: ['Qs', '7d', '2c'] });
    expect(streetsOf(steps)).toEqual(hand.streets);
  });

  it('derives the state at every step by replay', () => {
    const hand = handA();
    const replay = replayHand(hand);
    expect(replay.error).toBeNull();
    expect(replay.states).toHaveLength(17);
    expect(replay.states[0].toAct).toBe(1);
    expect(stateAfter(hand, 0)).toEqual(replay.states[0]);
    expect(stateAfter(hand, 9)).toEqual(replay.states[9]);
    expect(stateAfter(hand, 16)).toEqual(replay.states[16]);
    expect(stateAfter(hand, 17)).toBeNull();
  });

  it('shows the plan figures at the river step of Hand A', () => {
    const replay = replayHand(handA());
    const beforeBet = replay.states[14];
    expect(replay.steps[14]).toMatchObject({ kind: 'action', street: 'river', action: { seat: 6, act: 'bet' } });
    expect(potTotal(beforeBet)).toBe(h(9.1));
    const afterBet = replay.states[15];
    expect(afterBet.bets[6]).toBe(h(6.8));
    expect(afterBet.stacks[4]).toBe(h(95.7));
    expect(potTotal(afterBet)).toBe(h(15.9));
  });

  it('stops at the first step that cannot be applied and says which', () => {
    const hand = makeHand({ script: '1:f 2:f 3:f 4:f 5:f 6:c' });
    const replay = replayHand(hand);
    expect(replay.error).toEqual({ index: 5, reason: 'Seat 6 acts after the hand is over, preflop' });
    expect(replay.states).toHaveLength(6);
  });

  it('reports a setup the engine cannot deal', () => {
    const replay = replayHand({ ...handA(), button: 9 });
    expect(replay.error?.index).toBe(-1);
    expect(replay.states).toEqual([]);
  });

  it('rejects an action on a street the hand has not reached', () => {
    const state = replayHand(makeHand({})).states[0];
    const result = applyStep(state, action('flop', 1, 'check'));
    expect(result.ok).toBe(false);
  });
});

describe('editing an earlier action', () => {
  it('keeps the later actions that still fit', () => {
    const result = editStep(handA(), 3, action('preflop', 4, 'raise', 3));
    expect(result.ok && result.dropped).toEqual([]);
    expect(result.ok && validateHand(result.hand).ok).toBe(true);
    const hand = result.ok ? result.hand : null;
    expect(hand?.streets[0].actions[3]).toEqual({ seat: 4, act: 'raise', to: 3 });
    const replay = hand && replayHand(hand);
    expect(replay && potTotal(replay.states[7])).toBe(h(3 + 3 + 0.5));
  });

  it('drops later actions that no longer fit and reports each one', () => {
    const result = editStep(handB(), 2, action('preflop', 3, 'fold'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.dropped.map((d) => d.index)).toEqual([6, 7, 8, 9, 10]);
    expect(result.dropped[0]).toMatchObject({ step: { kind: 'action', action: { seat: 3, act: 'call' } }, reason: 'Seat 3 acts after the hand is over, preflop' });
    expect(result.dropped[1].step.kind).toBe('board');
    expect(result.hand.streets).toHaveLength(1);
    expect(result.hand.streets[0].actions).toHaveLength(6);
    expect(result.state.phase).toBe('ended');
    expect(validateHand({ ...result.hand, status: 'complete' }).ok).toBe(true);
  });

  it('drops an action that is no longer legal and keeps a later one that is', () => {
    const hand = makeHand({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:b2 4:r4 6:r8 4:c' });
    expect(validateHand({ ...hand, status: 'ends-early' }).ok).toBe(true);
    const flopBet = stepsOf(hand.streets).findIndex((s) => s.kind === 'action' && s.street === 'flop');
    const result = editStep(
      { ...hand, status: 'ends-early', actionNotes: [{ street: 'flop', index: 3, text: 'on the last call' }, { street: 'flop', index: 1, text: 'on the raise' }] },
      flopBet,
      action('flop', 6, 'bet', 3),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.dropped.map((d) => d.step.kind === 'action' && d.step.action.act)).toEqual(['raise', 'raise']);
    expect(result.dropped[0].reason).toBe('Seat 4 raises less than the minimum, flop');
    expect(result.hand.streets[1].actions.map((a) => a.act)).toEqual(['bet', 'call']);
    expect(result.hand.actionNotes).toEqual([{ street: 'flop', index: 1, text: 'on the last call' }]);
  });

  it('can change a board card, dropping what the new card makes impossible', () => {
    const result = editStep(handA(), 6, { kind: 'board', street: 'flop', cards: ['Qs', '7d', '5h'] });
    expect(result.ok && result.dropped.map((d) => d.index)).toEqual([10, 11, 12, 13, 14, 15]);
  });

  it('fails without changing anything when the new step is not legal', () => {
    const hand = handA();
    const before = JSON.stringify(hand);
    const result = editStep(hand, 3, action('preflop', 4, 'check'));
    expect(result).toEqual({ ok: false, reason: 'Seat 4 checks while facing a bet, preflop' });
    expect(JSON.stringify(hand)).toBe(before);
    expect(editStep(hand, 99, action('preflop', 1, 'fold')).ok).toBe(false);
    expect(editStep(hand, -1, action('preflop', 1, 'fold')).ok).toBe(false);
    expect(editStep(hand, 1.5, action('preflop', 1, 'fold')).ok).toBe(false);
  });

  it('does not change the hand it was given', () => {
    const hand = handB();
    const before = JSON.stringify(hand);
    editStep(hand, 2, action('preflop', 3, 'fold'));
    expect(JSON.stringify(hand)).toBe(before);
  });
});

describe('undo', () => {
  it('removes the last step, and its action note', () => {
    const hand: Hand = { ...handA(), actionNotes: [{ street: 'river', index: 0, text: 'note' }, { street: 'flop', index: 1, text: 'kept' }] };
    const one = removeLastSteps(hand);
    expect(stepsOf(one.streets)).toHaveLength(15);
    expect(one.actionNotes.map((n) => n.text)).toEqual(['note', 'kept']);
    const two = removeLastSteps(hand, 2);
    expect(two.actionNotes.map((n) => n.text)).toEqual(['kept']);
    expect(two.streets[3].actions).toEqual([]);
  });

  it('clears the showdown, goes back to the setup, and never goes below it', () => {
    const empty = removeLastSteps(handA(), 100);
    expect(empty.streets).toEqual([]);
    expect(empty.showdown).toEqual({ shown: [], winners: [] });
    expect(removeLastSteps(empty).streets).toEqual([]);
  });

  it('gives a hand that replays at every depth', () => {
    for (let count = 0; count <= 16; count++) {
      expect(replayHand(removeLastSteps(handA(), count)).error).toBeNull();
    }
  });
});

describe('showdown and results', () => {
  const tied = (): Hand =>
    makeHand({
      script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:x 4:b1.8 6:c 5h 6:x 4:x 3d 6:b6.8 4:c',
      seatCards: { 4: 'AhKd', 6: 'AcKs' },
      heroSeat: 4,
      heroCards: 'AhKd',
    });

  it('splits a pot between equal hands, and checks that no stored winner contradicts it', () => {
    const hand = tied();
    expect(validateHand(hand).ok).toBe(true);
    const results = computeResults(hand);
    expect(results?.pots).toHaveLength(1);
    expect(results?.pots[0].derived).toEqual([4, 6]);
    expect(results?.players.find((p) => p.seat === 4)?.net).toBe(h(0.25));
    expect(results?.players.find((p) => p.seat === 6)?.net).toBe(h(0.25));
    expect(results?.players.find((p) => p.seat === 5)?.net).toBe(-h(0.5));
    const wrong = { ...hand, showdown: { shown: [], winners: [{ pot: 0, seats: [4] }] } };
    expect(validateHand(wrong).ok).toBe(false);
  });

  it('works out the winner from the cards when every hand is known, with no stored winner', () => {
    const hand = makeHand({
      script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:x 4:b1.8 6:c 5h 6:x 4:x 2d 6:b6.8 4:c',
      heroSeat: 4,
      heroCards: 'AhKd',
      shown: [{ seat: 6, cards: 'Qc9c' }],
    });
    expect(validateHand(hand).ok).toBe(true);
    const results = computeResults(hand);
    expect(results?.pots[0]).toMatchObject({ derived: [6], stored: null, winners: [6] });
    expect(results?.players.find((p) => p.seat === 4)?.net).toBe(-h(11.1));
  });

  it('gives the odd hundredth to the winner nearest after the button', () => {
    const hand = makeHand({
      seats: [1, 2, 3],
      button: 1,
      smallBlind: 0.01,
      bigBlind: 0.02,
      script: '1:c 2:f 3:x Qs 7d 2c 3:x 1:x 5h 3:x 1:x 3d 3:x 1:x',
      seatCards: { 1: 'AhKd', 3: 'AcKs' },
    });
    expect(validateHand(hand).ok).toBe(true);
    const results = computeResults(hand);
    expect(results?.pots[0].amount).toBe(5);
    expect(results?.players.find((p) => p.seat === 3)?.won).toBe(3);
    expect(results?.players.find((p) => p.seat === 1)?.won).toBe(2);
    expect(results?.players.reduce((sum, p) => sum + p.net, 0)).toBe(0);
  });

  it('gives the odd hundredth by seat order from the button, not by seat number', () => {
    // Button on seat 3, so seat 1 is first after it and gets the odd hundredth over seat 2.
    const hand = makeHand({
      seats: [1, 2, 3],
      button: 3,
      smallBlind: 0.01,
      bigBlind: 0.02,
      ante: { type: 'every', amount: 0.01 },
      script: '3:f 1:c 2:x Qs 7d 2c 1:x 2:x 5h 1:x 2:x 3d 1:x 2:x',
      seatCards: { 1: 'AhKd', 2: 'AcKs' },
    });
    expect(validateHand(hand).ok).toBe(true);
    const results = computeResults(hand);
    expect(results?.pots[0].amount).toBe(7);
    expect(results?.players.find((p) => p.seat === 1)?.won).toBe(4);
    expect(results?.players.find((p) => p.seat === 2)?.won).toBe(3);
  });

  // A mucked hand is dead: it cannot win, even when the record knows it was the best.
  it('does not award a pot to a seat that mucked', () => {
    const hand = makeHand({
      script: '1:f 2:f 3:f 4:r2.5 5:f 6:c Qs 7d 2c 6:x 4:b1.8 6:c 5h 6:x 4:x 2d 6:b6.8 4:c',
      heroSeat: 4,
      heroCards: 'AhKd',
      shown: [
        { seat: 6, cards: '9c8c' },
        { seat: 4, cards: null, mucked: true },
      ],
    });
    expect(validateHand(hand).ok).toBe(true);
    const results = computeResults(hand);
    expect(results?.pots[0].winners).toEqual([6]);
    expect(results?.players.find((p) => p.seat === 4)?.net).toBe(-h(11.1));
  });

  it('needs the winners of a showdown with unknown cards, and reports it as not resolved', () => {
    const open = { ...handA(), showdown: { shown: [], winners: [] } };
    expect(computeResults(open)?.resolved).toBe(false);
    expect(validateHand({ ...open, status: 'ends-early' }).ok).toBe(true);
    expect(validateHand(open).ok).toBe(false);
  });

  it('is null until betting has ended', () => {
    expect(computeResults(removeLastSteps(handA(), 3))).toBeNull();
    expect(computeResults(makeHand({}))).toBeNull();
  });

  it('awards each side pot to its own winner', () => {
    const hand = makeHand({
      seats: [1, 2, 3, 4],
      button: 1,
      stacks: { 1: 30, 2: 60, 3: 100, 4: 100 },
      script: '4:r100! 1:c! 2:c! 3:f 2c 7d 9h Js 3s',
      seatCards: { 1: 'AhAd', 2: 'KhKd', 4: 'QhQd' },
    });
    expect(validateHand(hand).ok).toBe(true);
    const results = computeResults(hand);
    expect(results?.pots.map((p) => p.winners)).toEqual([[1], [2]]);
    expect(results?.players.map((p) => [p.seat, p.net])).toEqual([
      [1, h(61)],
      [2, 0],
      [3, -h(1)],
      [4, -h(60)],
    ]);
  });

  it('lets an all-in run-out end with the board left unfinished and the winners stored', () => {
    const base = makeHand({ stacks: 20, script: '1:r20! 2:f 3:f 4:f 5:f 6:c!', status: 'complete' });
    expect(replayHand(base).states.at(-1)?.phase).toBe('board');
    expect(validateHand(base).ok).toBe(false);
    const stored = { ...base, showdown: { shown: [], winners: [{ pot: 0, seats: [1] }] } };
    expect(validateHand(stored).ok).toBe(true);
    const net = computeResults(stored)?.players;
    expect(net?.find((p) => p.seat === 1)?.net).toBe(h(20 + 0.5));
  });

  it('keeps chips whole: nets add to zero in every example', () => {
    for (const hand of [handA(), handB(), makeHand({ script: '1:f 2:f 3:f 4:f 5:f' })]) {
      const results = computeResults(hand);
      expect(results?.players.reduce((sum, p) => sum + p.net, 0)).toBe(0);
    }
  });
});

describe('validateHand', () => {
  it('accepts both example hands', () => {
    expect(validateHand(handA()).ok).toBe(true);
    expect(validateHand(handB()).ok).toBe(true);
  });

  it('names the step of the first problem', () => {
    const hand = makeHand({ script: '1:f 2:f 3:f 4:r2.5 5:f 6:c' });
    const bad = { ...hand, streets: [{ street: 'preflop' as const, actions: [...hand.streets[0].actions, { seat: 6, act: 'check' as const }] }] };
    const result = validateHand(bad);
    expect(result).toMatchObject({ ok: false, index: 6 });
  });

  it('refuses showdown details from a seat that folded or sits out', () => {
    const open = { ...handA(), showdown: { shown: [{ seat: 5, cards: null, mucked: false }], winners: [] } };
    expect(validateHand({ ...open, status: 'ends-early' }).ok).toBe(false);
    const twice = { ...handA(), showdown: { shown: [{ seat: 6, cards: null, mucked: false }, { seat: 6, cards: null, mucked: true }], winners: [{ pot: 0, seats: [6] }] } };
    expect(validateHand(twice).ok).toBe(false);
  });

  it('refuses cards given twice for a seat', () => {
    const hand = { ...handA(), showdown: { shown: [{ seat: 4, cards: ['9c', '9d'] as [string, string], mucked: false }], winners: [{ pot: 0, seats: [6] }] } };
    expect(validateHand(hand)).toMatchObject({ ok: false, reason: 'Seat 4 has its cards given twice' });
  });

  it('refuses a hand that names a card twice', () => {
    expect(validateHand({ ...handA(), seats: handA().seats.map((s) => (s.seat === 6 ? { ...s, cards: ['Ah', '2s'] as [string, string] } : s)) })).toMatchObject({ ok: false, reason: 'The card Ah appears twice' });
  });
});
