import { useEffect, useMemo, useState } from 'react';
import { LessonRun, type LinkSpec } from '../components/lesson/LessonRun';
import { getLesson, ladderIds } from '../lib/basics';
import {
  clearReturnTicket,
  isLessonPassed,
  loadBasicsProgress,
  loadReturnTicket,
  updateBasicsProgress,
  withLessonOpened,
  withLessonPassed,
} from '../lib/basics-progress';
import { buildRungs } from '../lib/ladder';
import { backTarget, finishTargets, type NavTarget } from '../lib/lesson-links';
import { loadSavedFormat } from '../lib/storage';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';

interface LessonScreenProps {
  /** An id that exists in the ladder; the route has already checked it. */
  lessonId: string;
}

function toLink(target: NavTarget): LinkSpec {
  return { href: target.href, label: target.label, onNavigate: target.usesTicket ? clearReturnTicket : undefined };
}

/** Records that the player has opened a lesson, once. */
function useMarkOpened(): void {
  useEffect(() => {
    updateBasicsProgress(withLessonOpened);
  }, []);
}

/**
 * One lesson at `#/basics/<id>`. It always opens, whatever is locked on the ladder. It reads the
 * return ticket for the back link, and writes progress when the last question is answered right.
 */
export function LessonScreen({ lessonId }: LessonScreenProps) {
  const lesson = getLesson(lessonId);
  usePageTitle(lesson?.title ?? 'Lesson');
  useMarkOpened();
  const [progress, setProgress] = useState(loadBasicsProgress);
  const [ticket] = useState(() => loadReturnTicket(lessonId));
  const [format] = useState(() => loadSavedFormat() ?? '6max');
  const [saveFailed, setSaveFailed] = useState(false);

  const rungs = useMemo(
    () => buildRungs({ ladder: ladderIds(), lessonOf: getLesson, isPassed: (id) => isLessonPassed(progress, id) }),
    [progress],
  );

  if (!lesson) {
    return (
      <main className="page pb-12 pt-8 sm:pt-14">
        <h1 className="display text-[2rem] text-[var(--ink-primary)]">This lesson is not available.</h1>
        <a href={routeHref('/basics')} className="focus-ring btn-quiet mt-6 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold">
          All lessons
        </a>
      </main>
    );
  }

  const onPassed = () => {
    const next = updateBasicsProgress((current) => withLessonPassed(withLessonOpened(current), lessonId));
    setSaveFailed(!isLessonPassed(loadBasicsProgress(), lessonId));
    setProgress(next);
  };
  const { main, all } = finishTargets(ticket, rungs, lessonId);

  return (
    <main className="page pb-12 pt-6 sm:pt-8" data-lesson={lessonId}>
      <LessonRun
        lesson={lesson}
        format={format}
        back={toLink(backTarget(ticket))}
        finish={{ main: toLink(main), all: all && toLink(all) }}
        onPassed={onPassed}
        saveFailed={saveFailed}
      />
    </main>
  );
}
