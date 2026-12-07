import { PANEL } from './cardStyle';

interface RunoutIntroProps {
  title: string;
  children: string;
}

/** A short heading and sentence that introduces a card picker or a dead end. */
export function RunoutIntro({ title, children }: RunoutIntroProps) {
  return (
    <div className={`${PANEL} border-[var(--brand-primary)]`}>
      <h2 className="text-base font-bold text-[var(--ink-primary)]">{title}</h2>
      <p className="mt-1 text-sm text-[var(--ink-muted)]">{children}</p>
    </div>
  );
}
