import { useEffect, useState } from 'react';
import {
  loadPostflopVerification,
  type PostflopSpotVerification,
} from '../../lib/postflop-verification';
import { SuitText } from '../explore/Cards';
import { formatBytes, formatOptionalPct } from './format';

const HEAD = 'px-3 py-3 align-bottom font-medium first:pl-5 last:pr-5';
const CELL = 'px-3 py-3.5 align-top first:pl-5 last:pr-5';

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
      <p className="panel p-5">No figures available.</p>
    );
  }

  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="eyebrow px-5 pt-5 pb-1 text-left">
          Checking figures for each postflop spot
        </caption>
        <thead>
          <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--ink-faint)]">
            <th scope="col" className={HEAD}>Spot</th>
            <th scope="col" className={HEAD}>Distance from perfect (% of pot)</th>
            <th scope="col" className={HEAD}>Largest rounding drift</th>
            <th scope="col" className={HEAD}>Rake</th>
            <th scope="col" className={HEAD}>Flop data</th>
            <th scope="col" className={HEAD}>Turn data</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-hairline)]">
          {state.spots.map((spot) => (
            <tr key={spot.spotId}>
              <th scope="row" className={`${CELL} font-medium text-[var(--ink-primary)]`}>
                <SuitText text={spot.label} />
              </th>
              <td className={`${CELL} font-num`}>{formatOptionalPct(spot.exploitabilityPctPot)}</td>
              <td className={`${CELL} font-num`}>{formatOptionalPct(spot.maxRoundingDriftPct)}</td>
              <td className={CELL}>{spot.rakeLabel ?? 'Not recorded'}</td>
              <td className={`${CELL} font-num`}>{formatBytes(spot.flopChunkBytes)}</td>
              <td className={`${CELL} font-num`}>{turnDataText(spot)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
