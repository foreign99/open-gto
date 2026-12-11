import type { PreflopDataset } from '@schema/preflop.types';

/**
 * A copy of a real chart set marked as a placeholder, the way the dev generator marks its
 * files. Every shipped cash chart set is solved now, so the placeholder guard is tested on
 * this copy: a future chart set that lands as a placeholder must still be refused.
 */
export function asPlaceholder(dataset: PreflopDataset): PreflopDataset {
  return {
    ...structuredClone(dataset),
    isDevPlaceholder: true,
    source: { status: 'dev-placeholder', label: 'Synthetic placeholder charts, to be replaced by solved charts' },
  };
}
