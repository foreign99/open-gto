import { STORAGE_PREFIX } from './brand';
import { readItem, writeItem } from './safe-storage';

/** localStorage key of the spots a visitor has learned: a list of chart ids. The only thing "Drill one spot" keeps. */
export const SPOT_LEARNED_KEY = `${STORAGE_PREFIX}.spotLearned.v1`;

/** No chart id is longer than this, and no list is longer than the charts there are. */
const MAX_ID_LENGTH = 120;
const MAX_IDS = 200;

/** Stored text to a list of ids. Anything that is not a list of short strings is an empty list. */
export function parseLearned(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= MAX_ID_LENGTH).slice(0, MAX_IDS);
  } catch {
    return [];
  }
}

export function isSpotLearned(chartId: string): boolean {
  return parseLearned(readItem('local', SPOT_LEARNED_KEY)).includes(chartId);
}

/** Remembers that a spot is learned. Nothing leaves the browser. */
export function markSpotLearned(chartId: string): void {
  const ids = parseLearned(readItem('local', SPOT_LEARNED_KEY));
  if (ids.includes(chartId)) return;
  writeItem('local', SPOT_LEARNED_KEY, JSON.stringify([...ids, chartId].slice(-MAX_IDS)));
}
