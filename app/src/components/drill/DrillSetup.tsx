import { OPEN_SIZES_BB, type TableFormat } from '@schema/preflop.types';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { drillSeats, type DrillChart, type SeatChoice } from '../../lib/drill';
import { getSeatInfo } from '../../lib/preflop';
import {
  reviewForFormat,
  seatAccuracy,
  setupFormat,
  type DrillSetup as Setup,
  type Progress,
} from '../../lib/progress';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './buttons';
import { ANSWER_LABEL } from './grade-text';
import { GradeKey } from './GradeKey';
import { seatName } from './seat-info';

interface DrillSetupProps {
  charts: readonly DrillChart[];
  setup: Setup;
  progress: Progress;
  onChange: (setup: Setup) => void;
  onStart: () => void;
  onStartReview: () => void;
  onReset: () => void;
}

function sizeLabel(size: number): string {
  return `${size}bb`;
}

function sizeAccessibleName(size: number): string {
  return `${size} big blinds`;
}

/** A row of radio chips in a ruled box. Native radio inputs, so arrow keys and screen readers work. */
function OptionGroup<T extends string | number>({
  legend,
  name,
  options,
  value,
  isDisabled,
  label,
  accessibleName,
  onSelect,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T;
  isDisabled: (option: T) => boolean;
  label: (option: T) => string;
  accessibleName: (option: T) => string;
  onSelect: (option: T) => void;
}) {
  return (
    <div role="radiogroup" aria-labelledby={`${name}-label`} className="practise-field">
      <p id={`${name}-label`} className="practise-field-label">
        {legend}
      </p>
      <div className="segments">
        {options.map((option) => (
          <label key={String(option)} className="segment">
            <input
              type="radio"
              name={name}
              checked={value === option}
              disabled={isDisabled(option)}
              aria-label={accessibleName(option)}
              onChange={() => onSelect(option)}
            />
            <span>{label(option)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** Which seat and size combinations have a chart, as text and as quick picks. */
function MissingChartNotice({
  charts,
  setup,
  onChange,
}: {
  charts: readonly DrillChart[];
  setup: Setup;
  onChange: (setup: Setup) => void;
}) {
  const what =
    setup.seat === 'all'
      ? `No charts for ${sizeLabel(setup.openSizeBb)} yet.`
      : `No chart for ${setup.seat} at ${sizeLabel(setup.openSizeBb)} yet.`;
  return (
    <div
      role="status"
      className="mt-5 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5 text-sm text-[var(--warn-ink)]"
    >
      <p>{what} These seats and sizes are available:</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {charts.map((chart) => (
          <button
            key={`${chart.seat}@${chart.openSizeBb}`}
            type="button"
            onClick={() => onChange({ ...setup, seat: chart.seat, openSizeBb: chart.openSizeBb })}
            className="focus-ring min-h-12 rounded-lg border border-[var(--warn-border)] px-3 text-sm font-semibold"
          >
            {chart.seat} at {sizeLabel(chart.openSizeBb)}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProgressSummary({ progress, format }: { progress: Progress; format: TableFormat }) {
  return (
    <section aria-labelledby="practise-progress">
      <h2 id="practise-progress" className="text-lg font-bold">
        Your answers so far
      </h2>
      <p className="mt-1 text-sm text-[var(--ink-muted)]">
        Share of hands you got right the first time they came up. Stored in this browser only.
      </p>
      <ul className="mt-3 divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {drillSeats(format).map((seat) => {
          const result = seatAccuracy(progress, seat, format);
          return (
            <li key={seat} className="flex items-center justify-between gap-3 px-4 py-3 text-base">
              <span className="font-semibold">{seat}</span>
              <span className="font-mono-num text-[var(--ink-muted)]">
                {result.accuracyPct === null
                  ? 'No answers yet'
                  : `${result.accuracyPct}% (${result.correct} of ${result.answered})`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ReviewList({
  progress,
  format,
  onStartReview,
}: Pick<DrillSetupProps, 'progress' | 'onStartReview'> & { format: TableFormat }) {
  const review = reviewForFormat(progress, format);
  if (review.length === 0) return null;
  return (
    <section aria-labelledby="practise-review">
      <h2 id="practise-review" className="text-lg font-bold">
        Hands to review ({review.length})
      </h2>
      <p className="mt-1 text-sm text-[var(--ink-muted)]">
        Hands you got wrong. A hand leaves this list after you get it right twice in a row.
      </p>
      <ul className="mt-3 divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {review.slice(0, 8).map((entry) => (
          <li
            key={`${entry.seat}@${entry.openSizeBb}:${entry.hand}`}
            className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2.5 text-base"
          >
            <span>
              <span className="font-mono-num font-semibold">{entry.hand}</span> from{' '}
              {seatName(entry.seat)} (
              {entry.openSizeBb}bb)
            </span>
            <span className="text-sm text-[var(--ink-muted)]">
              You chose {ANSWER_LABEL[entry.answer]}
            </span>
          </li>
        ))}
      </ul>
      {review.length > 8 && (
        <p className="mt-2 text-sm text-[var(--ink-muted)]">and {review.length - 8} more.</p>
      )}
      <button type="button" onClick={onStartReview} className={`${SECONDARY_BUTTON} mt-3 w-full sm:w-auto`}>
        Practise these hands
      </button>
    </section>
  );
}

function ResetControl({ onReset, hasProgress }: { onReset: () => void; hasProgress: boolean }) {
  const [confirming, setConfirming] = useState(false);
  if (!hasProgress) return null;
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={`${SECONDARY_BUTTON} mt-8`}>
        Reset progress
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label="Confirm reset" className="mt-8 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
      <p className="text-base">Delete all saved answers and the hands to review? This cannot be undone.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            onReset();
            setConfirming(false);
          }}
          className={PRIMARY_BUTTON}
        >
          Yes, reset
        </button>
        <button type="button" onClick={() => setConfirming(false)} className={SECONDARY_BUTTON}>
          Keep my progress
        </button>
      </div>
    </div>
  );
}

/** Choose a seat (or all) and a raise size, then start. Also shows progress and review. */
export function DrillSetup({
  charts,
  setup,
  progress,
  onChange,
  onStart,
  onStartReview,
  onReset,
}: DrillSetupProps) {
  const format = setupFormat(setup);
  const hasSeat = (seat: SeatChoice) => seat === 'all' || charts.some((c) => c.seat === seat);
  const hasSize = (size: number) => charts.some((c) => c.openSizeBb === size);
  const available = charts.filter(
    (c) => c.openSizeBb === setup.openSizeBb && (setup.seat === 'all' || c.seat === setup.seat),
  );
  const hasProgress = progress.review.length > 0 || Object.keys(progress.buckets).length > 0;
  return (
    <div className="practise-setup">
      <div className="practise-setup-controls">
        <p className="max-w-2xl text-base text-[var(--ink-muted)]">
          You are first to open the pot: everyone before you has folded. Choose raise or fold, then see
          how often the solver does each. The solver is a program that works out how often each
          action should be used. Sizes such as 2.5bb are in big blinds (bb), the unit poker bets are measured in.
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <OptionGroup<SeatChoice>
            legend="Seat"
            name="practise-seat"
            options={['all', ...drillSeats(format)]}
            value={setup.seat}
            isDisabled={(seat) => !hasSeat(seat)}
            label={(seat) => (seat === 'all' ? 'All seats' : seat)}
            accessibleName={(seat) => (seat === 'all' ? 'All seats' : getSeatInfo(seat, format).label)}
            onSelect={(seat) => onChange({ ...setup, seat })}
          />
          <OptionGroup
            legend="Raise size"
            name="practise-size"
            options={OPEN_SIZES_BB}
            value={setup.openSizeBb}
            isDisabled={(size) => !hasSize(size)}
            label={sizeLabel}
            accessibleName={sizeAccessibleName}
            onSelect={(openSizeBb) => onChange({ ...setup, openSizeBb })}
          />
        </div>

        {available.length === 0 && <MissingChartNotice charts={charts} setup={setup} onChange={onChange} />}

        <button
          type="button"
          disabled={available.length === 0}
          onClick={onStart}
          className={`${PRIMARY_BUTTON} practise-start mt-4 w-full`}
        >
          <Play className="mr-2.5 h-5 w-5" aria-hidden="true" />
          Start a 20 hand session
        </button>
        <p className="mt-2 text-center text-sm text-[var(--ink-muted)]">
          No daily limit. Play as many sessions as you like.
        </p>
      </div>

      <div className="practise-setup-progress flex flex-col gap-8">
        <ProgressSummary progress={progress} format={format} />
        <ReviewList progress={progress} format={format} onStartReview={onStartReview} />
      </div>

      <div className="practise-setup-key">
        <section aria-labelledby="practise-grades">
          <h2 id="practise-grades" className="text-lg font-bold">
            How answers are graded
          </h2>
          <div className="mt-2">
            <GradeKey glossSolver={false} />
          </div>
        </section>
        <ResetControl onReset={onReset} hasProgress={hasProgress} />
      </div>
    </div>
  );
}
