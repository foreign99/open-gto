import type { HandFrequencies, Seat6Max } from '@schema/preflop.types';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { classifyOpen, raiseFrequency } from '../lib/charts';
import { explainHand } from '../lib/explain';
import { OPEN_STATE_LABEL } from '../lib/open-state-style';
import {
  comboCount,
  formatPercent,
  getSeatInfo,
  handName,
  spellOutBigBlinds,
  TOTAL_COMBOS,
} from '../lib/preflop';
import '../styles/learn.css';

interface HandDetailSheetProps {
  /** The hand to show, such as "KTs", or null when the sheet is closed. */
  hand: string | null;
  frequencies: HandFrequencies | null;
  seat: Seat6Max;
  openSizeBb: number;
  /** The chart's own wording for the raise, such as "Raise to 3bb". */
  raiseLabel: string;
  onClose: () => void;
}

/**
 * A modal dialog about one hand: its name, its state in words, the exact raise share, the
 * number of combinations and the one-line explanation. Focus moves in when it opens, Escape
 * or the close button closes it. A bottom sheet on phones.
 */
export function HandDetailSheet({
  hand,
  frequencies,
  seat,
  openSizeBb,
  raiseLabel,
  onClose,
}: HandDetailSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isOpen = hand !== null && frequencies !== null;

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

  const raisePct = frequencies ? raiseFrequency(frequencies) : 0;
  const allinPct = frequencies && (frequencies.allin ?? 0) >= 0.5 ? (frequencies.allin ?? 0) : 0;
  const state = classifyOpen(raisePct);
  const combos = hand ? comboCount(hand) : 0;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="learn-sheet-title"
      className="learn-sheet"
      onClose={onClose}
    >
      {isOpen && hand && (
        <div className="learn-sheet-body">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="learn-sheet-title" className="text-xl font-bold text-[var(--ink-primary)]">
                {handName(hand)}
              </h2>
              <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
                <span className="font-mono-num font-semibold text-[var(--ink-primary)]">{hand}</span>
                {' from the '}
                {getSeatInfo(seat).name}
                {'. '}
                {spellOutBigBlinds(raiseLabel)}.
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

          <p className="mt-4 text-base font-semibold text-[var(--ink-primary)]">
            {OPEN_STATE_LABEL[state]}
          </p>

          <div
            aria-hidden="true"
            className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-[var(--action-fold)]"
          >
            <div
              className="h-full bg-[var(--action-raise-mid)]"
              style={{ width: `${Math.min(100, raisePct)}%` }}
            />
          </div>

          <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5">
              <dt className="text-xs text-[var(--ink-muted)]">Raise</dt>
              <dd className="font-mono-num mt-1 text-lg font-bold">{formatPercent(raisePct)}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5">
              <dt className="text-xs text-[var(--ink-muted)]">Fold</dt>
              <dd className="font-mono-num mt-1 text-lg font-bold">
                {formatPercent(Math.max(0, frequencies?.fold ?? 0))}
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5">
              <dt className="text-xs text-[var(--ink-muted)]">Combinations</dt>
              <dd className="font-mono-num mt-1 text-lg font-bold">{combos}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">
            Combinations are the ways to be dealt this hand, out of {TOTAL_COMBOS.toLocaleString('en-US')}{' '}
            possible two-card hands.
            {allinPct > 0 && ` The raise includes going all in ${formatPercent(allinPct)} of the time.`}
          </p>

          <p className="mt-4 text-sm leading-relaxed text-[var(--ink-primary)]">
            {explainHand({ seat, hand, raisePct, openSizeBb })}
          </p>
        </div>
      )}
    </dialog>
  );
}
