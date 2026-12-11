/**
 * The one place that says which shipped opening charts are still placeholders.
 *
 * The six-player and nine-player charts are solved, so the app projects run against the
 * production preview build. While any chart set is a placeholder, drill, Learn and Explore
 * tests must run against the Vite dev server instead (a production build refuses to drill on
 * placeholders). The placeholder-guard spec always runs against the preview, on a fixture that
 * serves the nine-player set marked as a placeholder (e2e/placeholder-fixture.ts).
 */
export const SIX_PLAYER_CHARTS_ARE_PLACEHOLDERS = false;
export const NINE_PLAYER_CHARTS_ARE_PLACEHOLDERS = false;

export const ANY_CHARTS_ARE_PLACEHOLDERS =
  SIX_PLAYER_CHARTS_ARE_PLACEHOLDERS || NINE_PLAYER_CHARTS_ARE_PLACEHOLDERS;
