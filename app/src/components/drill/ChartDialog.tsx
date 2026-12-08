import type { HandFrequencies } from '@schema/preflop.types';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { DrillCard } from '../../lib/drill';
import { seatPhrase } from '../../lib/preflop';
import { ChartLegend } from '../learn/ChartLegend';
import { PreflopMatrix } from '../PreflopMatrix';
import { raiseSizeText } from './seat-info';
import '../../styles/learn.css';

interface ChartDialogProps {
  card: DrillCard;
  hands: Record<string, HandFrequencies>;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * The whole opening chart the hand was dealt from, with that hand ringed. A modal dialog:
 * Escape, the close button or a click on the backdrop closes it.
 */
export function ChartDialog({ card, hands, isOpen, onClose }: ChartDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (isOpen && !element.open) element.showModal();
    if (!isOpen && element.open) element.close();
  }, [isOpen]);

  // A click on the dimmed backdrop lands on the dialog element itself, not on its content.
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const closeOnBackdrop = (event: MouseEvent) => {
      if (event.target === element) onClose();
    };
    element.addEventListener('click', closeOnBackdrop);
    return () => element.removeEventListener('click', closeOnBackdrop);
  }, [onClose]);

  return (
    <dialog ref={dialog} aria-labelledby="practise-chart-title" className="learn-sheet practise-chart" onClose={onClose}>
      {isOpen && (
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="practise-chart-title" className="text-lg font-bold">
                Raising first from {seatPhrase(card.seat)}
              </h2>
              <p className="text-sm text-[var(--ink-muted)]">
                Raise {raiseSizeText(card.raiseLabel)}. Your hand,{' '}
                <span className="font-mono-num font-semibold">{card.hand}</span>, is ringed.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--bg-raised)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <ChartLegend showExact={false} />
          <PreflopMatrix
            hands={hands}
            showExact={false}
            selectedHand={card.hand}
            opensDialog={false}
            onSelectHand={() => {}}
            readOnly
            label={`Opening chart for ${seatPhrase(card.seat)}`}
          />
        </div>
      )}
    </dialog>
  );
}
