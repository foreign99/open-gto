import { describe, expect, it } from 'vitest';
import { extractRootActionFrequencies, formatSolverAction } from '../src/wasm/parse-results';

describe('solver result parsing', () => {
  it('formats solver action strings with pot percentages', () => {
    expect(formatSolverAction('Check:0', 100)).toEqual({ label: 'Check', potPct: null });
    expect(formatSolverAction('Bet:33', 100)).toEqual({ label: 'Bet 33%', potPct: 33 });
    expect(formatSolverAction('Bet:125', 100)).toEqual({ label: 'Bet 125%', potPct: 125 });
    expect(formatSolverAction('Allin:250', 100)).toEqual({ label: 'All-In (250%)', potPct: 250 });
  });

  it('extracts weighted aggregate frequencies summing to 100%', () => {
    // 2 OOP combos, 2 IP combos, isEmptyFlag = 0
    // Layout: [pot0, pot1, emptyFlag, w0(2), w1(2), norm0(2), norm1(2), eq0(2), eq1(2), ev0(2), ev1(2), eqr0(2), eqr1(2), strat(2 actions * 2 hands)]
    const data = new Float64Array([
      100, 100, 0, // header (3)
      1, 1, // w0
      1, 1, // w1
      0.75, 0.25, // norm0 (weights 75% hand 0, 25% hand 1)
      0.5, 0.5, // norm1
      0.5, 0.5, 0.5, 0.5, // equity
      50, 50, 50, 50, // ev
      1, 1, 1, 1, // eqr
      // strategy for OOP (2 actions: Check, Bet:50)
      0.8, 0.4, // Check probs => 0.75*0.8 + 0.25*0.4 = 0.70 (70%)
      0.2, 0.6, // Bet:50 probs => 0.75*0.2 + 0.25*0.6 = 0.30 (30%)
    ]);

    const parsed = extractRootActionFrequencies({
      actionsString: 'Check:0/Bet:50',
      results: data,
      actingPlayer: 'oop',
      oopHandCount: 2,
      ipHandCount: 2,
      startingPot: 100,
    });

    expect(parsed).toHaveLength(2);
    expect(parsed[0].label).toBe('Check');
    expect(parsed[0].frequencyPct).toBeCloseTo(70, 1);
    expect(parsed[1].label).toBe('Bet 50%');
    expect(parsed[1].frequencyPct).toBeCloseTo(30, 1);
  });
});
