import { Check, Lock } from 'lucide-react';
import type { Rung } from '../../lib/ladder';
import { routeHref } from '../../shell/routes';
import { TruthChip } from '../truth/TruthChip';

/** The right-hand end of a rung: its state in words, and a link only where there is a lesson to open. */
function RungState({ rung }: { rung: Rung }) {
  const href = routeHref('/basics', rung.id);
  switch (rung.state) {
    case 'done':
      return (
        <span className="rung-done">
          <Check aria-hidden="true" strokeWidth={2} />
          Done
        </span>
      );
    case 'next':
    case 'open':
      return (
        <a href={href} className={`focus-ring rung-start ${rung.state === 'next' ? 'btn-metal' : 'btn-quiet'}`}>
          Start<span className="sr-only"> {rung.title}</span>
        </a>
      );
    case 'locked':
      return (
        <span className="rung-lock">
          <Lock aria-hidden="true" strokeWidth={1.75} />
          <span className="sr-only">Locked. </span>After lesson {rung.after}
        </span>
      );
    default:
      return <span className="rung-later">Coming later</span>;
  }
}

function RungTitle({ rung }: { rung: Rung }) {
  if (rung.state !== 'done') return <>{rung.title}</>;
  return (
    <a href={routeHref('/basics', rung.id)} className="focus-ring rung-link">
      {rung.title}
    </a>
  );
}

function Row({ rung }: { rung: Rung }) {
  const needsSolves = rung.state === 'later' && rung.truth === 'solver';
  return (
    <li className="rung" data-state={rung.state} aria-current={rung.state === 'next' ? 'step' : undefined}>
      <span className="rung-n" aria-hidden="true">
        {rung.number}
      </span>
      <div className="rung-t">
        <h3>
          <RungTitle rung={rung} />
        </h3>
        <p>{rung.idea}</p>
        {needsSolves && <p className="rung-after">Needs solves we have not run yet</p>}
      </div>
      <div className="rung-meta">
        <span className="rung-min">{rung.minutes} min</span>
        <TruthChip truth={rung.truth} />
      </div>
      <div className="rung-st">
        <RungState rung={rung} />
      </div>
    </li>
  );
}

/**
 * The ladder, lesson 1 at the top, joined by a hairline. Lessons that exist show done, next,
 * ready or locked; the rest are shown as coming later and are never links.
 */
export function Ladder({ rungs }: { rungs: readonly Rung[] }) {
  return (
    // Safari drops list semantics from a list with list-style: none; the role keeps them.
    // eslint-disable-next-line jsx-a11y/no-redundant-roles
    <ol className="ladder panel" role="list">
      {rungs.map((rung) => (
        <Row key={rung.id} rung={rung} />
      ))}
    </ol>
  );
}
