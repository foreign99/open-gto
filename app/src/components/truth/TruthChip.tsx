import type { TruthClass } from '@schema/lesson.types';
import '../../styles/truth.css';

/** The words on the chip. Always text, so the class never depends on colour. */
export const TRUTH_LABEL: Record<TruthClass, string> = {
  rules: 'Rules of the game',
  exact: 'Exact maths',
  solver: 'Solver-backed',
};

/**
 * How sure a lesson is of what it says (plan, section 5). Rules and exact maths are an outline
 * chip with a quiet dot; solver-backed is a solid chip with the champagne dot.
 */
export function TruthChip({ truth }: { truth: TruthClass }) {
  return (
    <span className="truth-chip" data-truth={truth}>
      <i aria-hidden="true" />
      {TRUTH_LABEL[truth]}
    </span>
  );
}
