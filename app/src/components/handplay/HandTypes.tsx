import type { CSSProperties } from 'react';
import { actionName, type PlayChartRef } from '../../lib/hand-play';
import { handTypeRows } from '../../lib/hand-types';
import { formatShare } from '../../lib/vs-raise-labels';
import '../../styles/frame.css';

interface HandTypesProps {
  chart: PlayChartRef;
  kind: 'open' | 'facing-open' | 'facing-3bet' | 'facing-allin';
  /** The id of the chosen type, or null. */
  selected: string | null;
  onSelect: (id: string | null) => void;
}

const ORDER = ['fold', 'call', 'raise', 'allin'] as const;

/** Twelve groups of hands, each with its split of actions. Choosing one fades every other hand on the chart; choosing it again clears. */
export function HandTypes({ chart, kind, selected, onSelect }: HandTypesProps) {
  const rows = handTypeRows(chart);
  const chosen = rows.find((r) => r.type.id === selected);
  return (
    <section aria-label="By hand type" className="of-block">
      <h3 className="of-h">By hand type</h3>
      <p className="of-note">{chosen ? chosen.type.what : 'Select a row to light up those hands.'}</p>
      <ul className="of-types">
        {rows.map((r) => {
          const on = r.type.id === selected;
          return (
            <li key={r.type.id}>
              <button
                type="button"
                className="of-type focus-ring"
                aria-pressed={on}
                onClick={() => onSelect(on ? null : r.type.id)}
                title={`${r.type.name} (${r.type.what}): ${r.hands} hands`}
              >
                <span>{r.type.name}</span>
                <span className="vr-detail-bar of-bar-track" aria-hidden="true">
                  {ORDER.filter((a) => r.shares[a] > 0.5).map((a) => (
                    <i key={a} className="vr-fill" data-action={a} style={{ flexBasis: `${r.shares[a]}%` } as CSSProperties} />
                  ))}
                </span>
                <span className="of-type-top">
                  {actionName(kind, r.top)} {formatShare(r.shares[r.top])}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
