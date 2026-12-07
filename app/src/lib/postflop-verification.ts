import type { ManifestSpotEntry, PostflopManifest } from '@schema/postflop.types';
import {
  describeSpotTitle,
  fetchPostflopManifest,
  formatFlopString,
  isCashSixMaxFormation,
} from './postflop';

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

type ManifestFormation = PostflopManifest['formations'][number];

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** "5% (3bb cap)", or "0%, 1bb ante" for a rake-free game. */
export function formatRakeLabel(formation: ManifestFormation): string {
  if (formation.rakeRate === 0) return `0%, ${formation.anteBb}bb ante`;
  return `${Math.round(formation.rakeRate * 100)}% (${formation.rakeCap / 10}bb cap)`;
}

/** Maps one manifest entry, with its formation, to the figures About shows. */
export function toSpotVerification(
  spot: ManifestSpotEntry,
  formation: ManifestFormation | undefined,
): PostflopSpotVerification {
  return {
    spotId: spot.spotKey,
    label: formation ? describeSpotTitle(formation, spot.flop) : spot.spotKey,
    board: formatFlopString(spot.flop),
    exploitabilityPctPot: numberOrNull(spot.exploitabilityPct),
    maxRoundingDriftPct: numberOrNull(spot.maxRoundingDriftPct),
    flopChunkBytes: numberOrNull(spot.flopBytesBr),
    turnChunkCount: numberOrNull(spot.turnChunkCount),
    turnChunkBytes: numberOrNull(spot.turnBytesBrTotal),
    rakeLabel: formation ? formatRakeLabel(formation) : null,
  };
}

/** One entry per spot Explore lists (cash 6-max), in manifest order. */
export function manifestToVerification(manifest: PostflopManifest): PostflopSpotVerification[] {
  const formations = new Map(manifest.formations.map((f) => [f.id, f]));
  return manifest.spots
    .filter((spot) => {
      const formation = formations.get(spot.formationId);
      return formation !== undefined && isCashSixMaxFormation(formation);
    })
    .map((spot) => toSpotVerification(spot, formations.get(spot.formationId)));
}

/**
 * Loads the figures for every postflop spot the app lists. Resolves to an empty list when
 * none are available.
 */
export async function loadPostflopVerification(): Promise<PostflopSpotVerification[]> {
  try {
    return manifestToVerification(await fetchPostflopManifest());
  } catch {
    return [];
  }
}
