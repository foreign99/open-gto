/**
 * What the Explore screen draws for the line of a flop, worked out from the moves taken: the
 * cards of the strip, the words of the actions, and the figures of the spot. No React in here.
 */
import { cardToString } from '@schema/postflop-chunk';
import type { DecodedChunkNode, DecodedDecisionNode, DecodedNodeAction, PostflopActionKind } from '@schema/postflop.types';
import type { StripChoice, StripItem } from './hand-line';
import { getPostflopActionToken, MIN_TILE_PCT, seatSubject, seatTitle } from './postflop';
import type { ActionKind } from './action-kind';

export type Street = 'flop' | 'turn' | 'river';

/**
 * True when the node ends the betting with both players all in: a call that leaves no chips
 * behind, or a street end with none left. Only the cards are still to come.
 */
export function isAllInCall(nodes: readonly DecodedChunkNode[], nodeIdx: number): boolean {
  const node = nodes[nodeIdx];
  if (!node || node.remainingStack > 0) return false;
  if (node.type === 'turn-leaf') return true;
  if (node.type !== 'terminal') return false;
  return nodes.some((n) => n.type === 'decision' && n.actions.some((a) => a.childNodeIdx === nodeIdx && a.kind === 'Call'));
}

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

/** The words of a tile and a row: "Bet 33%" for the name, "1.8bb" for the size, "Bet 33% (1.8bb)" in full. */
export function tileWords(action: DecodedNodeAction): { name: string; size: string | null; full: string } {
  const base = actionWords(action).name;
  const sized = base === 'Bet' || base === 'Raise';
  const name = sized && action.potPct > 0 ? `${base} ${Math.round(action.potPct)}%` : base;
  const hasAmount = !(action.kind === 'Fold' || action.kind === 'Check' || (action.kind === 'Call' && action.amount <= 0));
  const size = hasAmount ? tenthsToBb(action.amount) : null;
  return { name, size, full: size ? `${name} (${size})` : name };
}

/** The color kind of a postflop action, as the tiles and chips use it. */
export function postflopKind(action: DecodedNodeAction): ActionKind {
  if (action.kind === 'Fold') return 'fold';
  const group = getPostflopActionToken(action.kind, action.potPct).simplifiedGroup;
  return group === 'check-call' ? 'call' : group === 'bet-big' ? 'allin' : 'raise';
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

/** Why a fold, check or call shows dimmed: the library export drops actions played under 3% of the time. */
export const NOT_STORED_HINT = 'Played in under 3% of hands here, so this line is not stored';

type PassiveKind = 'Fold' | 'Check' | 'Call';

const PASSIVE: readonly PostflopActionKind[] = ['Fold', 'Check', 'Call'];

/**
 * The fold, check or call a stored decision lacks because the export dropped it. Facing a bet
 * (a fold, call or raise is stored) that is a missing fold or call; otherwise a missing check.
 * A decision that stores only an all-in does not say which, so nothing is added.
 */
export function missingPassive(node: DecodedDecisionNode): PassiveKind[] {
  const kinds = new Set(node.actions.map((a) => a.kind));
  const facing = kinds.has('Fold') || kinds.has('Call') || kinds.has('Raise');
  const open = kinds.has('Check') || kinds.has('Bet');
  if (facing === open) return [];
  const wanted: PassiveKind[] = facing ? ['Fold', 'Call'] : ['Check'];
  return wanted.filter((kind) => !kinds.has(kind));
}

const PASSIVE_WORDS: Record<PassiveKind, string> = { Fold: 'folding', Check: 'checking', Call: 'calling' };

/** The note under a decision whose fold, check or call was dropped, or null when none was. */
export function droppedNote(node: DecodedDecisionNode): string | null {
  const words = missingPassive(node).map((kind) => PASSIVE_WORDS[kind]);
  if (words.length === 0) return null;
  const what = words.join(' and ');
  const one = words.length === 1;
  return `${what[0].toUpperCase()}${what.slice(1)} ${one ? 'is' : 'are'} played in under 3% of hands here, so the ${one ? 'line after it is' : 'lines after them are'} not stored.`;
}

/** Fold first, then check or call, then bets and raises: the order a decision lists its actions in. */
const rankOf = (kind: PostflopActionKind): number => (kind === 'Fold' ? 0 : kind === 'Check' || kind === 'Call' ? 1 : 2);

function storedChoice(action: DecodedNodeAction, idx: number, takenIdx: number | null): StripChoice {
  const token = getPostflopActionToken(action.kind, action.potPct);
  return {
    id: `act-${idx}`,
    label: actionText(action),
    short: tileWords(action).name,
    taken: idx === takenIdx,
    kind: postflopKind(action),
    fill: token.bg,
    ink: token.ink,
  };
}

function droppedChoice(kind: PassiveKind): StripChoice {
  const token = getPostflopActionToken(kind, 0);
  return { id: `dropped-${kind.toLowerCase()}`, label: kind, short: kind, disabled: true, hint: NOT_STORED_HINT, kind: kind === 'Fold' ? 'fold' : 'call', fill: token.bg, ink: token.ink };
}

/**
 * The choices a decision lists, with the index of the one that was taken marked. A rare bet or
 * raise is left off; a fold, check or call always shows, and one the export dropped shows dimmed
 * with the reason, so a player can see the line exists but is not stored.
 */
export function choicesOf(node: DecodedDecisionNode, takenIdx: number | null): StripChoice[] {
  const stored = node.actions.flatMap((action, idx) =>
    isRare(node, action) && idx !== takenIdx && !PASSIVE.includes(action.kind) ? [] : [{ rank: rankOf(action.kind), choice: storedChoice(action, idx, takenIdx) }],
  );
  const dropped = missingPassive(node).map((kind) => ({ rank: rankOf(kind), choice: droppedChoice(kind) }));
  return [...dropped, ...stored].sort((a, b) => a.rank - b.rank).map((entry) => entry.choice);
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
