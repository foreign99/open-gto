import { useEffect, useRef } from 'react';
import type { CardFace, Suit } from '../../lib/drill';
import type { StripItem } from '../../lib/hand-line';
import { NOT_SOLVED_HINT } from '../../lib/hand-play';
import { PlayingCard } from '../drill/PlayingCard';
import '../../styles/frame.css';

interface LineStripProps {
  items: readonly StripItem[];
  /** The card of an earlier decision was pressed: step the hand back to it. */
  onBack?: (id: string) => void;
  /** A choice of the seat to act was pressed. Without it the choices are only listed. */
  onChoose?: (choiceId: string) => void;
  label?: string;
}

/** "Qs" as a card face. */
export function faceOf(card: string): CardFace {
  return { rank: card[0], suit: card[1] as Suit };
}

/** After a pick the seat to act has changed: focus goes to its first choice so the keyboard can carry on. */
function useFocusNowAfterPick(key: string) {
  const picked = useRef(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const now = list.current?.querySelector<HTMLElement>('[data-now]');
    now?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    if (!picked.current) return;
    picked.current = false;
    now?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }, [key]);
  return { list, markPicked: () => (picked.current = true) };
}

function Step({ item, onBack, onChoose }: { item: Extract<StripItem, { kind: 'step' }> } & Pick<LineStripProps, 'onBack' | 'onChoose'>) {
  const who = (
    <span className="of-step-who">
      <span aria-hidden="true">{item.isNow ? `${item.seat} to act` : item.seat}</span>
      <span className="font-num">{item.stack}</span>
    </span>
  );
  if (item.isNow) {
    return (
      <div role="group" aria-label={`${item.seatName} to act, ${item.stack} behind`} className="of-step" data-now="">
        {who}
        {item.choices.map((choice) =>
          onChoose ? (
            <button
              key={choice.id}
              type="button"
              className="of-step-choice focus-ring"
              disabled={choice.disabled}
              title={choice.hint}
              aria-label={choice.disabled ? `${choice.label}. ${NOT_SOLVED_HINT}` : undefined}
              onClick={() => onChoose(choice.id)}
            >
              {choice.label}
            </button>
          ) : (
            <span key={choice.id} className="of-step-opt" data-taken="">
              {choice.label}
            </span>
          ),
        )}
      </div>
    );
  }
  const taken = item.choices.find((c) => c.taken);
  return (
    <button
      type="button"
      className="of-step focus-ring"
      title="Go back to this decision"
      aria-label={`${item.seatName}, ${item.stack}. ${taken ? `Took ${taken.label}. ` : ''}Go back to this decision.`}
      disabled={!onBack}
      onClick={() => onBack?.(item.id)}
    >
      {who}
      {item.choices.map((choice) => (
        <span key={choice.id} className="of-step-opt" data-taken={choice.taken ? '' : undefined} aria-hidden="true">
          {choice.label}
        </span>
      ))}
    </button>
  );
}

function Item({ item, onBack, onChoose }: { item: StripItem } & Pick<LineStripProps, 'onBack' | 'onChoose'>) {
  if (item.kind === 'step') return <Step item={item} onBack={onBack} onChoose={onChoose} />;
  if (item.kind === 'board') {
    return (
      <div role="group" aria-label={item.label} className="of-step of-step-board">
        {item.cards.map((card) => (
          <PlayingCard key={card} face={faceOf(card)} />
        ))}
      </div>
    );
  }
  if (item.backTo && onBack) {
    return (
      <button type="button" className="of-step of-step-slim focus-ring" title="Go back to this decision" onClick={() => onBack(item.id)}>
        {item.text}
      </button>
    );
  }
  return <div className="of-step of-step-slim">{item.text}</div>;
}

/**
 * The hand's line as one horizontal strip of cards, at a fixed height so the chart below never
 * moves. Pressing an earlier card steps the hand back to that decision; pressing a choice of the
 * seat to act takes it. A strip that is too wide scrolls sideways inside its own box.
 */
export function LineStrip({ items, onBack, onChoose, label = 'The hand so far' }: LineStripProps) {
  const { list, markPicked } = useFocusNowAfterPick(items.map((i) => i.id).join('|'));
  return (
    <div className="of-strip-wrap" role="region" aria-label={label} tabIndex={-1}>
      <ol ref={list} className="of-strip">
        {items.map((item) => (
          <li key={item.id}>
            <Item
              item={item}
              onBack={
                onBack &&
                ((id) => {
                  markPicked();
                  onBack(id);
                })
              }
              onChoose={
                onChoose &&
                ((id) => {
                  markPicked();
                  onChoose(id);
                })
              }
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
