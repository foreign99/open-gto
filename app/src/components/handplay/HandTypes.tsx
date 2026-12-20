import { actionName, type PlayAction, type PlayChartRef } from '../../lib/hand-play';
import { handTypeRows } from '../../lib/hand-types';
import { Section, TypeRow, type Look } from '../frame/PanelParts';
import '../../styles/frame.css';

interface HandTypesProps {
  chart: PlayChartRef;
  kind: 'open' | 'facing-open' | 'facing-3bet' | 'facing-allin';
  /** The id of the chosen type, or null. */
  selected: string | null;
  onSelect: (id: string | null) => void;
}

const ORDER = ['fold', 'call', 'raise', 'allin'] as const;

function lookOf(kind: HandTypesProps['kind'], action: PlayAction): Look {
  return { kind: action === 'raise' ? (kind === 'open' ? 'raise' : 'reraise') : action };
}

/** Twelve groups of hands, each with its split of actions. Choosing one fades every other hand on the chart; choosing it again clears. */
export function HandTypes({ chart, kind, selected, onSelect }: HandTypesProps) {
  const rows = handTypeRows(chart);
  const chosen = rows.find((r) => r.type.id === selected);
  return (
    <Section title="By hand type" area="types">
      <p className="of-note">{chosen ? chosen.type.what : 'Select a row to light up those hands.'}</p>
      <ul className="of-types">
        {rows.map((r) => {
          const on = r.type.id === selected;
          return (
            <TypeRow
              key={r.type.id}
              label={r.type.name}
              title={`${r.type.name} (${r.type.what}): ${r.hands} hands`}
              parts={ORDER.map((a) => ({ key: a, pct: r.shares[a], look: lookOf(kind, a) }))}
              top={{ name: actionName(kind, r.top), pct: r.shares[r.top], look: lookOf(kind, r.top) }}
              selected={on}
              onPress={() => onSelect(on ? null : r.type.id)}
            />
          );
        })}
      </ul>
    </Section>
  );
}
