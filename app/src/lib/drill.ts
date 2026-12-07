/** What the player chose when folded to in an opening spot. */
export type OpenAnswer = 'raise' | 'fold';

/**
 * How good an answer was, by how often the solver takes that action with the hand:
 * best (50% or more), fine (25% to under 50%), rarely (5% to under 25%, "rarely right"),
 * mistake (under 5%).
 */
export type Grade = 'best' | 'fine' | 'rarely' | 'mistake';

/**
 * Grades an answer. `raisePct` is how often the solver raises the hand, 0 to 100. The
 * frequency of the chosen action is `raisePct` for a raise and `100 - raisePct` for a fold.
 * Pure; values outside 0 to 100 are clamped.
 */
export function gradeAnswer(raisePct: number, answer: OpenAnswer): Grade {
  const raise = Math.min(100, Math.max(0, raisePct));
  const chosen = answer === 'raise' ? raise : 100 - raise;
  if (chosen >= 50) return 'best';
  if (chosen >= 25) return 'fine';
  if (chosen >= 5) return 'rarely';
  return 'mistake';
}
