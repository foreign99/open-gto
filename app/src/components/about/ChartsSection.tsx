import type { PreflopDataset, RangeProvenance } from '@schema/preflop.types';
import { AlertCircle, CheckCircle2, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { ExternalLink } from './AboutSection';
import {
  ENGINE_REPO_URL,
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
    <div className="grid gap-1 border-b border-[var(--border-hairline)] py-3 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-sm font-semibold text-[var(--ink-primary)]">{label}</dt>
      <dd className="text-base">{children}</dd>
    </div>
  );
}

function CheckList({ checks }: { checks: RangeProvenance['checks'] }) {
  return (
    <ul className="divide-y divide-[var(--border-hairline)]">
      {checks.map((check) => (
        <li key={check.name} className="flex items-start gap-3 py-3">
          {check.passed ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--action-call)]" aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--action-raise-big)]" aria-hidden="true" />
          )}
          <div>
            <p className="text-base font-semibold text-[var(--ink-primary)]">
              {check.name}
              <span className="ml-2 text-sm font-semibold text-[var(--ink-muted)]">
                {check.passed ? 'Passed' : 'Failed'}
              </span>
            </p>
            <p className="text-sm">{check.detail}</p>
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
      <h3 className="pt-2 text-base font-bold text-[var(--ink-primary)]">{tableTitle(dataset)}</h3>
      <p>
        These charts were solved on the project owner&apos;s own computer, with open-source
        software. Here is exactly how.
      </p>
      <dl className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4">
        <FactRow label="Engine">
          <ExternalLink href={ENGINE_REPO_URL}>{provenance.engine}</ExternalLink>, commit{' '}
          <span className="font-mono-num text-sm">{shortCommit(provenance.engineCommit)}</span>
        </FactRow>
        <FactRow label="Table">{formatSettingsLine(settings)}</FactRow>
        <FactRow label="Raise sizes">{formatRaiseSizes(settings)}</FactRow>
        <FactRow label="Small blind">Raises or folds. It never limps.</FactRow>
        <FactRow label="Rake">{settings.rake}</FactRow>
        <FactRow label="After the flop">{describeRealization(provenance.realization)}</FactRow>
        <FactRow label="Iterations">
          <span className="font-mono-num">{formatIterations(provenance.iterations)}</span> rounds of
          self-play.
        </FactRow>
        <FactRow label="Distance from perfect">
          <span className="font-mono-num">{formatPctOfPot(provenance.exploitabilityPctPot)}</span>.
          This is the most a player could still gain by changing their play, measured inside the
          model. Lower is better.
        </FactRow>
        <FactRow label="Solved on">{formatSolvedDate(provenance.solvedAt)}</FactRow>
      </dl>
      <h4 className="pt-2 text-base font-bold text-[var(--ink-primary)]">
        Checks <span className="font-normal text-[var(--ink-muted)]">({summariseChecks(provenance.checks)})</span>
      </h4>
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4">
        <CheckList checks={provenance.checks} />
      </div>
    </>
  );
}

/** What the placeholder charts are and what will replace them, with one line per table size. */
function PlaceholderCharts({ datasets, isPartial }: { datasets: readonly PreflopDataset[]; isPartial: boolean }) {
  const which = isPartial ? `${datasets.map(tableWord).join(' and ')} ` : '';
  return (
    <>
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-4 text-[var(--warn-ink)]"
      >
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-base font-semibold">
          The {which}charts shown in the app right now are placeholders. They are not real strategy
          yet, so do not study them or copy them.
        </p>
      </div>
      <p>
        They stand in so the app can be built and tested. The real charts will be computed with
        the open-source solver <ExternalLink href={ENGINE_REPO_URL}>cfr-poker-lab</ExternalLink>,
        run on the project owner&apos;s own computer, with no vendors and no bought or copied charts.
      </p>
      <p>The tables they will describe:</p>
      <ul className="list-disc space-y-2 pl-5">
        {datasets.map((dataset) => {
          const settings = describeSettings(dataset);
          return (
            <li key={dataset.format}>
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
