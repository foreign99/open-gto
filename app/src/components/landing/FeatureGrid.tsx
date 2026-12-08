import { PRODUCT_NAME } from '../../lib/brand';
import { routeHref } from '../../shell/routes';
import type { RoutePath } from '../../shell/routes';

interface Feature {
  index: string;
  title: string;
  text: string;
  link: string;
  to: RoutePath;
  span: string;
}

const FEATURES: Feature[] = [
  {
    index: '01',
    title: 'Learn',
    text: 'Opening charts for five seats at a six-player table, at three raise sizes. Every hand is marked always, sometimes or never, with a short reason.',
    link: 'Open the charts',
    to: '/learn',
    span: 'landing-span-wide',
  },
  {
    index: '02',
    title: 'Practise',
    text: 'You get a seat and two cards, then choose raise or fold. Each answer is graded, and the hands you miss come back for review.',
    link: 'Start a drill',
    to: '/practise',
    span: 'landing-span-narrow',
  },
  {
    index: '03',
    title: 'Explore',
    text: 'A preview of play on the flop, turn and river. Its starting hands are rough estimates and it will be redone, so treat it as a first look.',
    link: 'Try the preview',
    to: '/explore',
    span: 'landing-span-narrow',
  },
  {
    index: '04',
    title: 'How the answers are computed',
    text: 'A solver is a program that plays a simplified game against itself until neither side can do better by changing. This page shows how ours was set up, what it assumes and where it is weak.',
    link: 'Read how it works',
    to: '/about',
    span: 'landing-span-wide',
  },
];

/** The ruled four-cell grid: hairline borders, small index labels, cells of unequal width. */
export function FeatureGrid() {
  return (
    <ul className="landing-ruled" aria-label={`What is in ${PRODUCT_NAME}`}>
      {FEATURES.map((feature) => (
        <li key={feature.index} className={`landing-cell-box ${feature.span}`}>
          <span className="font-mono-num text-xs font-bold tracking-wider text-[var(--brand-primary)]">
            {feature.index}
          </span>
          <h2 className="text-lg font-semibold">{feature.title}</h2>
          <p className="text-sm leading-relaxed text-[var(--ink-muted)]">{feature.text}</p>
          <a
            href={routeHref(feature.to)}
            className="focus-ring mt-auto inline-flex min-h-11 items-center text-sm font-semibold text-[var(--brand-primary)] hover:text-[var(--brand-hover)]"
          >
            {feature.link}
            <span aria-hidden="true" className="ml-1.5">
              &rarr;
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
