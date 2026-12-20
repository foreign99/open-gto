/**
 * What the Explore screen draws for the line of a flop, worked out from the moves taken: the
 * cards of the strip, the words of the actions, and the figures of the spot. No React in here.
 */
import { cardToString } from '@schema/postflop-chunk';
import type { DecodedDecisionNode, DecodedNodeAction } from '@schema/postflop.types';
import type { StripChoice, StripItem } from './hand-line';
import { MIN_TILE_PCT, seatSubject, seatTitle } from './postflop';

export type Street = 'flop' | 'turn' | 'river';

/** One move or one street of the line. */
export interface TrailStep {
  label: string;
  street: Street;
  /** The decision node that this step leads to. */
  nodeIdx: number;
  /** The cards a new street dealt. */
  cards?: number[];
  /** For a move: who acted, how much they had behind, and what they could do. */
  seat?: string;
  stack?: string;
  choices?: StripChoice[];
}

/** "bb" of a count of tenths of a big blind: 975 becomes "97.5bb". */
export function tenthsToBb(tenths: number): string {
  return `${Math.round(tenths) / 10}bb`;
}

/** The first word of an action and the size under it: "Bet" and "1.8bb (33%)". */
export function actionWords(action: DecodedNodeAction): { name: string; size: string | null } {
  const name = { Fold: 'Fold', Check: 'Check', Call: 'Call', AllIn: 'All-in', Raise: 'Raise' }[action.kind as string] ?? 'Bet';
  if (action.kind === 'Fold' || action.kind === 'Check' || (action.kind === 'Call' && action.amount <= 0)) return { name, size: null };
  const bb = tenthsToBb(action.amount);
  return { name, size: action.potPct > 0 && action.kind !== 'Call' ? `${bb} (${Math.round(action.potPct)}%)` : bb };
}

/** "Bet 1.8bb (33%)" as the strip says it. */
export function actionText(action: DecodedNodeAction): string {
  const { name, size } = actionWords(action);
  return size ? `${name} ${size}` : name;
}

/** Whether an action is left off the strip and the tiles: one used under 3% of the time, when a common one exists. */
export function isRare(node: DecodedDecisionNode, action: DecodedNodeAction): boolean {
  return action.aggFreqPct < MIN_TILE_PCT && node.actions.some((a) => a.aggFreqPct >= MIN_TILE_PCT);
}

/** The choices a decision lists, with the index of the one that was taken marked. */
export function choicesOf(node: DecodedDecisionNode, takenIdx: number | null): StripChoice[] {
  return node.actions.flatMap((action, idx) =>
    isRare(node, action) && idx !== takenIdx ? [] : [{ id: `act-${idx}`, label: actionText(action), taken: idx === takenIdx }],
  );
}

/** The street card, "Flop Q♠ 9♦ 3♥" as words for a screen reader, with the cards as faces. */
function boardItem(step: TrailStep, index: number): StripItem {
  const word = step.street === 'flop' ? 'Flop' : step.street === 'turn' ? 'Turn' : 'River';
  return { kind: 'board', id: `board-${index}`, label: word, cards: (step.cards ?? []).map(cardToString) };
}

/** What stands at the end of the line when no seat is to act. */
export type LineEnd = 'turn' | 'river' | 'over' | null;

const END_TEXT: Record<Exclude<LineEnd, null>, string> = {
  turn: 'Pick the turn card',
  river: 'Pick the river card',
  over: 'The hand ends here',
};

interface NowCard {
  seat: string;
  stack: string;
  node: DecodedDecisionNode;
}

/**
 * The strip for a line: a card for each street, a card for each move with its seat, stack and
 * choices, then the seat to act, or what comes next when nobody acts.
 */
export function exploreStrip(trail: readonly TrailStep[], now: NowCard | null, end: LineEnd): StripItem[] {
  const items: StripItem[] = trail.map((step, index): StripItem => {
    if (step.cards) return boardItem(step, index);
    return {
      kind: 'step',
      id: `back-${index}`,
      seat: step.seat ?? '',
      seatName: seatSubject(step.seat ?? ''),
      stack: step.stack ?? '',
      isNow: false,
      choices: step.choices ?? [{ id: 'taken', label: step.label, taken: true }],
    };
  });
  if (now) {
    items.push({
      kind: 'step',
      id: 'now',
      seat: now.seat,
      seatName: seatSubject(now.seat),
      stack: now.stack,
      isNow: true,
      choices: choicesOf(now.node, null),
    });
  } else if (end) {
    items.push({ kind: 'slim', id: 'end', text: END_TEXT[end] });
  }
  return items;
}

/** The title of the chart: the street and who is to act, or what is being picked. */
export function chartTitle(street: Street, seat: string | null, end: LineEnd): string {
  const word = street === 'flop' ? 'Flop' : street === 'turn' ? 'Turn' : 'River';
  if (seat) return `${word}, ${seatTitle(seat)} to act`;
  if (end === 'turn') return 'Flop, pick the turn card';
  if (end === 'river') return 'Turn, pick the river card';
  if (end === 'over') return `${word}, the hand ends here`;
  return word;
}

/** Pot, what is behind, what the seat to act faces and the pot odds, for the facts row. */
export function postflopFacts(node: DecodedDecisionNode): { pot: string; behind: string; toCall: string; odds: string } {
  const call = node.actions.find((a) => a.kind === 'Call');
  const toCall = call ? call.amount : 0;
  const odds = toCall > 0 ? `${Math.round((toCall / (node.pot + toCall)) * 100)}%` : 'none';
  return { pot: tenthsToBb(node.pot), behind: tenthsToBb(node.remainingStack), toCall: tenthsToBb(toCall), odds };
}
