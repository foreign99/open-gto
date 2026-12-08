import { useState } from 'react';
import { AboutSection, ExternalLink, LINK_CLASS } from '../components/about/AboutSection';
import { ChartsSection } from '../components/about/ChartsSection';
import { PostflopFigures } from '../components/about/PostflopFigures';
import { ENGINE_REPO_URL, solvedProvenance } from '../components/about/format';
import { ISSUES_URL, PRODUCT_NAME, SOURCE_URL } from '../lib/brand';
import { SolverSpikeScreen } from '../components/SolverSpikeScreen';
import { useOpeningDataset } from '../shell/useOpeningDataset';
import { routeHref } from '../shell/routes';

const TRUST_CHECKS = [
  'No seat can gain more than a small amount by changing its play. This is measured inside the model.',
  'Repeated runs, and runs with different numbers of rounds, give the same answer.',
  'When the game is cut down to two players, the result matches a known two-player answer.',
  'Postflop values are spot-checked against real postflop solves.',
  'Each seat’s opening percentage is compared with commonly published ballpark figures. This is a warning light only: if a number looks far off, we investigate. We never adjust charts to hit a target.',
] as const;

function EngineBenchmark() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <details
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <summary className="focus-ring cursor-pointer rounded-xl px-4 py-3 text-base font-semibold text-[var(--ink-primary)]">
        Engine benchmark
      </summary>
      <div className="border-t border-[var(--border-hairline)]">
        {isOpen && <SolverSpikeScreen />}
      </div>
    </details>
  );
}

/** About the solver: what it is, how the charts were made, where the model is weak. */
export function AboutScreen() {
  const datasets = [useOpeningDataset('6max'), useOpeningDataset('9max')];
  const chartsAreSolved = datasets.every((dataset) => dataset !== null && solvedProvenance(dataset) !== null);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-6 pt-6 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">About the solver</h1>
      <p className="mt-2 text-base text-[var(--ink-muted)]">
        How the answers in {PRODUCT_NAME} are computed, and where they are weak.
      </p>

      <div className="mt-6">
        <AboutSection id="about-what" title="What this is">
          <p>
            A solver is a program that plays a poker situation against itself, over and over, until
            neither side can improve by changing its play. The strategy that comes out is what the
            charts show.
          </p>
          <p>
            {PRODUCT_NAME} runs a solver for you ahead of time and shows the result. Learn lets you
            read the opening charts, Practise quizzes you on them, and Explore lets you look at a
            few postflop spots.
          </p>
        </AboutSection>

        <AboutSection id="about-charts" title="How the opening charts were computed">
          <ChartsSection datasets={datasets} />
        </AboutSection>

        <AboutSection id="about-weak" title="What the model assumes, and where it is weak">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="text-[var(--ink-primary)]">Play after the flop is estimated.</strong>{' '}
              For most pots the solver does not play out the flop, turn and river. It uses an
              estimate of what each hand is worth once the flop comes.
            </li>
            <li>
              <strong className="text-[var(--ink-primary)]">Pots that see a flop count as two players.</strong>{' '}
              In some single-raised pots the model allows three, approximately.
            </li>
            <li>
              <strong className="text-[var(--ink-primary)]">There is no single correct answer.</strong>{' '}
              Poker with more than two players has no guaranteed &ldquo;right&rdquo; strategy, so the
              results are a careful approximation.
            </li>
            <li>
              <strong className="text-[var(--ink-primary)]">Marginal hands can differ from other tools.</strong>{' '}
              Hands near the edge of what a chart raises are where solvers disagree most. Treat them as close
              calls.
            </li>
          </ul>
        </AboutSection>

        <AboutSection id="about-trust" title="How to trust it">
          <p>A chart is published only when it passes these checks:</p>
          <ol className="list-decimal space-y-2 pl-5">
            {TRUST_CHECKS.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ol>
          <p>
            If some charts fail, the ones that pass are published and the rest are held back. The
            owner looks at every chart before it is published.
          </p>
        </AboutSection>

        <AboutSection id="about-explore" title="The postflop explorer">
          <p>
            Explore shows a small set of spots from after the flop (postflop) that were solved ahead
            of time. You pick a
            board and see how often each hand bets, checks or folds.
          </p>
          <p>
            It is marked as a preview because the starting hands assumed for each player in those solves
            were rough estimates, and it covers only a few fixed spots. The solves will be redone from the
            real opening charts. Use it to get a feel for how a board changes play, not as a
            finished reference. These are the checking figures for each spot:
          </p>
          <PostflopFigures />
        </AboutSection>

        <AboutSection id="about-curious" title="For the curious">
          <p>
            This part uses engine terms. It runs the solver engine in your browser and times it on
            this device.
          </p>
          <EngineBenchmark />
        </AboutSection>

        <AboutSection id="about-licence" title="Licence and credits">
          <p>
            {PRODUCT_NAME} is free and licensed under AGPL-3.0. Its postflop solving is built on{' '}
            <strong className="text-[var(--ink-primary)]">postflop-solver</strong> by Wataru
            Inariba. The opening charts {chartsAreSolved ? 'were' : 'will be'} computed with{' '}
            <ExternalLink href={ENGINE_REPO_URL}>cfr-poker-lab</ExternalLink> by Morten Victor
            Nordbye. Both are also AGPL.
          </p>
          <p>
            The code is on <ExternalLink href={SOURCE_URL}>GitHub</ExternalLink>. To report a
            mistake or suggest a change, use the{' '}
            <ExternalLink href={ISSUES_URL}>issues page</ExternalLink>.
          </p>
        </AboutSection>

        <AboutSection id="about-study" title="Study tool only">
          <p>
            {PRODUCT_NAME} is for study away from the table. Do not use it during live or online
            play. It has no hand importers, no tools that read your screen and no overlays, and none will be added.
          </p>
          <p>
            <a href={routeHref('/learn')} className={LINK_CLASS}>
              Back to Learn
            </a>
          </p>
        </AboutSection>
      </div>
    </main>
  );
}
