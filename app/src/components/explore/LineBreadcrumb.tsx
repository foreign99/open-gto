import { ChevronRight, RotateCcw, Undo2 } from 'lucide-react';
import { BUTTON_BASE } from './cardStyle';

export interface BreadcrumbStep {
  label: string;
  street: 'flop' | 'turn' | 'river';
  nodeIdx: number;
}

interface LineBreadcrumbProps {
  trail: BreadcrumbStep[];
  onJump: (index: number) => void;
}

export function LineBreadcrumb({ trail, onJump }: LineBreadcrumbProps) {
  return (
    <nav aria-label="Moves so far" className="flex flex-wrap items-center gap-1">
      {trail.map((step, idx) => {
        const isLast = idx === trail.length - 1;
        return (
          <span key={`${step.street}-${step.nodeIdx}-${idx}`} className="inline-flex items-center">
            {idx > 0 && (
              <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-[var(--ink-faint)]" aria-hidden="true" />
            )}
            <button
              type="button"
              onClick={() => onJump(idx)}
              aria-current={isLast ? 'step' : undefined}
              className={`focus-ring min-h-10 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                isLast
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-ink)]'
                  : 'bg-[var(--bg-raised)] text-[var(--ink-primary)] hover:bg-[var(--border-strong)]'
              }`}
            >
              {step.label}
            </button>
          </span>
        );
      })}
      {trail.length > 1 && (
        <span className="ml-1 inline-flex items-center gap-1">
          <button type="button" onClick={() => onJump(trail.length - 2)} className={BUTTON_BASE}>
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back one step</span>
          </button>
          <button type="button" onClick={() => onJump(0)} className={BUTTON_BASE}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Start of the flop</span>
          </button>
        </span>
      )}
    </nav>
  );
}
