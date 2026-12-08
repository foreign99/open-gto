import { DEFAULT_OPEN_SIZE_BB, OPEN_SIZES_BB, type TableFormat } from '@schema/preflop.types';
import { STORAGE_PREFIX } from './brand';
import { openingSeats, type AnyOpeningSeat, type OpeningSeat } from './preflop';

/** localStorage key for the Learn screen's remembered seat and raise size. */
export const LEARN_PREFS_KEY = `${STORAGE_PREFIX}.learn.v1`;

export interface LearnPrefs {
  /**
   * Typed as a six-seat seat so existing screens compile. When `format` is '9max' it can
   * also be UTG+1, UTG+2 or LJ: read it with `learnSeat`, which has the honest type.
   */
  seat: OpeningSeat;
  openSizeBb: number;
  /** Table format. Missing reads as '6max' (use `learnFormat`); only nine-seat prefs store it. */
  format?: TableFormat;
}

export function learnSeat(prefs: Pick<LearnPrefs, 'seat'>): AnyOpeningSeat {
  return prefs.seat;
}

export function learnFormat(prefs: Pick<LearnPrefs, 'format'>): TableFormat {
  return prefs.format ?? '6max';
}

export const DEFAULT_LEARN_PREFS: LearnPrefs = { seat: 'CO', openSizeBb: DEFAULT_OPEN_SIZE_BB };

/** Reads stored text into prefs. Anything missing, malformed or out of range falls back per field. */
export function parseLearnPrefs(raw: string | null): LearnPrefs {
  if (!raw) return DEFAULT_LEARN_PREFS;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return DEFAULT_LEARN_PREFS;
  }
  if (typeof value !== 'object' || value === null) return DEFAULT_LEARN_PREFS;
  const { seat, openSizeBb, format } = value as Record<string, unknown>;
  const stored: TableFormat = format === '9max' ? '9max' : '6max';
  return {
    seat: (openingSeats(stored).find((s) => s === seat) as OpeningSeat | undefined) ?? DEFAULT_LEARN_PREFS.seat,
    openSizeBb: OPEN_SIZES_BB.find((s) => s === openSizeBb) ?? DEFAULT_LEARN_PREFS.openSizeBb,
    ...(stored === '9max' ? { format: stored } : {}),
  };
}

export function loadLearnPrefs(): LearnPrefs {
  try {
    return parseLearnPrefs(window.localStorage.getItem(LEARN_PREFS_KEY));
  } catch {
    return DEFAULT_LEARN_PREFS;
  }
}

export function saveLearnPrefs(prefs: LearnPrefs): void {
  try {
    window.localStorage.setItem(LEARN_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be full or blocked; the choice just is not remembered.
  }
}
