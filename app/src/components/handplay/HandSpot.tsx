import { CLOSE_MARK_THRESHOLD_BB } from '@schema/preflop.types';
import { closeThresholdOf, hasCloseHands } from '../../lib/close-mark';
import type { PlayState } from '../../lib/hand-play';
import { spotFigures } from '../../lib/hand-play-view';
import { vsRaiseNotes, type VsRaiseLibrary } from '../../lib/vs-raise';
import { CLOSE_MARK_HELP, CloseLegend } from '../learn/ChartLegend';
import { ChartNotes } from '../learn/ChartNotes';
import { VsRaiseNotes } from '../vsraise/VsRaiseParts';
import '../../styles/hand-play.css';

interface HandSpotProps {
  state: PlayState;
  vsRaise: VsRaiseLibrary | null;
}

/** The pot, what it costs to call and the pot odds; the big blind and raise size when first to act; the result when the hand ends; and chart notes. */
export function HandSpot({ state, vsRaise }: HandSpotProps) {
  const figures = spotFigures(state);
  const ref = state.node?.ref ?? null;
  const openHasClose = ref?.kind === 'open' && hasCloseHands(ref.chart.hands);
  const vsRaiseHasClose = ref?.kind === 'vs-raise' && Object.values(ref.chart.hands).some((cell) => cell.inRange && cell.close === true);
  const closeThreshold = ref?.kind === 'open' ? closeThresholdOf(ref.chart) : CLOSE_MARK_THRESHOLD_BB;
  const vrNotes = ref?.kind === 'vs-raise' && vsRaise ? vsRaiseNotes(vsRaise, ref.chart.id) : [];

  return (
    <section aria-labelledby="hp-spot-heading" className="hp-panel hp-spot">
      <h2 id="hp-spot-heading" className="hp-h">
        {figures.title}
      </h2>
      {state.end && (
        <p className="hp-end-line" data-kind={state.end.kind}>
          <b>{state.end.title}</b> {state.end.detail}
        </p>
      )}
      <dl className="hp-stats">
        {figures.stats.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd className="font-num">{stat.value}</dd>
          </div>
        ))}
      </dl>
      {figures.note && <p className="hp-note">{figures.note}</p>}
      {(openHasClose || vsRaiseHasClose) && (
        <div className="hp-spot-notes">
          <CloseLegend thresholdBb={closeThreshold} />
          <p className="hp-close-help">{CLOSE_MARK_HELP}</p>
        </div>
      )}
      {ref?.kind === 'open' && (ref.chart.limitsNote || ref.chart.namedNote) && (
        <details className="hp-spot-notes hp-notes-fold">
          <summary className="hp-notes-toggle focus-ring">Notes on this chart</summary>
          <ChartNotes chart={ref.chart} />
        </details>
      )}
      {ref?.kind === 'vs-raise' && vrNotes.length > 0 && (
        <details className="hp-spot-notes hp-notes-fold">
          <summary className="hp-notes-toggle focus-ring">Notes on this chart</summary>
          <VsRaiseNotes notes={vrNotes} />
        </details>
      )}
      <p className="hp-help">
        {state.node
          ? 'Pick an action for the highlighted seat. Pick a different one on an earlier seat to replay the hand from there.'
          : 'Pick a different action on any seat, or start over, to see a chart.'}
      </p>
    </section>
  );
}
