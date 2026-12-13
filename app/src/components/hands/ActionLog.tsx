import { useEffect, useRef } from 'react';
import type { Street } from '@schema/hand.types';
import { MiniHand } from './MiniCards';
import { reducedMotion } from './table-engine';
import '../../styles/hands.css';

export interface LogItem {
  /** The step number this item jumps to in replay. */
  step: number;
  street: Street;
  /** Short text: "BB bets 6.8". */
  text: string;
  /** Spoken text. */
  long: string;
  /** Present on board rows in entry: cards dealt and starting board index (0, 3, or 4). */
  board?: { cards: readonly string[]; startIndex: number };
}

const STREET_NAMES: Readonly<Record<Street, string>> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' };

interface ActionLogProps {
  items: readonly LogItem[];
  /** In replay, the step shown now: the row is marked and kept in view. */
  current?: number;
  /** In replay, makes each action a button that jumps to it. */
  onJump?: (step: number) => void;
  /** In entry, opens the board card picker to change a dealt board card. */
  onEditBoard?: (boardIndex: number, opener: HTMLElement) => void;
  /** Fade the newest row in when one is added (entry only). */
  animateNew?: boolean;
  /** Keep the newest row in view: the end of the list, or the right end of the strip. */
  follow?: 'end' | 'current';
}

/** The actions so far, grouped by street. Free of any text from the hand: seat names come from positions. */
export function ActionLog({ items, current, onJump, onEditBoard, animateNew = false, follow = 'end' }: ActionLogProps) {
  const root = useRef<HTMLDivElement>(null);
  const count = useRef(items.length);
  const groups: { street: Street; items: LogItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.street === item.street) last.items.push(item);
    else groups.push({ street: item.street, items: [item] });
  }

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (animateNew && items.length > count.current && !reducedMotion()) {
      const rows = el.querySelectorAll('li');
      rows[rows.length - 1]?.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 120, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    count.current = items.length;
    const scroller = el.parentElement;
    if (!scroller) return;
    if (follow === 'end') {
      scroller.scrollTop = scroller.scrollHeight;
      scroller.scrollLeft = scroller.scrollWidth;
    } else {
      const mark = el.querySelector<HTMLElement>('[aria-current="step"]');
      if (mark) {
        const top = mark.offsetTop - el.offsetTop;
        if (top < scroller.scrollTop || top + mark.offsetHeight > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2);
      }
    }
  });

  return (
    <div ref={root} className="hb-log" role="group" aria-label="Action log">
      {groups.length === 0 && <p className="hb-log-empty">Actions you enter appear here.</p>}
      {groups.map((group) => (
        <div key={group.street} className="hb-lg">
          <h3>{STREET_NAMES[group.street]}</h3>
          <ul>
            {group.items.map((item) => (
              <li key={item.step}>
                {item.board ? (
                  <div className="hb-lrow hb-lrow-board">
                    <span className="hb-lrow-bd" aria-label={item.long}>
                      <span>{STREET_NAMES[item.street]}</span>
                      <MiniHand cards={item.board.cards} label={`${STREET_NAMES[item.street]} cards`} />
                    </span>
                    {onEditBoard && (
                      <button
                        type="button"
                        className="hb-text hb-board-change focus-ring"
                        data-board-change={item.street}
                        aria-label={`Change ${item.street}`}
                        onClick={(event) => onEditBoard(item.board!.startIndex, event.currentTarget)}
                      >
                        Change
                      </button>
                    )}
                  </div>
                ) : onJump ? (
                  <button type="button" className="hb-lrow focus-ring" aria-current={item.step === current ? 'step' : undefined} aria-label={item.long} onClick={() => onJump(item.step)}>
                    {item.text}
                  </button>
                ) : (
                  <span className="hb-lrow" aria-label={item.long}>
                    {item.text}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
