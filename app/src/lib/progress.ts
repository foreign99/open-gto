import { STORAGE_PREFIX } from './brand';
import { ALL_CANONICAL_HANDS, OPEN_SIZES_BB, type Seat6Max } from '@schema/preflop.types';
import {
  DRILL_SEATS,
  emptyGradeCounts,
  isCorrect,
  type Grade,
  type GradeCounts,
  type OpenAnswer,
  type SeatChoice,
} from './drill';

export { emptyGradeCounts, type GradeCounts };

/**
 * Bump when the stored shape changes incompatibly. Older or unreadable data is discarded,
 * not migrated. `correctSince` on a review entry was added without a bump: a missing value
 * reads as 0.
 */
export const PROGRESS_VERSION = 1;
export const PROGRESS_STORAGE_KEY = `${STORAGE_PREFIX}.progress.v1`;
export const SETUP_STORAGE_KEY = `${STORAGE_PREFIX}.drillSetup.v1`;
/** The review list keeps this many hands, most recent first. */
export const REVIEW_LIMIT = 50;
/**
 * A hand leaves the review list after this many correct answers (best or fine) in a row.
 * One is too easy: a missed hand is often asked again a few cards later, right after the
 * answer was shown. Two means it was right again at least once after that.
 */
export const REVIEW_CLEAR_AFTER = 2;

/** One answered hand, as handed to `recordAnswer`. */
export interface AnswerRecord {
  seat: Seat6Max;
  /** Table raise size in big blinds (2, 2.5 or 3). */
  openSizeBb: number;
  /** Canonical hand label such as "KTs". */
  hand: string;
  /** How often the solver raises this hand, 0 to 100. */
  raisePct: number;
  answer: OpenAnswer;
  grade: Grade;
  /**
   * True the first time this hand is asked in a session, false for a second look after a
   * miss. Only first attempts count toward accuracy; every attempt updates the review list.
   */
  firstAttempt: boolean;
}

/** A hand the player got wrong ('rarely' or 'mistake'), kept for the review list. */
export interface ReviewEntry extends Omit<AnswerRecord, 'firstAttempt'> {
  /** ISO 8601 time of the last wrong answer. */
  answeredAt: string;
  /** Correct answers in a row since that miss. The entry is removed at REVIEW_CLEAR_AFTER. */
  correctSince: number;
}

/**
 * Everything stored in the browser. `buckets` is keyed by `bucketKey(seat, openSizeBb)`;
 * a missing key means no answers yet. `review` is most recent first, at most REVIEW_LIMIT
 * entries, one per seat, size and hand.
 */
export interface Progress {
  version: typeof PROGRESS_VERSION;
  buckets: Record<string, GradeCounts>;
  review: ReviewEntry[];
}

/** Key for one seat at one raise size, for example `CO@2.5`. */
export function bucketKey(seat: Seat6Max, openSizeBb: number): string {
  return `${seat}@${openSizeBb}`;
}

export function emptyProgress(): Progress {
  return { version: PROGRESS_VERSION, buckets: {}, review: [] };
}

/** The only bucket keys that can exist: five opening seats by three raise sizes. */
const KNOWN_BUCKET_KEYS: readonly string[] = DRILL_SEATS.flatMap((seat) =>
  OPEN_SIZES_BB.map((size) => bucketKey(seat, size)),
);
/** No honest count gets near this; anything above is treated as corrupt. */
const MAX_COUNT = 1_000_000;

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

function readCounts(value: unknown): GradeCounts | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const counts = emptyGradeCounts();
  for (const grade of Object.keys(counts) as Grade[]) {
    const stored = Object.hasOwn(v, grade) ? v[grade] : undefined;
    if (!isCount(stored)) return null;
    counts[grade] = stored;
  }
  return counts;
}

const ANSWERS: readonly unknown[] = ['raise', 'fold'];
const MISS_GRADES: readonly unknown[] = ['rarely', 'mistake'];

/** A stored review entry in good shape, or null. Missing `correctSince` reads as 0. */
function readReviewEntry(value: unknown): ReviewEntry | null {
  if (typeof value !== 'object' || value === null) return null;
  const e = value as Record<string, unknown>;
  const valid =
    (DRILL_SEATS as readonly unknown[]).includes(e.seat) &&
    (OPEN_SIZES_BB as readonly unknown[]).includes(e.openSizeBb) &&
    typeof e.hand === 'string' &&
    ALL_CANONICAL_HANDS.includes(e.hand) &&
    typeof e.raisePct === 'number' &&
    e.raisePct >= 0 &&
    e.raisePct <= 100 &&
    ANSWERS.includes(e.answer) &&
    MISS_GRADES.includes(e.grade) &&
    typeof e.answeredAt === 'string' &&
    e.answeredAt.length <= 64;
  if (!valid) return null;
  const stored = e.correctSince;
  const correctSince =
    typeof stored === 'number' && Number.isInteger(stored) && stored >= 0
      ? Math.min(stored, REVIEW_CLEAR_AFTER - 1)
      : 0;
  return {
    seat: e.seat as Seat6Max,
    openSizeBb: e.openSizeBb as number,
    hand: e.hand as string,
    raisePct: e.raisePct as number,
    answer: e.answer as OpenAnswer,
    grade: e.grade as Grade,
    answeredAt: e.answeredAt as string,
    correctSince,
  };
}

/**
 * Reads stored text. Returns empty progress for null, invalid JSON, another version or a
 * wrong shape. Everything else is checked and rebuilt, never copied: only the 15 known
 * seat@size keys are read (by own property, so "__proto__" and "constructor" do nothing),
 * counts must be whole numbers up to a sane bound, and review entries must be a miss
 * ('rarely' or 'mistake') of a real hand with a raise share from 0 to 100. Bad parts are
 * dropped, good ones kept. Never throws.
 */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress();
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return emptyProgress();
    const candidate = data as Partial<Progress>;
    if (candidate.version !== PROGRESS_VERSION) return emptyProgress();
    const buckets: Record<string, GradeCounts> = {};
    const stored = candidate.buckets;
    if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
      for (const key of KNOWN_BUCKET_KEYS) {
        const counts = Object.hasOwn(stored, key) ? readCounts(stored[key]) : null;
        if (counts) buckets[key] = counts;
      }
    }
    const review: ReviewEntry[] = [];
    const keys = new Set<string>();
    for (const item of Array.isArray(candidate.review) ? candidate.review : []) {
      const entry = readReviewEntry(item);
      if (!entry) continue;
      const key = reviewKey(entry);
      if (keys.has(key)) continue;
      keys.add(key);
      review.push(entry);
    }
    return { version: PROGRESS_VERSION, buckets, review: review.slice(0, REVIEW_LIMIT) };
  } catch {
    return emptyProgress();
  }
}

function reviewKey(entry: Pick<AnswerRecord, 'seat' | 'openSizeBb' | 'hand'>): string {
  return `${bucketKey(entry.seat, entry.openSizeBb)}:${entry.hand}`;
}

/**
 * Returns new progress with one answer added. Pure (no storage).
 *
 * Counts: only first attempts are counted, per seat and size, by grade.
 *
 * Review list (every attempt): a 'rarely' or 'mistake' answer puts the hand at the top,
 * replacing any older entry for the same seat, size and hand, with its correct-in-a-row
 * count at 0. A 'best' or 'fine' answer to a hand on the list adds one to that count, and
 * at REVIEW_CLEAR_AFTER the hand leaves the list. Answers to hands not on the list leave
 * it alone.
 */
export function applyAnswer(
  progress: Progress,
  record: AnswerRecord,
  answeredAt: string = new Date().toISOString(),
): Progress {
  let buckets = progress.buckets;
  if (record.firstAttempt) {
    const key = bucketKey(record.seat, record.openSizeBb);
    const counts = { ...(progress.buckets[key] ?? emptyGradeCounts()) };
    counts[record.grade] += 1;
    buckets = { ...buckets, [key]: counts };
  }
  return { version: PROGRESS_VERSION, buckets, review: updateReview(progress.review, record, answeredAt) };
}

function updateReview(
  review: ReviewEntry[],
  record: AnswerRecord,
  answeredAt: string,
): ReviewEntry[] {
  const key = reviewKey(record);
  if (!isCorrect(record.grade)) {
    const others = review.filter((entry) => reviewKey(entry) !== key);
    const entry: ReviewEntry = {
      seat: record.seat,
      openSizeBb: record.openSizeBb,
      hand: record.hand,
      raisePct: record.raisePct,
      answer: record.answer,
      grade: record.grade,
      answeredAt,
      correctSince: 0,
    };
    return [entry, ...others].slice(0, REVIEW_LIMIT);
  }
  return review.flatMap((entry) => {
    if (reviewKey(entry) !== key) return [entry];
    const correctSince = entry.correctSince + 1;
    return correctSince >= REVIEW_CLEAR_AFTER ? [] : [{ ...entry, correctSince }];
  });
}

/** First-attempt results for one seat, summed over raise sizes. */
export interface SeatAccuracy {
  answered: number;
  correct: number;
  /** Whole percent, or null with no answers. */
  accuracyPct: number | null;
}

export function seatAccuracy(progress: Progress, seat: Seat6Max): SeatAccuracy {
  const counts = emptyGradeCounts();
  for (const [key, bucket] of Object.entries(progress.buckets)) {
    if (!key.startsWith(`${seat}@`)) continue;
    for (const grade of Object.keys(counts) as Grade[]) counts[grade] += bucket[grade];
  }
  const answered = counts.best + counts.fine + counts.rarely + counts.mistake;
  const correct = counts.best + counts.fine;
  return {
    answered,
    correct,
    accuracyPct: answered === 0 ? null : Math.round((correct / answered) * 100),
  };
}

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(PROGRESS_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Writes progress to this browser. Never throws; returns false when it could not save. */
export function saveProgress(progress: Progress): boolean {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** Whether this browser lets the page store anything (it can be blocked or full). */
export function storageAvailable(): boolean {
  try {
    const probe = `${PROGRESS_STORAGE_KEY}.probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** Reads progress from this browser. Empty progress when nothing is stored or it is unreadable. */
export function loadProgress(): Progress {
  return parseProgress(readStorage());
}

/**
 * Adds one answer to the progress the caller holds in memory and tries to save the result.
 * The in-memory value is the truth for the page: a blocked or full storage only means
 * `saved` is false, and the next answer still builds on this one. Never throws.
 */
export function recordAnswer(
  previous: Progress,
  record: AnswerRecord,
  answeredAt?: string,
): { progress: Progress; saved: boolean } {
  const progress = applyAnswer(previous, record, answeredAt);
  return { progress, saved: saveProgress(progress) };
}

function isSeatChoice(value: unknown): value is SeatChoice {
  return value === 'all' || (DRILL_SEATS as readonly unknown[]).includes(value);
}

/** The seat and raise size last chosen on the setup screen. */
export interface DrillSetup {
  seat: SeatChoice;
  openSizeBb: number;
}

export const DEFAULT_SETUP: DrillSetup = { seat: 'all', openSizeBb: 2.5 };

/** Reads stored setup text; anything unusable gives the default (all seats, 2.5bb). */
export function parseSetup(raw: string | null): DrillSetup {
  if (!raw) return DEFAULT_SETUP;
  try {
    const data = JSON.parse(raw) as Partial<DrillSetup> | null;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return DEFAULT_SETUP;
    const seat = Object.hasOwn(data, 'seat') ? data.seat : undefined;
    const size = Object.hasOwn(data, 'openSizeBb') ? data.openSizeBb : undefined;
    if (!isSeatChoice(seat) || !OPEN_SIZES_BB.includes(size as number)) return DEFAULT_SETUP;
    return { seat, openSizeBb: size as number };
  } catch {
    return DEFAULT_SETUP;
  }
}

export function loadSetup(): DrillSetup {
  try {
    return parseSetup(window.localStorage.getItem(SETUP_STORAGE_KEY));
  } catch {
    return DEFAULT_SETUP;
  }
}

export function saveSetup(setup: DrillSetup): void {
  try {
    window.localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(setup));
  } catch {
    // Blocked storage: the choice lasts until the page is closed.
  }
}

/** Deletes all stored progress and returns empty progress. */
export function resetProgress(): Progress {
  try {
    window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
  } catch {
    // Nothing to clear if storage is blocked.
  }
  return emptyProgress();
}
