import { ArrowRight, BookOpen, GraduationCap, Infinity as InfinityIcon, Layers, Monitor, UserRoundX, type LucideIcon } from 'lucide-react';
import { ENTRY_LABEL, useEntryTarget } from '../components/basics/BasicsEntry';
import { SPOTS_ENTRY_LABEL } from '../components/spots/SpotsEntry';
import { FeatureGrid } from '../components/landing/FeatureGrid';
import { SeatBoard } from '../components/landing/SeatBoard';
import { TAGLINE } from '../lib/brand';
import { LogoMark } from '../shell/BrandMark';
import { routeHref } from '../shell/routes';
import '../styles/basics-entry.css';
import '../styles/landing.css';

interface LandingScreenProps {
  onOpenGuide: () => void;
}

const PROMISES: readonly { icon: LucideIcon; text: string }[] = [
  { icon: InfinityIcon, text: 'No daily limit' },
  { icon: UserRoundX, text: 'No account' },
  { icon: Monitor, text: 'Runs in your browser' },
];

const STEPS: readonly { title: string; text: string }[] = [
  {
    title: 'Take your seat',
    text: 'You are dealt two cards at a random seat, with everyone before you folded.',
  },
  {
    title: 'Raise or fold',
    text: 'Press R or F, or tap. There is no clock and no limit on how many hands you play.',
  },
  {
    title: "See the solver's answer",
    text: 'How often the solver raises that hand, your grade, and a one-line reason. Missed hands are listed at the end so you can play them again.',
  },
];

function PracticeLink({ label }: { label: string }) {
  return (
    <a href={routeHref('/practise')} className="focus-ring btn-metal landing-btn">
      {label}
      <ArrowRight aria-hidden="true" />
    </a>
  );
}

function HeroCopy({ onOpenGuide }: LandingScreenProps) {
  const basics = useEntryTarget('landing');
  return (
    <div className="landing-hero-copy">
      <p className="landing-tagline">{TAGLINE}</p>
      <h1 className="landing-title">
        <span>Unlimited GTO practice.</span> <span className="landing-metal-text">100% free.</span>
      </h1>
      <p className="landing-lede">
        Solver charts for which hands to raise from each seat at six-player and nine-player cash
        tables, and a drill you can run as often as you like.
      </p>
      <div className="landing-ctas">
        <PracticeLink label="Start practising" />
        <a href={routeHref('/learn')} className="focus-ring btn-quiet landing-btn">
          See the charts
        </a>
        {basics && (
          <a href={basics.href} aria-describedby="landing-basics-help" className="focus-ring btn-quiet landing-btn">
            <GraduationCap aria-hidden="true" />
            {ENTRY_LABEL}
          </a>
        )}
        <a href={routeHref('/spots')} className="focus-ring btn-quiet landing-btn">
          <Layers aria-hidden="true" />
          {SPOTS_ENTRY_LABEL}
        </a>
      </div>
      {basics && (
        <p id="landing-basics-help" className="landing-basics-help">
          New to seat names and charts? Five minutes.
        </p>
      )}
      <ul className="landing-promises" aria-label="What you get">
        {PROMISES.map(({ icon: Icon, text }) => (
          <li key={text}>
            <Icon aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onOpenGuide} className="focus-ring landing-guide-link">
        <BookOpen aria-hidden="true" />
        How to read a chart
      </button>
    </div>
  );
}

function BandHead({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div className="landing-band-head">
      <span className="eyebrow">{eyebrow}</span>
      <h2 id={id}>{title}</h2>
    </div>
  );
}

function DrillSteps() {
  return (
    <section className="page landing-band" aria-labelledby="landing-how-title">
      <BandHead id="landing-how-title" eyebrow="How a drill works" title="Twenty hands, one seat at a time." />
      <ol className="landing-steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <span className="landing-step-n font-mono" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Closer() {
  return (
    <div className="page">
      <section className="landing-closer" aria-labelledby="landing-closer-title">
        <LogoMark className="landing-closer-mark" />
        <h2 id="landing-closer-title">Deal the first hand.</h2>
        <p>No account, no limit, no cost.</p>
        <PracticeLink label="Start a drill" />
      </section>
    </div>
  );
}

export function LandingScreen({ onOpenGuide }: LandingScreenProps) {
  return (
    <main className="landing">
      <div className="page landing-hero">
        <HeroCopy onOpenGuide={onOpenGuide} />
        <SeatBoard />
      </div>
      <section className="page landing-band" aria-labelledby="landing-modes-title">
        <BandHead
          id="landing-modes-title"
          eyebrow="Three ways to study"
          title="Learn the chart. Drill it. Then look past the flop."
        />
        <FeatureGrid />
      </section>
      <DrillSteps />
      <Closer />
    </main>
  );
}
