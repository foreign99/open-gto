import type {
  HandFrequencies,
  PreflopChart,
  PreflopDataset,
  Seat,
  TableFormat,
} from '@schema/preflop.types';

/** How a hand is shown by default in Learn: raised always, sometimes, or never. */
export type OpenState = 'always' | 'sometimes' | 'never';

/**
 * Buckets how often the solver raises a hand. `always` at 95 and above, `never` at 5 and
 * below, otherwise `sometimes`. Input is a percentage from 0 to 100. Also exported from
 * `lib/preflop.ts`.
 */
export function classifyOpen(raisePct: number): OpenState {
  if (raisePct >= 95) return 'always';
  if (raisePct <= 5) return 'never';
  return 'sometimes';
}

/**
 * How often a hand is raised, as a percentage, for opening charts: the raise share plus
 * the all-in share. In an opening spot an all-in is a raise, so every screen that tells the
 * learner a number or grades an answer uses this value, and the rest is the fold share.
 */
export function raiseFrequency(freq: HandFrequencies): number {
  return Math.min(100, freq.raise + (freq.allin ?? 0));
}

/**
 * The opening chart for a seat at a table raise size (2, 2.5 or 3), or undefined when the
 * dataset has none. The SB chart for table size 2.5 is found with 2.5, even though it
 * raises to 3bb.
 */
export function findOpenChart(
  dataset: PreflopDataset,
  seat: Seat,
  openSizeBb: number,
): PreflopChart | undefined {
  return dataset.charts.find(
    (chart) =>
      chart.situation === 'open' && chart.heroSeat === seat && chart.openSizeBb === openSizeBb,
  );
}

/** The table raise sizes that have an opening chart for a seat, smallest first. */
export function listOpenSizes(dataset: PreflopDataset, seat: Seat): number[] {
  return dataset.charts
    .filter((chart) => chart.situation === 'open' && chart.heroSeat === seat)
    .map((chart) => chart.openSizeBb)
    .sort((a, b) => a - b);
}

type PlaceholderInfo = Pick<PreflopDataset, 'isDevPlaceholder' | 'source'>;

/** True when the dataset is placeholder data and must be labelled as such. */
export function isPlaceholderDataset(dataset: PlaceholderInfo): boolean {
  return dataset.isDevPlaceholder || dataset.source.status === 'dev-placeholder';
}

/**
 * Whether a drill may start on this dataset. Placeholder data is refused in a production
 * build and allowed in development (with the banner). `isProduction` defaults to the build
 * mode; pass it explicitly in tests.
 */
export function canDrillOn(
  dataset: PlaceholderInfo,
  isProduction: boolean = import.meta.env.PROD,
): boolean {
  return !(isProduction && isPlaceholderDataset(dataset));
}

/** Loads the cash 100bb dataset for a table format. The default is the six-seat one. */
export function loadOpeningDataset(format: TableFormat = '6max'): Promise<PreflopDataset> {
  const load =
    format === '9max'
      ? import('../data/preflop/cash-9max-100bb.json')
      : import('../data/preflop/cash-6max-100bb.json');
  return load.then((m) => m.default as PreflopDataset);
}
