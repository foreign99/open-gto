import {
  classifyComboHandGroup,
  HAND_GROUPS,
  type HandGroupId,
} from '@schema/hand-groups';
import {
  cardFromString,
  cardToDisplay,
  comboToHandKey,
  decodeCombo,
} from '@schema/postflop-chunk';
import type {
  DecodedChunkNode,
  DecodedDecisionNode,
  DecodedNodeAction,
  PostflopActionKind,
} from '@schema/postflop.types';

export interface ActionColorToken {
  /** CSS colour (a theme token) for the fill. */
  bg: string;
  /** CSS colour (a theme token) for text printed on the fill. */
  ink: string;
  /** True when `ink` is a light colour, so the fill is dark enough for light text. */
  lightInk: boolean;
  simplifiedGroup: 'fold' | 'check-call' | 'bet-small' | 'bet-mid' | 'bet-big';
  simplifiedLabel: string;
  /** The big bet and all in carry a stripe over the fill, so they read without color. */
  hatch: boolean;
}

const FOLD_FILL = 'var(--action-fold)';
const FOLD_INK = 'var(--action-fold-ink)';

export function getPostflopActionToken(
  kind: PostflopActionKind,
  potPct: number,
): ActionColorToken {
  if (kind === 'Fold') {
    return { bg: FOLD_FILL, ink: FOLD_INK, lightInk: true, simplifiedGroup: 'fold', simplifiedLabel: 'Fold', hatch: false };
  }
  if (kind === 'Check' || kind === 'Call') {
    return {
      bg: 'var(--action-call)',
      ink: 'var(--action-call-ink)',
      lightInk: false,
      simplifiedGroup: 'check-call',
      simplifiedLabel: kind === 'Check' ? 'Check' : 'Call',
      hatch: false,
    };
  }
  // Three sizes: up to 40% of the pot, 41% to 105%, and more than that or all in.
  if (kind === 'AllIn' || potPct >= 106) {
    return {
      bg: 'var(--action-raise-big)',
      ink: 'var(--action-raise-big-ink)',
      lightInk: true,
      simplifiedGroup: 'bet-big',
      simplifiedLabel: 'Bet big',
      hatch: true,
    };
  }
  if (potPct >= 41) {
    return {
      bg: 'var(--action-raise-mid)',
      ink: 'var(--action-raise-mid-ink)',
      lightInk: true,
      simplifiedGroup: 'bet-mid',
      simplifiedLabel: 'Bet medium',
      hatch: false,
    };
  }
  return {
    bg: 'var(--action-raise-small)',
    ink: 'var(--action-raise-small-ink)',
    lightInk: true,
    simplifiedGroup: 'bet-small',
    simplifiedLabel: 'Bet small',
    hatch: false,
  };
}

export const SIMPLIFIED_BUCKET_TOKENS: Record<
  ActionColorToken['simplifiedGroup'],
  { bg: string; ink: string; lightInk: boolean; label: string; hatch?: boolean }
> = {
  fold: { bg: FOLD_FILL, ink: FOLD_INK, lightInk: true, label: 'Fold' },
  'check-call': {
    bg: 'var(--action-call)',
    ink: 'var(--action-call-ink)',
    lightInk: false,
    label: 'Check or call',
  },
  'bet-small': {
    bg: 'var(--action-raise-small)',
    ink: 'var(--action-raise-small-ink)',
    lightInk: true,
    label: 'Bet small',
  },
  'bet-mid': {
    bg: 'var(--action-raise-mid)',
    ink: 'var(--action-raise-mid-ink)',
    lightInk: true,
    label: 'Bet medium',
  },
  'bet-big': {
    bg: 'var(--action-raise-big)',
    ink: 'var(--action-raise-big-ink)',
    lightInk: true,
    label: 'Bet big',
    hatch: true,
  },
};

export interface ComboDetail {
  comboIndex: number;
  packed: number;
  label: string;
  weight: number;
  group: HandGroupId;
  /** Percentages [0..100] parallel to node.actions */
  freqs: number[];
}

export interface MatrixCellSummary {
  hand: string;
  inRange: boolean;
  totalWeight: number;
  /** Percentages [0..100] parallel to node.actions */
  freqs: number[];
  combos: ComboDetail[];
  dominantBucket: ActionColorToken['simplifiedGroup'];
  isMixed: boolean;
}

export function aggregateMatrixCells(
  node: DecodedDecisionNode,
  combos: Uint16Array,
  board: readonly number[],
): Record<string, MatrixCellSummary> {
  const numActions = node.actions.length;
  const step = node.strategyStepPct ?? 5;
  const buckets = new Map<
    string,
    { weightSum: number; actionSums: number[]; combos: ComboDetail[] }
  >();

  for (let i = 0; i < combos.length; i++) {
    const rawW = node.actingWeights[i] ?? 0;
    if (rawW === 0) continue;
    const weight = rawW / 255;
    const packed = combos[i];
    const [c1, c2] = decodeCombo(packed);
    const hand = comboToHandKey(c1, c2);

    const comboFreqs: number[] = [];
    const base = i * numActions;
    for (let a = 0; a < numActions; a++) {
      comboFreqs.push((node.strategies[base + a] ?? 0) * step);
    }

    let entry = buckets.get(hand);
    if (!entry) {
      entry = {
        weightSum: 0,
        actionSums: new Array(numActions).fill(0),
        combos: [],
      };
      buckets.set(hand, entry);
    }
    entry.weightSum += weight;
    for (let a = 0; a < numActions; a++) {
      entry.actionSums[a] += comboFreqs[a] * weight;
    }
    entry.combos.push({
      comboIndex: i,
      packed,
      label: `${cardToDisplay(c1)}${cardToDisplay(c2)}`,
      weight,
      group: classifyComboHandGroup(packed, board),
      freqs: comboFreqs,
    });
  }

  const out: Record<string, MatrixCellSummary> = {};
  for (const [hand, entry] of buckets.entries()) {
    const freqs = entry.actionSums.map((s) => (entry.weightSum > 0 ? s / entry.weightSum : 0));
    const bucketSums: Record<ActionColorToken['simplifiedGroup'], number> = {
      fold: 0,
      'check-call': 0,
      'bet-small': 0,
      'bet-mid': 0,
      'bet-big': 0,
    };
    node.actions.forEach((act, idx) => {
      const token = getPostflopActionToken(act.kind, act.potPct);
      bucketSums[token.simplifiedGroup] += freqs[idx] ?? 0;
    });

    const sortedBuckets = (
      Object.entries(bucketSums) as Array<[ActionColorToken['simplifiedGroup'], number]>
    ).sort((a, b) => b[1] - a[1]);

    const dominantBucket = sortedBuckets[0][0];
    const dominantPct = sortedBuckets[0][1];
    const activeBuckets = sortedBuckets.filter(([, pct]) => pct >= 10).length;

    out[hand] = {
      hand,
      inRange: entry.weightSum > 0.001,
      totalWeight: entry.weightSum,
      freqs,
      combos: entry.combos,
      dominantBucket,
      isMixed: dominantPct < 90 && activeBuckets > 1,
    };
  }
  return out;
}

export interface HandGroupSummary {
  id: HandGroupId;
  label: string;
  hint: string;
  comboWeight: number;
  rangeSharePct: number;
  freqs: number[];
}

export function aggregateHandGroups(
  node: DecodedDecisionNode,
  combos: Uint16Array,
  board: readonly number[],
): HandGroupSummary[] {
  const numActions = node.actions.length;
  const step = node.strategyStepPct ?? 5;
  const totals = new Map<HandGroupId, { weight: number; actionSums: number[] }>();
  for (const def of HAND_GROUPS) {
    totals.set(def.id, { weight: 0, actionSums: new Array(numActions).fill(0) });
  }

  let grandWeight = 0;
  for (let i = 0; i < combos.length; i++) {
    const rawW = node.actingWeights[i] ?? 0;
    if (rawW === 0) continue;
    const weight = rawW / 255;
    grandWeight += weight;

    const group = classifyComboHandGroup(combos[i], board);
    const bucket = totals.get(group)!;
    bucket.weight += weight;

    const base = i * numActions;
    for (let a = 0; a < numActions; a++) {
      bucket.actionSums[a] += (node.strategies[base + a] ?? 0) * step * weight;
    }
  }

  return HAND_GROUPS.map((def) => {
    const bucket = totals.get(def.id)!;
    return {
      id: def.id,
      label: def.label,
      hint: HAND_GROUP_HINTS[def.id] ?? def.hint,
      comboWeight: bucket.weight,
      rangeSharePct: grandWeight > 0 ? (bucket.weight / grandWeight) * 100 : 0,
      freqs: bucket.actionSums.map((s) => (bucket.weight > 0 ? s / bucket.weight : 0)),
    };
  }).filter((row) => row.comboWeight > 0.01);
}


/** Plain-language hints for the hand groups. The schema hints use poker shorthand. */
export const HAND_GROUP_HINTS: Partial<Record<HandGroupId, string>> = {
  'strong-made': 'Three of a kind, straights, flushes, full houses',
  'two-pair': 'Both hole cards pair the board',
  overpair: 'A pocket pair higher than every card on the board',
  'top-pair': 'Pairs the highest card on the board',
  'mid-weak-pair': 'Second or bottom pair, or a pair below the board',
  draws: 'One card away from a flush or a straight',
  air: 'No pair and no real draw',
};

const SEAT_NAMES: Record<string, string> = {
  BTN: 'button',
  BB: 'big blind',
  SB: 'small blind',
  CO: 'cutoff',
  HJ: 'hijack',
  LJ: 'lojack',
  UTG: 'under the gun',
  MP: 'middle position',
};

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "BTN" becomes "button". Unknown seats come back lower-cased. */
export function seatWords(seat: string): string {
  return SEAT_NAMES[seat.toUpperCase()] ?? seat.toLowerCase();
}

/** "BTN" becomes "Button". */
export function seatTitle(seat: string): string {
  return capitalise(seatWords(seat));
}

/** "BTN" becomes "The button", for the start of a sentence. */
export function seatSubject(seat: string): string {
  return `The ${seatWords(seat)}`;
}

const SIZE_WORDS: ReadonlyArray<readonly [number, string]> = [
  [25, 'a quarter of the pot'],
  [33, 'a third of the pot'],
  [50, 'half the pot'],
  [67, 'two thirds of the pot'],
  [75, 'three quarters of the pot'],
  [100, 'the pot'],
  [200, 'twice the pot'],
];

/** 33 becomes "a third of the pot". Odd sizes fall back to "125% of the pot". */
export function describePotFraction(potPct: number): string {
  const hit = SIZE_WORDS.find(([pct]) => Math.abs(pct - potPct) <= 1);
  return hit ? hit[1] : `${Math.round(potPct)}% of the pot`;
}

/** Button or list text: "Check", "Bet a third of the pot", "Raise to 60% of the pot". */
export function describeActionLabel(action: DecodedNodeAction): string {
  switch (action.kind) {
    case 'Fold':
      return 'Fold';
    case 'Check':
      return 'Check';
    case 'Call':
      return 'Call';
    case 'AllIn':
      return 'Go all in';
    case 'Raise':
      return action.potPct > 0 ? `Raise to ${describePotFraction(action.potPct)}` : 'Raise';
    default:
      return action.potPct > 0 ? `Bet ${describePotFraction(action.potPct)}` : 'Bet';
  }
}

/** Sentence text: "checks", "bets a third of the pot", "goes all in". */
export function describeActionVerb(action: DecodedNodeAction): string {
  switch (action.kind) {
    case 'Fold':
      return 'folds';
    case 'Check':
      return 'checks';
    case 'Call':
      return 'calls';
    case 'AllIn':
      return 'goes all in';
    case 'Raise':
      return action.potPct > 0 ? `raises to ${describePotFraction(action.potPct)}` : 'raises';
    default:
      return action.potPct > 0 ? `bets ${describePotFraction(action.potPct)}` : 'bets';
  }
}

/** Breadcrumb text for a step: "Big blind checks". */
export function describeLineStep(seat: string, action: DecodedNodeAction): string {
  return `${seatTitle(seat)} ${describeActionVerb(action)}`;
}

const RANK_NAMES: Record<string, string> = {
  A: 'Ace',
  K: 'King',
  Q: 'Queen',
  J: 'Jack',
  T: 'Ten',
  '9': 'Nine',
  '8': 'Eight',
  '7': 'Seven',
  '6': 'Six',
  '5': 'Five',
  '4': 'Four',
  '3': 'Three',
  '2': 'Two',
};

/** "AKs" becomes "Ace King suited", "66" becomes "Pair of sixes". */
export function describeHandKey(hand: string): string {
  const first = RANK_NAMES[hand[0]] ?? hand[0];
  const second = RANK_NAMES[hand[1]] ?? hand[1];
  if (hand.length === 2) {
    const plural = second.endsWith('x') ? `${second}es` : `${second}s`;
    return `Pair of ${plural.toLowerCase()}`;
  }
  return `${first} ${second} ${hand[2] === 's' ? 'suited' : 'offsuit'}`;
}

/**
 * Spoken description of a grid cell, for example
 * "Ace King suited: bets a third of the pot 60% of the time, checks 40%".
 */
export function describeCellStrategy(
  hand: string,
  freqs: readonly number[],
  actions: readonly DecodedNodeAction[],
): string {
  const parts = actions
    .map((action, idx) => ({ action, pct: Math.round(freqs[idx] ?? 0) }))
    .filter((item) => item.pct >= 1)
    .sort((a, b) => b.pct - a.pct)
    .map((item, order) =>
      order === 0
        ? `${describeActionVerb(item.action)} ${item.pct}% of the time`
        : `${describeActionVerb(item.action)} ${item.pct}%`,
    );
  return `${describeHandKey(hand)}: ${parts.join(', ')}`;
}

/** "As7d2c" becomes "A♠ 7♦ 2♣". */
export function formatFlopString(flop: string): string {
  const cards: string[] = [];
  for (let i = 0; i + 1 < flop.length; i += 2) {
    cards.push(cardToDisplay(cardFromString(flop.slice(i, i + 2))));
  }
  return cards.join(' ');
}

export interface SpotSeats {
  potType: string;
  ipSeat: string;
  oopSeat: string;
  /** The seat that raised first. Without it the seat in position is taken as the opener. */
  openerSeat?: string;
}

/**
 * The preflop line of a heads-up pot in words: "Button raised, big blind called",
 * "Button raised, big blind re-raised, button called" or
 * "Small blind raised, big blind re-raised, small blind four-bet, big blind called".
 */
export function describePotLine(potType: string, opener: string, other: string): string {
  const first = seatTitle(opener);
  const raiser = seatWords(opener);
  const second = seatWords(other);
  if (potType === '3BP') return `${first} raised, ${second} re-raised, ${raiser} called`;
  if (potType === '4BP') return `${first} raised, ${second} re-raised, ${raiser} four-bet, ${second} called`;
  return `${first} raised, ${second} called`;
}

/** The line of a spot from its seats and pot type. See describePotLine. */
export function describePreflopLine(formation: SpotSeats): string {
  const opener = formation.openerSeat ?? formation.ipSeat;
  const other = opener === formation.ipSeat ? formation.oopSeat : formation.ipSeat;
  return describePotLine(formation.potType, opener, other);
}

/** Full spot title: "Button raised, big blind called. Flop: A♠ 7♦ 2♣". */
export function describeSpotTitle(formation: SpotSeats, flop: string): string {
  return `${describePreflopLine(formation)}. Flop: ${formatFlopString(flop)}`;
}

/** Spoken role of the acting seat after the flop. */
export function describeActingOrder(actingPlayer: 'oop' | 'ip'): string {
  return actingPlayer === 'ip' ? 'Acts last after the flop.' : 'Acts first after the flop.';
}

/** An action counts as a real option when it is used at least this often. */
export const MEANINGFUL_ACTION_PCT = 5;

export function hasMeaningfulChoice(node: DecodedDecisionNode): boolean {
  return node.actions.filter((a) => a.aggFreqPct >= MEANINGFUL_ACTION_PCT).length >= 2;
}

export interface LineStepRef {
  /** The decision node the step was taken from. */
  fromNodeIdx: number;
  actionIdx: number;
}

export interface DefaultDecision {
  nodeIdx: number;
  /** Actions followed from the root to reach `nodeIdx`; empty when the root is the answer. */
  path: LineStepRef[];
}

const MAX_DEFAULT_STEPS = 8;

/**
 * Finds the first decision, walking from the root, where the acting player has more than one
 * real option. Forced steps (one action used almost always) are followed along the most
 * common action. Falls back to the root when none is found.
 */
export function findFirstMixedDecision(nodes: readonly DecodedChunkNode[]): DefaultDecision {
  const path: LineStepRef[] = [];
  let idx = 0;
  for (let step = 0; step <= MAX_DEFAULT_STEPS; step++) {
    const node = nodes[idx];
    if (!node || node.type !== 'decision') break;
    if (hasMeaningfulChoice(node)) return { nodeIdx: idx, path };

    let top = 0;
    node.actions.forEach((a, i) => {
      if (a.aggFreqPct > node.actions[top].aggFreqPct) top = i;
    });
    const child = node.actions[top]?.childNodeIdx;
    if (child === undefined || child >= nodes.length) break;
    path.push({ fromNodeIdx: idx, actionIdx: top });
    idx = child;
  }
  return { nodeIdx: 0, path: [] };
}

function pct(value: number): number {
  return Math.round(value);
}

/**
 * One or two plain sentences about what the acting player does here.
 * `subject` starts the sentence, for example "The button".
 */
export function buildPlainEnglishPostflopSummary(
  node: DecodedDecisionNode,
  subject: string,
): string {
  const actions: DecodedNodeAction[] = node.actions;
  if (actions.length === 0) return `${subject} has no choices here.`;

  const checkOrCall = actions.find((a) => a.kind === 'Check' || a.kind === 'Call');
  const fold = actions.find((a) => a.kind === 'Fold');
  const aggressive = actions.filter(
    (a) => a.kind === 'Bet' || a.kind === 'Raise' || a.kind === 'AllIn',
  );
  const aggTotal = aggressive.reduce((acc, a) => acc + a.aggFreqPct, 0);

  if (fold && checkOrCall) {
    const defendPct = pct(100 - fold.aggFreqPct);
    const raisePct = pct(aggTotal);
    if (fold.aggFreqPct >= 65) {
      return `${subject} folds most hands (${pct(fold.aggFreqPct)}%) and keeps only ${defendPct}% to play on.`;
    }
    if (raisePct >= 18) {
      return `${subject} keeps ${defendPct}% of hands, calling with ${pct(checkOrCall.aggFreqPct)}% and raising with ${raisePct}%.`;
    }
    return `${subject} mostly calls (${pct(checkOrCall.aggFreqPct)}%) and rarely raises (${raisePct}%).`;
  }

  if (aggTotal < 15) {
    return `${subject} checks nearly every hand (${pct(checkOrCall?.aggFreqPct ?? 100)}%).`;
  }

  const topBet = [...aggressive].sort((a, b) => b.aggFreqPct - a.aggFreqPct)[0];
  const topSize = describePotFraction(topBet.potPct);
  const smallPct = aggressive
    .filter((a) => a.potPct > 0 && a.potPct <= 70 && a.kind !== 'AllIn')
    .reduce((acc, a) => acc + a.aggFreqPct, 0);
  const bigPct = aggTotal - smallPct;

  const sizingNote =
    bigPct > smallPct * 1.4
      ? `mostly big bets, most often ${topSize}`
      : smallPct > bigPct * 1.4
        ? `mostly small bets, most often ${topSize}`
        : `with a mix of small and big bets, most often ${topSize}`;

  if (aggTotal >= 65) {
    return `${subject} bets most hands (${pct(aggTotal)}%), ${sizingNote}.`;
  }
  return `${subject} checks ${pct(checkOrCall?.aggFreqPct ?? 0)}% of the time and bets ${pct(aggTotal)}%, ${sizingNote}.`;
}

/** Actions used less often than this are left off the strip and the tiles when a more common one exists. */
export const MIN_TILE_PCT = 3;
