import type { Seat6Max } from '@schema/preflop.types';
import type { Grade, OpenAnswer } from './drill';

/** Bump when the stored shape changes. Older or unreadable data is discarded, not migrated. */
export const PROGRESS_VERSION = 1;
export const PROGRESS_STORAGE_KEY = 'opengto.progress.v1';
/** The review list keeps this many hands, most recent first. */
export const REVIEW_LIMIT = 50;

export type GradeCounts = Record<Grade, number>;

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
}

/** A hand the player got wrong ('rarely' or 'mistake'), kept for the review list. */
export interface ReviewEntry extends AnswerRecord {
  /** ISO 8601 time of the answer. */
  answeredAt: string;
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

export function emptyGradeCounts(): GradeCounts {
  return { best: 0, fine: 0, rarely: 0, mistake: 0 };
}

export function emptyProgress(): Progress {
  return { version: PROGRESS_VERSION, buckets: {}, review: [] };
}

function isCounts(value: unknown): value is GradeCounts {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (['best', 'fine', 'rarely', 'mistake'] as const).every(
    (grade) => typeof v[grade] === 'number' && Number.isFinite(v[grade]) && v[grade] >= 0,
  );
}

/**
 * Reads stored text. Returns empty progress for null, invalid JSON, another version or a
 * wrong shape. Never throws.
 */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress();
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return emptyProgress();
    const candidate = data as Partial<Progress>;
    if (candidate.version !== PROGRESS_VERSION) return emptyProgress();
    const buckets: Record<string, GradeCounts> = {};
    for (const [key, counts] of Object.entries(candidate.buckets ?? {})) {
      if (isCounts(counts)) buckets[key] = counts;
    }
    const review = Array.isArray(candidate.review)
      ? candidate.review.filter(
          (entry): entry is ReviewEntry =>
            typeof entry === 'object' &&
            entry !== null &&
            typeof entry.hand === 'string' &&
            typeof entry.seat === 'string' &&
            typeof entry.openSizeBb === 'number',
        )
      : [];
    return { version: PROGRESS_VERSION, buckets, review: review.slice(0, REVIEW_LIMIT) };
  } catch {
    return emptyProgress();
  }
}

/**
 * Returns new progress with one answer added. Pure (no storage). A 'rarely' or 'mistake'
 * answer puts the hand at the top of the review list, replacing an older entry for the same
 * seat, size and hand. Other grades leave the review list alone.
 */
export function applyAnswer(
  progress: Progress,
  record: AnswerRecord,
  answeredAt: string = new Date().toISOString(),
): Progress {
  const key = bucketKey(record.seat, record.openSizeBb);
  const counts = { ...(progress.buckets[key] ?? emptyGradeCounts()) };
  counts[record.grade] += 1;

  let review = progress.review;
  if (record.grade === 'rarely' || record.grade === 'mistake') {
    const others = review.filter(
      (entry) =>
        !(
          entry.seat === record.seat &&
          entry.openSizeBb === record.openSizeBb &&
          entry.hand === record.hand
        ),
    );
    review = [{ ...record, answeredAt }, ...others].slice(0, REVIEW_LIMIT);
  }

  return { version: PROGRESS_VERSION, buckets: { ...progress.buckets, [key]: counts }, review };
}

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(PROGRESS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(progress: Progress): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage full or blocked: progress for this session only.
  }
}

/** Reads progress from this browser. Empty progress when nothing is stored or it is unreadable. */
export function loadProgress(): Progress {
  return parseProgress(readStorage());
}

/** Adds one answer to the stored progress and returns the new progress. */
export function recordAnswer(record: AnswerRecord): Progress {
  const next = applyAnswer(loadProgress(), record);
  writeStorage(next);
  return next;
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
