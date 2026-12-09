import { useEffect, useId, useRef, useState } from 'react';
import { isPlaceholderDataset } from '../lib/charts';
import { useOpeningDataset } from './useOpeningDataset';

/**
 * The amber "Placeholder charts" chip in the top bar, shown on every page while the charts
 * are stand-ins. It opens a short note. Each chart also carries its own one-line notice
 * (PlaceholderBanner), so the warning never depends on opening this.
 */
export function StatusChip() {
  const dataset = useOpeningDataset();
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

  if (!dataset || !isPlaceholderDataset(dataset)) return null;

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
            These charts are rough stand-ins while the real charts are computed. Do not study
            from them. The charts and the drill switch to solver output when it is ready.
          </p>
        </div>
      )}
    </div>
  );
}
