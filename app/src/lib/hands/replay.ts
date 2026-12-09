import type { ActionNote, Hand, HandAction, HandSetup, HandStreet, HoleCards, Street } from '@schema/hand.types';
import { applyAction, cardsDue, createHand, dealBoard, fail, type Failure, type HandState } from './engine';
import { settle, type Settlement } from './pots';

/**
 * Replay: the state at any point of a hand is derived by replaying the record from the
 * setup, one step at a time. A step is one action or one board deal.
 */

export type Step =
  | { kind: 'action'; street: Street; action: HandAction }
  | { kind: 'board'; street: Street; cards: readonly string[] };

export interface ReplayError {
  /** Index of the step that could not be applied, or -1 when the setup itself is not playable. */
  index: number;
  reason: string;
}

export interface Replay {
  steps: Step[];
  /** `states[0]` is the hand as dealt; `states[i + 1]` is the state after `steps[i]`. Stops before a bad step. */
  states: HandState[];
  error: ReplayError | null;
}

type Playable = HandSetup & Pick<Hand, 'streets'>;

/** The record's streets as one flat list of steps: a street's cards, then its actions. */
export function stepsOf(streets: readonly HandStreet[]): Step[] {
  return streets.flatMap((entry) => {
    const board: Step[] = entry.cards ? [{ kind: 'board', street: entry.street, cards: entry.cards }] : [];
    const actions: Step[] = entry.actions.map((action) => ({ kind: 'action', street: entry.street, action }));
    return [...board, ...actions];
  });
}

/** The inverse of `stepsOf`: groups consecutive steps of one street into the record's streets. */
export function streetsOf(steps: readonly Step[]): HandStreet[] {
  const streets: { street: Street; cards?: readonly string[]; actions: HandAction[] }[] = [];
  for (const step of steps) {
    let entry = streets[streets.length - 1];
    if (!entry || entry.street !== step.street) {
      entry = { street: step.street, actions: [] };
      streets.push(entry);
    }
    if (step.kind === 'board') entry.cards = step.cards;
    else entry.actions.push(step.action);
  }
  return streets;
}

/** Applies one step to a state. An action must belong to the street the engine is on, and cards to the street that is due. */
export function applyStep(state: HandState, step: Step): { ok: true; state: HandState } | Failure {
  if (step.kind === 'board') {
    const due = cardsDue(state);
    if (due && due.street !== step.street) return fail(`The ${step.street} cards arrive before the ${due.street}`);
    return dealBoard(state, step.cards);
  }
  if (step.street !== state.street) {
    return fail(`Seat ${step.action.seat} acts on the ${step.street} but the hand is on the ${state.street}`);
  }
  return applyAction(state, step.action);
}

/** Replays every step of a hand. Never throws. */
export function replayHand(hand: Playable): Replay {
  const steps = stepsOf(hand.streets);
  const dealt = createHand(hand);
  if (!dealt.ok) return { steps, states: [], error: { index: -1, reason: dealt.reason } };
  const states: HandState[] = [dealt.state];
  for (let index = 0; index < steps.length; index++) {
    const next = applyStep(states[index], steps[index]);
    if (!next.ok) return { steps, states, error: { index, reason: next.reason } };
    states.push(next.state);
  }
  return { steps, states, error: null };
}

/** The state after the first `count` steps, or null when the record does not replay that far. */
export function stateAfter(hand: Playable, count: number): HandState | null {
  const { states } = replayHand({ ...hand, streets: streetsOf(stepsOf(hand.streets).slice(0, count)) });
  return states.length === count + 1 ? states[count] : null;
}

// ---------------------------------------------------------------- editing

export interface DroppedStep {
  /** Index of the step in the record before the edit. */
  index: number;
  step: Step;
  reason: string;
}

export type EditResult = { ok: true; hand: Hand; dropped: DroppedStep[]; state: HandState } | Failure;

function noteKey(street: Street, index: number): string {
  return `${street}#${index}`;
}

/** Position of each action step inside its street, keyed like an action note. */
function actionPositions(steps: readonly Step[]): Map<string, number> {
  const counts = new Map<Street, number>();
  const positions = new Map<string, number>();
  steps.forEach((step, stepIndex) => {
    if (step.kind !== 'action') return;
    const index = counts.get(step.street) ?? 0;
    counts.set(step.street, index + 1);
    positions.set(noteKey(step.street, index), stepIndex);
  });
  return positions;
}

/** Moves each action note to its action's new place, and drops notes whose action is gone. */
function remapNotes(notes: readonly ActionNote[], before: readonly Step[], after: readonly Step[], newIndexOf: ReadonlyMap<number, number>): ActionNote[] {
  const oldPositions = actionPositions(before);
  const newKeyOf = new Map<number, string>();
  actionPositions(after).forEach((stepIndex, key) => newKeyOf.set(stepIndex, key));
  const result: ActionNote[] = [];
  for (const note of notes) {
    const oldStep = oldPositions.get(noteKey(note.street, note.index));
    const newStep = oldStep === undefined ? undefined : newIndexOf.get(oldStep);
    const key = newStep === undefined ? undefined : newKeyOf.get(newStep);
    if (!key) continue;
    const [, index] = key.split('#');
    result.push({ ...note, index: Number(index) });
  }
  return result;
}

function withSteps(hand: Hand, steps: readonly Step[], newIndexOf: ReadonlyMap<number, number>): Hand {
  const before = stepsOf(hand.streets);
  return { ...hand, streets: streetsOf(steps), actionNotes: remapNotes(hand.actionNotes, before, steps, newIndexOf) };
}

/**
 * Replaces one step and replays the rest. Later steps that are still legal are kept; the
 * others are dropped and reported in `dropped`, in the order they were. Fails, changing
 * nothing, when the new step is not legal where it is. Showdown data is kept as it was; the
 * caller validates the result (`validateHand`) before saving.
 */
export function editStep(hand: Hand, index: number, replacement: Step): EditResult {
  const steps = stepsOf(hand.streets);
  if (!Number.isInteger(index) || index < 0 || index >= steps.length) return fail('There is no such step to change');
  const head = replayHand({ ...hand, streets: streetsOf(steps.slice(0, index)) });
  if (head.error) return fail(head.error.reason);
  const first = applyStep(head.states[index], replacement);
  if (!first.ok) return first;
  let state = first.state;
  const kept: Step[] = [...steps.slice(0, index), replacement];
  const newIndexOf = new Map<number, number>(kept.map((_, i) => [i, i]));
  const dropped: DroppedStep[] = [];
  for (let i = index + 1; i < steps.length; i++) {
    const next = applyStep(state, steps[i]);
    if (!next.ok) {
      dropped.push({ index: i, step: steps[i], reason: next.reason });
      continue;
    }
    state = next.state;
    newIndexOf.set(i, kept.length);
    kept.push(steps[i]);
  }
  return { ok: true, hand: withSteps(hand, kept, newIndexOf), dropped, state };
}

/** Undo: the hand without its last `count` steps (default one). Showdown data is cleared. */
export function removeLastSteps(hand: Hand, count = 1): Hand {
  const steps = stepsOf(hand.streets);
  const kept = steps.slice(0, Math.max(0, steps.length - count));
  const newIndexOf = new Map<number, number>(kept.map((_, i) => [i, i]));
  return { ...withSteps(hand, kept, newIndexOf), showdown: { shown: [], winners: [] } };
}

// ---------------------------------------------------------------- validation and results

/** Every card the record names, in a fixed order: seat cards, shown cards, board. */
export function collectCards(hand: Pick<Hand, 'seats' | 'streets' | 'showdown'>): string[] {
  return [
    ...hand.seats.flatMap((s) => s.cards ?? []),
    ...hand.showdown.shown.flatMap((s) => s.cards ?? []),
    ...hand.streets.flatMap((s) => s.cards ?? []),
  ];
}

/** Every known hole card by seat: from the seats, and from cards shown at showdown. */
export function knownHoleCards(hand: Pick<Hand, 'seats' | 'showdown'>): Record<number, HoleCards> {
  const known: Record<number, HoleCards> = {};
  hand.showdown.shown.forEach((shown) => {
    if (shown.cards) known[shown.seat] = shown.cards;
  });
  hand.seats.forEach((seat) => {
    if (seat.cards) known[seat.seat] = seat.cards;
  });
  return known;
}

/** Seats that mucked at the showdown. */
export function muckedSeats(hand: Pick<Hand, 'showdown'>): number[] {
  return hand.showdown.shown.filter((shown) => shown.mucked).map((shown) => shown.seat);
}

/** A sentence naming the first card that appears twice in the record, or null. */
export function findRepeatedCard(hand: Hand): string | null {
  const seen = new Set<string>();
  for (const card of collectCards(hand)) {
    if (seen.has(card)) return `The card ${card} appears twice`;
    seen.add(card);
  }
  return null;
}

function checkEnd(hand: Hand, state: HandState): string | null {
  if (hand.status !== 'complete') return null;
  if (state.phase === 'betting') return `The hand is marked complete but seat ${state.toAct} is still to act`;
  if (state.phase === 'board' && !state.runout) return 'The hand is marked complete but the board is not dealt';
  return null;
}

function checkShowdown(hand: Hand, state: HandState, settlement: Settlement | null): string | null {
  const { shown, winners } = hand.showdown;
  if (!settlement || state.phase === 'ended') {
    return shown.length || winners.length ? 'Showdown details are given for a hand that did not reach a showdown' : null;
  }
  const live = state.seats.filter((seat) => !state.folded.includes(seat));
  const shownSeats = new Set<number>();
  for (const entry of shown) {
    const owner = hand.seats.find((seat) => seat.seat === entry.seat);
    if (!live.includes(entry.seat) || shownSeats.has(entry.seat)) return `Seat ${entry.seat} cannot show cards at the showdown`;
    if (entry.cards && owner?.cards) return `Seat ${entry.seat} has its cards given twice`;
    shownSeats.add(entry.seat);
  }
  return checkWinners(hand, settlement);
}

function checkWinners(hand: Hand, settlement: Settlement): string | null {
  const seen = new Set<number>();
  for (const entry of hand.showdown.winners) {
    const pot = settlement.pots[entry.pot];
    const unique = new Set(entry.seats).size === entry.seats.length;
    if (!pot || seen.has(entry.pot) || entry.seats.length === 0 || !unique) return `The winners for pot ${entry.pot} are not valid`;
    if (!entry.seats.every((seat) => pot.eligible.includes(seat))) return `A winner of pot ${entry.pot} is not in that pot`;
    seen.add(entry.pot);
  }
  for (const [index, pot] of settlement.pots.entries()) {
    const differs = pot.derived && pot.stored && [...pot.derived].sort().join() !== [...pot.stored].sort().join();
    if (differs) return `The stored winners of pot ${index} do not match the cards`;
  }
  if (hand.status === 'complete' && !settlement.resolved) return 'The hand is marked complete but a pot has no winner';
  return null;
}

export interface Validated {
  state: HandState;
  replay: Replay;
  /** Null until the hand reaches the end of betting. */
  settlement: Settlement | null;
}

export type ValidationResult = ({ ok: true } & Validated) | (Failure & { index: number });

/**
 * Checks a whole record by replaying it: every action legal and in turn, cards not repeated,
 * the status honest (a complete hand reaches its end), showdown data consistent with the
 * pots and the cards. The first problem is returned as a plain sentence.
 */
export function validateHand(hand: Hand): ValidationResult {
  const duplicate = findRepeatedCard(hand);
  if (duplicate) return { ok: false, reason: duplicate, index: -1 };
  const replay = replayHand(hand);
  if (replay.error) return { ok: false, reason: replay.error.reason, index: replay.error.index };
  const state = replay.states[replay.states.length - 1];
  const settlement = settle(state, knownHoleCards(hand), hand.showdown.winners, muckedSeats(hand));
  const problem = checkEnd(hand, state) ?? checkShowdown(hand, state, settlement);
  if (problem) return { ok: false, reason: problem, index: replay.steps.length };
  return { ok: true, state, replay, settlement };
}

/**
 * Results of a hand: the settlement (pots, and each player's chips in, chips won and net,
 * dead money included), or null when the record does not replay or has not reached the
 * end of betting. `settlement.resolved` is false while a pot still needs its winner.
 */
export function computeResults(hand: Hand): Settlement | null {
  const replay = replayHand(hand);
  if (replay.error) return null;
  const state = replay.states[replay.states.length - 1];
  return settle(state, knownHoleCards(hand), hand.showdown.winners, muckedSeats(hand));
}
