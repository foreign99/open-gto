import { AlertCircle, CheckCircle2, Copy, Play, ShieldCheck, Square } from 'lucide-react';
import { useState } from 'react';
import { SPIKE_BENCHMARK_SPOTS } from '../wasm/solver-presets';
import type { RootActionFrequency, SolverSpotConfig } from '../wasm/solver-types';
import { useSolverSpike } from '../wasm/useSolverSpike';

function getActionBarColor(action: RootActionFrequency): string {
  if (action.rawAction.startsWith('Fold')) return '#C9D3CE';
  if (action.rawAction.startsWith('Check') || action.rawAction.startsWith('Call')) {
    return '#1B7A47';
  }
  const pct = action.potPct ?? 50;
  if (pct <= 40) return '#F2A359';
  if (pct <= 70) return '#DE6F26';
  if (pct <= 105) return '#C43E1A';
  return '#8E1C14';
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
    <main className="mx-auto max-w-5xl px-3 py-5 sm:px-6 sm:py-6">
      <div className="mb-5">
        <h1 className="text-xl font-bold tracking-tight text-[#141C18] sm:text-2xl">
          Phase 1 Engine Go/No-Go Spike
        </h1>
        <p className="mt-1 max-w-[68ch] text-sm text-[#4A5A51]">
          Runs the pinned <code className="font-mono-num text-xs">postflop-solver</code> WebAssembly
          engine inside a Web Worker to measure river and turn solve times, exploitability, and
          memory usage on this device.
        </p>
      </div>

      {/* Environment readiness strip */}
      <section
        aria-label="Browser solver environment"
        className="mb-5 grid gap-3 rounded-xl border border-[#D4DCD5] bg-white p-4 sm:grid-cols-4"
      >
        <div>
          <p className="text-xs text-[#4A5A51]">Cross-origin isolation</p>
          <p className="mt-1 flex items-center gap-1.5 font-mono-num text-sm font-semibold text-[#141C18]">
            {spike.env.crossOriginIsolated ? (
              <>
                <ShieldCheck className="h-4 w-4 text-[#1B7A47]" aria-hidden="true" />
                <span>true (COOP/COEP)</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 text-[#C43E1A]" aria-hidden="true" />
                <span>false (ST fallback)</span>
              </>
            )}
          </p>
        </div>

        <div>
          <p className="text-xs text-[#4A5A51]">SharedArrayBuffer</p>
          <p className="mt-1 font-mono-num text-sm font-semibold text-[#141C18]">
            {spike.env.sharedArrayBuffer ? 'Available' : 'Unavailable'}
          </p>
        </div>

        <div>
          <p className="text-xs text-[#4A5A51]">CPU threads detected</p>
          <p className="mt-1 font-mono-num text-sm font-semibold text-[#141C18]">
            {spike.env.hardwareConcurrency} logical cores
          </p>
        </div>

        <div>
          <p className="text-xs text-[#4A5A51]">Memory guard cap</p>
          <p className="mt-1 font-mono-num text-sm font-semibold text-[#141C18]">
            {spike.env.recommendedBudgetMb} MB ({spike.env.isLikelyMobile ? 'mobile' : 'desktop'})
          </p>
        </div>
      </section>

      {/* Solver execution controls */}
      <section
        aria-label="Solver options"
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4DCD5] bg-white px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#141C18]">
            <input
              type="checkbox"
              checked={preferMultiThread}
              disabled={!spike.env.crossOriginIsolated || isSolving}
              onChange={(e) => setPreferMultiThread(e.target.checked)}
              className="h-4 w-4 accent-[#174B38]"
            />
            <span>Use WASM threads (auto falls back to single-thread)</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#141C18]">
            <input
              type="checkbox"
              checked={use16Bit}
              disabled={isSolving}
              onChange={(e) => setUse16Bit(e.target.checked)}
              className="h-4 w-4 accent-[#174B38]"
            />
            <span>16-bit integer compression (halves memory)</span>
          </label>
        </div>

        {isSolving && (
          <button
            type="button"
            onClick={spike.cancelSolve}
            className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#C43E1A] bg-[#FDEEE9] px-3 py-1.5 text-xs font-semibold text-[#8E1C14] hover:bg-[#FADFD6]"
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
            className="flex flex-col justify-between rounded-xl border border-[#D4DCD5] bg-white p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#141C18]">{spot.label}</h2>
                <span className="rounded-md bg-[#EAEFEA] px-2 py-0.5 font-mono-num text-xs font-semibold text-[#174B38]">
                  {spot.board}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A5A51]">{spot.description}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#F8FAF8] p-2.5 text-xs">
                <div>
                  <dt className="text-[#4A5A51]">Sizes</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">{spot.betSizes}</dd>
                </div>
                <div>
                  <dt className="text-[#4A5A51]">Target</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    ≤ {spot.targetExploitabilityPct}% pot
                  </dd>
                </div>
                <div>
                  <dt className="text-[#4A5A51]">Pot / Stack</dt>
                  <dd className="font-mono-num font-semibold text-[#141C18]">
                    {(spot.startingPot / 10).toFixed(0)} / {(spot.effectiveStack / 10).toFixed(0)}bb
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              disabled={isSolving}
              onClick={() => handleRun(spot)}
              className="focus-ring mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#174B38] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#123D2D] disabled:cursor-not-allowed disabled:opacity-50"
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
          className="mt-5 rounded-xl border border-[#174B38]/40 bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#141C18]">
            <span>
              Solving ({spike.progress.mode.toUpperCase()} · {spike.progress.threads} thread
              {spike.progress.threads > 1 ? 's' : ''}) — iteration {spike.progress.iteration} /{' '}
              {spike.progress.maxIterations}
            </span>
            <span className="font-mono-num text-[#174B38]">
              Exploitability: {spike.progress.exploitabilityPct.toFixed(3)}% pot ·{' '}
              {(spike.progress.elapsedMs / 1000).toFixed(2)}s · {spike.progress.estimatedMemoryMb}{' '}
              MB
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EAEFEA]">
            <div
              className="h-full rounded-full bg-[#174B38] transition-all"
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
          className="mt-5 flex items-start gap-2 rounded-xl border border-[#C43E1A]/40 bg-[#FDEEE9] p-3.5 text-xs text-[#8E1C14]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{spike.errorMessage}</span>
        </div>
      )}

      {/* Latest result readout */}
      {spike.lastResult && (
        <section
          aria-label="Latest solve result"
          className="mt-5 rounded-xl border border-[#D4DCD5] bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-[#1B7A47]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#141C18]">{spike.lastResult.spotLabel}</h2>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[#174B38]">
              {(spike.lastResult.elapsedMs / 1000).toFixed(2)}s ·{' '}
              {spike.lastResult.exploitabilityPct.toFixed(3)}% pot ·{' '}
              {spike.lastResult.estimatedMemoryMb} MB · {spike.lastResult.mode.toUpperCase()} (
              {spike.lastResult.threads}T)
            </span>
          </div>

          <p className="mt-2 text-xs text-[#4A5A51]">
            Root node strategy for <strong className="text-[#141C18]">{spike.lastResult.actingPlayer}</strong>{' '}
            after {spike.lastResult.iterations} iterations:
          </p>

          <div
            aria-hidden="true"
            className="mt-2.5 flex h-3.5 w-full overflow-hidden rounded-full bg-[#E3E8E5]"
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
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4DCD5] bg-[#F8FAF8] px-2.5 py-1 font-medium text-[#141C18]"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: getActionBarColor(act) }}
                />
                <span>{act.label}</span>
                <span className="font-mono-num font-semibold text-[#4A5A51]">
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
          className="mt-5 rounded-xl border border-[#D4DCD5] bg-white p-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#141C18]">Session benchmark log</h2>
            <button
              type="button"
              onClick={copyMarkdownLog}
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] bg-[#F3F5F2] px-2.5 py-1 text-xs font-semibold text-[#141C18] hover:border-[#174B38]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D4DCD5] text-[#4A5A51]">
                  <th className="py-2 pr-3 font-semibold">Spot</th>
                  <th className="py-2 pr-3 font-semibold">Mode</th>
                  <th className="py-2 pr-3 font-semibold">16-bit</th>
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="py-2 pr-3 font-semibold">Est. Mem</th>
                  <th className="py-2 pr-3 font-semibold">Exploitability</th>
                  <th className="py-2 font-semibold">Iters</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFEA] font-mono-num">
                {spike.history.map((run) => (
                  <tr key={run.runId}>
                    <td className="py-2 pr-3 font-sans font-medium text-[#141C18]">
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
    </main>
  );
}
