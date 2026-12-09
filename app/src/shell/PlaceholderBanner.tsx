import type { PreflopDataset } from '@schema/preflop.types';
import { tableSizeWord } from '../components/table/TableSizeSwitch';
import { canDrillOn, isPlaceholderDataset } from '../lib/charts';
import { SlimNote } from './SlimNote';

interface PlaceholderBannerProps {
  /** The dataset on screen. Nothing is rendered when it is solved data, or not loaded yet. */
  dataset: Pick<PreflopDataset, 'format' | 'isDevPlaceholder' | 'source'> | null | undefined;
  className?: string;
}

/**
 * The one-line notice that the charts on screen are placeholders: an amber dot and the text.
 * Put it next to any chart or drill. It says which table size it is about, and also says so
 * when this build refuses to run drills on placeholder data. The top bar carries the same
 * warning as a chip (StatusChip), only while placeholder charts are on screen.
 */
export function PlaceholderBanner({ dataset, className = '' }: PlaceholderBannerProps) {
  if (!dataset || !isPlaceholderDataset(dataset)) return null;
  const table = tableSizeWord(dataset.format);
  return (
    <SlimNote role="status" className={className}>
      <strong className="font-medium text-[var(--warn-ink)]">Placeholder charts.</strong> The {table}{' '}
      charts are still being solved, so these are rough stand-ins and not real strategy. Do not study
      from them.
      {!canDrillOn(dataset) && ` ${capitalise(table)} drills are switched off in this build until the real charts are in.`}
    </SlimNote>
  );
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
