export function PreviewNotice() {
  return (
    <header className="mb-3 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-[var(--warn-ink)] px-2 py-0.5 text-xs font-bold tracking-wide text-[var(--warn-bg)] uppercase">
          Preview
        </span>
        <h1 className="text-lg font-bold text-[var(--ink-primary)]">Explore the flop, turn and river</h1>
      </div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--warn-ink)]">
        These answers come from real solves, but the starting hands fed into them were
        approximate, so they will be redone. Treat this screen as a demonstration, not as advice
        to copy.
      </p>
    </header>
  );
}
