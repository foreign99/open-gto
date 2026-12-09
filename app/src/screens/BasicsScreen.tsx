import { useMemo, useState } from 'react';
import { Ladder } from '../components/basics/Ladder';
import { WhereYouAre } from '../components/basics/WhereYouAre';
import { getLesson, ladderIds } from '../lib/basics';
import { isLessonPassed, loadBasicsProgress, resetBasicsProgress } from '../lib/basics-progress';
import { buildRungs } from '../lib/ladder';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/basics.css';

/**
 * The basics home at `#/basics`: the ladder with each lesson done, next, locked or coming
 * later, and where the player is. Basics sits under Learn, so there is no navigation item.
 */
export function BasicsScreen() {
  usePageTitle('Start from the basics');
  const [progress, setProgress] = useState(loadBasicsProgress);
  const rungs = useMemo(
    () => buildRungs({ ladder: ladderIds(), lessonOf: getLesson, isPassed: (id) => isLessonPassed(progress, id) }),
    [progress],
  );
  const hasLater = rungs.some((rung) => rung.state === 'later');
  const canReset = progress.opened || Object.keys(progress.passed).length > 0;

  return (
    <main className="page basics pb-12 pt-8 sm:pt-14">
      <header className="basics-head">
        <p className="eyebrow">Learn</p>
        <h1 className="display mt-4 text-[2.25rem] text-[var(--ink-primary)] sm:text-[3rem]">Start from the basics</h1>
        <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-[var(--ink-muted)]">
          Ten short lessons, one idea each. Three to five minutes, then four questions. Your progress stays in this browser.
        </p>
      </header>
      <div className="basics-grid">
        <WhereYouAre rungs={rungs} canReset={canReset} onReset={() => setProgress(resetBasicsProgress())} />
        <section aria-labelledby="ladder-h" className="basics-ladder">
          <h2 id="ladder-h" className="sr-only">
            The lessons
          </h2>
          <Ladder rungs={rungs} />
          {hasLater && <p className="basics-quiet basics-more">More lessons are being written. They will appear here.</p>}
          <a
            href={routeHref('/learn')}
            className="focus-ring btn-quiet mt-6 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold"
          >
            Back to the charts
          </a>
        </section>
      </div>
    </main>
  );
}
