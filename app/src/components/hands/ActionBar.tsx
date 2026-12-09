import type { ActionKind } from '@schema/hand.types';
import { formatHundredths, type LegalActions } from '../../lib/hands';
import '../../styles/hands.css';

export const ACTION_KEYS: Readonly<Record<ActionKind, string>> = { fold: 'F', check: 'X', call: 'C', bet: 'B', raise: 'R' };

interface ActionBarProps {
  legal: LegalActions;
  onAct: (act: ActionKind) => void;
}

function labelOf(act: ActionKind, legal: LegalActions): string {
  switch (act) {
    case 'fold':
      return 'Fold';
    case 'check':
      return 'Check';
    case 'call':
      return `Call ${formatHundredths(legal.callAmount)}${legal.callIsAllIn ? ' all-in' : ''}`;
    case 'bet':
      return 'Bet';
    case 'raise':
      return 'Raise';
  }
}

/** Only the legal actions, in the order the engine gives them. Every button is at least 44 px tall. */
export function ActionBar({ legal, onAct }: ActionBarProps) {
  return (
    <div className="hand-actions" role="group" aria-label="Choose an action">
      {legal.actions.map((act) => {
        const aggressive = act === 'bet' || act === 'raise';
        return (
          <button
            key={act}
            type="button"
            className={`hand-action focus-ring ${aggressive ? 'btn-metal' : 'btn-quiet'}`}
            data-act={act}
            aria-keyshortcuts={ACTION_KEYS[act]}
            aria-haspopup={aggressive ? 'true' : undefined}
            onClick={() => onAct(act)}
          >
            <span>{labelOf(act, legal)}</span>
            <kbd className="keycap hand-keycap" aria-hidden="true">
              {ACTION_KEYS[act]}
            </kbd>
          </button>
        );
      })}
    </div>
  );
}
