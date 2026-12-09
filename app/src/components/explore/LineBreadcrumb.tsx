import { ChevronRight, RotateCcw, Undo2 } from 'lucide-react';
import { BUTTON_BASE } from './cardStyle';
import { MiniCards } from './Cards';

export interface BreadcrumbStep {
  label: string;
  street: 'flop' | 'turn' | 'river';
  nodeIdx: number;
  /** The cards a new street dealt, drawn as small cards. The label names them in words. */
  cards?: number[];
}

interface LineBreadcrumbProps {
  trail: BreadcrumbStep[];
  onJump: (index: number) => void;
}

const STREET_WORD: Record<BreadcrumbStep['street'], string> = {
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

function StepContent({ step }: { step: BreadcrumbStep }) {
  if (!step.cards) return <span>{step.label}</span>;
  return (
    <>
      <span>{STREET_WORD[step.street]}</span>
      <MiniCards cards={step.cards} />
    </>
  );
}

/** The moves so far, as a line of steps; any step can be jumped back to. */
export function LineBreadcrumb({ trail, onJump }: LineBreadcrumbProps) {
  return (
    <nav aria-label="Moves so far" className="explore-group">
      <h2 className="eyebrow">The line</h2>
      <ol className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2">
        {trail.map((step, idx) => {
          const isLast = idx === trail.length - 1;
          return (
            <li key={`${step.street}-${step.nodeIdx}-${idx}`} className="inline-flex items-center">
              {idx > 0 && (
                <ChevronRight
                  className="mr-1 h-3.5 w-3.5 text-[var(--ink-faint)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => onJump(idx)}
                aria-current={isLast ? 'step' : undefined}
                aria-label={step.cards ? step.label : undefined}
                className="line-step focus-ring"
              >
                <StepContent step={step} />
              </button>
            </li>
          );
        })}
      </ol>
      {trail.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => onJump(trail.length - 2)} className={BUTTON_BASE}>
            <Undo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Back one step</span>
          </button>
          <button type="button" onClick={() => onJump(0)} className={BUTTON_BASE}>
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Start of the flop</span>
          </button>
        </div>
      )}
    </nav>
  );
}
