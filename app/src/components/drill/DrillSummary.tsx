import { useEffect, useRef } from 'react';
import type { SessionSummary } from '../../lib/drill';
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
}

/** End of a session: accuracy on first attempts, the missed hands and what to do next. */
export function DrillSummary({ summary, reviewCount, onReview, onNewSession, onChangeSetup }: DrillSummaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const { firstAttempts, correct, accuracyPct, missed } = summary;

  return (
    <div className="practise-summary">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="mt-2 text-xl font-bold outline-none">
          Session finished
        </h2>
        <p className="mt-3 text-3xl font-bold font-mono-num">{accuracyPct === null ? 'No answers' : `${accuracyPct}%`}</p>
        <p className="mt-1 text-base">
          You got {correct} of {firstAttempts} right the first time. Best and Fine count as right.
        </p>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Second looks at missed hands are not counted.
        </p>

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {(['best', 'fine', 'rarely', 'mistake'] as const).map((grade) => (
            <li key={grade} className="flex items-center gap-2">
              <GradeBadge grade={grade} />
              <span className="font-mono-num">{summary.counts[grade]}</span>
            </li>
          ))}
        </ul>

        <section aria-labelledby="practise-missed" className="mt-8">
          <h3 id="practise-missed" className="text-lg font-bold">
            Hands to review
          </h3>
          {missed.length === 0 ? (
            <p className="mt-2 text-base text-[var(--ink-muted)]">You did not miss any hand this time.</p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
              {missed.map(({ card, answer, grade, bestAnswer, retryGrade }) => (
                <li
                  key={card.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
                >
                  <div className="flex items-center gap-3">
                    <HandCards faces={card.faces} compact />
                    <div className="min-w-0">
                      <p className="text-base font-semibold">
                        <span className="font-mono-num">{card.hand}</span> from {seatName(card.seat)}
                      </p>
                      <p className="text-sm text-[var(--ink-muted)]">{card.openSizeBb}bb raise</p>
                    </div>
                  </div>
                  <p className="mt-2 text-base">
                    You chose {ANSWER_LABEL[answer]} ({GRADE_LABEL[grade]}). The better choice is{' '}
                    <strong>{ANSWER_LABEL[bestAnswer]}</strong>.
                  </p>
                  {retryGrade && (
                    <p className="mt-1 text-sm text-[var(--ink-muted)]">
                      Second look: {GRADE_LABEL[retryGrade]}.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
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
      </div>

      <section aria-labelledby="practise-key">
        <h3 id="practise-key" className="text-lg font-bold">
          How answers are graded
        </h3>
        <div className="mt-2">
          <GradeKey />
        </div>
      </section>
    </div>
  );
}
