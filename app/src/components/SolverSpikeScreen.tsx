import { AlertCircle, CheckCircle2, Copy, Play, ShieldCheck, Square } from 'lucide-react';
import { useState } from 'react';
import { SPIKE_BENCHMARK_SPOTS } from '../wasm/solver-presets';
import type { RootActionFrequency, SolverSpotConfig } from '../wasm/solver-types';
import { useSolverSpike } from '../wasm/useSolverSpike';

function getActionBarColor(action: RootActionFrequency): string {
  if (action.rawAction.startsWith('Fold')) return 'var(--action-fold)';
  if (action.rawAction.startsWith('Check') || action.rawAction.startsWith('Call')) {
    return 'var(--action-call)';
  }
  const pct = action.potPct ?? 50;
  if (pct <= 40) return 'var(--action-raise-small)';
  if (pct <= 70) return 'var(--action-raise-mid)';
  if (pct <= 105) return 'var(--action-raise-big)';
  return 'var(--action-raise-over)';
}

export function SolverSpikeScreen() {
  const spike = useSolverSpike();
  const [preferMultiThread, setPreferMultiThread] = useState<boolean>(
    spike.env.crossOriginIsolated,
  );
  const [use16Bit, setUse16Bit] = useState<boolean>(spike.env.isLikelyMobile);
  const [copied, setCopied] = useState<boolean>(false);

  const isSolving = spike.engineStatus === 'solving';

  const handleRun = (spot: SolverSpotConfig) => {
    spike.runBenchmark({
      spot,
      preferMultiThread,
      use16Bit,
    });
  };

  const copyMarkdownLog = async () => {
    if (spike.history.length === 0) return;
    const header =
      '| Spot | Street | Mode | 16-bit | Time (ms) | Est. Mem (MB) | Exploitability | Iterations |\n| --- | --- | --- | --- | --- | --- | --- | --- |';
    const rows = spike.history.map(
      (r) =>
        `| ${r.spotLabel} | ${r.street} | ${r.mode.toUpperCase()} (${r.threads}T) | ${
          r.use16Bit ? 'Yes' : 'No'
        } | ${r.elapsedMs} | ${r.estimatedMemoryMb} | ${r.exploitabilityPct.toFixed(3)}% | ${
          r.iterations
        } |`,
    );
    try {
      await navigator.clipboard.writeText(`${header}\n${rows.join('\n')}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write unavailable in non-interactive test environments.
    }
  };

  return (
    <div className="w-full px-4 py-5">
      <div className="mb-5">
        <h3 className="text-lg font-bold tracking-tight text-[var(--ink-primary)]">
          WASM Engine Benchmark
        </h3>
        <p className="mt-1 max-w-[68ch] text-sm text-[var(--ink-muted)]">
          Runs the pinned <code className="font-mono-num text-xs">postflop-solver</code> WebAssembly
          engine inside a Web Worker to measure river and turn solve times, exploitability, and
          memory usage on this device.
        </p>
      </div>

      {/* Environment readiness strip */}
      <section
        aria-label="Browser solver environment"
        className="mb-5 grid gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:grid-cols-4"
      >
        <div>
          <p className="text-xs text-[var(--ink-muted)]">Cross-origin isolation</p>
          <p className="mt-1 flex items-center gap-1.5 font-mono-num text-sm font-semibold text-[var(--ink-primary)]">
            {spike.env.crossOriginIsolated ? (
              <>
                <ShieldCheck className="h-4 w-4 text-[var(--action-call)]" aria-hidden="true" />
                <span>true (COOP/COEP)</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 text-[var(--action-raise-big)]" aria-hidden="true" />
                <span>false (ST fallback)</span>
              </>
            )}
          </p>
        </div>

        <div>
          <p className="text-xs text-[var(--ink-muted)]">SharedArrayBuffer</p>
          <p className="mt-1 font-mono-num text-sm font-semibold text-[var(--ink-primary)]">
            {spike.env.sharedArrayBuffer ? 'Available' : 'Unavailable'}
          </p>
        </div>

        <div>
          <p className="text-xs text-[var(--ink-muted)]">CPU threads detected</p>
          <p className="mt-1 font-mono-num text-sm font-semibold text-[var(--ink-primary)]">
            {spike.env.hardwareConcurrency} logical cores
          </p>
        </div>

        <div>
          <p className="text-xs text-[var(--ink-muted)]">Memory guard cap</p>
          <p className="mt-1 font-mono-num text-sm font-semibold text-[var(--ink-primary)]">
            {spike.env.recommendedBudgetMb} MB ({spike.env.isLikelyMobile ? 'mobile' : 'desktop'})
          </p>
        </div>
      </section>

      {/* Solver execution controls */}
      <section
        aria-label="Solver options"
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={preferMultiThread}
              disabled={!spike.env.crossOriginIsolated || isSolving}
              onChange={(e) => setPreferMultiThread(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>Use WASM threads (auto falls back to single-thread)</span>
          </label>

          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={use16Bit}
              disabled={isSolving}
              onChange={(e) => setUse16Bit(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>16-bit integer compression (halves memory)</span>
          </label>
        </div>

        {isSolving && (
          <button
            type="button"
            onClick={spike.cancelSolve}
            className="focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3 py-2 text-sm font-semibold text-[var(--warn-ink)] hover:bg-[var(--bg-raised)]"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel solve</span>
          </button>
        )}
      </section>

      {/* Preset benchmark cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {SPIKE_BENCHMARK_SPOTS.map((spot) => (
          <article
            key={spot.id}
            className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-base font-bold text-[var(--ink-primary)]">{spot.label}</h4>
                <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-mono-num text-xs font-semibold text-[var(--brand-primary)]">
                  {spot.board}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">{spot.description}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[var(--bg-subtle)] p-2.5 text-xs">
                <div>
                  <dt className="text-[var(--ink-muted)]">Sizes</dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">{spot.betSizes}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-muted)]">Target</dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    ≤ {spot.targetExploitabilityPct}% pot
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-muted)]">Pot / Stack</dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {(spot.startingPot / 10).toFixed(0)} / {(spot.effectiveStack / 10).toFixed(0)}bb
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              disabled={isSolving}
              onClick={() => handleRun(spot)}
              className="focus-ring mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Run {spot.street} benchmark</span>
            </button>
          </article>
        ))}
      </div>

      {/* Live solving progress */}
      {spike.progress && (
        <section
          aria-live="polite"
          className="mt-5 rounded-xl border border-[var(--brand-primary)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--ink-primary)]">
            <span>
              Solving ({spike.progress.mode.toUpperCase()} · {spike.progress.threads} thread
              {spike.progress.threads > 1 ? 's' : ''}) — iteration {spike.progress.iteration} /{' '}
              {spike.progress.maxIterations}
            </span>
            <span className="font-mono-num text-[var(--brand-primary)]">
              Exploitability: {spike.progress.exploitabilityPct.toFixed(3)}% pot ·{' '}
              {(spike.progress.elapsedMs / 1000).toFixed(2)}s · {spike.progress.estimatedMemoryMb}{' '}
              MB
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
            <div
              className="h-full rounded-full bg-[var(--brand-primary)] transition-all"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((spike.progress.iteration / spike.progress.maxIterations) * 100),
                )}%`,
              }}
            />
          </div>
        </section>
      )}

      {/* Error banner */}
      {spike.errorMessage && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5 text-xs text-[var(--warn-ink)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{spike.errorMessage}</span>
        </div>
      )}

      {/* Latest result readout */}
      {spike.lastResult && (
        <section
          aria-label="Latest solve result"
          className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-[var(--action-call)]" aria-hidden="true" />
              <h4 className="text-base font-bold text-[var(--ink-primary)]">{spike.lastResult.spotLabel}</h4>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[var(--brand-primary)]">
              {(spike.lastResult.elapsedMs / 1000).toFixed(2)}s ·{' '}
              {spike.lastResult.exploitabilityPct.toFixed(3)}% pot ·{' '}
              {spike.lastResult.estimatedMemoryMb} MB · {spike.lastResult.mode.toUpperCase()} (
              {spike.lastResult.threads}T)
            </span>
          </div>

          <p className="mt-2 text-xs text-[var(--ink-muted)]">
            Root node strategy for{' '}
            <strong className="text-[var(--ink-primary)]">{spike.lastResult.actingPlayer}</strong> after{' '}
            {spike.lastResult.iterations} iterations:
          </p>

          <div
            aria-hidden="true"
            className="mt-2.5 flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--action-fold)]"
          >
            {spike.lastResult.rootActions.map((act) => (
              <div
                key={act.rawAction}
                style={{
                  width: `${act.frequencyPct}%`,
                  backgroundColor: getActionBarColor(act),
                }}
              />
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            {spike.lastResult.rootActions.map((act) => (
              <span
                key={act.rawAction}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--ink-primary)]"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: getActionBarColor(act) }}
                />
                <span>{act.label}</span>
                <span className="font-mono-num font-semibold text-[var(--ink-muted)]">
                  {act.frequencyPct.toFixed(1)}%
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Benchmark history table */}
      {spike.history.length > 0 && (
        <section
          aria-label="Benchmark log"
          className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[var(--ink-primary)]">Session benchmark log</h4>
            <button
              type="button"
              onClick={copyMarkdownLog}
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-muted)]">
                  <th className="py-2 pr-3 font-semibold">Spot</th>
                  <th className="py-2 pr-3 font-semibold">Mode</th>
                  <th className="py-2 pr-3 font-semibold">16-bit</th>
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="py-2 pr-3 font-semibold">Est. Mem</th>
                  <th className="py-2 pr-3 font-semibold">Exploitability</th>
                  <th className="py-2 font-semibold">Iters</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] font-mono-num">
                {spike.history.map((run) => (
                  <tr key={run.runId}>
                    <td className="py-2 pr-3 font-sans font-medium text-[var(--ink-primary)]">
                      {run.spotLabel}
                    </td>
                    <td className="py-2 pr-3">
                      {run.mode.toUpperCase()} ({run.threads}T)
                    </td>
                    <td className="py-2 pr-3">{run.use16Bit ? 'Yes' : 'No'}</td>
                    <td className="py-2 pr-3">{(run.elapsedMs / 1000).toFixed(2)}s</td>
                    <td className="py-2 pr-3">{run.estimatedMemoryMb} MB</td>
                    <td className="py-2 pr-3">{run.exploitabilityPct.toFixed(3)}%</td>
                    <td className="py-2">{run.iterations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
