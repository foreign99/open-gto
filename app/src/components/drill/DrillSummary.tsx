import { useEffect, useRef, useState } from 'react';
import { ladderIds } from '../../lib/basics';
import { SCREEN_DEPENDS, type EntryTarget } from '../../lib/basics-entry';
import { hasUnpassedDependency } from '../../lib/basics-offer';
import { loadBasicsProgress } from '../../lib/basics-progress';
import type { SessionSummary } from '../../lib/drill';
import { BasicsEntry } from '../basics/BasicsEntry';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './buttons';
import { ANSWER_LABEL, GRADE_LABEL } from './grade-text';
import { GradeBadge, GradeKey } from './GradeKey';
import { HandCards } from './PlayingCard';
import { seatName } from './seat-info';

interface DrillSummaryProps {
  summary: SessionSummary;
  /** Hands on the review list right now; the button is hidden at 0. */
  reviewCount: number;
  onReview: () => void;
  onNewSession: () => void;
  onChangeSetup: () => void;
  onOpenBasics: (target: EntryTarget) => void;
}

/** Under this share right, the summary points to the basics. */
const LOW_ACCURACY_PCT = 60;

/** End of a session: accuracy on first attempts, the missed hands and what to do next. */
export function DrillSummary({ summary, reviewCount, onReview, onNewSession, onChangeSetup, onOpenBasics }: DrillSummaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const { firstAttempts, correct, accuracyPct, missed } = summary;
  const [basicsUnpassed] = useState(() =>
    hasUnpassedDependency(loadBasicsProgress(), ladderIds(), SCREEN_DEPENDS['practise-summary']),
  );
  const offerBasics = accuracyPct !== null && accuracyPct < LOW_ACCURACY_PCT && basicsUnpassed;

  return (
    <div className="practise-summary">
      <div className="practise-summary-main">
        <section className="practise-summary-hero panel" aria-labelledby="practise-finished">
          <h2 id="practise-finished" ref={headingRef} tabIndex={-1} className="practise-summary-title outline-none">
            Session finished
          </h2>
          <p className="practise-summary-score display font-num">
            {accuracyPct === null ? 'No answers' : `${accuracyPct}%`}
          </p>
          <p className="practise-summary-line">
            You got {correct} of {firstAttempts} right the first time. Best and Fine count as right.
          </p>
          <p className="practise-summary-note">Second looks at missed hands are not counted.</p>

          <ul className="practise-summary-counts">
            {(['best', 'fine', 'rarely', 'mistake'] as const).map((grade) => (
              <li key={grade}>
                <GradeBadge grade={grade} />
                <span className="font-num">{summary.counts[grade]}</span>
              </li>
            ))}
          </ul>

          <div className="practise-summary-actions">
            {reviewCount > 0 && (
              <button type="button" onClick={onReview} className={PRIMARY_BUTTON}>
                Practise these again
              </button>
            )}
            <button type="button" onClick={onNewSession} className={reviewCount > 0 ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
              New session
            </button>
            <button type="button" onClick={onChangeSetup} className={SECONDARY_BUTTON}>
              Change seat or size
            </button>
          </div>
          {offerBasics && (
            <BasicsEntry
              screen="practise-summary"
              variant="button"
              helper="The basics cover seat names and how to read the chart."
              onOpen={onOpenBasics}
            />
          )}
        </section>

        <section aria-labelledby="practise-missed" className="practise-missed">
          <h3 id="practise-missed" className="practise-section-title">
            Hands to review
          </h3>
          {missed.length === 0 ? (
            <p className="practise-card-lede">You did not miss any hand this time.</p>
          ) : (
            <ul className="practise-missed-list">
              {missed.map(({ card, answer, grade, bestAnswer, retryGrade }) => (
                <li key={card.id} className="practise-missed-item panel">
                  <div className="flex items-center gap-3">
                    <HandCards faces={card.faces} compact />
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] font-semibold">
                        <span className="font-num">{card.hand}</span> from {seatName(card.seat)}
                      </p>
                      <p className="text-sm text-[var(--ink-muted)]">{card.openSizeBb}bb raise</p>
                    </div>
                  </div>
                  <p className="practise-missed-text">
                    You chose {ANSWER_LABEL[answer]} ({GRADE_LABEL[grade]}). The better choice is{' '}
                    <strong>{ANSWER_LABEL[bestAnswer]}</strong>.
                  </p>
                  {retryGrade && (
                    <p className="practise-missed-retry">Second look: {GRADE_LABEL[retryGrade]}.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="practise-key" className="practise-card practise-summary-key panel">
        <h3 id="practise-key" className="practise-card-title">
          How answers are graded
        </h3>
        <div className="mt-3">
          <GradeKey />
        </div>
      </section>
    </div>
  );
}
