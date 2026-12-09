import { useEffect, useId, useRef, useState } from 'react';
import { tableSizeWord } from '../components/table/TableSizeSwitch';
import { isPlaceholderDataset } from '../lib/charts';
import { useShownFormat } from './shown-format';
import { useOpeningDataset } from './useOpeningDataset';

/**
 * The amber "Placeholder charts" chip in the top bar, shown only while placeholder charts are on
 * screen (the table size a page is showing is reported through shown-format). It opens a short
 * note. Each chart also carries its own one-line notice (PlaceholderBanner), so the warning
 * never depends on opening this.
 */
export function StatusChip() {
  const shownFormat = useShownFormat();
  const dataset = useOpeningDataset(shownFormat ?? '6max');
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const noteId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  if (shownFormat === null || !dataset || !isPlaceholderDataset(dataset)) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={noteId}
        onClick={() => setIsOpen((open) => !open)}
        className="shell-pill shell-chip focus-ring"
      >
        <span className="notice-dot" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Placeholder charts</span>
      </button>
      {isOpen && (
        <div id={noteId} className="shell-popover">
          <p className="mb-1.5 font-semibold text-[var(--warn-ink)]">Placeholder charts</p>
          <p>
            The {tableSizeWord(dataset.format)} charts are still being solved, so these are rough
            stand-ins and not real strategy. Do not study from them. They switch to solver output
            when it is ready.
          </p>
        </div>
      )}
    </div>
  );
}
