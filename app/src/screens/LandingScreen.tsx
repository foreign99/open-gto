import { FeatureGrid } from '../components/landing/FeatureGrid';
import { OpeningPreview } from '../components/landing/OpeningPreview';
import { WordmarkFooter } from '../components/landing/WordmarkFooter';
import { routeHref } from '../shell/routes';
import '../styles/landing.css';

interface LandingScreenProps {
  onOpenGuide: () => void;
}

const REASSURANCES = ['Free', 'Runs in your browser', 'No account'];

export function LandingScreen({ onOpenGuide }: LandingScreenProps) {
  return (
    <main>
      <div className="landing-hero">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[1.1fr_0.9fr] md:items-center md:gap-12 md:py-16">
          <div>
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Learn which hands to play, then practise until it sticks.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--ink-muted)]">
              Charts for which hands to raise from each seat at a six-player cash game, and a
              short drill to test yourself.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={routeHref('/practise')}
                className="focus-ring inline-flex min-h-12 items-center rounded-lg bg-[var(--brand-primary)] px-6 text-base font-semibold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)]"
              >
                Start practising
              </a>
              <a
                href={routeHref('/learn')}
                className="focus-ring inline-flex min-h-12 items-center rounded-lg border border-[var(--border-strong)] px-6 text-base font-semibold hover:bg-[var(--bg-raised)]"
              >
                See the charts
              </a>
              <button
                type="button"
                onClick={onOpenGuide}
                className="focus-ring inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-[var(--ink-muted)] underline underline-offset-4 hover:text-[var(--ink-primary)]"
              >
                How to read a chart
              </button>
            </div>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--ink-muted)]">
              {REASSURANCES.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[var(--brand-primary)]"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <OpeningPreview />
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
        <FeatureGrid />
      </div>
      <WordmarkFooter />
    </main>
  );
}
