import type { Street } from '@schema/hand.types';
import '../../styles/hands.css';

export interface LogItem {
  /** The step number this item jumps to in replay. */
  step: number;
  street: Street;
  /** Short text: "BB bets 6.8". */
  text: string;
  /** Spoken text. */
  long: string;
}

const STREET_NAMES: Readonly<Record<Street, string>> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' };

interface ActionLogProps {
  items: readonly LogItem[];
  /** In replay, the step shown now. */
  current?: number;
  /** In replay, makes each action a button that jumps to it. */
  onJump?: (step: number) => void;
}

/** The actions so far, grouped by street. Free of any text from the hand: seat names come from positions. */
export function ActionLog({ items, current, onJump }: ActionLogProps) {
  const groups: { street: Street; items: LogItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.street === item.street) last.items.push(item);
    else groups.push({ street: item.street, items: [item] });
  }
  if (groups.length === 0) return <p className="hand-muted">No actions yet.</p>;
  return (
    <div className="hand-log">
      {groups.map((group) => (
        <div key={group.street} className="hand-log-street">
          <h3 className="hand-log-title">{STREET_NAMES[group.street]}</h3>
          <ol className="hand-log-chips">
            {group.items.map((item) => (
              <li key={item.step}>
                {onJump ? (
                  <button
                    type="button"
                    className="hand-log-chip focus-ring"
                    aria-current={item.step === current ? 'step' : undefined}
                    aria-label={item.long}
                    onClick={() => onJump(item.step)}
                  >
                    {item.text}
                  </button>
                ) : (
                  <span className="hand-log-chip" aria-label={item.long}>
                    {item.text}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
