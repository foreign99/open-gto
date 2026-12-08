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
      <h3 className="pt-2 text-base font-bold text-[var(--ink-primary)]">
        Checks <span className="font-normal text-[var(--ink-muted)]">({summariseChecks(provenance.checks)})</span>
      </h3>
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4">
        <CheckList checks={provenance.checks} />
      </div>
    </>
  );
}

function PlaceholderCharts({ dataset }: { dataset: PreflopDataset }) {
  const settings = describeSettings(dataset);
  return (
    <>
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-4 text-[var(--warn-ink)]"
      >
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-base font-semibold">
          The charts shown in the app right now are placeholders. They are not real strategy yet, so
          do not study them or copy them.
        </p>
      </div>
      <p>
        They stand in so the app can be built and tested. The real charts will be computed with
        the open-source solver <ExternalLink href={ENGINE_REPO_URL}>cfr-poker-lab</ExternalLink>,
        run on the project owner&apos;s own computer, with no vendors and no bought or copied charts.
      </p>
      <p>
        The table they will describe: {formatSettingsLine(settings)} {formatRaiseSizes(settings)}{' '}
        The small blind raises or folds. {settings.rake}
      </p>
      <p>
        Before any chart replaces a placeholder it has to pass the checks listed under How to
        trust it, and the owner looks at it first. When real charts are in, this section will show
        the engine version, the settings, the date and the result of every check.
      </p>
    </>
  );
}

export function ChartsSection({ dataset }: { dataset: PreflopDataset | null }) {
  if (!dataset) return <p>Loading the chart details.</p>;
  const provenance = solvedProvenance(dataset);
  return provenance ? (
    <SolvedCharts dataset={dataset} provenance={provenance} />
  ) : (
    <PlaceholderCharts dataset={dataset} />
  );
}
