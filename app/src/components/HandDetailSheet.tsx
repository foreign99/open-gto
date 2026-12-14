import type { HandFrequencies, TableFormat } from '@schema/preflop.types';
import { ArrowRight, X } from 'lucide-react';
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { classifyOpen, raiseFrequency } from '../lib/charts';
import { closeDecisionText, describeEvGap, isCloseHand } from '../lib/close-mark';
import { explainHand } from '../lib/explain';
import { evOf, openingEvDecimals, openingHandEv } from '../lib/ev-view';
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
import { returnTo } from '../lib/basics-entry';
import { saveSetup } from '../lib/progress';
import { routeHref } from '../shell/routes';
import { BasicsEntry } from './basics/BasicsEntry';
import { exampleFaces, PlayingCard, SUIT_SYMBOL, SuitText } from './drill/PlayingCard';
import { CloseSwatch, StateSwatch } from './learn/ChartLegend';
import { EvNote, EvValue } from './preflop/EvValue';
import '../styles/learn.css';

/** The spot a hand is looked up in. */
export interface HandSpot {
  format: TableFormat;
  seat: AnyOpeningSeat;
  openSizeBb: number;
  /** The chart's own wording for the raise, such as "Raise to 3bb". */
  raiseLabel: string;
  /** How close a gap in value counts as a close decision, in big blinds. Defaults to the chart standard. */
  closeThresholdBb?: number;
}

interface HandDetailProps {
  hand: string;
  frequencies: HandFrequencies;
  spot: HandSpot;
  titleId: string;
  /** Rendered at the top right: the dialog puts its close button here. */
  action?: ReactNode;
}

const RING_RADIUS = 40;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** The raise share as a red ring round the number. The number is read out by the text beside it. */
function RaiseRing({ raisePct }: { raisePct: number }) {
  const gradientId = useId();
  const share = Math.min(100, Math.max(0, raisePct));
  return (
    <div className="learn-ring" aria-hidden="true">
      <svg viewBox="0 0 92 92">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--open-raise-hi)" />
            <stop offset="1" stopColor="var(--open-raise-lo)" />
          </linearGradient>
        </defs>
        <circle className="learn-ring-track" cx="46" cy="46" r={RING_RADIUS} />
        {share > 0 && (
          <circle
            className="learn-ring-value"
            cx="46"
            cy="46"
            r={RING_RADIUS}
            stroke={`url(#${gradientId})`}
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - share / 100)}
            style={{ '--ring-length': RING_LENGTH } as CSSProperties}
          />
        )}
      </svg>
      <span className="learn-ring-label">
        <b className="font-num">{formatPercent(raisePct).replace('under 1%', '<1%')}</b>
        <span>raise</span>
      </span>
    </div>
  );
}

/** "7.2": how many of the hand's combinations are raised on average. */
function raisedCombos(hand: string, raisePct: number): string {
  return ((comboCount(hand) * raisePct) / 100).toFixed(1).replace(/\.0$/, '');
}

/**
 * What raising is worth against folding for this hand, and the close-decision line when the
 * solver marked it a near-tie. Nothing for a chart that has no values.
 */
function HandValue({ frequencies, thresholdBb }: { frequencies: HandFrequencies; thresholdBb?: number }) {
  const gap = describeEvGap(frequencies.evGapBb);
  const isClose = isCloseHand(frequencies);
  if (!gap && !isClose) return null;
  return (
    <div className="learn-hand-value">
      {isClose && (
        <p className="learn-hand-close">
          <CloseSwatch />
          <span>
            <strong>{closeDecisionText(thresholdBb)}.</strong> Either choice is fine.
          </span>
        </p>
      )}
      {gap && <p className="learn-hand-gap">{gap}</p>}
    </div>
  );
}

/**
 * What each action is worth for this hand, next to how often it is used: fold, the raise and,
 * when the solve stored it, the all-in. Nothing for a chart or a hand that has no EV.
 */
function HandEv({ frequencies, raiseLabel }: { frequencies: HandFrequencies; raiseLabel: string }) {
  const ev = openingHandEv(frequencies);
  const decimals = openingEvDecimals(frequencies);
  const rows = [
    { key: 'fold', label: 'Fold', share: frequencies.fold },
    { key: 'raise', label: spellOutBigBlinds(raiseLabel), share: raiseFrequency(frequencies) },
    { key: 'allin', label: 'Go all in', share: frequencies.allin ?? 0 },
  ]
    .map((row) => ({ ...row, ev: evOf(ev, row.key) }))
    .filter((row) => row.ev !== null);
  if (rows.length === 0) return null;
  return (
    <div className="learn-hand-ev">
      <dl className="learn-ev-rows">
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd className="font-num">
              {formatPercent(row.share)}
              <EvValue value={row.ev as number} decimals={decimals} />
            </dd>
          </div>
        ))}
      </dl>
      <EvNote />
    </div>
  );
}

/** Opens Practice on this seat and raise size, by storing them as the drill setup first. */
function PractiseLink({ spot }: { spot: HandSpot }) {
  const { format, seat, openSizeBb } = spot;
  const keepSetup = () => saveSetup(format === '9max' ? { seat, openSizeBb, format } : { seat, openSizeBb });
  return (
    <a href={routeHref('/practice')} onClick={keepSetup} className="btn-metal focus-ring learn-hand-cta">
      Practice from {seatPhrase(seat)}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </a>
  );
}

/**
 * One hand in one spot: two example cards, the raise share as a ring, its name, its state in
 * words, the one-line explanation, the number of combinations and a way into Practice.
 */
export function HandDetail({ hand, frequencies, spot, titleId, action }: HandDetailProps) {
  const raisePct = raiseFrequency(frequencies);
  const allinPct = (frequencies.allin ?? 0) >= 0.5 ? (frequencies.allin ?? 0) : 0;
  const { format, seat, openSizeBb, raiseLabel } = spot;
  const state = classifyOpen(raisePct);
  const faces = exampleFaces(hand);
  // The sentence names the same two cards that are drawn above it.
  const handLabel = faces.map((face) => `${face.rank}${SUIT_SYMBOL[face.suit]}`).join('');

  return (
    <div className="learn-hand">
      <div className="learn-hand-top">
        <div className="learn-hand-cards" aria-hidden="true">
          {faces.map((face) => (
            <PlayingCard key={`${face.rank}${face.suit}`} face={face} />
          ))}
        </div>
        <RaiseRing raisePct={raisePct} />
        {action}
      </div>

      <div>
        <div className="learn-hand-title">
          <h2 id={titleId} className="learn-hand-name">
            {handName(hand)}
          </h2>
          <span className="learn-hand-code font-num">{hand}</span>
        </div>
        <p className="learn-hand-state">
          <StateSwatch state={state} />
          <span>
            {OPEN_STATE_LABEL[state]} from {seatPhrase(seat)}
            <span className="sr-only">, raised {formatPercent(raisePct)} of the time</span>
          </span>
        </p>
        {raiseLabel && state !== 'never' && (
          <p className="learn-hand-size">{spellOutBigBlinds(raiseLabel)}.</p>
        )}
        <HandValue frequencies={frequencies} thresholdBb={spot.closeThresholdBb} />
        <HandEv frequencies={frequencies} raiseLabel={raiseLabel} />
      </div>

      <p className="learn-hand-why">
        <SuitText text={explainHand({ seat, hand, raisePct, openSizeBb, format, handLabel, close: isCloseHand(frequencies) })} />
      </p>

      <div>
        <dl className="learn-facts">
          <div>
            <dt>Combinations</dt>
            <dd className="font-num">{comboCount(hand)}</dd>
          </div>
          <div>
            <dt>Of them raised</dt>
            <dd className="font-num">{raisedCombos(hand, raisePct)}</dd>
          </div>
        </dl>
        <p className="learn-facts-note">
          Combinations are the ways to be dealt this hand, out of {TOTAL_COMBOS.toLocaleString('en-US')}{' '}
          possible two-card hands.
          {allinPct > 0 && ` The raise includes going all in ${formatPercent(allinPct)} of the time.`}
        </p>
      </div>

      <PractiseLink spot={spot} />
      <BasicsEntry
        screen="hand-detail"
        variant="text"
        label="What do these words mean? Start from the basics"
        onOpen={returnTo('/learn', 'the charts')}
      />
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
        <div className="learn-sheet-body">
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
                className="btn-quiet focus-ring learn-sheet-close"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            }
          />
        </div>
      )}
    </dialog>
  );
}

/** What a screen reader hears when a hand is chosen: the panel itself is read on demand. */
function panelStatus(hand: string, frequencies: HandFrequencies): string {
  const raisePct = raiseFrequency(frequencies);
  const close = isCloseHand(frequencies) ? ', close decision' : '';
  return `${handName(hand)}: ${OPEN_STATE_LABEL[classifyOpen(raisePct)]}, ${formatPercent(raisePct)}${close}. Details are in the Selected hand panel.`;
}

/** The hand detail as a panel beside the chart, for screens wide enough to hold both. */
export function HandDetailPanel({ hand, frequencies, spot }: Omit<HandDetailSheetProps, 'onClose'>) {
  const isShown = hand !== null && frequencies !== null;
  return (
    <section aria-label="Selected hand" className={isShown ? 'learn-panel panel' : 'learn-panel-empty'}>
      <p role="status" className="sr-only">
        {isShown ? panelStatus(hand, frequencies) : ''}
      </p>
      {isShown ? (
        // Keyed by hand, so each newly chosen hand fades in instead of swapping in place.
        <div key={hand} className="learn-panel-in">
          <HandDetail hand={hand} frequencies={frequencies} spot={spot} titleId="learn-panel-title" />
        </div>
      ) : (
        <div className="learn-empty">
          <div className="learn-empty-cards" aria-hidden="true">
            <span />
            <span />
          </div>
          <h2 className="learn-empty-title">Pick a hand</h2>
          <p className="learn-empty-text">
            Choose any hand in the chart to see how often to raise it from this seat, and why.
          </p>
        </div>
      )}
    </section>
  );
}
