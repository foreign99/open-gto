import { Grid3x3, Layers } from 'lucide-react';

export type ViewTab = 'grid' | 'groups';

interface ViewControlsProps {
  viewTab: ViewTab;
  onViewTab: (tab: ViewTab) => void;
  isSimplified: boolean;
  onToggleSimplified: () => void;
  showGuides: boolean;
  onShowGuides: (show: boolean) => void;
  /** False where the grid and the hand groups sit side by side and there is nothing to switch. */
  showTabs?: boolean;
}

export function ViewControls({
  viewTab,
  onViewTab,
  isSimplified,
  onToggleSimplified,
  showGuides,
  onShowGuides,
  showTabs = true,
}: ViewControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
      {showTabs && (
      <div role="group" aria-label="How to show the strategy" className="explore-segments">
        <button
          type="button"
          aria-pressed={viewTab === 'groups'}
          onClick={() => onViewTab('groups')}
          className="explore-segment focus-ring"
        >
          <Layers className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Hand groups</span>
        </button>
        <button
          type="button"
          aria-pressed={viewTab === 'grid'}
          onClick={() => onViewTab('grid')}
          className="explore-segment focus-ring"
        >
          <Grid3x3 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>13 by 13 grid</span>
        </button>
      </div>
      )}

      {viewTab === 'grid' && (
        <div className={`flex flex-wrap items-center gap-1 ${showTabs ? 'sm:ml-auto' : ''}`}>
          <label className="explore-toggle">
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
            className="explore-toggle focus-ring"
          >
            <span className="explore-switch" aria-hidden="true">
              <span />
            </span>
            <span>Simplified colours</span>
          </button>
        </div>
      )}
    </div>
  );
}
