/**
 * The one place that says which shipped opening charts are still placeholders.
 *
 * The six-player charts are solved. The nine-player charts are still placeholders while their
 * solve runs. While any chart set is a placeholder: drill, Learn and Explore tests run against
 * the Vite dev server (a production build refuses to drill on placeholders) and the
 * placeholder-guard tests run against the production preview. When the nine-player charts land,
 * set NINE_PLAYER_CHARTS_ARE_PLACEHOLDERS to false: the app projects then point at the preview
 * build and the placeholder-guard spec is skipped.
 */
export const SIX_PLAYER_CHARTS_ARE_PLACEHOLDERS = false;
export const NINE_PLAYER_CHARTS_ARE_PLACEHOLDERS = true;

export const ANY_CHARTS_ARE_PLACEHOLDERS =
  SIX_PLAYER_CHARTS_ARE_PLACEHOLDERS || NINE_PLAYER_CHARTS_ARE_PLACEHOLDERS;
