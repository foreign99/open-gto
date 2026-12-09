import { useState } from 'react';
import { countDone, nextRung, type Rung } from '../../lib/ladder';
import { routeHref } from '../../shell/routes';

function ProgressBar({ done, total }: { done: number; total: number }) {
  return (
    <div className="tenbar" role="img" aria-label={`${done} of ${total} lessons done`}>
      {Array.from({ length: total }, (_, index) => (
        <i key={index} data-on={index < done || undefined} />
      ))}
    </div>
  );
}

function Continue({ rungs, done }: { rungs: readonly Rung[]; done: number }) {
  const next = nextRung(rungs);
  if (next) {
    return (
      <a href={routeHref('/basics', next.id)} className="focus-ring btn-metal basics-main">
        {done > 0 ? 'Continue' : 'Start'}: {next.title}
      </a>
    );
  }
  const built = rungs.filter((rung) => rung.state !== 'later').length;
  return (
    <p className="basics-quiet">
      {built === 0 ? 'The first lessons are being written. Check back soon.' : 'You have done every lesson written so far.'}
    </p>
  );
}

interface WhereYouAreProps {
  rungs: readonly Rung[];
  /** True when there is progress to forget. */
  canReset: boolean;
  onReset: () => void;
}

/** "Reset lesson progress" with a confirm step, as the drill's reset has. */
function ResetControl({ onReset }: { onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" className="basics-reset focus-ring" onClick={() => setConfirming(true)}>
        Reset lesson progress
      </button>
    );
  }
  return (
    <div className="basics-confirm" role="group" aria-label="Confirm reset">
      <p>This forgets every lesson you have done in this browser.</p>
      <button type="button" className="btn-quiet focus-ring basics-small" onClick={onReset}>
        Yes, reset
      </button>
      <button type="button" className="basics-reset focus-ring" onClick={() => setConfirming(false)}>
        Keep my progress
      </button>
    </div>
  );
}

/** The panel beside the ladder: how many lessons are done, and the one button to press next. */
export function WhereYouAre({ rungs, canReset, onReset }: WhereYouAreProps) {
  const done = countDone(rungs);
  return (
    <aside className="where panel" aria-labelledby="where-h">
      <h2 id="where-h">Where you are</h2>
      <p className="where-big">
        {done} of {rungs.length} lessons done
      </p>
      <ProgressBar done={done} total={rungs.length} />
      <Continue rungs={rungs} done={done} />
      {canReset && <ResetControl onReset={onReset} />}
    </aside>
  );
}
