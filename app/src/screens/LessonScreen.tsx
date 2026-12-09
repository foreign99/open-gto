import { usePageTitle } from '../shell/usePageTitle';
import { routeHref } from '../shell/routes';

interface LessonScreenProps {
  /** An id that exists in the ladder; the route has already checked it. */
  lessonId: string;
}

/** One lesson. A placeholder until the lesson screen is built. */
export function LessonScreen({ lessonId }: LessonScreenProps) {
  usePageTitle('Lesson');
  return (
    <main className="page pb-12 pt-8 sm:pt-14" data-lesson={lessonId}>
      <p className="eyebrow">Start from the basics</p>
      <h1 className="display mt-4 text-[2.25rem] text-[var(--ink-primary)] sm:text-[3rem]">Lesson</h1>
      <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-[var(--ink-muted)]">
        This lesson is being written.
      </p>
      <a
        href={routeHref('/basics')}
        className="focus-ring btn-quiet mt-8 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold"
      >
        All lessons
      </a>
    </main>
  );
}
