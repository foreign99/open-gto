import type { HandFrequencies, TableFormat } from '@schema/preflop.types';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { classifyOpen, raiseFrequency } from '../lib/charts';
import { explainHand } from '../lib/explain';
import { OPEN_STATE_LABEL } from '../lib/open-state-style';
import {
  comboCount,
  formatPercent,
  handName,
  seatPhrase,
  spellOutBigBlinds,
  TOTAL_COMBOS,
  type AnyOpeningSeat,
} from '../lib/preflop';
import { exampleFaces, PlayingCard, SUIT_SYMBOL, SuitText } from './drill/PlayingCard';
import '../styles/learn.css';

/** The spot a hand is looked up in. */
export interface HandSpot {
  format: TableFormat;
  seat: AnyOpeningSeat;
  openSizeBb: number;
  /** The chart's own wording for the raise, such as "Raise to 3bb". */
  raiseLabel: string;
}

interface HandDetailProps {
  hand: string;
  frequencies: HandFrequencies;
  spot: HandSpot;
  titleId: string;
  /** Rendered at the top right, beside the title: the dialog puts its close button here. */
  action?: ReactNode;
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5">
      <dt className="text-xs text-[var(--ink-muted)]">{label}</dt>
      <dd className="font-mono-num mt-1 text-lg font-bold">{value}</dd>
    </div>
  );
}

/**
 * One hand in one spot: two example cards, its name, its state in words, the exact raise
 * share, the number of combinations and the one-line explanation.
 */
export function HandDetail({ hand, frequencies, spot, titleId, action }: HandDetailProps) {
  const raisePct = raiseFrequency(frequencies);
  const allinPct = (frequencies.allin ?? 0) >= 0.5 ? (frequencies.allin ?? 0) : 0;
  const { format, seat, openSizeBb, raiseLabel } = spot;
  const faces = exampleFaces(hand);
  // The sentence names the same two cards that are drawn above it.
  const handLabel = faces.map((face) => `${face.rank}${SUIT_SYMBOL[face.suit]}`).join('');

  return (
    <div className="learn-sheet-body">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="drill-hand-compact flex shrink-0 gap-1.5" aria-hidden="true">
            {faces.map((face) => (
              <PlayingCard key={`${face.rank}${face.suit}`} face={face} />
            ))}
          </div>
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-bold text-[var(--ink-primary)]">
              {handName(hand)}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
              <span className="font-mono-num font-semibold text-[var(--ink-primary)]">{hand}</span>
              {' from '}
              {seatPhrase(seat)}
              {'. '}
              {spellOutBigBlinds(raiseLabel)}.
            </p>
          </div>
        </div>
        {action}
      </div>

      <p className="mt-4 text-base font-semibold text-[var(--ink-primary)]">
        {OPEN_STATE_LABEL[classifyOpen(raisePct)]}
      </p>

      <div
        aria-hidden="true"
        className="mt-2 flex h-3 w-full overflow-hidden rounded-full border border-[var(--open-fold-edge)] bg-[var(--open-fold)]"
      >
        <div className="h-full bg-[var(--open-raise)]" style={{ width: `${Math.min(100, raisePct)}%` }} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
        <Figure label="Raise" value={formatPercent(raisePct)} />
        <Figure label="Fold" value={formatPercent(Math.max(0, frequencies.fold))} />
        <Figure label="Combinations" value={comboCount(hand)} />
      </dl>
      <p className="mt-2 text-xs text-[var(--ink-muted)]">
        Combinations are the ways to be dealt this hand, out of {TOTAL_COMBOS.toLocaleString('en-US')}{' '}
        possible two-card hands.
        {allinPct > 0 && ` The raise includes going all in ${formatPercent(allinPct)} of the time.`}
      </p>

      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-primary)]">
        <SuitText text={explainHand({ seat, hand, raisePct, openSizeBb, format, handLabel })} />
      </p>
    </div>
  );
}

interface HandDetailSheetProps {
  /** The hand to show, such as "KTs", or null when the sheet is closed. */
  hand: string | null;
  frequencies: HandFrequencies | null;
  spot: HandSpot;
  onClose: () => void;
}

/**
 * The hand detail as a modal dialog. Focus moves in when it opens, Escape or the close
 * button closes it. A bottom sheet on phones.
 */
export function HandDetailSheet({ hand, frequencies, spot, onClose }: HandDetailSheetProps) {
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

  return (
    <dialog ref={dialog} aria-labelledby="learn-sheet-title" className="learn-sheet" onClose={onClose}>
      {hand !== null && frequencies !== null && (
        <HandDetail
          hand={hand}
          frequencies={frequencies}
          spot={spot}
          titleId="learn-sheet-title"
          action={
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--bg-raised)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          }
        />
      )}
    </dialog>
  );
}

/** What a screen reader hears when a hand is chosen: the panel itself is read on demand. */
function panelStatus(hand: string, frequencies: HandFrequencies): string {
  const raisePct = raiseFrequency(frequencies);
  return `${handName(hand)}: ${OPEN_STATE_LABEL[classifyOpen(raisePct)]}, ${formatPercent(raisePct)}. Details are in the Selected hand panel.`;
}

/** The hand detail as a panel beside the chart, for screens wide enough to hold both. */
export function HandDetailPanel({ hand, frequencies, spot }: Omit<HandDetailSheetProps, 'onClose'>) {
  return (
    <section aria-label="Selected hand" className="learn-panel">
      <p role="status" className="sr-only">
        {hand !== null && frequencies !== null ? panelStatus(hand, frequencies) : ''}
      </p>
      {hand !== null && frequencies !== null ? (
        // Keyed by hand, so each newly chosen hand fades in instead of swapping in place.
        <div key={hand} className="learn-panel-in">
          <HandDetail hand={hand} frequencies={frequencies} spot={spot} titleId="learn-panel-title" />
        </div>
      ) : (
        <div className="learn-sheet-body">
          <h2 className="text-base font-semibold">Pick a hand</h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Choose any hand in the chart to see how often to raise it from this seat, and why.
          </p>
        </div>
      )}
    </section>
  );
}
