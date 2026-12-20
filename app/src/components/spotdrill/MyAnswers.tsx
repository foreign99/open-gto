import type { DrillSpot } from '../../lib/drill-spot';
import type { AnswerMark, SpotSession } from '../../lib/drill-spot-play';
import { CloseMark } from '../grid/CloseMark';
import { HandGrid, type HandGridCell } from '../grid/HandGrid';

const MARK_WORDS: Record<AnswerMark, string> = { good: 'best play', ok: 'also played', bad: 'missed' };
const MARK_GLYPH: Record<AnswerMark, string> = { good: '✓', ok: '~', bad: '×' };

/** The grid of a drill that fills in as hands are answered: the hand on the table is outlined. */
export function MyAnswers({ spot, session, current }: { spot: DrillSpot; session: SpotSession; current: string }) {
  const cellFor = (hand: string): HandGridCell => {
    if (!spot.hands[hand]) {
      return { label: `${hand}, not in your range here`, style: {}, className: 'vr-cell vr-cell-grey', isStatic: true };
    }
    const mark = session.marks[hand];
    // The close mark shows once the hand has been answered, so it does not give the hand away.
    const close = mark && spot.hands[hand].close ? <CloseMark /> : null;
    return {
      label: `${hand}, ${mark ? MARK_WORDS[mark] : 'not seen yet'}`,
      style: {},
      className: `sd-mark sd-mark-${mark ?? 'none'}`,
      isStatic: true,
      marks: (
        <>
          {mark && (
            <span className="sd-mark-glyph" aria-hidden="true">
              {MARK_GLYPH[mark]}
            </span>
          )}
          {close}
        </>
      ),
    };
  };
  return <HandGrid label="Your answers, 13 by 13" selectedHand={current} cellFor={cellFor} onSelectHand={() => undefined} />;
}
