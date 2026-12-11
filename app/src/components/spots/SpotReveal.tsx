import type { Spot } from '@schema/spots.types';
import { CircleAlert, CircleCheck, Check } from 'lucide-react';
import { forwardRef } from 'react';
import { gradePick, mostFrequentAction, namedOptions, optionOf, wholePercent, type PickGrade } from '../../lib/spots';
import { SuitText } from '../drill/PlayingCard';
import { AnswerNumbers } from './AnswerNumbers';

interface SpotRevealProps {
  spot: Spot;
  /** The solve's label of the action the player picked. */
  pick: string;
}

const GRADE_WORDS: Record<PickGrade, string> = {
  most: 'What the solve does most',
  also: 'Also played',
  rare: 'Rarely played',
};

const GRADE_ICON = { most: CircleCheck, also: Check, rare: CircleAlert } as const;

/** The grade sentence: what the pick is, how often the solve plays it, and what it plays most. */
export function gradeSentence(spot: Spot, pick: string): string {
  const { grade, share } = gradePick(spot.answer.freq.main, pick);
  const options = namedOptions(spot.question.options, spot.potBb);
  const picked = optionOf(options, pick)?.inSentence ?? pick;
  const top = mostFrequentAction(spot.answer.freq.main);
  const topLabel = optionOf(options, top)?.inSentence ?? top;
  const topShare = wholePercent(spot.answer.freq.main[top] ?? 0);
  const own = `You picked ${picked}. The solve plays it ${wholePercent(share)}% of the time.`;
  if (grade === 'most') return own;
  return `${own} It plays ${topLabel} most often, ${topShare}% of the time.`;
}

/** The line about how clear the spot is. Close spots say the solve mixes; a rare pick gets none. */
export function closenessSentence(spot: Spot, pick: string): string | null {
  const { grade } = gradePick(spot.answer.freq.main, pick);
  if (grade === 'rare') return null;
  return spot.answer.closeness === 'close'
    ? 'This is a close spot. The solve mixes its actions here.'
    : 'This is a clear spot: both of our runs agree.';
}

/**
 * What the player sees after answering: the grade, the frequency bar, the value gap, the
 * explanation and the caveat. It takes focus when it appears, so a keyboard or screen reader
 * user lands on the answer.
 */
export const SpotReveal = forwardRef<HTMLElement, SpotRevealProps>(function SpotReveal({ spot, pick }, ref) {
  const { grade } = gradePick(spot.answer.freq.main, pick);
  const Icon = GRADE_ICON[grade];
  const closeness = closenessSentence(spot, pick);
  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="spot-reveal-h" className="spot-reveal panel focus-ring" data-grade={grade}>
      <p className="eyebrow">The answer</p>
      <h2 id="spot-reveal-h" className="spot-reveal-title">
        <SuitText text={spot.title} />
      </h2>
      <p className="spot-grade" data-grade={grade}>
        <Icon aria-hidden="true" strokeWidth={2} />
        <span>
          <strong>{GRADE_WORDS[grade]}</strong>
          <span className="spot-grade-text">{gradeSentence(spot, pick)}</span>
          {closeness && <span className="spot-grade-text">{closeness}</span>}
        </span>
      </p>
      <AnswerNumbers options={namedOptions(spot.question.options, spot.potBb)} answer={spot.answer} pick={pick} showSecondRun />
      <p className="spot-explain">
        <SuitText text={spot.explanation.text} />
      </p>
      {spot.caveat && (
        <div role="note" className="spot-caveat">
          <strong>Caveat</strong>
          <p>
            <SuitText text={spot.caveat} />
          </p>
        </div>
      )}
    </section>
  );
});
