import { isSpotIdSyntax } from '@schema/spots.types';
import { STORAGE_PREFIX } from './brand';
import { readItem, writeItem } from './safe-storage';
import { currentSpotId } from './spot-renames';

/**
 * Which common spots the player has answered, kept in this browser the way the basics lessons
 * are: parsed field by field, rebuilt rather than copied, and anything wrong falls back to a
 * clean record. Nothing here throws.
 */

export const SPOTS_VERSION = 1;
export const SPOTS_STORAGE_KEY = `${STORAGE_PREFIX}.spots.v1`;

const MAX_TEXT = 8_192;
const MAX_DONE = 64;
const MAX_ISO_LENGTH = 64;

export interface SpotsProgress {
  version: typeof SPOTS_VERSION;
  /** Spot id to the ISO time of the first answer. */
  done: Record<string, string>;
}

export function emptySpotsProgress(): SpotsProgress {
  return { version: SPOTS_VERSION, done: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoTime(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_ISO_LENGTH) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

/**
 * Reads stored text. A clean record for anything that is not a whole, current record. Renamed
 * ids are mapped to their new ids, and ids that are not in `knownIds` are dropped. When an old
 * and a new id are both stored, the earlier time wins.
 */
export function parseSpotsProgress(raw: string | null, knownIds: readonly string[]): SpotsProgress {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_TEXT) return emptySpotsProgress();
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || !Object.hasOwn(data, 'version') || data.version !== SPOTS_VERSION) return emptySpotsProgress();
    const done: Record<string, string> = {};
    const stored = Object.hasOwn(data, 'done') ? data.done : undefined;
    if (isRecord(stored)) {
      for (const id of Object.keys(stored)) {
        const at = Object.hasOwn(stored, id) ? stored[id] : undefined;
        if (!isSpotIdSyntax(id) || !isIsoTime(at)) continue;
        const current = currentSpotId(id);
        if (!knownIds.includes(current)) continue;
        if (!Object.hasOwn(done, current) && Object.keys(done).length >= MAX_DONE) continue;
        if (!Object.hasOwn(done, current) || at < done[current]) done[current] = at;
      }
    }
    return { version: SPOTS_VERSION, done };
  } catch {
    return emptySpotsProgress();
  }
}

export function loadSpotsProgress(knownIds: readonly string[]): SpotsProgress {
  return parseSpotsProgress(readItem('local', SPOTS_STORAGE_KEY), knownIds);
}

export function isSpotDone(progress: SpotsProgress, id: string): boolean {
  return Object.hasOwn(progress.done, id);
}

/** Marks a spot answered. A spot already done keeps its first time; an unknown id changes nothing. */
export function withSpotDone(
  progress: SpotsProgress,
  id: string,
  knownIds: readonly string[],
  at: string = new Date().toISOString(),
): SpotsProgress {
  if (!knownIds.includes(id) || isSpotDone(progress, id)) return progress;
  return { ...progress, done: { ...progress.done, [id]: isIsoTime(at) ? at : new Date().toISOString() } };
}

/**
 * Loads what is stored, marks the spot and saves. Always reads first, so an answer given in
 * another tab is not lost. Returns the new record even when saving fails.
 */
export function markSpotDone(id: string, knownIds: readonly string[]): SpotsProgress {
  const next = withSpotDone(loadSpotsProgress(knownIds), id, knownIds);
  writeItem('local', SPOTS_STORAGE_KEY, JSON.stringify(next));
  return next;
}
