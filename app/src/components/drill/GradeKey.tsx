import type { Grade } from '../../lib/drill';
import { GRADE_LABEL, GRADE_MEANING, GRADES } from './grade-text';

export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <span className="practise-grade" data-grade={grade}>
      {GRADE_LABEL[grade]}
    </span>
  );
}

/**
 * The four grades with their meanings. Glosses "solver" once, here, because this is where
 * the word first appears on the screen.
 */
export function GradeKey({ glossSolver = true }: { glossSolver?: boolean }) {
  return (
    <div>
      <p className="text-sm text-[var(--ink-muted)]">
        {glossSolver
          ? 'Answers are graded against the solver (the computed strategy), a program that works out how often each action should be used.'
          : 'Each answer is graded by how often the solver uses it.'}
      </p>
      <dl className="mt-3 grid gap-2">
        {GRADES.map((grade) => (
          <div key={grade} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <dt className="w-32 shrink-0">
              <GradeBadge grade={grade} />
            </dt>
            <dd className="text-sm text-[var(--ink-muted)]">{GRADE_MEANING[grade]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
