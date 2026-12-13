import type { PlayState } from '../../lib/hand-play';
import { spotFigures } from '../../lib/hand-play-view';
import '../../styles/hand-play.css';

/** The pot, what it costs to call and the pot odds; the big blind and raise size when first to act; the result when the hand ends. */
export function HandSpot({ state }: { state: PlayState }) {
  const figures = spotFigures(state);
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
      <p className="hp-help">
        {state.node
          ? 'Pick an action for the highlighted seat. Pick a different one on an earlier seat to replay the hand from there.'
          : 'Pick a different action on any seat, or start over, to see a chart.'}
      </p>
    </section>
  );
}
