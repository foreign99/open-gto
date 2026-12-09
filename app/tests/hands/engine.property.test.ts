import { describe, expect, it } from 'vitest';
import type { Hand, HandAction, HandSeat } from '@schema/hand.types';
import { DECK } from '../../src/lib/cards';
import {
  activeSeats,
  applyAction,
  cardsDue,
  createHand,
  dealBoard,
  legalActions,
  liveSeats,
  skipToSeat,
  type HandState,
} from '../../src/lib/hands/engine';
import { fromHundredths } from '../../src/lib/hands/money';
import { handToJson, parseHand } from '../../src/lib/hands/parse';
import { buildPots } from '../../src/lib/hands/pots';
import { computeResults, editStep, replayHand, stepsOf, streetsOf, validateHand, type Step } from '../../src/lib/hands/replay';
import { makeHand } from './helpers';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;
const pick = <T>(random: Random, items: readonly T[]): T => items[Math.floor(random() * items.length)];
const between = (random: Random, low: number, high: number): number => low + Math.floor(random() * (high - low + 1));

function shuffled<T>(random: Random, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface Game {
  hand: Hand;
  steps: Step[];
  finished: boolean;
}

function randomSetup(random: Random): Hand {
  const players = between(random, 2, 9);
  const seats = shuffled(random, [1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, players).sort((a, b) => a - b);
  const deck = shuffled(random, DECK);
  const stackFor = (): number => fromHundredths(Math.round(pick(random, [0.5, 1.5, 3, 12.25, 40, 100, 100, 250]) * 100) + (random() < 0.3 ? between(random, 0, 99) : 0));
  const hand = makeHand({
    tableSize: 9,
    seats,
    button: pick(random, seats),
    stacks: Object.fromEntries(seats.map((s) => [s, stackFor()])),
    ante: pick(random, [{ type: 'none' as const, amount: 0 }, { type: 'every' as const, amount: 0.1 }, { type: 'bb' as const, amount: 1 }]),
    straddle: players >= 3 && random() < 0.3 ? 2 : null,
    smallBlind: pick(random, [0.5, 0.25, 1]),
    bigBlind: 1,
  });
  const known = random() < 0.5;
  const seatsWithCards: HandSeat[] = hand.seats.map((seat, i) => {
    const cards: [string, string] | null = known || random() < 0.4 ? [deck[i * 2], deck[i * 2 + 1]] : null;
    return { ...seat, cards };
  });
  return { ...hand, seats: seatsWithCards };
}

function chooseAction(random: Random, state: HandState): HandAction {
  const legal = legalActions(state);
  if (!legal) throw new Error('no legal actions');
  const roll = random();
  const { aggressive } = legal;
  if (aggressive && roll < 0.35) {
    const { minTo, maxTo } = aggressive;
    const to = pick(random, [minTo, maxTo, between(random, minTo, maxTo), between(random, minTo, Math.min(maxTo, minTo * 3))]);
    return { seat: legal.seat, act: aggressive.kind, to: fromHundredths(to), ...(to === maxTo ? { allIn: true as const } : {}) };
  }
  if (legal.actions.includes('fold') && roll < 0.55) return { seat: legal.seat, act: 'fold' };
  const act = legal.actions.includes('check') ? 'check' : 'call';
  return { seat: legal.seat, act, ...(act === 'call' && legal.callIsAllIn ? { allIn: true as const } : {}) };
}

function totalChips(state: HandState): number {
  return state.seats.reduce((sum, seat) => sum + state.stacks[seat] + state.invested[seat], 0);
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function checkInvariants(state: HandState, total: number): void {
  assert(totalChips(state) === total, 'chips were created or lost');
  for (const seat of state.seats) {
    const { stacks, bets, invested } = state;
    assert(Number.isInteger(stacks[seat]) && Number.isInteger(invested[seat]) && Number.isInteger(bets[seat]), 'an amount is not whole');
    assert(stacks[seat] >= 0 && bets[seat] >= 0 && bets[seat] <= invested[seat], `seat ${seat} has impossible amounts`);
  }
  const legal = legalActions(state);
  if (state.phase === 'betting') {
    assert(legal !== null && legal.actions.length > 0, 'no legal action while a seat is to act');
    assert(state.toAct === state.pending[0] && activeSeats(state).includes(state.toAct as number), 'the seat to act is wrong');
    assert((legal?.callAmount ?? 0) <= (legal?.stack ?? 0), 'a call costs more than the stack');
    assert(!legal?.aggressive || legal.aggressive.minTo <= legal.aggressive.maxTo, 'minimum raise above the maximum');
  } else {
    assert(legal === null && state.toAct === null, 'someone is to act with no betting open');
  }
  assert(state.phase !== 'ended' || liveSeats(state).length === 1, 'the hand ended with more than one player');
}

/** Plays a random hand through the engine, checking the invariants after every step. */
function playRandomHand(seed: number): Game {
  const random = mulberry32(seed);
  const setup = randomSetup(random);
  const dealt = createHand(setup);
  if (!dealt.ok) throw new Error(dealt.reason);
  let state = dealt.state;
  const total = totalChips(state);
  checkInvariants(state, total);
  const steps: Step[] = [];
  const used = new Set<string>(setup.seats.flatMap((s) => s.cards ?? []));
  const stopEarly = random() < 0.15;
  while ((state.phase === 'betting' || state.phase === 'board') && !(stopEarly && steps.length >= 4)) {
    if (state.phase === 'betting') {
      const action = chooseAction(random, state);
      const next = applyAction(state, action);
      if (!next.ok) throw new Error(`seed ${seed}: ${next.reason}`);
      steps.push({ kind: 'action', street: state.street, action });
      state = next.state;
    } else {
      const due = cardsDue(state);
      if (!due) throw new Error('board phase with no cards due');
      const cards = shuffled(random, DECK.filter((c) => !used.has(c))).slice(0, due.count);
      cards.forEach((c) => used.add(c));
      const next = dealBoard(state, cards);
      if (!next.ok) throw new Error(`seed ${seed}: ${next.reason}`);
      steps.push({ kind: 'board', street: due.street, cards });
      state = next.state;
    }
    checkInvariants(state, total);
  }
  const finished = state.phase === 'showdown' || state.phase === 'ended';
  return { hand: { ...setup, streets: streetsOf(steps), status: finished ? 'complete' : 'ends-early' }, steps, finished };
}

/** Adds stored winners for every pot the cards cannot decide. */
function withStoredWinners(random: Random, hand: Hand): Hand {
  const results = computeResults(hand);
  if (!results) return hand;
  const winners = results.pots.flatMap((pot, index) => (pot.derived ? [] : [{ pot: index, seats: pick(random, [[pot.eligible[0]], pot.eligible]) }]));
  return { ...hand, showdown: { shown: [], winners } };
}

const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

describe('random hands through the engine', () => {
  it('conserves chips and keeps the legal action list non-empty at every step', () => {
    for (const seed of SEEDS) playRandomHand(seed);
  });

  it('reaches every phase across the seeds, so the checks above mean something', () => {
    const phases = new Set<string>();
    const features = { allIn: false, sidePot: false, straddle: false, ante: false, skipped: false };
    for (const seed of SEEDS) {
      const { hand } = playRandomHand(seed);
      const replay = replayHand(hand);
      const last = replay.states[replay.states.length - 1];
      phases.add(last.phase);
      features.allIn ||= last.allIn.length > 0;
      features.sidePot ||= last.phase !== 'betting' && buildPots(last).length > 1;
      features.straddle ||= hand.game.straddle !== null;
      features.ante ||= hand.game.ante.type !== 'none';
    }
    expect([...phases].sort()).toEqual(['betting', 'board', 'ended', 'showdown']);
    expect(features).toMatchObject({ allIn: true, sidePot: true, straddle: true, ante: true });
  });

  it('replays every valid record without throwing and reaches the same state', () => {
    for (const seed of SEEDS) {
      const { hand, steps } = playRandomHand(seed);
      const replay = replayHand(hand);
      expect(replay.error).toBeNull();
      expect(replay.states).toHaveLength(steps.length + 1);
      expect(stepsOf(hand.streets)).toEqual(steps);
    }
  });

  it('validates a finished hand once winners are stored where the cards cannot decide, and settles to zero', () => {
    for (const seed of SEEDS) {
      const { hand, finished } = playRandomHand(seed);
      const complete = withStoredWinners(mulberry32(seed + 9000), hand);
      const verdict = validateHand(complete);
      if (!verdict.ok) throw new Error(`seed ${seed}: ${verdict.reason}`);
      if (!finished) continue;
      const results = computeResults(complete);
      expect(results?.resolved).toBe(true);
      expect(results?.players.reduce((sum, p) => sum + p.net, 0)).toBe(0);
      expect(results?.players.reduce((sum, p) => sum + p.won, 0)).toBe(results?.pots.reduce((sum, p) => sum + p.amount, 0));
      for (const pot of results?.pots ?? []) expect(pot.winners?.every((w) => pot.eligible.includes(w))).toBe(true);
    }
  });

  it('passes through parseHand and back as the same hand', () => {
    for (const seed of SEEDS.slice(0, 150)) {
      const { hand } = playRandomHand(seed);
      const complete = withStoredWinners(mulberry32(seed), hand);
      const result = parseHand(JSON.parse(JSON.stringify(handToJson(complete))));
      if (!result.ok) throw new Error(`seed ${seed}: ${result.reason}`);
      expect(result.hand.streets).toEqual(complete.streets);
      expect(result.hand.showdown).toEqual(complete.showdown);
    }
  });

  it('never throws on a record that was shuffled, truncated or had an action changed', () => {
    for (const seed of SEEDS) {
      const random = mulberry32(seed * 7);
      const { steps, hand } = playRandomHand(seed);
      const actions = steps.filter((s) => s.kind === 'action');
      if (actions.length === 0) continue;
      const cases = [
        shuffled(random, steps),
        steps.slice(0, between(random, 0, steps.length)),
        steps.map((s) => (s.kind === 'action' && random() < 0.2 ? { ...s, action: { ...s.action, act: pick(random, ['fold', 'check', 'call', 'bet', 'raise'] as const) } } : s)),
        steps.map((s) => (s.kind === 'action' && random() < 0.2 ? { ...s, action: { ...s.action, seat: between(random, 1, 9), to: pick(random, [0, -5, 1e12, NaN, 0.001, 7]) } } : s)),
      ];
      for (const mutated of cases) {
        const replay = replayHand({ ...hand, streets: streetsOf(mutated) });
        expect(replay.states.length).toBeGreaterThanOrEqual(0);
        if (!replay.error) expect(replay.states).toHaveLength(mutated.length + 1);
      }
    }
  });
});

describe('editing and skipping on random hands', () => {
  it('keeps a valid hand after replacing any action with another legal one', () => {
    for (const seed of SEEDS) {
      const random = mulberry32(seed * 13);
      const { hand, steps } = playRandomHand(seed);
      const indexes = steps.flatMap((s, i) => (s.kind === 'action' ? [i] : []));
      if (indexes.length === 0) continue;
      const index = pick(random, indexes);
      const before = replayHand({ ...hand, streets: streetsOf(steps.slice(0, index)) }).states[index];
      const replacement = chooseAction(random, before);
      const result = editStep({ ...hand, status: 'ends-early' }, index, { kind: 'action', street: before.street, action: replacement });
      if (!result.ok) throw new Error(`seed ${seed}: ${result.reason}`);
      const verdict = validateHand({ ...result.hand, status: 'ends-early', showdown: { shown: [], winners: [] } });
      if (!verdict.ok) throw new Error(`seed ${seed}: ${verdict.reason}`);
      expect(stepsOf(result.hand.streets).length + result.dropped.length).toBe(steps.length);
    }
  });

  it('skips to any later seat and lands on it with chips conserved', () => {
    for (const seed of SEEDS) {
      const random = mulberry32(seed * 17);
      const setup = randomSetup(random);
      const dealt = createHand(setup);
      if (!dealt.ok) continue;
      let state = dealt.state;
      for (let guard = 0; guard < 6 && state.phase === 'betting'; guard++) {
        const later = state.pending.slice(1);
        if (later.length > 0) {
          const target = pick(random, later);
          const skipped = skipToSeat(state, target);
          if (!skipped.ok) throw new Error(`seed ${seed}: ${skipped.reason}`);
          expect(skipped.state.toAct === target || skipped.state.phase !== 'betting').toBe(true);
          expect(totalChips(skipped.state)).toBe(totalChips(state));
        }
        const next = applyAction(state, chooseAction(random, state));
        if (!next.ok) throw new Error(next.reason);
        state = next.state;
      }
    }
  });
});
