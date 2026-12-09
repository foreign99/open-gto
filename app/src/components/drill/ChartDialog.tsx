import { CLOSE_MARK_THRESHOLD_BB, type HandFrequencies } from '@schema/preflop.types';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { DrillCard } from '../../lib/drill';
import { hasCloseHands } from '../../lib/close-mark';
import { seatPhrase } from '../../lib/preflop';
import { ChartLegend, CloseLegend } from '../learn/ChartLegend';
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
  const withMarks = hasCloseHands(hands);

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
    <dialog ref={dialog} aria-labelledby="practise-chart-title" className="practise-chart" onClose={onClose}>
      {isOpen && (
        <div className="practise-chart-body">
          <div className="practise-chart-head">
            <div className="min-w-0">
              <h2 id="practise-chart-title" className="practise-chart-title">
                Raising first from {seatPhrase(card.seat)}
              </h2>
              <p className="practise-chart-sub">
                Raise {raiseSizeText(card.raiseLabel)}. Your hand,{' '}
                <span className="font-num font-semibold text-[var(--ink-primary)]">{card.hand}</span>, is ringed.
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="practise-chart-close focus-ring">
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <ChartLegend showExact={false} />
          {withMarks && <CloseLegend thresholdBb={CLOSE_MARK_THRESHOLD_BB} />}
          <PreflopMatrix
            hands={hands}
            showExact={false}
            selectedHand={card.hand}
            opensDialog={false}
            onSelectHand={() => {}}
            readOnly
            closeThresholdBb={withMarks ? CLOSE_MARK_THRESHOLD_BB : undefined}
            label={`Opening chart for ${seatPhrase(card.seat)}`}
          />
        </div>
      )}
    </dialog>
  );
}
