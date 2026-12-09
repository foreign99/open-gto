/** The top of the inspector: the page title with the PREVIEW chip and one slim line on it. */
export function PreviewNotice() {
  return (
    <header className="explore-group">
      <span className="explore-chip">
        <span aria-hidden="true" className="notice-dot" />
        <span>Preview</span>
      </span>
      <h1 className="display mt-3 text-[1.625rem] text-[var(--ink-primary)]">
        Explore the flop, turn and river
      </h1>
      <p className="mt-2.5 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
        These answers come from real solves, but the starting hands fed into them were
        approximate, so they will be redone. Treat this screen as a demonstration, not as advice
        to copy.
      </p>
    </header>
  );
}
