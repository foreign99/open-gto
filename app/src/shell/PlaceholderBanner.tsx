import type { PreflopDataset } from '@schema/preflop.types';
import { TriangleAlert } from 'lucide-react';
import { canDrillOn, isPlaceholderDataset } from '../lib/charts';

interface PlaceholderBannerProps {
  /** The dataset on screen. Nothing is rendered when it is solved data, or not loaded yet. */
  dataset: Pick<PreflopDataset, 'isDevPlaceholder' | 'source'> | null | undefined;
  className?: string;
}

/**
 * A notice that the charts on screen are placeholders. Reuse it above any chart or drill.
 * It also says so when this build refuses to run drills on placeholder data.
 */
export function PlaceholderBanner({ dataset, className = '' }: PlaceholderBannerProps) {
  if (!dataset || !isPlaceholderDataset(dataset)) return null;
  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3.5 py-3 text-sm text-[var(--warn-ink)] ${className}`}
    >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>
        <strong className="font-semibold">Placeholder charts.</strong> These ranges are rough
        stand-ins while the real charts are computed. Do not study from them.
        {!canDrillOn(dataset) && ' Practice is switched off in this build until real charts are in.'}
      </p>
    </div>
  );
}
