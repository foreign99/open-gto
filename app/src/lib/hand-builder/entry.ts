import {
  HAND_FORMAT,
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
import {
  applyAction,
  cardsDue,
  computeResults,
  dealBoard,
  knownHoleCards,
  muckedSeats,
  replayHand,
  settle,
  skipToSeat,
  streetsOf,
  validateHand,
  type Failure,
  type HandState,
  type Settlement,
  type Step,
} from '../hands';
import { layoutFor, type TableSize } from './layout';

/** Everything asked before the first action. Amounts are in big blinds. */
export interface EntrySetup {
  tableSize: TableSize;
  heroSeat: number | null;
  heroCards: readonly [string | null, string | null];
  stack: number;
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
    stack: 100,
    smallBlind: 0.5,
    bigBlind: 1,
    ante: { type: 'none', amount: 0 },
    straddle: null,
    stakesLabel: '',
    playedOn,
    kind: 'played',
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
    .map((seat) =>
      seat === setup.heroSeat
        ? { seat, stack: setup.stack, hero: true, cards: [setup.heroCards[0] as string, setup.heroCards[1] as string] }
        : { seat, stack: setup.stack, cards: null },
    );
  return {
    game: {
      variant: 'nlhe',
      tableSize: setup.tableSize,
      unit: 'bb',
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
