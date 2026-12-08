import { Grid3x3, Layers } from 'lucide-react';

export type ViewTab = 'grid' | 'groups';

interface ViewControlsProps {
  viewTab: ViewTab;
  onViewTab: (tab: ViewTab) => void;
  isSimplified: boolean;
  onToggleSimplified: () => void;
  showGuides: boolean;
  onShowGuides: (show: boolean) => void;
}

function tabClass(active: boolean): string {
  return `focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
    active
      ? 'bg-[var(--brand-primary)] text-[var(--brand-ink)]'
      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
  }`;
}

export function ViewControls({
  viewTab,
  onViewTab,
  isSimplified,
  onToggleSimplified,
  showGuides,
  onShowGuides,
}: ViewControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="How to show the strategy"
        className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-0.5"
      >
        <button
          type="button"
          aria-pressed={viewTab === 'groups'}
          onClick={() => onViewTab('groups')}
          className={tabClass(viewTab === 'groups')}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Hand groups</span>
        </button>
        <button
          type="button"
          aria-pressed={viewTab === 'grid'}
          onClick={() => onViewTab('grid')}
          className={tabClass(viewTab === 'grid')}
        >
          <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>13 by 13 grid</span>
        </button>
      </div>

      {viewTab === 'grid' && (
        <>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-semibold text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={showGuides}
              onChange={(e) => onShowGuides(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>Mark pairs</span>
          </label>
          <button
            type="button"
            role="switch"
            aria-checked={isSimplified}
            onClick={onToggleSimplified}
            className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-semibold text-[var(--ink-primary)]"
          >
            <span>Simplified colours</span>
            <span
              aria-hidden="true"
              className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                isSimplified ? 'bg-[var(--brand-primary)]' : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                className={`h-3 w-3 rounded-full bg-[var(--ink-primary)] transition-transform ${
                  isSimplified ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </>
      )}
    </div>
  );
}
