import { CLOSE_MARK_THRESHOLD_BB } from '@schema/preflop.types';
import { returnTo } from '../../lib/basics-entry';
import { closeThresholdOf, hasCloseHands } from '../../lib/close-mark';
import { explainSeat } from '../../lib/explain';
import type { PlayState } from '../../lib/hand-play';
import { POT_ODDS_NOTE } from '../../lib/hand-play-view';
import { vsRaiseNotes, type VsRaiseLibrary } from '../../lib/vs-raise';
import { routeHref } from '../../shell/routes';
import { BasicsEntry } from '../basics/BasicsEntry';
import { CLOSE_MARK_HELP, CloseLegend } from '../learn/ChartLegend';
import { ChartNotes } from '../learn/ChartNotes';
import { SpotsEntry } from '../spots/SpotsEntry';
import { VsRaiseNotes } from '../vsraise/VsRaiseParts';
import '../../styles/frame.css';

interface HandNotesProps {
  state: PlayState;
  vsRaise: VsRaiseLibrary | null;
}

/** What goes under the frame: how the hand ended, the close-decision key, notes on the chart, and the way to the lessons. */
export function HandNotes({ state, vsRaise }: HandNotesProps) {
  const ref = state.node?.ref ?? null;
  const hasClose =
    ref?.kind === 'open'
      ? hasCloseHands(ref.chart.hands)
      : ref?.kind === 'vs-raise' && Object.values(ref.chart.hands).some((cell) => cell.inRange && cell.close === true);
  const threshold = ref?.kind === 'open' ? closeThresholdOf(ref.chart) : CLOSE_MARK_THRESHOLD_BB;
  const vrNotes = ref?.kind === 'vs-raise' && vsRaise ? vsRaiseNotes(vsRaise, ref.chart.id) : [];
  return (
    <>
      {hasClose && (
        <div>
          <CloseLegend thresholdBb={threshold} />
          <p>{CLOSE_MARK_HELP}</p>
        </div>
      )}
      {ref?.kind === 'open' && <ChartNotes chart={ref.chart} />}
      {ref?.kind === 'vs-raise' && vrNotes.length > 0 && <VsRaiseNotes notes={vrNotes} />}
      {state.node && state.node.kind !== 'open' && <p>{POT_ODDS_NOTE}</p>}
      {state.node?.kind === 'open' && (
        <section aria-label="About this seat">
          <h2>Why this seat plays as it does</h2>
          <p>{explainSeat(state.node.seat, state.format)}</p>
          <a href={routeHref('/about')} className="focus-ring learn-notes-link">
            How was this computed?
          </a>
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <BasicsEntry screen="learn" variant="button" helper="Seats, and how to read this chart." onOpen={returnTo('/learn', 'the charts')} />
        <SpotsEntry variant="button" helper="Eight situations after the flop, with the answer." />
      </div>
    </>
  );
}
