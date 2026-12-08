import { DEFAULT_OPEN_SIZE_BB, OPEN_SIZES_BB } from '@schema/preflop.types';
import { STORAGE_PREFIX } from './brand';
import { OPENING_SEATS, type OpeningSeat } from './preflop';

/** localStorage key for the Learn screen's remembered seat and raise size. */
export const LEARN_PREFS_KEY = `${STORAGE_PREFIX}.learn.v1`;

export interface LearnPrefs {
  seat: OpeningSeat;
  openSizeBb: number;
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
  const { seat, openSizeBb } = value as Record<string, unknown>;
  return {
    seat: OPENING_SEATS.find((s) => s === seat) ?? DEFAULT_LEARN_PREFS.seat,
    openSizeBb: OPEN_SIZES_BB.find((s) => s === openSizeBb) ?? DEFAULT_LEARN_PREFS.openSizeBb,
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
