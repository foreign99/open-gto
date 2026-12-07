import type { RootActionFrequency } from './solver-types';

export function formatSolverAction(
  rawAction: string,
  startingPot: number,
): { label: string; potPct: number | null } {
  const [kind, amountStr] = rawAction.split(':');
  const amount = Number(amountStr ?? '0');

  if (kind === 'Check') return { label: 'Check', potPct: null };
  if (kind === 'Call') return { label: 'Call', potPct: null };
  if (kind === 'Fold') return { label: 'Fold', potPct: null };

  const potPct = startingPot > 0 ? Math.round((amount / startingPot) * 100) : null;
  if (kind === 'Allin') {
    return { label: potPct !== null ? `All-In (${potPct}%)` : 'All-In', potPct };
  }
  if (kind === 'Bet') {
    return { label: potPct !== null ? `Bet ${potPct}%` : 'Bet', potPct };
  }
  if (kind === 'Raise') {
    return { label: potPct !== null ? `Raise ${potPct}%` : 'Raise', potPct };
  }
  return { label: rawAction, potPct: null };
}

export function extractRootActionFrequencies(params: {
  actionsString: string;
  results: Float64Array;
  actingPlayer: 'oop' | 'ip';
  oopHandCount: number;
  ipHandCount: number;
  startingPot: number;
}): RootActionFrequency[] {
  const { actionsString, results, actingPlayer, oopHandCount, ipHandCount, startingPot } = params;
  if (!actionsString || actionsString === 'terminal' || actionsString === 'chance') {
    return [];
  }

  const rawActions = actionsString.split('/');
  const isEmptyFlag = results[2];

  const weightsStart = actingPlayer === 'oop' ? 3 : 3 + oopHandCount;
  const normStart =
    actingPlayer === 'oop'
      ? 3 + oopHandCount + ipHandCount
      : 3 + 2 * oopHandCount + ipHandCount;

  const actingHandCount = actingPlayer === 'oop' ? oopHandCount : ipHandCount;
  const weightSourceStart = isEmptyFlag === 0 ? normStart : weightsStart;
  const strategyStart =
    isEmptyFlag === 0
      ? 3 + 5 * oopHandCount + 5 * ipHandCount
      : 3 + 2 * oopHandCount + 2 * ipHandCount;

  let totalWeight = 0;
  for (let h = 0; h < actingHandCount; h++) {
    totalWeight += results[weightSourceStart + h] ?? 0;
  }

  return rawActions.map((rawAction, actionIdx) => {
    let weightedFreq = 0;
    if (totalWeight > 0) {
      const actionOffset = strategyStart + actionIdx * actingHandCount;
      for (let h = 0; h < actingHandCount; h++) {
        const w = results[weightSourceStart + h] ?? 0;
        const p = results[actionOffset + h] ?? 0;
        weightedFreq += w * p;
      }
      weightedFreq = (weightedFreq / totalWeight) * 100;
    }

    const { label, potPct } = formatSolverAction(rawAction, startingPot);
    return {
      rawAction,
      label,
      potPct,
      frequencyPct: Math.round(weightedFreq * 10) / 10,
    };
  });
}
