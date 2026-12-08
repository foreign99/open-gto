import type { SolverSpotConfig } from './solver-types';

/**
 * Phase 1 Go/No-Go Engine Spike benchmark spots.
 * Chip unit = 0.1bb (startingPot 60 = 6.0bb, effectiveStack 970 = 97.0bb).
 */
export const SPIKE_BENCHMARK_SPOTS: readonly SolverSpotConfig[] = [
  {
    id: 'river-btn-bb-srp',
    label: 'River Spike: BTN vs BB SRP',
    street: 'river',
    description:
      'A♠7♦2♣ 9♥ 4♠ river node with 3 bet sizes (33%, 66%, 125%). Target: under 1s on desktop, under 5s on mobile.',
    board: 'As7d2c9h4s',
    oopLabel: 'BB (OOP)',
    ipLabel: 'BTN (IP)',
    oopRange:
      'AA:0.25,KK:0.25,QQ:0.5,JJ,TT,99,88,77,66,55,44,33,22,AQs,AJs,ATs,A9s,A8s,A7s,A6s,A5s,A4s,A3s,A2s,KQs,KJs,KTs,K9s,QJs,QTs,Q9s,JTs,J9s,T9s,98s,87s,76s,65s,AQo,AJo,ATo,A9o,KQo,KJo,QJo',
    ipRange:
      'AA,KK,QQ,JJ,TT,99,88,77,66,55,44,AKs,AQs,AJs,ATs,A9s,A8s,A7s,A5s,A4s,KQs,KJs,KTs,K9s,QJs,QTs,JTs,T9s,98s,87s,76s,AKo,AQo,AJo,ATo,KQo,KJo',
    startingPot: 160,
    effectiveStack: 840,
    rakeRate: 0.05,
    rakeCap: 30,
    betSizes: '33%, 66%, 125%',
    raiseSizes: '60%',
    targetExploitabilityPct: 0.3,
    maxIterations: 400,
    timeBudgetMs: 15_000,
  },
  {
    id: 'turn-btn-bb-srp',
    label: 'Turn Spike: BTN vs BB SRP',
    street: 'turn',
    description:
      'A♠7♦2♣ 9♥ turn node with 3 bet sizes (33%, 66%, 125%) solving across all 48 river runouts. Target: 2 to 15 seconds on desktop.',
    board: 'As7d2c9h',
    oopLabel: 'BB (OOP)',
    ipLabel: 'BTN (IP)',
    oopRange:
      'JJ,TT,99,88,77,66,55,AJs,ATs,A9s,A8s,A7s,A6s,A5s,A4s,KQs,KJs,KTs,QJs,QTs,JTs,T9s,98s,87s,76s,AJo,ATo,KQo,KJo',
    ipRange:
      'AA,KK,QQ,JJ,TT,99,88,77,AKs,AQs,AJs,ATs,A9s,A8s,A7s,A5s,KQs,KJs,KTs,QJs,QTs,JTs,T9s,98s,AKo,AQo,AJo,KQo',
    startingPot: 110,
    effectiveStack: 890,
    rakeRate: 0.05,
    rakeCap: 30,
    betSizes: '33%, 66%, 125%',
    raiseSizes: '60%',
    targetExploitabilityPct: 0.5,
    maxIterations: 300,
    timeBudgetMs: 25_000,
  },
];
