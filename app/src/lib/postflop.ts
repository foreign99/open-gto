import {
  classifyComboHandGroup,
  HAND_GROUPS,
  type HandGroupId,
} from '@schema/hand-groups';
import {
  cardToDisplay,
  comboToHandKey,
  decodeCombo,
} from '@schema/postflop-chunk';
import type {
  DecodedDecisionNode,
  DecodedNodeAction,
  PostflopActionKind,
} from '@schema/postflop.types';

export interface ActionColorToken {
  bg: string;
  ink: string;
  simplifiedGroup: 'fold' | 'check-call' | 'bet-small' | 'bet-big';
  simplifiedLabel: string;
}

export function getPostflopActionToken(
  kind: PostflopActionKind,
  potPct: number,
): ActionColorToken {
  if (kind === 'Fold') {
    return { bg: '#E3E8E5', ink: '#3C4B44', simplifiedGroup: 'fold', simplifiedLabel: 'Fold' };
  }
  if (kind === 'Check' || kind === 'Call') {
    return {
      bg: '#1B7A47',
      ink: '#FFFFFF',
      simplifiedGroup: 'check-call',
      simplifiedLabel: kind === 'Check' ? 'Check' : 'Call',
    };
  }
  if (kind === 'AllIn' || potPct >= 106) {
    return {
      bg: '#8E1C14',
      ink: '#FFFFFF',
      simplifiedGroup: 'bet-big',
      simplifiedLabel: 'Bet big',
    };
  }
  if (potPct >= 71) {
    return {
      bg: '#C43E1A',
      ink: '#FFFFFF',
      simplifiedGroup: 'bet-big',
      simplifiedLabel: 'Bet big',
    };
  }
  if (potPct >= 41) {
    return {
      bg: '#DE6F26',
      ink: '#1C0C02',
      simplifiedGroup: 'bet-small',
      simplifiedLabel: 'Bet small',
    };
  }
  return {
    bg: '#F2A359',
    ink: '#261304',
    simplifiedGroup: 'bet-small',
    simplifiedLabel: 'Bet small',
  };
}

export const SIMPLIFIED_BUCKET_TOKENS: Record<
  ActionColorToken['simplifiedGroup'],
  { bg: string; ink: string; label: string }
> = {
  fold: { bg: '#E3E8E5', ink: '#3C4B44', label: 'Fold' },
  'check-call': { bg: '#1B7A47', ink: '#FFFFFF', label: 'Check / Call' },
  'bet-small': { bg: '#DE6F26', ink: '#1C0C02', label: 'Bet small' },
  'bet-big': { bg: '#C43E1A', ink: '#FFFFFF', label: 'Bet big' },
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
      comboFreqs.push((node.strategies[base + a] ?? 0) * 5);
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
      bucket.actionSums[a] += (node.strategies[base + a] ?? 0) * 5 * weight;
    }
  }

  return HAND_GROUPS.map((def) => {
    const bucket = totals.get(def.id)!;
    return {
      id: def.id,
      label: def.label,
      hint: def.hint,
      comboWeight: bucket.weight,
      rangeSharePct: grandWeight > 0 ? (bucket.weight / grandWeight) * 100 : 0,
      freqs: bucket.actionSums.map((s) => (bucket.weight > 0 ? s / bucket.weight : 0)),
    };
  }).filter((row) => row.comboWeight > 0.01);
}

export function buildPlainEnglishPostflopSummary(
  node: DecodedDecisionNode,
  actingLabel: string,
): string {
  const actions: DecodedNodeAction[] = node.actions;
  if (actions.length === 0) return `${actingLabel} has no available actions at this node.`;

  const checkOrCall = actions.find((a) => a.kind === 'Check' || a.kind === 'Call');
  const fold = actions.find((a) => a.kind === 'Fold');
  const aggressive = actions.filter(
    (a) => a.kind === 'Bet' || a.kind === 'Raise' || a.kind === 'AllIn',
  );
  const aggTotal = aggressive.reduce((acc, a) => acc + a.aggFreqPct, 0);

  if (fold && checkOrCall) {
    const defendPct = Math.round(100 - fold.aggFreqPct);
    const raisePct = Math.round(aggTotal);
    if (fold.aggFreqPct >= 65) {
      return `${actingLabel} folds often (${Math.round(fold.aggFreqPct)}%) and continues selectively (${defendPct}%).`;
    }
    if (raisePct >= 18) {
      return `${actingLabel} defends ${defendPct}% of range, mixing calls (${Math.round(checkOrCall.aggFreqPct)}%) with aggressive raises (${raisePct}%).`;
    }
    return `${actingLabel} mostly continues by calling (${Math.round(checkOrCall.aggFreqPct)}%) and rarely raises (${raisePct}%).`;
  }

  if (aggTotal < 15) {
    return `${actingLabel} checks almost their entire range (${Math.round(checkOrCall?.aggFreqPct ?? 100)}%).`;
  }

  const topBet = [...aggressive].sort((a, b) => b.aggFreqPct - a.aggFreqPct)[0];
  const smallPct = aggressive
    .filter((a) => a.potPct > 0 && a.potPct <= 70 && a.kind !== 'AllIn')
    .reduce((acc, a) => acc + a.aggFreqPct, 0);
  const bigPct = aggTotal - smallPct;

  const sizingNote =
    bigPct > smallPct * 1.4
      ? `leaning big (${topBet.label})`
      : smallPct > bigPct * 1.4
        ? `mostly small (${topBet.label})`
        : `splitting between small and big sizes (led by ${topBet.label})`;

  if (aggTotal >= 65) {
    return `${actingLabel} bets frequently (${Math.round(aggTotal)}%), ${sizingNote}.`;
  }
  return `${actingLabel} mixes checks (${Math.round(checkOrCall?.aggFreqPct ?? 0)}%) and bets (${Math.round(aggTotal)}%), ${sizingNote}.`;
}
