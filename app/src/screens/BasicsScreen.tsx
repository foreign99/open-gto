import { usePageTitle } from '../shell/usePageTitle';
import { routeHref } from '../shell/routes';

/** The lesson list. A placeholder until the basics home is built. */
export function BasicsScreen() {
  usePageTitle('Start from the basics');
  return (
    <main className="page pb-12 pt-8 sm:pt-14">
      <p className="eyebrow">Learn</p>
      <h1 className="display mt-4 text-[2.25rem] text-[var(--ink-primary)] sm:text-[3rem]">
        Start from the basics
      </h1>
      <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-[var(--ink-muted)]">
        Short lessons, one idea each, on what the charts and the drill rely on. They are being written.
      </p>
      <a
        href={routeHref('/learn')}
        className="focus-ring btn-quiet mt-8 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold"
      >
        Back to the charts
      </a>
    </main>
  );
}
