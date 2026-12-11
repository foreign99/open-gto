import { OPENING_SEATS_6MAX, type PreflopDataset, type RangeProvenance } from '@schema/preflop.types';
import { isPlaceholderDataset, listOpenSizes } from '../../lib/charts';

export const ENGINE_REPO_URL = 'https://github.com/mortennordbye/cfr-poker-lab';

/** Our public fork of the engine, which holds the code the solved charts were made with. */
export const FORK_REPO_URL = 'https://github.com/foreign99/cfr-poker-lab';

/** The fork at one commit, for the credit line. */
export function forkCommitUrl(commit: string): string {
  return `${FORK_REPO_URL}/commit/${commit}`;
}

/** Joins items as "a", "a and b" or "a, b and c". */
export function joinWithAnd(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "1 big blind" or "2.5 big blinds". */
export function bigBlinds(amount: number): string {
  return `${amount} big ${amount === 1 ? 'blind' : 'blinds'}`;
}

/** Sizes as "2, 2.5 and 3 big blinds". */
export function formatSizeList(sizes: readonly number[]): string {
  return `${joinWithAnd(sizes.map(String))} big blinds`;
}

/** The date a solve finished, for example "7 March 2026". Falls back to the raw text. */
export function formatSolvedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRake(rake: RangeProvenance['rake']): string {
  if (!rake) return 'No rake was taken.';
  return `${rake.percentage}% of the pot, capped at ${bigBlinds(rake.capBb)}, taken only when a flop is seen.`;
}

export function formatIterations(iterations: number): string {
  return iterations.toLocaleString('en-US');
}

export function formatPctOfPot(value: number): string {
  return `${Number(value.toFixed(3))}% of the pot`;
}

export function describeRealization(realization: RangeProvenance['realization']): string {
  return realization === 'calibrated'
    ? 'Estimated, then adjusted to match real postflop solves.'
    : 'Estimated with one flat rule for every hand.';
}

export function shortCommit(commit: string): string {
  return commit.slice(0, 7);
}

export function summariseChecks(checks: RangeProvenance['checks']): string {
  const passed = checks.filter((check) => check.passed).length;
  return `${passed} of ${checks.length} checks passed.`;
}

/** Bytes as "340 KB" or "1.2 MB". Null when the figure is missing. */
export function formatBytes(bytes: number | null): string {
  if (bytes === null) return 'Not recorded';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatOptionalPct(value: number | null): string {
  return value === null ? 'Not recorded' : `${Number(value.toFixed(3))}%`;
}

/** How much more the small blind raises than the other seats, read from the chart labels. */
export function smallBlindExtraBb(dataset: PreflopDataset): number | null {
  const chart = dataset.charts.find((c) => c.situation === 'open' && c.heroSeat === 'SB');
  const match = chart ? /([\d.]+)\s*bb/i.exec(chart.raiseLabel) : null;
  if (!chart || !match) return null;
  const extra = Number(match[1]) - chart.openSizeBb;
  return extra > 0 ? extra : null;
}

export interface TableSettings {
  players: number;
  stackBb: number;
  raiseSizesBb: number[];
  smallBlindExtraBb: number | null;
  rake: string;
}

/** The table settings the dataset was built for, read from the data. */
export function describeSettings(dataset: PreflopDataset): TableSettings {
  const firstSeat = OPENING_SEATS_6MAX[0];
  return {
    players: dataset.format === '6max' ? 6 : 9,
    stackBb: dataset.stackBb,
    raiseSizesBb: listOpenSizes(dataset, firstSeat),
    smallBlindExtraBb: smallBlindExtraBb(dataset),
    rake: formatRake(dataset.source.provenance?.rake ?? dataset.rakeProfile),
  };
}

export function formatSettingsLine(settings: TableSettings): string {
  return `${settings.players} players, ${settings.stackBb} big blinds each.`;
}

export function formatRaiseSizes(settings: TableSettings): string {
  if (settings.raiseSizesBb.length === 0) return 'Not recorded';
  const base = `${formatSizeList(settings.raiseSizesBb)} for every seat except the small blind.`;
  const extra = settings.smallBlindExtraBb;
  if (extra === null) return base;
  const amount = extra === 0.5 ? 'half a big blind' : bigBlinds(extra);
  return `${base} The small blind raises ${amount} more.`;
}

/** True when the dataset is solved and carries the record of how it was made. */
export function solvedProvenance(dataset: PreflopDataset): RangeProvenance | null {
  return isPlaceholderDataset(dataset) ? null : (dataset.source.provenance ?? null);
}
