import { FeatureGrid } from '../components/landing/FeatureGrid';
import { SeatBoard } from '../components/landing/SeatBoard';
import { TAGLINE } from '../lib/brand';
import { BrandMark } from '../shell/BrandMark';
import { routeHref } from '../shell/routes';
import '../styles/landing.css';

interface LandingScreenProps {
  onOpenGuide: () => void;
}

const REASSURANCES = ['No daily limit', 'No account', 'Runs in your browser'];

function HeroCopy({ onOpenGuide }: LandingScreenProps) {
  return (
    <div className="landing-hero-copy">
      <p className="font-mono-num text-base font-medium text-[var(--brand-primary)]">{TAGLINE}</p>
      <h1 className="mt-3 text-[2.5rem] font-bold leading-[1.08] tracking-tight sm:text-[3.5rem]">
        <span className="block text-balance">Unlimited GTO practice.</span>{' '}
        <span className="block text-[var(--brand-primary)]">100% free.</span>
      </h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--ink-muted)] sm:text-xl">
        Solver charts for which hands to raise from each seat at six-player and nine-player cash
        tables, and a drill you can run as often as you like.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a
          href={routeHref('/practise')}
          className="focus-ring inline-flex min-h-12 items-center rounded-lg bg-[var(--brand-primary)] px-6 text-lg font-semibold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)]"
        >
          Start practising
        </a>
        <a
          href={routeHref('/learn')}
          className="focus-ring inline-flex min-h-12 items-center rounded-lg border border-[var(--border-strong)] px-6 text-lg font-semibold hover:bg-[var(--bg-raised)]"
        >
          See the charts
        </a>
        <button
          type="button"
          onClick={onOpenGuide}
          className="focus-ring inline-flex min-h-11 items-center rounded-lg px-2 text-base font-semibold text-[var(--ink-muted)] underline underline-offset-4 hover:text-[var(--ink-primary)]"
        >
          How to read a chart
        </button>
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-base text-[var(--ink-muted)]">
        {REASSURANCES.map((item) => (
          <li key={item} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--brand-primary)]" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The logo, the name and the tagline, with the licence line, at the foot of the landing page. */
function BrandBlock() {
  return (
    <div className="page flex flex-col gap-5 pb-4 pt-2 md:flex-row md:items-end md:justify-between">
      <BrandMark withTagline />
      <p className="max-w-md text-base text-[var(--ink-muted)]">
        Free and open source, under the AGPL-3.0 licence. For study only: please do not use it
        during live or online play.
      </p>
    </div>
  );
}

export function LandingScreen({ onOpenGuide }: LandingScreenProps) {
  return (
    <main>
      <div className="landing-hero">
        <div className="page landing-hero-in">
          <HeroCopy onOpenGuide={onOpenGuide} />
          <SeatBoard />
        </div>
      </div>
      <div className="page py-10 md:py-14">
        <FeatureGrid />
      </div>
      <BrandBlock />
    </main>
  );
}
