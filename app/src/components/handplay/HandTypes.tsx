import type { CSSProperties } from 'react';
import { actionName, type PlayChartRef } from '../../lib/hand-play';
import { handTypeRows } from '../../lib/hand-types';
import { formatShare } from '../../lib/vs-raise-labels';
import '../../styles/hand-play.css';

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
    <section aria-labelledby="hp-types-heading" className="hp-panel hp-types">
      <div className="hp-head">
        <h2 id="hp-types-heading" className="hp-h">
          By hand type
        </h2>
        <p className="hp-types-note">{chosen ? chosen.type.what : 'Select a row to light up those hands'}</p>
      </div>
      <ul className="hp-type-rows">
        {rows.map((r) => {
          const on = r.type.id === selected;
          const topShare = r.shares[r.top];
          const name = actionName(kind, r.top);
          return (
            <li key={r.type.id}>
              <button
                type="button"
                className="hp-type focus-ring"
                data-kind={r.top}
                aria-pressed={on}
                onClick={() => onSelect(on ? null : r.type.id)}
                title={`${r.type.name} (${r.type.what}): ${r.hands} hands`}
              >
                <span className="hp-type-name">{r.type.name}</span>
                <span className="vr-detail-bar hp-bar" aria-hidden="true">
                  {ORDER.filter((a) => r.shares[a] > 0.5).map((a) => (
                    <i key={a} className="vr-fill" data-action={a} style={{ flexBasis: `${r.shares[a]}%` } as CSSProperties} />
                  ))}
                </span>
                <span className="hp-type-top font-num">
                  {name} {formatShare(topShare)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
