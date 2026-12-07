import type { Grade } from '../../lib/drill';

/** Plain labels for the four grades. */
export const GRADE_LABEL: Record<Grade, string> = {
  best: 'Best',
  fine: 'Fine',
  rarely: 'Rarely right',
  mistake: 'Mistake',
};

/** One-line meanings. "Solver" is glossed where the key is shown (see GradeKey). */
export const GRADE_MEANING: Record<Grade, string> = {
  best: 'the more common choice',
  fine: 'also a regular choice',
  rarely: 'the solver does this less than a quarter of the time',
  mistake: 'the solver almost never does this',
};

export const GRADES: readonly Grade[] = ['best', 'fine', 'rarely', 'mistake'];

/** What the player did, in words. */
export const ANSWER_LABEL = { raise: 'Raise', fold: 'Fold' } as const;
