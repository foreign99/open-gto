import type { Grade } from '../../lib/drill';

/** Plain labels for the four grades. */
export const GRADE_LABEL: Record<Grade, string> = {
  best: 'Best',
  fine: 'Fine',
  rarely: 'Rarely right',
  mistake: 'Mistake',
};

/**
 * One-line meanings, used by the grade key and the Quick guide so they never differ.
 * "Solver" is glossed where each is shown.
 */
export const GRADE_MEANING: Record<Grade, string> = {
  best: 'The action the solver uses more often with this hand.',
  fine: 'The other action, when the solver uses it at least about a quarter of the time, or when the hand is a close decision.',
  rarely: 'The solver uses this action only now and then, between about 5% and 25% of the time.',
  mistake: 'The solver almost never does this, under about 5% of the time.',
};

export const GRADES: readonly Grade[] = ['best', 'fine', 'rarely', 'mistake'];

/** What the player did, in words. */
export const ANSWER_LABEL = { raise: 'Raise', fold: 'Fold' } as const;
