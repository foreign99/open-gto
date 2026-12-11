import type { PreflopDataset, RangeProvenance } from '@schema/preflop.types';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { ExternalLink } from './AboutSection';
import { ChartsExplainer } from './ChartsExplainer';
import { NineChartsExplainer } from './NineChartsExplainer';
import {
  ENGINE_REPO_URL,
  forkCommitUrl,
  FORK_REPO_URL,
  describeRealization,
  describeSettings,
  formatIterations,
  formatPctOfPot,
  formatRaiseSizes,
  formatSettingsLine,
  formatSolvedDate,
  shortCommit,
  solvedProvenance,
  summariseChecks,
} from './format';

interface FactRowProps {
  label: string;
  children: ReactNode;
}

function FactRow({ label, children }: FactRowProps) {
  return (
    <div className="grid gap-1 border-b border-[var(--border-hairline)] py-3.5 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-5">
      <dt className="eyebrow pt-1">{label}</dt>
      <dd className="text-[0.9375rem] leading-relaxed">{children}</dd>
    </div>
  );
}

function CheckList({ checks }: { checks: RangeProvenance['checks'] }) {
  return (
    <ul className="divide-y divide-[var(--border-hairline)]">
      {checks.map((check) => (
        <li key={check.name} className="flex items-start gap-3 py-3">
          {check.passed ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--suit-club)]" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--suit-heart)]" strokeWidth={1.5} aria-hidden="true" />
          )}
          <div>
            <p className="text-[0.9375rem] font-semibold text-[var(--ink-primary)]">
              {check.name}
              <span className="ml-2 text-sm font-semibold text-[var(--ink-muted)]">
                {check.passed ? 'Passed' : 'Failed'}
              </span>
            </p>
            <p className="mt-0.5 text-sm leading-relaxed">{check.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function SolvedCharts({ dataset, provenance }: { dataset: PreflopDataset; provenance: RangeProvenance }) {
  const settings = describeSettings(dataset);
  return (
    <>
      <h3 className="display pt-4 text-xl text-[var(--ink-primary)]">{tableTitle(dataset)}</h3>
      <p>
        The calibration rounds ran on the project owner&apos;s computer and on GitHub-hosted
        machines, up to 20 at a time. The final chart solves ran on the project owner&apos;s
        computer. All of it used open-source software. Here is exactly how.
      </p>
      <dl className="panel px-5 py-1">
        <FactRow label="Engine">
          <ExternalLink href={ENGINE_REPO_URL}>{provenance.engine}</ExternalLink>, commit{' '}
          <span className="font-num text-sm">{shortCommit(provenance.engineCommit)}</span>
        </FactRow>
        {provenance.forkCommit && (
          <FactRow label="Our fork">
            <ExternalLink href={forkCommitUrl(provenance.forkCommit)}>
              foreign99/cfr-poker-lab at commit {shortCommit(provenance.forkCommit)}
            </ExternalLink>
            . The public copy of the solver code these charts were made with. You can also read the{' '}
            <ExternalLink href={FORK_REPO_URL}>whole repository</ExternalLink>.
          </FactRow>
        )}
        <FactRow label="Table">{formatSettingsLine(settings)}</FactRow>
        <FactRow label="Raise sizes">{formatRaiseSizes(settings)}</FactRow>
        <FactRow label="Small blind">Raises or folds. It never limps.</FactRow>
        <FactRow label="Rake">{settings.rake}</FactRow>
        <FactRow label="After the flop">{describeRealization(provenance.realization)}</FactRow>
        <FactRow label="Iterations">
          <span className="font-num">{formatIterations(provenance.iterations)}</span> rounds of
          self-play.
        </FactRow>
        <FactRow label="Distance from perfect">
          <span className="font-num">{formatPctOfPot(provenance.exploitabilityPctPot)}</span>.
          This is the most a player could still gain by changing their play, measured inside the
          model. Lower is better.
        </FactRow>
        <FactRow label="Solved on">{formatSolvedDate(provenance.solvedAt)}</FactRow>
      </dl>
      <h4 className="pt-2 text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
        Checks <span className="font-normal text-[var(--ink-muted)]">({summariseChecks(provenance.checks)})</span>
      </h4>
      <div className="panel px-5 py-1">
        <CheckList checks={provenance.checks} />
      </div>
      {provenance.closeMark && (dataset.format === '6max' ? <ChartsExplainer /> : <NineChartsExplainer />)}
    </>
  );
}

/** What the placeholder charts are and what will replace them, with one line per table size. */
function PlaceholderCharts({ datasets, isPartial }: { datasets: readonly PreflopDataset[]; isPartial: boolean }) {
  const which = isPartial ? `${datasets.map(tableWord).join(' and ')} ` : '';
  return (
    <>
      <div role="note" className="flex items-start gap-3 py-1 text-[var(--warn-ink)]">
        <span aria-hidden="true" className="notice-dot mt-[0.6rem]" />
        <p className="text-base font-medium leading-relaxed">
          The {which}charts shown in the app right now are placeholders. They are not real strategy
          yet, so do not study them or copy them.
        </p>
      </div>
      <p>
        They stand in so the app can be built and tested. The real charts will be computed with
        the open-source solver <ExternalLink href={ENGINE_REPO_URL}>cfr-poker-lab</ExternalLink>,
        run with no vendors and no bought or copied charts.
      </p>
      <p>The tables they will describe:</p>
      <ul className="panel divide-y divide-[var(--border-hairline)] px-5 py-1">
        {datasets.map((dataset) => {
          const settings = describeSettings(dataset);
          return (
            <li key={dataset.format} className="py-3.5 text-[0.9375rem] leading-relaxed">
              {formatSettingsLine(settings)} {formatRaiseSizes(settings)} The small blind raises or
              folds. {settings.rake}
            </li>
          );
        })}
      </ul>
      <p>
        Before any chart replaces a placeholder it has to pass the checks listed under How to
        trust it, and the owner looks at it first. When real charts are in, this section will show
        the engine version, the settings, the date and the result of every check.
      </p>
    </>
  );
}

function tableWord(dataset: PreflopDataset): string {
  return dataset.format === '9max' ? 'nine-player' : 'six-player';
}

function tableTitle(dataset: PreflopDataset): string {
  return dataset.format === '9max' ? 'Nine-player tables' : 'Six-player tables';
}

/** One block per solved table size, then one block for the table sizes that are still placeholders. */
export function ChartsSection({ datasets }: { datasets: readonly (PreflopDataset | null)[] }) {
  const loaded = datasets.filter((dataset) => dataset !== null);
  if (loaded.length < datasets.length) return <p>Loading the chart details.</p>;
  const placeholders = loaded.filter((dataset) => solvedProvenance(dataset) === null);
  return (
    <>
      {loaded.map((dataset) => {
        const provenance = solvedProvenance(dataset);
        return provenance ? (
          <SolvedCharts key={dataset.format} dataset={dataset} provenance={provenance} />
        ) : null;
      })}
      {placeholders.length > 0 && (
        <PlaceholderCharts datasets={placeholders} isPartial={placeholders.length < loaded.length} />
      )}
    </>
  );
}
