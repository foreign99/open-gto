/**
 * The one place that says the shipped opening charts are still placeholders.
 *
 * While true: drill, Learn and Explore tests run against the Vite dev server (a production
 * build refuses to drill on placeholders) and the placeholder-guard tests run against the
 * production preview. When real charts land, set this to false: the app projects then point
 * at the preview build and the placeholder-guard spec is skipped.
 */
export const CHARTS_ARE_PLACEHOLDERS = true;
