import { routeHref } from '../shell/routes';

interface LandingScreenProps {
  onOpenGuide: () => void;
}

/** Stub. Task B10 replaces this with the real landing page. */
export function LandingScreen({ onOpenGuide }: LandingScreenProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Open GTO</h1>
      <p className="mt-3 text-base text-[var(--ink-muted)]">
        Learn which hands to open from each seat, then practise until it sticks.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href={routeHref('/practise')}
          className="focus-ring inline-flex min-h-12 items-center rounded-lg bg-[var(--brand-primary)] px-5 text-base font-semibold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)]"
        >
          Start practising
        </a>
        <a
          href={routeHref('/learn')}
          className="focus-ring inline-flex min-h-12 items-center rounded-lg border border-[var(--border-strong)] px-5 text-base font-semibold hover:bg-[var(--bg-raised)]"
        >
          See the charts
        </a>
        <button
          type="button"
          onClick={onOpenGuide}
          className="focus-ring inline-flex min-h-12 items-center rounded-lg px-3 text-base font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          Quick guide
        </button>
      </div>
    </main>
  );
}
