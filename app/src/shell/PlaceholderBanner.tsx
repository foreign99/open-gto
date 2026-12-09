import type { PreflopDataset } from '@schema/preflop.types';
import { canDrillOn, isPlaceholderDataset } from '../lib/charts';

interface PlaceholderBannerProps {
  /** The dataset on screen. Nothing is rendered when it is solved data, or not loaded yet. */
  dataset: Pick<PreflopDataset, 'isDevPlaceholder' | 'source'> | null | undefined;
  className?: string;
}

/**
 * The one-line notice that the charts on screen are placeholders: an amber dot and the text.
 * Put it next to any chart or drill. It also says so when this build refuses to run drills
 * on placeholder data. The top bar carries the same warning as a chip (StatusChip).
 */
export function PlaceholderBanner({ dataset, className = '' }: PlaceholderBannerProps) {
  if (!dataset || !isPlaceholderDataset(dataset)) return null;
  return (
    <div role="status" className={`flex items-start gap-2.5 text-[0.8125rem] leading-snug text-[var(--ink-muted)] ${className}`}>
      <span className="notice-dot mt-[0.3rem]" aria-hidden="true" />
      <p>
        <strong className="font-medium text-[var(--warn-ink)]">Placeholder charts.</strong> These charts
        are rough stand-ins while the real charts are computed. Do not study from them.
        {!canDrillOn(dataset) && ' Drills are switched off in this build until real charts are in.'}
      </p>
    </div>
  );
}
