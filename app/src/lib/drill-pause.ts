import {
  ALL_CANONICAL_HANDS,
  getOpeningSeatsForFormat,
  OPEN_SIZES_BB,
  type Seat,
  type TableFormat,
} from '@schema/preflop.types';
import { STORAGE_PREFIX } from './brand';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  type DrillChart,
  type OpenAnswer,
  type ReviewTarget,
  type Session,
} from './drill';
import { REVIEW_LIMIT, readSetup, type DrillSetup } from './progress';
import { readItem, removeItem, writeItem } from './safe-storage';

/**
 * A drill set aside while the player visits a lesson. It lives in sessionStorage, so it dies
 * with the tab. A session is a plain value built from the charts and a seed, so the record
 * keeps the seed and the answers given and rebuilds the session by replaying them. Replaying
 * calls the pure `answer` only: nothing is recorded to progress a second time.
 *
 * Everything read back is untrusted. It is parsed by known field, rebuilt rather than copied,
 * and anything wrong is dropped. Nothing here throws.
 */

export const DRILL_PAUSE_VERSION = 1;
export const DRILL_PAUSE_KEY = `${STORAGE_PREFIX}.drillPause.v1`;

/** A real record is a few KB at most (20 answers, up to 50 review hands). */
const MAX_PAUSE_TEXT = 16_384;
const MAX_ANSWERS = 100;
const MAX_CARD_ID = 40;
const MAX_SEED = 0xffff_ffff;

export type DrillKind = 'normal' | 'review';

/** How a running session was started: enough to build it again. */
export interface DrillOrigin {
  kind: DrillKind;
  setup: DrillSetup;
  seed: number;
  /** The hands of a review session, in the order they were dealt from. */
  targets?: ReviewTarget[];
}

export interface PausedAnswer {
  cardId: string;
  choice: OpenAnswer;
}

export interface DrillPause extends DrillOrigin {
  answers: PausedAnswer[];
  /** True once the struggle offer was shown, taken or dismissed in this session. */
  offerShown: boolean;
}

/** The record for a running session. Only the answers are taken from the session. */
export function pauseOf(origin: DrillOrigin, session: Session, offerShown: boolean): DrillPause {
  const answers = session.attempts.map((attempt) => ({ cardId: attempt.card.id, choice: attempt.answer }));
  return { ...origin, answers, offerShown };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function field(source: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(source, key) ? source[key] : undefined;
}

function readSeed(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_SEED ? value : null;
}

function readAnswer(value: unknown): PausedAnswer | null {
  if (!isRecord(value)) return null;
  const cardId = field(value, 'cardId');
  const choice = field(value, 'choice');
  if (typeof cardId !== 'string' || cardId.length === 0 || cardId.length > MAX_CARD_ID) return null;
  if (choice !== 'raise' && choice !== 'fold') return null;
  return { cardId, choice };
}

/** One answer cannot be skipped: a gap would shift every later one, so any bad entry voids the list. */
function readAnswers(value: unknown): PausedAnswer[] | null {
  if (!Array.isArray(value) || value.length > MAX_ANSWERS) return null;
  const answers: PausedAnswer[] = [];
  for (const item of value) {
    const read = readAnswer(item);
    if (!read) return null;
    answers.push(read);
  }
  return answers;
}

function readTarget(value: unknown): ReviewTarget | null {
  if (!isRecord(value)) return null;
  const format = field(value, 'format') === undefined ? '6max' : field(value, 'format');
  const seat = field(value, 'seat');
  const size = field(value, 'openSizeBb');
  const hand = field(value, 'hand');
  if (format !== '6max' && format !== '9max') return null;
  if (!(getOpeningSeatsForFormat(format as TableFormat) as readonly unknown[]).includes(seat)) return null;
  if (!(OPEN_SIZES_BB as readonly unknown[]).includes(size)) return null;
  if (typeof hand !== 'string' || !ALL_CANONICAL_HANDS.includes(hand)) return null;
  return { seat: seat as Seat, format, openSizeBb: size as number, hand };
}

/** The valid targets, in order, up to the review limit. Bad entries are dropped. */
function readTargets(value: unknown): ReviewTarget[] {
  if (!Array.isArray(value)) return [];
  const targets: ReviewTarget[] = [];
  for (const item of value.slice(0, REVIEW_LIMIT)) {
    const target = readTarget(item);
    if (target) targets.push(target);
  }
  return targets;
}

/**
 * Reads stored text. Null for anything that is not a whole, usable record: text that is too
 * long, invalid JSON, another version, a bad setup, seed or answer list, or a review session with
 * no valid hand. `offerShown` is true only when stored as true. Never throws.
 */
export function parseDrillPause(raw: string | null): DrillPause | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_PAUSE_TEXT) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || field(data, 'version') !== DRILL_PAUSE_VERSION) return null;
    const kind = field(data, 'kind');
    const setup = readSetup(field(data, 'setup'));
    const seed = readSeed(field(data, 'seed'));
    const answers = readAnswers(field(data, 'answers'));
    if ((kind !== 'normal' && kind !== 'review') || !setup || seed === null || !answers) return null;
    const offerShown = field(data, 'offerShown') === true;
    if (kind === 'normal') return { kind, setup, seed, answers, offerShown };
    const targets = readTargets(field(data, 'targets'));
    return targets.length > 0 ? { kind, setup, seed, targets, answers, offerShown } : null;
  } catch {
    return null;
  }
}

export function loadDrillPause(): DrillPause | null {
  return parseDrillPause(readItem('session', DRILL_PAUSE_KEY));
}

/** Stores the pause. Returns false when storage is blocked or full. */
export function saveDrillPause(pause: DrillPause): boolean {
  return writeItem('session', DRILL_PAUSE_KEY, JSON.stringify({ version: DRILL_PAUSE_VERSION, ...pause }));
}

export function clearDrillPause(): void {
  removeItem('session', DRILL_PAUSE_KEY);
}

/**
 * Builds the session again from the charts now loaded and replays the answers. Null when the
 * session cannot be rebuilt (no cards, or a replayed card that does not match), so the caller
 * shows the normal setup. A session that had finished comes back finished, and shows its summary.
 */
export function rebuildSession(pause: DrillPause, charts: readonly DrillChart[]): Session | null {
  const base =
    pause.kind === 'review'
      ? buildReviewSession(pause.targets ?? [], charts, pause.seed)
      : buildSession(chartsFor(charts, pause.setup.seat, pause.setup.openSizeBb), pause.seed);
  if (base.cards.length === 0) return null;
  let session = base;
  for (const { cardId, choice } of pause.answers) {
    const next = answer(session, cardId, choice);
    if (next === session) return null;
    session = next;
  }
  return session;
}
