interface RunoutIntroProps {
  title: string;
  children: string;
}

/** A short heading and sentence that introduces a card picker or a dead end. */
export function RunoutIntro({ title, children }: RunoutIntroProps) {
  return (
    <div className="px-1">
      <h2 className="display text-[1.375rem] text-[var(--ink-primary)]">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">{children}</p>
    </div>
  );
}
