import {
  HAND_FORMAT,
  HAND_LIMITS,
  HAND_SCHEMA_VERSION,
  type AnteType,
  type Hand,
  type HandAction,
  type HandKind,
  type HandSeat,
  type HandSetup,
  type HandStatus,
  type PotWinners,
  type ShownHand,
} from '@schema/hand.types';
import { isCardText } from '../cards';
import {
  applyAction,
  cardsDue,
  computeResults,
  dealBoard,
  knownHoleCards,
  MAX_STACK_BB,
  muckedSeats,
  parsePositiveAmount,
  replayHand,
  round2,
  settle,
  skipToSeat,
  streetsOf,
  validateHand,
  type DisplayUnit,
  type Failure,
  type HandState,
  type Settlement,
  type Step,
} from '../hands';
import { layoutFor, type TableSize } from './layout';

export const UNIT_DEFAULTS: Readonly<Record<DisplayUnit, { smallBlind: number; bigBlind: number }>> = {
  bb: { smallBlind: 0.5, bigBlind: 1 },
  chips: { smallBlind: 100, bigBlind: 200 },
  usd: { smallBlind: 1, bigBlind: 2 },
};

/** Everything asked before the first action. Amounts are in `unit` (big blinds, chips, or dollars). */
export interface EntrySetup {
  tableSize: TableSize;
  heroSeat: number | null;
  heroCards: readonly [string | null, string | null];
  unit: DisplayUnit;
  /** Default stack when a seat has no override in `stacks`. */
  stack: number;
  /** Per-seat stacks keyed by physical seat number (1..tableSize). */
  stacks: Readonly<Record<number, number>>;
  smallBlind: number;
  bigBlind: number;
  ante: { type: AnteType; amount: number };
  straddle: { amount: number } | null;
  stakesLabel: string;
  playedOn: string;
  kind: HandKind;
}

/** A hand being entered: the setup, then the steps in order, then what happened at the showdown. */
export interface Entry {
  setup: EntrySetup;
  steps: readonly Step[];
  shown: readonly ShownHand[];
  winners: readonly PotWinners[];
  /** The player chose to leave the rest of an all-in board empty. */
  boardLeft: boolean;
  /** The player pressed "Done" before the hand finished. */
  stoppedEarly: boolean;
}

export type EntryResult = { ok: true; entry: Entry } | Failure;

/** Today's date in the browser's time zone as `YYYY-MM-DD`. */
export function todayText(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function newSetup(playedOn: string = todayText()): EntrySetup {
  return {
    tableSize: 6,
    heroSeat: null,
    heroCards: [null, null],
    unit: 'bb',
    stack: 100,
    stacks: {},
    smallBlind: 0.5,
    bigBlind: 1,
    ante: { type: 'none', amount: 0 },
    straddle: null,
    stakesLabel: '',
    playedOn,
    kind: 'played',
  };
}

/** Stack for one seat in `setup.unit`, falling back to the shared default stack. */
export function stackOf(setup: Pick<EntrySetup, 'stack' | 'stacks'>, seat: number): number {
  return setup.stacks[seat] ?? setup.stack;
}

export { parsePositiveAmount };

/** Checks that a stack is above zero, at most two decimals, and at most 1,000,000 big blinds' worth. */
export function validateStackValue(value: number | null, bigBlind: number): { ok: true; value: number } | { ok: false; message: string } {
  if (value === null) return { ok: false, message: 'Enter a stack above zero, with at most two decimals.' };
  const maxForBlinds = Math.min(HAND_LIMITS.maxAmount, MAX_STACK_BB * Math.max(bigBlind, 0.01));
  if (value > maxForBlinds) return { ok: false, message: 'A stack can be at most 1,000,000 big blinds.' };
  return { ok: true, value };
}

/** Converts all stacks, blinds, ante, and straddle to `nextUnit` through the big blind. */
export function convertSetupUnit(setup: EntrySetup, nextUnit: DisplayUnit): EntrySetup {
  if (nextUnit === setup.unit) return setup;
  const defaults = UNIT_DEFAULTS[nextUnit];
  const oldBB = setup.bigBlind > 0 ? setup.bigBlind : 1;
  const scale = (value: number) => Math.max(0.01, Math.min(HAND_LIMITS.maxAmount, round2((value / oldBB) * defaults.bigBlind)));
  const stacks: Record<number, number> = {};
  for (const [seat, amount] of Object.entries(setup.stacks)) {
    stacks[Number(seat)] = scale(amount);
  }
  return {
    ...setup,
    unit: nextUnit,
    stack: scale(setup.stack),
    stacks,
    smallBlind: defaults.smallBlind,
    bigBlind: defaults.bigBlind,
    ante: setup.ante.type === 'none' ? setup.ante : { ...setup.ante, amount: scale(setup.ante.amount) },
    straddle: setup.straddle ? { amount: scale(setup.straddle.amount) } : null,
  };
}

export function newEntry(setup: EntrySetup): Entry {
  return { setup, steps: [], shown: [], winners: [], boardLeft: false, stoppedEarly: false };
}

/** The hero seat and both hole cards are set. */
export function setupReady(setup: EntrySetup): boolean {
  return setup.heroSeat !== null && setup.heroCards.every((card) => card !== null);
}

/** What the engine needs. The setup must be ready. */
export function handSetupOf(setup: EntrySetup): HandSetup {
  const layout = layoutFor(setup.tableSize);
  const seats: HandSeat[] = [...layout.order]
    .sort((a, b) => a - b)
    .map((seat) => {
      const stack = stackOf(setup, seat);
      return seat === setup.heroSeat
        ? { seat, stack, hero: true, cards: [setup.heroCards[0] as string, setup.heroCards[1] as string] }
        : { seat, stack, cards: null };
    });
  return {
    game: {
      variant: 'nlhe',
      tableSize: setup.tableSize,
      unit: setup.unit === 'bb' ? 'bb' : 'chips',
      ...(setup.unit === 'usd' ? { currency: 'USD' as const } : {}),
      smallBlind: setup.smallBlind,
      bigBlind: setup.bigBlind,
      ante: setup.ante,
      straddle: setup.straddle,
      stakesLabel: setup.stakesLabel,
    },
    button: layout.button,
    seats,
  };
}

export interface Play {
  states: HandState[];
  steps: Step[];
  /** The state now: after the last step. */
  state: HandState;
}

/** Replays the entry. Entries are built through the engine, so a failure here is a bug. */
export function playOf(entry: Entry): Play | null {
  const replay = replayHand({ ...handSetupOf(entry.setup), streets: streetsOf(entry.steps) });
  if (replay.error || replay.states.length === 0) return null;
  return { states: replay.states, steps: replay.steps, state: replay.states[replay.states.length - 1] };
}

function withStep(entry: Entry, steps: readonly Step[]): Entry {
  return { ...entry, steps: [...entry.steps, ...steps], shown: [], winners: [], boardLeft: false };
}

const noPlay: Failure = { ok: false, reason: 'The hand cannot be played from this setup' };

/** One action by the seat to act. */
export function act(entry: Entry, action: HandAction): EntryResult {
  const play = playOf(entry);
  if (!play) return noPlay;
  const applied = applyAction(play.state, action);
  if (!applied.ok) return applied;
  return { ok: true, entry: withStep(entry, [{ kind: 'action', street: play.state.street, action }]) };
}

/** "Skip to seat": the seats before `target` fold or check, then the action is on `target`. */
export function skip(entry: Entry, target: number): EntryResult {
  const play = playOf(entry);
  if (!play) return noPlay;
  const result = skipToSeat(play.state, target);
  if (!result.ok) return result;
  const steps: Step[] = result.actions.map((action) => ({ kind: 'action', street: play.state.street, action }));
  return { ok: true, entry: withStep(entry, steps) };
}

/** The cards of the street that is due. */
export function deal(entry: Entry, cards: readonly string[]): EntryResult {
  const play = playOf(entry);
  if (!play) return noPlay;
  const due = cardsDue(play.state);
  if (!due) return { ok: false, reason: 'No cards are due' };
  const applied = dealBoard(play.state, cards);
  if (!applied.ok) return applied;
  return { ok: true, entry: withStep(entry, [{ kind: 'board', street: due.street, cards }]) };
}

export type BoardStreet = 'flop' | 'turn' | 'river';

export function boardSlotInfo(boardIndex: number): { street: BoardStreet; offset: number } | null {
  if (boardIndex >= 0 && boardIndex <= 2) return { street: 'flop', offset: boardIndex };
  if (boardIndex === 3) return { street: 'turn', offset: 0 };
  if (boardIndex === 4) return { street: 'river', offset: 0 };
  return null;
}

export type BoardSwapResult =
  | {
      ok: true;
      entry: Entry;
      changed: boolean;
      street: BoardStreet;
      previousCard: string;
      invalidatedWinners: boolean;
    }
  | Failure;

/**
 * Replaces one already-dealt board card in place while keeping every action.
 * Recomputes showdown winners from the new board; clears manual winners if they were entered by hand.
 */
export function replaceBoardCard(entry: Entry, boardIndex: number, nextCard: string): BoardSwapResult {
  if (!isCardText(nextCard)) return { ok: false, reason: 'That is not a card' };
  const info = boardSlotInfo(boardIndex);
  if (!info) return { ok: false, reason: 'That board slot does not exist' };

  const stepIndex = entry.steps.findIndex((step) => step.kind === 'board' && step.street === info.street);
  if (stepIndex < 0) return { ok: false, reason: 'That board card has not been dealt yet' };
  const targetStep = entry.steps[stepIndex];
  if (targetStep.kind !== 'board' || info.offset >= targetStep.cards.length) {
    return { ok: false, reason: 'That board card has not been dealt yet' };
  }

  const previousCard = targetStep.cards[info.offset];
  if (nextCard === previousCard) {
    return { ok: true, entry, changed: false, street: info.street, previousCard, invalidatedWinners: false };
  }

  const used = new Set<string>();
  entry.setup.heroCards.forEach((card) => card && used.add(card));
  entry.shown.forEach((shown) => shown.cards?.forEach((card) => used.add(card)));
  entry.steps.forEach((step, idx) => {
    if (step.kind !== 'board') return;
    step.cards.forEach((card, cardIdx) => {
      if (idx === stepIndex && cardIdx === info.offset) return;
      used.add(card);
    });
  });
  if (used.has(nextCard)) return { ok: false, reason: 'That card is already in the hand' };

  const updatedCards = targetStep.cards.map((card, cardIdx) => (cardIdx === info.offset ? nextCard : card));
  const updatedSteps = entry.steps.map((step, idx) => (idx === stepIndex ? { ...targetStep, cards: updatedCards } : step));
  const hadManualWinners = entry.winners.length > 0;
  const candidate: Entry = { ...entry, steps: updatedSteps, winners: hadManualWinners ? [] : entry.winners };

  const replay = playOf(candidate);
  if (!replay) return noPlay;
  return {
    ok: true,
    entry: candidate,
    changed: true,
    street: info.street,
    previousCard,
    invalidatedWinners: hadManualWinners,
  };
}

export interface HistorySnap {
  setup: EntrySetup;
  entry: Entry | null;
}

export interface SwapNotice {
  text: string;
  canUndo: boolean;
  /** History length right after the swap commit; if history moves on, the swap is no longer the latest step. */
  historyLength?: number;
}

export interface SwapRevert {
  reverted: boolean;
  setup: EntrySetup;
  entry: Entry | null;
  history: readonly HistorySnap[];
  notice: SwapNotice | null;
}

/**
 * Reverts the latest board swap directly from `history`, whatever picker is currently open.
 * Shows "Put back." only when the board cards actually changed back.
 */
export function revertLatestBoardSwap(current: HistorySnap, history: readonly HistorySnap[], notice: SwapNotice | null): SwapRevert {
  if (!notice?.canUndo || notice.historyLength !== history.length || history.length === 0) {
    return { reverted: false, setup: current.setup, entry: current.entry, history, notice: null };
  }
  const previous = history[history.length - 1];
  const boardChanged =
    previous.entry !== null &&
    current.entry !== null &&
    JSON.stringify(previous.entry.steps) !== JSON.stringify(current.entry.steps);
  if (!boardChanged) {
    return { reverted: false, setup: current.setup, entry: current.entry, history, notice: null };
  }
  return {
    reverted: true,
    setup: previous.setup,
    entry: previous.entry,
    history: history.slice(0, -1),
    notice: { text: 'Put back.', canUndo: false },
  };
}

export type EntryPhase =
  /** A seat is to act. */
  | 'betting'
  /** Cards are due and betting goes on after them. */
  | 'board'
  /** All-in: cards are due but nobody can bet. */
  | 'runout'
  /** The hand is over and the winners are being settled. */
  | 'showdown'
  /** Everyone but one folded. */
  | 'ended'
  /** The player pressed "Done". */
  | 'stopped';

export function phaseOf(entry: Entry, state: HandState): EntryPhase {
  if (entry.stoppedEarly) return 'stopped';
  if (state.phase === 'ended') return 'ended';
  if (state.phase === 'betting') return 'betting';
  if (state.phase === 'showdown') return 'showdown';
  if (state.runout) return entry.boardLeft ? 'showdown' : 'runout';
  return 'board';
}

/** A hand-shaped value for the engine's result functions. */
function sketch(entry: Entry, setup: HandSetup, state: HandState): Pick<Hand, 'seats' | 'showdown'> {
  const kept = entry.shown.filter((shown) => state.seats.includes(shown.seat) && !state.folded.includes(shown.seat));
  return { seats: setup.seats, showdown: { shown: kept, winners: [] } };
}

/** The pots and who won each, from the known cards and the winners the player named. */
export function settlementOf(entry: Entry, state: HandState): Settlement | null {
  const setup = handSetupOf(entry.setup);
  const base = sketch(entry, setup, state);
  const blank = settle(state, knownHoleCards(base), [], muckedSeats(base));
  if (!blank) return null;
  const stored = entry.winners.filter((winner) => blank.pots[winner.pot]?.derived === null);
  return settle(state, knownHoleCards(base), stored, muckedSeats(base));
}

/** Seats still in at the showdown whose cards are not known. */
export function unknownSeats(entry: Entry, state: HandState): number[] {
  const known = knownHoleCards(sketch(entry, handSetupOf(entry.setup), state));
  const mucked = muckedSeats(sketch(entry, handSetupOf(entry.setup), state));
  return state.seats.filter((seat) => !state.folded.includes(seat) && !known[seat] && !mucked.includes(seat));
}

/** Records one opponent's cards at the showdown, or that they mucked, or clears both. */
export function setShown(entry: Entry, seat: number, what: { cards: readonly [string, string] } | 'muck' | null): Entry {
  const rest = entry.shown.filter((shown) => shown.seat !== seat);
  const added: ShownHand[] =
    what === null ? [] : what === 'muck' ? [{ seat, cards: null, mucked: true }] : [{ seat, cards: [what.cards[0], what.cards[1]], mucked: false }];
  return { ...entry, shown: [...rest, ...added], winners: [] };
}

/** Names the winners of one pot. */
export function setWinners(entry: Entry, pot: number, seats: readonly number[]): Entry {
  return { ...entry, winners: [...entry.winners.filter((winner) => winner.pot !== pot), { pot, seats }] };
}

export interface HandMeta {
  id: string;
  title: string;
  notes: string;
  tags: readonly string[];
  now: string;
  rev?: number;
  createdAt?: string;
}

/** The record for the entry as it stands, with the status it has earned. */
export function draftHand(entry: Entry, meta: HandMeta): Hand | null {
  const play = playOf(entry);
  if (!play) return null;
  const setup = handSetupOf(entry.setup);
  const phase = phaseOf(entry, play.state);
  const settlement = settlementOf(entry, play.state);
  const finished = phase === 'ended' || phase === 'showdown';
  const status: HandStatus = entry.stoppedEarly ? 'ends-early' : finished && (phase === 'ended' || settlement?.resolved) ? 'complete' : 'draft';
  const settled = finished && !entry.stoppedEarly;
  const sk = sketch(entry, setup, play.state);
  const winners = settled && settlement ? entry.winners.filter((winner) => settlement.pots[winner.pot]?.derived === null) : [];
  return {
    format: HAND_FORMAT,
    schemaVersion: HAND_SCHEMA_VERSION,
    minReaderVersion: 1,
    id: meta.id,
    rev: meta.rev ?? 1,
    createdAt: meta.createdAt ?? meta.now,
    updatedAt: meta.now,
    status,
    kind: entry.setup.kind,
    playedOn: entry.setup.playedOn,
    title: meta.title,
    game: setup.game,
    button: setup.button,
    seats: setup.seats,
    streets: streetsOf(entry.steps),
    showdown: settled ? { shown: sk.showdown.shown, winners } : { shown: [], winners: [] },
    notes: meta.notes,
    actionNotes: [],
    tags: meta.tags,
    links: { lessons: [], spots: [] },
  };
}

export type BuildResult = { ok: true; hand: Hand } | Failure;

/** The hand to save, checked by the engine's own validator. */
export function buildHand(entry: Entry, meta: HandMeta): BuildResult {
  const hand = draftHand(entry, meta);
  if (!hand) return noPlay;
  const checked = validateHand(hand);
  return checked.ok ? { ok: true, hand } : { ok: false, reason: checked.reason };
}

/** The hero's result in hundredths of a big blind, or null while it is not settled. */
export function heroNet(hand: Hand): number | null {
  const hero = hand.seats.find((seat) => seat.hero)?.seat;
  const settlement = computeResults(hand);
  if (hero === undefined || !settlement?.resolved) return null;
  return settlement.players.find((player) => player.seat === hero)?.net ?? null;
}
