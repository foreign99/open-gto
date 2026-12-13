import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { AboutSection, ExternalLink, LINK_CLASS } from '../components/about/AboutSection';
import { ChartsSection } from '../components/about/ChartsSection';
import { LibraryFigures } from '../components/about/LibraryFigures';
import { EngineCredit } from '../components/about/EngineCredit';
import { IS_BETA, ISSUES_URL, PRODUCT_NAME, SOURCE_URL, SUPPORT_ENABLED, SUPPORT_URL } from '../lib/brand';
import { SolverSpikeScreen } from '../components/SolverSpikeScreen';
import { useOpeningDataset } from '../shell/useOpeningDataset';
import { takeRequestedSection } from '../shell/pending-section';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';

const TRUST_CHECKS = [
  'No seat can gain more than a small amount by changing its play. This is measured inside the model.',
  'Repeated runs, and runs with different numbers of rounds, give the same answer.',
  'When the game is cut down to two players, the result is compared with a known two-player answer. Our two-player engine matches it in 18 of 19 tests; the one miss is a rule difference.',
  'Postflop values are spot-checked against real postflop solves.',
  'Each seat’s opening percentage is to be compared with commonly published figures. This has not been done for the six-player or nine-player charts, because we found no verified free source. It is a warning light only: we never adjust charts to hit a target.',
] as const;

const ALL_SECTIONS = [
  { id: 'beta', title: 'This is a beta' },
  { id: 'about-what', title: 'What this is' },
  { id: 'about-charts', title: 'About these charts' },
  { id: 'about-weak', title: 'What the model assumes, and where it is weak' },
  { id: 'about-trust', title: 'How to trust it' },
  { id: 'about-explore', title: 'The postflop explorer' },
  { id: 'about-curious', title: 'For the curious' },
  { id: 'about-licence', title: 'License and credits' },
  { id: 'about-support', title: 'Support the project' },
  { id: 'about-study', title: 'Study tool only' },
] as const;

type SectionId = (typeof ALL_SECTIONS)[number]['id'];

/** The beta section shows only while the release stage is beta, the support section only while SUPPORT_ENABLED (see lib/brand). */
export function aboutSections(isBeta: boolean, supportEnabled: boolean) {
  return ALL_SECTIONS.filter(
    (section) => (section.id !== 'beta' || isBeta) && (section.id !== 'about-support' || supportEnabled),
  );
}
const SECTIONS = aboutSections(IS_BETA, SUPPORT_ENABLED);

const SECTION_NUMBER = Object.fromEntries(SECTIONS.map((s, idx) => [s.id, idx + 1])) as Record<SectionId, number>;
const SECTION_TITLE = Object.fromEntries(SECTIONS.map((s) => [s.id, s.title])) as Record<SectionId, string>;

/** What works today, checked against the charts and screens of this build. */
const BETA_LISTS = [
  {
    title: 'Ready',
    items: [
      'Six-player charts for the first player to raise.',
      'Nine-player charts for the first player to raise, at the 2.5 big blind raise size.',
      'Practice sessions on those charts.',
    ],
  },
  {
    title: 'In review',
    items: [
      'Six-player charts for facing a raise and for re-raised pots. These carry an In review note and some hands will change as more solves finish. A few are held back while they are checked.',
      'EV numbers. They are on the six-player charts with a 2.5 big blind raise and on the charts for facing a raise, and not yet on the others.',
      'Explore, with solved flops for raised pots. It is marked as a preview.',
    ],
  },
  {
    title: 'Not ready yet',
    items: [
      'Nine-player charts for facing a raise.',
      'Charts for facing an all-in four-bet.',
      'A polished phone layout.',
    ],
  },
] as const;

const WEAK_POINTS = [
  {
    title: 'Play after the flop is estimated.',
    text: 'For most pots the solver does not play out the flop, turn and river. It uses an estimate of what each hand is worth once the flop comes.',
  },
  {
    title: 'Pots that see a flop count as two players.',
    text: 'In some single-raised pots the model allows three, approximately.',
  },
  {
    title: 'There is no single correct answer.',
    text: 'Poker with more than two players has no guaranteed “right” strategy, so the results are a careful approximation.',
  },
  {
    title: 'Marginal hands can differ from other tools.',
    text: 'Hands near the edge of what a chart raises are where solvers disagree most. Treat them as close calls.',
  },
] as const;

/** The section nearest the top of the window, for the contents rail. */
function useSectionInView(): SectionId {
  const [current, setCurrent] = useState<SectionId>(SECTIONS[0].id);
  useEffect(() => {
    const headings = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;
        const top = visible.reduce((a, b) => (a.boundingClientRect.top < b.boundingClientRect.top ? a : b));
        setCurrent(top.target.id as SectionId);
      },
      { rootMargin: '-80px 0px -60% 0px' },
    );
    headings.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return current;
}

function goToSection(id: SectionId) {
  const heading = document.getElementById(id);
  if (!heading) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  heading.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  heading.focus({ preventScroll: true });
}

/** Opens at the section a link asked for (see pending-section), after the page has laid out. */
function useOpenAtRequestedSection() {
  useEffect(() => {
    const id = takeRequestedSection();
    if (!id || !SECTIONS.some((section) => section.id === id)) return;
    // No cancel on cleanup: strict mode runs this twice and the request is already taken.
    requestAnimationFrame(() => goToSection(id as SectionId));
  }, []);
}

function ContentsRail() {
  const current = useSectionInView();
  return (
    <nav aria-label="On this page">
      <p className="eyebrow">On this page</p>
      <ul className="mt-3">
        {SECTIONS.map((section) => (
          <li key={section.id}>
            <button
              type="button"
              onClick={() => goToSection(section.id)}
              aria-current={current === section.id ? 'location' : undefined}
              className="about-toc-link focus-ring"
            >
              {section.title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The copy and link of the Support section. */
export function SupportBlock() {
  return (
    <>
      <p>{PRODUCT_NAME} is free to use. If it helps you, you can support the solve costs here.</p>
      <p>
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          Support on GitHub Sponsors
        </a>
      </p>
    </>
  );
}

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <AboutSection id={id} title={SECTION_TITLE[id]} number={SECTION_NUMBER[id]}>
      {children}
    </AboutSection>
  );
}

function EngineBenchmark() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <details onToggle={(event) => setIsOpen(event.currentTarget.open)} className="panel group">
      <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-[1.25rem] px-5 py-3 text-base font-semibold text-[var(--ink-primary)] [&::-webkit-details-marker]:hidden">
        <span>Engine benchmark</span>
        <ChevronDown
          className="h-5 w-5 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 group-open:rotate-180"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-[var(--border-hairline)]">
        {isOpen && <SolverSpikeScreen />}
      </div>
    </details>
  );
}

/** About the solver: what it is, how the charts were made, where the model is weak. */
export function AboutScreen() {
  usePageTitle('About');
  const datasets = [useOpeningDataset('6max'), useOpeningDataset('9max')];
  useOpenAtRequestedSection();

  return (
    <main className="page pb-12 pt-8 sm:pt-14">
      <div className="about-layout">
        <aside className="about-rail">
          <ContentsRail />
        </aside>

        <article className="about-article">
          <header className="pb-12">
            <p className="eyebrow">About</p>
            <h1 className="display mt-4 text-[2.75rem] text-[var(--ink-primary)] sm:text-[3.75rem]">
              About the solver
            </h1>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-[var(--ink-muted)] sm:text-xl">
              How the answers in {PRODUCT_NAME} are computed, and where they are weak.
            </p>
          </header>

          {IS_BETA && (
          <Section id="beta">
            <p>
              {PRODUCT_NAME} is open for testing while the solves are still running. Here is what you can
              rely on today and what is still being checked.
            </p>
            <div className="grid gap-6 sm:grid-cols-3">
              {BETA_LISTS.map((list) => (
                <div key={list.title}>
                  <h3 className="eyebrow">{list.title}</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5">
                    {list.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p>
              Found a chart that looks wrong? Tell us on Discord through the Feedback link at the bottom of any page. To see
              how much computing stands behind a chart, read{' '}
              <a href={routeHref('/work')} className={LINK_CLASS}>
                The work behind a chart
              </a>
              .
            </p>
          </Section>
          )}

          <Section id="about-what">
            <p>
              A solver is a program that plays a poker situation against itself, over and over, until
              neither side can improve by changing its play. The strategy that comes out is what the
              charts show.
            </p>
            <p>
              {PRODUCT_NAME} runs a solver for you ahead of time and shows the result. Learn lets you
              read the opening charts, Practice quizzes you on them, and Explore lets you look at
              solved flops.
            </p>
          </Section>

          <Section id="about-charts">
            <ChartsSection datasets={datasets} />
          </Section>

          <Section id="about-weak">
            <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {WEAK_POINTS.map((point) => (
                <li key={point.title} className="py-4">
                  <strong className="block font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
                    {point.title}
                  </strong>{' '}
                  <span className="mt-1 block">{point.text}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="about-trust">
            <p>
              Each chart goes through these checks before it is published. Where a check was not
              done or did not pass, About these charts says so.
            </p>
            <ol className="space-y-3">
              {TRUST_CHECKS.map((check, idx) => (
                <li key={check} className="grid grid-cols-[2.25rem_1fr] gap-2">
                  <span
                    aria-hidden="true"
                    className="font-mono pt-[0.3rem] text-xs font-medium tracking-[0.08em] text-[var(--brand-primary)]"
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{check}</span>
                </li>
              ))}
            </ol>
            <p>
              If some charts fail, the ones that pass are published and the rest are held back. The
              owner looks at every chart before it is published.
            </p>
          </Section>

          <Section id="about-explore">
            <p>
              Explore opens flops that were solved ahead of time. You pick who raised and a flop, and
              see how often each hand bets, checks or folds. If your flop was not solved, Explore shows
              the closest solved flop and says so.
            </p>
            <p>
              It is marked as a preview because the reviews of these solves are still running. Use it
              to get a feel for how a board changes play, not as a finished reference. This is what
              the library holds:
            </p>
            <LibraryFigures />
          </Section>

          <Section id="about-curious">
            <p>
              This part uses engine terms. It runs the solver engine in your browser and times it on
              this device.
            </p>
            <EngineBenchmark />
          </Section>

          <Section id="about-licence">
            <p>
              {PRODUCT_NAME} is free and licensed under AGPL-3.0. Its postflop solving is built on{' '}
              <strong className="font-semibold text-[var(--ink-primary)]">postflop-solver</strong> by
              Wataru Inariba.
            </p>
            <EngineCredit datasets={datasets} />
            <p>
              The code is on <ExternalLink href={SOURCE_URL}>GitHub</ExternalLink>. To report a
              mistake or suggest a change, use the{' '}
              <ExternalLink href={ISSUES_URL}>issues page</ExternalLink>.
            </p>
          </Section>

          {SUPPORT_ENABLED && (
            <Section id="about-support">
              <SupportBlock />
            </Section>
          )}

          <Section id="about-study">
            <p>
              {PRODUCT_NAME} is for study away from the table. Do not use it during live or online
              play. It has no hand importers, no tools that read your screen and no overlays, and none
              will be added.
            </p>
            <p>
              {PRODUCT_NAME} is still being worked on. <a href={routeHref('/next')} className={LINK_CLASS}>See what's next</a>.
            </p>
            <p>
              See how much computing stands behind each chart in{' '}
              <a href={routeHref('/work')} className={LINK_CLASS}>The work behind a chart</a>.
            </p>
            <p>
              <a href={routeHref('/learn')} className={LINK_CLASS}>
                Back to Learn
              </a>
            </p>
          </Section>
        </article>
      </div>
    </main>
  );
}
