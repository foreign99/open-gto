import {
  CLOSE_MARK_THRESHOLD_BB,
  type HandFrequencies,
  type PreflopChart,
} from '@schema/preflop.types';

/** True when the solver marked this hand a near-tie between raising and folding. */
export function isCloseHand(frequencies: HandFrequencies | undefined): boolean {
  return frequencies?.close === true;
}

/** True when at least one hand of the chart carries the close mark. */
export function hasCloseHands(hands: Record<string, HandFrequencies>): boolean {
  return Object.values(hands).some(isCloseHand);
}

/** The threshold the chart was marked with, in big blinds. */
export function closeThresholdOf(chart: Pick<PreflopChart, 'provenance'> | undefined): number {
  return chart?.provenance?.closeMark?.thresholdBb ?? CLOSE_MARK_THRESHOLD_BB;
}

/** The one sentence that says what the mark means. The legend, the cell and the detail share it. */
export function closeDecisionText(thresholdBb: number = CLOSE_MARK_THRESHOLD_BB): string {
  return `Close decision: raising and folding are within ${thresholdBb} big blinds of each other`;
}

/** Big blinds to three places under 1 and two places above, as in "0.047" or "7.72". */
export function formatBigBlinds(amount: number): string {
  const size = Math.abs(amount);
  return size < 1 ? size.toFixed(3) : size.toFixed(2);
}

/**
 * What the gap between raising and folding is worth, in a sentence for a beginner. Null when
 * the chart has no value for the hand. A gap that rounds to nothing says the two are level.
 */
export function describeEvGap(evGapBb: number | null | undefined): string | null {
  if (evGapBb === null || evGapBb === undefined) return null;
  const amount = formatBigBlinds(evGapBb);
  const tail = 'each time you are dealt this hand with everyone folding to you';
  if (Number(amount) === 0) return `Raising and folding are worth the same ${tail}.`;
  const [better, worse] = evGapBb > 0 ? ['Raising', 'folding'] : ['Folding', 'raising'];
  return `${better} is worth ${amount} big blinds more than ${worse} ${tail}.`;
}
