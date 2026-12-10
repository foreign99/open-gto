import type { SpotAnswer } from '@schema/spots.types';
import { formatBb, mostFrequentAction, optionOf, valueGapOf, wholePercent, type NamedOption } from '../../lib/spots';
import { FrequencyBar } from './FrequencyBar';

interface AnswerNumbersProps {
  options: readonly NamedOption[];
  answer: SpotAnswer;
  pick?: string | null;
  /** Show the second run's split on a close spot. */
  showSecondRun?: boolean;
}

/** The sentence about the value gap between the two actions the solve plays most. */
export function valueGapSentence(options: readonly NamedOption[], answer: SpotAnswer): string {
  const gap = valueGapOf(answer);
  const top = optionOf(options, gap.top)?.name ?? gap.top;
  const second = optionOf(options, gap.second)?.inSentence ?? gap.second;
  const size = formatBb(gap.gapBb);
  const how = gap.gapBb === 0 ? `is worth the same as ${second}` : `is worth ${size} bb ${gap.gapBb > 0 ? 'more' : 'less'} than ${second}`;
  return `${top} ${how}.${gap.valuesAreClose ? ' The values are close.' : ''}`;
}

/** The second run's split as one line: "Check 46%, Bet a third of the pot 22%, Bet three quarters of the pot 31%". */
export function secondRunLine(options: readonly NamedOption[], answer: SpotAnswer): string {
  return options.map((option) => `${option.name} ${wholePercent(answer.freq.sensA[option.action] ?? 0)}%`).join(', ');
}

/**
 * The numbers of one node: the frequency bar with its key, the value gap and, on a close spot,
 * the second run. Used for the spot itself and for each variation.
 */
export function AnswerNumbers({ options, answer, pick = null, showSecondRun = false }: AnswerNumbersProps) {
  const top = mostFrequentAction(answer.freq.main);
  return (
    <div className="spot-numbers">
      <FrequencyBar options={options} freq={answer.freq.main} pick={pick} top={top} name="How often the solve plays each action" />
      <p className="spot-gap">
        <span className="spot-gap-label">Value gap</span> {valueGapSentence(options, answer)}
      </p>
      {showSecondRun && answer.closeness === 'close' && (
        <p className="spot-second">
          <span className="spot-gap-label">Second run</span> {secondRunLine(options, answer)}
        </p>
      )}
    </div>
  );
}
