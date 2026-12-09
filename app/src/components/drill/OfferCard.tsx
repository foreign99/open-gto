import { GraduationCap } from 'lucide-react';
import { ENTRY_LABEL, useEntryTarget } from '../basics/BasicsEntry';
import type { EntryTarget } from '../../lib/basics-entry';
import { OFFER_WINDOW } from '../../lib/basics-offer';
import { opensInThisTab } from '../../shell/link-click';
import '../../styles/basics-entry.css';

const NUMBER_WORDS: Readonly<Record<number, string>> = { 3: 'Three', 4: 'Four', 5: 'Five' };

/** "Three misses in the last five hands." The count is the real one, up to five. */
export function offerTitle(misses: number): string {
  const word = NUMBER_WORDS[Math.min(Math.max(misses, 3), OFFER_WINDOW)];
  return `${word} misses in the last five hands.`;
}

/**
 * What the live region adds after the grade when the card appears. It names the link but not where
 * it is: the card is above "Next hand" on a desktop, below it on a phone, and before it in reading order.
 */
export function offerAnnouncement(misses: number): string {
  return `${offerTitle(misses)} This result offers a link to Start from the basics.`;
}

export interface OfferProps {
  /** Misses among the last five first attempts, when the offer was shown. */
  misses: number;
  /** Following the link: the drill is paused and the lesson opens. */
  onTake: (target: EntryTarget) => void;
  onDismiss: () => void;
}

/**
 * The struggle offer, in the result panel of the hand that triggered it. It is not a dialog and
 * never takes focus: Space and Enter still mean "Next hand", and Tab reaches these two buttons.
 */
export function OfferCard({ misses, onTake, onDismiss }: OfferProps) {
  const target = useEntryTarget('practise-result');
  if (!target) return null;
  return (
    <section className="offer-card" aria-labelledby="offer-title">
      <h3 id="offer-title" className="offer-card-title">
        {offerTitle(misses)}
      </h3>
      <p className="offer-card-text">
        If seat names or the chart are new to you, the basics take about five minutes. Your drill will be waiting.
      </p>
      <div className="offer-card-actions">
        <a
          href={target.href}
          onClick={(event) => {
            if (opensInThisTab(event)) onTake(target);
          }}
          className="focus-ring btn-quiet basics-entry-btn"
        >
          <GraduationCap aria-hidden="true" />
          {ENTRY_LABEL}
        </a>
        <button type="button" onClick={onDismiss} className="focus-ring offer-dismiss">
          Not now
        </button>
      </div>
    </section>
  );
}
