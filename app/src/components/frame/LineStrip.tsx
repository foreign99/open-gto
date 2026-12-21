import { useEffect, useRef, type CSSProperties } from 'react';
import type { CardFace, Suit } from '../../lib/drill';
import { chipText, type StripChoice, type StripItem } from '../../lib/hand-line';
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

type StepItem = Extract<StripItem, { kind: 'step' }>;
type ItemHandlers = Pick<LineStripProps, 'onBack' | 'onChoose'>;

/** One street of the line: its name, the cards it dealt and the items that happened on it. */
export interface StreetGroup {
  key: string;
  label: string;
  cards: string[];
  items: StripItem[];
}

/** Splits the strip at each board item: the items before the first board are Preflop. */
export function groupStrip(items: readonly StripItem[]): StreetGroup[] {
  const groups: StreetGroup[] = [];
  for (const item of items) {
    if (item.kind === 'board') {
      groups.push({ key: item.id, label: item.label, cards: item.cards, items: [] });
      continue;
    }
    if (groups.length === 0) groups.push({ key: 'preflop', label: 'Preflop', cards: [], items: [] });
    groups[groups.length - 1].items.push(item);
  }
  return groups;
}

function colorOf(choice: StripChoice): CSSProperties | undefined {
  return choice.fill ? ({ '--k-fill': choice.fill, '--k-ink': choice.ink ?? 'var(--act-call-ink)' } as CSSProperties) : undefined;
}

function PastStep({ item, onBack }: { item: StepItem } & Pick<ItemHandlers, 'onBack'>) {
  const taken = item.choices.find((c) => c.taken);
  const text = taken ? chipText(item.seat, taken.label) : item.seat;
  const dot = <i className="of-dot" aria-hidden="true" />;
  if (!onBack) {
    return (
      <span className="of-chip-past of-k" data-kind={taken?.kind} style={taken ? colorOf(taken) : undefined}>
        {dot}
        <span>{text}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      className="of-chip-past of-k focus-ring"
      data-kind={taken?.kind}
      style={taken ? colorOf(taken) : undefined}
      title={`Go back to ${text}`}
      aria-label={`Go back to ${text}`}
      onClick={() => onBack(item.id)}
    >
      {dot}
      <span>{text}</span>
    </button>
  );
}

function Choice({ choice, onChoose }: { choice: StripChoice } & Pick<ItemHandlers, 'onChoose'>) {
  const shown = choice.short ?? choice.label;
  const className = 'of-now-choice of-k';
  const style = colorOf(choice);
  if (!onChoose) {
    return (
      <span className={className} data-kind={choice.kind} style={style} title={choice.label}>
        {shown}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${className} focus-ring`}
      data-kind={choice.kind}
      style={style}
      disabled={choice.disabled}
      title={choice.disabled ? choice.hint : choice.label}
      aria-label={choice.disabled ? `${choice.label}. ${choice.hint ?? NOT_SOLVED_HINT}` : choice.label}
      onClick={() => onChoose(choice.id)}
    >
      {shown}
    </button>
  );
}

function NowStep({ item, onChoose }: { item: StepItem } & Pick<ItemHandlers, 'onChoose'>) {
  return (
    <div role="group" aria-label={`${item.seatName} to act, ${item.stack} behind`} className="of-now" data-now="">
      <span className="of-now-who" aria-hidden="true">
        <b>{item.seat} to act</b>
        <span className="font-num">{item.stack}</span>
      </span>
      {item.choices.map((choice) => (
        <Choice key={choice.id} choice={choice} onChoose={onChoose} />
      ))}
    </div>
  );
}

function Item({ item, onBack, onChoose }: { item: StripItem } & ItemHandlers) {
  if (item.kind === 'step') return item.isNow ? <NowStep item={item} onChoose={onChoose} /> : <PastStep item={item} onBack={onBack} />;
  if (item.kind === 'slim' && item.backTo && onBack) {
    return (
      <button type="button" className="of-chip-past of-chip-slim focus-ring" title="Go back to this decision" aria-label={`Go back to ${item.text}`} onClick={() => onBack(item.id)}>
        <span>{item.text}</span>
      </button>
    );
  }
  return item.kind === 'slim' ? <span className="of-chip-past of-chip-slim of-chip-plain">{item.text}</span> : null;
}

function Street({ group, ...handlers }: { group: StreetGroup } & ItemHandlers) {
  return (
    <li className="of-street">
      <span className="of-street-name">{group.label}</span>
      {group.cards.length > 0 && (
        <span role="group" aria-label={`${group.label} cards`} className="of-street-cards">
          {group.cards.map((card) => (
            <PlayingCard key={card} face={faceOf(card)} />
          ))}
        </span>
      )}
      {group.items.map((item) => (
        <Item key={item.id} item={item} {...handlers} />
      ))}
    </li>
  );
}

/**
 * The hand's line as one compact strip at a fixed height, so the chart below never moves. Each
 * street is a group: its name, its cards, then a chip for each decision taken. Pressing a chip
 * steps the hand back to that decision. The seat to act is the one large card, with its choices
 * as buttons. A strip that is too wide scrolls sideways inside its own box.
 */
export function LineStrip({ items, onBack, onChoose, label = 'The hand so far' }: LineStripProps) {
  const { list, markPicked } = useFocusNowAfterPick(items.map((i) => i.id).join('|'));
  const handlers: ItemHandlers = {
    onBack:
      onBack &&
      ((id) => {
        markPicked();
        onBack(id);
      }),
    onChoose:
      onChoose &&
      ((id) => {
        markPicked();
        onChoose(id);
      }),
  };
  return (
    <div className="of-strip-wrap" role="region" aria-label={label} tabIndex={-1}>
      <ol ref={list} className="of-strip">
        {groupStrip(items).map((group) => (
          <Street key={group.key} group={group} {...handlers} />
        ))}
      </ol>
    </div>
  );
}
