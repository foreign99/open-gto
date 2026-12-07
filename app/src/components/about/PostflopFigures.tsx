import { useEffect, useState } from 'react';
import {
  loadPostflopVerification,
  type PostflopSpotVerification,
} from '../../lib/postflop-verification';
import { formatBytes, formatOptionalPct } from './format';

type LoadState = { status: 'loading' } | { status: 'ready'; spots: PostflopSpotVerification[] };

function turnDataText(spot: PostflopSpotVerification): string {
  if (spot.turnChunkCount === null && spot.turnChunkBytes === null) return 'Not recorded';
  const files = spot.turnChunkCount === null ? '' : `${spot.turnChunkCount} files, `;
  return `${files}${formatBytes(spot.turnChunkBytes)}`;
}

/** The checking figures for each postflop spot, or a plain empty state. */
export function PostflopFigures() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    loadPostflopVerification()
      .then((spots) => active && setState({ status: 'ready', spots }))
      .catch(() => active && setState({ status: 'ready', spots: [] }));
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'loading') return <p>Loading the figures.</p>;
  if (state.spots.length === 0) {
    return (
      <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        No figures available.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">Checking figures for each postflop spot</caption>
        <thead>
          <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-primary)]">
            <th scope="col" className="px-3 py-2 font-semibold">Spot</th>
            <th scope="col" className="px-3 py-2 font-semibold">Distance from perfect (% of pot)</th>
            <th scope="col" className="px-3 py-2 font-semibold">Largest rounding drift</th>
            <th scope="col" className="px-3 py-2 font-semibold">Rake</th>
            <th scope="col" className="px-3 py-2 font-semibold">Flop data</th>
            <th scope="col" className="px-3 py-2 font-semibold">Turn data</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-hairline)]">
          {state.spots.map((spot) => (
            <tr key={spot.spotId}>
              <th scope="row" className="px-3 py-2 font-medium text-[var(--ink-primary)]">
                {spot.label}
                <span className="font-mono-num ml-2 text-[var(--ink-muted)]">{spot.board}</span>
              </th>
              <td className="font-mono-num px-3 py-2">{formatOptionalPct(spot.exploitabilityPctPot)}</td>
              <td className="font-mono-num px-3 py-2">{formatOptionalPct(spot.maxRoundingDriftPct)}</td>
              <td className="px-3 py-2">{spot.rakeLabel ?? 'Not recorded'}</td>
              <td className="font-mono-num px-3 py-2">{formatBytes(spot.flopChunkBytes)}</td>
              <td className="font-mono-num px-3 py-2">{turnDataText(spot)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
