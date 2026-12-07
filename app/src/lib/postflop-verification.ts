/**
 * Engineering figures for one pre-solved postflop spot. Explore owns the data; About shows
 * it. Any field may be null when the spot's manifest does not carry it.
 */
export interface PostflopSpotVerification {
  spotId: string;
  label: string;
  board: string;
  exploitabilityPctPot: number | null;
  maxRoundingDriftPct: number | null;
  flopChunkBytes: number | null;
  turnChunkCount: number | null;
  turnChunkBytes: number | null;
  rakeLabel: string | null;
}

/**
 * Loads the figures for every postflop spot the app lists. Resolves to an empty list when
 * none are available. Task B15 replaces this stub with the real loader.
 */
export async function loadPostflopVerification(): Promise<PostflopSpotVerification[]> {
  return [];
}
