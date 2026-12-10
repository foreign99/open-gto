/**
 * Common spot ids that were renamed because the old id gave away the answer. Saved progress and
 * old links use the old id, so they are read through this map. Never remove an entry.
 */
export const SPOT_ID_RENAMES: Readonly<Record<string, string>> = Object.freeze({
  'turn-bluff-catcher': 'middle-pair-facing-turn-bet',
  'turn-flush-card': 'top-pair-on-the-turn',
});

/** The current id for an id that may be an old one. */
export function currentSpotId(id: string): string {
  return Object.hasOwn(SPOT_ID_RENAMES, id) ? SPOT_ID_RENAMES[id] : id;
}
